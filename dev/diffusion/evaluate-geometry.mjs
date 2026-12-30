// Compare retrieval, direct prediction and masked sampling on the same
// held-out captions. Inputs and sampled values match the workshop.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { seededRandom } from '../../libs/noise.js'
import { fieldDenoiser } from '../../schematics/plan-diffusion.js'
import { houseSizes } from '../../schematics/house-plan.js'
import model from '../../schematics/house-model.js'

const [file,baseline]=process.argv.slice(2)
if (!file || !baseline) throw Error('Usage: node dev/diffusion/evaluate-geometry.mjs <roofs.json> <plain.json>')
const data=JSON.parse(await readFile(file)), classifier=JSON.parse(await readFile(baseline))
assert.equal(classifier.format,'cinderwild-caption-classifier-1')
assert.deepEqual(classifier.vocabulary,model.vocabulary)
assert.deepEqual(model.sizes,data.sizes)
const vocabulary=new Set(model.vocabulary)
const words=text=>[...new Set(text.toLowerCase().match(/[a-z]+/g) || [])].filter(word=>vocabulary.has(word))
const guidance=1.2, sample=fieldDenoiser(model,houseSizes,6,guidance)
const canonical=plan=>plan[5]===0 ? plan.slice(0,6) : plan
const trainKeys=new Set(data.train.map(row=>canonical(row.plan).join()))

// Match each query to the most similar of all training captions, using
// cosine similarity over binary TF-IDF. Break ties only between buildings.
const docs=data.train.flatMap(row=>row.captions.map(caption=>({plan:row.plan,words:words(caption)})))
const postings=new Map(model.vocabulary.map(word=>[word,[]]))
for (const [i,doc] of docs.entries()) for (const w of doc.words) postings.get(w).push(i)
const idf2=new Map([...postings].map(([w,ids])=>[w,(1+Math.log((docs.length+1)/(ids.length+1)))**2]))
for (const doc of docs) doc.norm=Math.sqrt(doc.words.reduce((total,w)=>total+idf2.get(w),0))
function nearest (text) {
  const scores=new Float64Array(docs.length)
  for (const w of words(text)) for (const i of postings.get(w)) scores[i]+=idf2.get(w)
  let best=0, plans=[]
  for (const [i,score] of scores.entries()) {
    if (!score) continue
    const value=score/docs[i].norm
    if (value>best+1e-10) { best=value; plans=[] }
    if (value>=best-1e-10) plans.push(docs[i].plan)
  }
  return [...new Set(plans)]
}

// In the one-pass tests no sampled field is fed back. Both neural models
// use the workshop's default temperature, guidance and per-field noise.
function direct (network) {
  function predict (prompt) {
    const selected=new Set(words(prompt))
    let inputs=network.vocabulary.map(word=>Number(selected.has(word)))
    if (network===model) for (const size of network.sizes) inputs.push(...Array(size).fill(0),1)
    for (const [index,{ weights,bias }] of network.layers.entries()) {
      inputs=weights.map((row,i)=>{
        let value=bias[i]
        for (let j=0;j<row.length;j++) value+=row[j]*inputs[j]
        return index===network.layers.length-1 ? value : Math.max(0,value)
      })
    }
    return inputs
  }
  const empty=predict('')
  return (text,seed)=>{
    const logits=predict(text),random=seededRandom(seed)
    let cursor=0
    return houseSizes.map((size,field)=>{
      let best=-Infinity, choice
      for (let i=0;i<size;i++,cursor++) {
        const noise=-Math.log(-Math.log(Math.max(1e-8,Math.min(1-1e-8,random(field,i,3)))))
        const value=guidance*logits[cursor]-(guidance-1)*empty[cursor]+noise
        if (value>best) { best=value; choice=i }
      }
      return choice
    })
  }
}
const plain=direct(classifier), once=direct(model)
function measure (stats,method,expected,predicted) {
  const s=stats[method]??={ hits:0,total:0,draws:0,exact:0,new:0 }
  const guess=canonical(predicted)
  for (const [i,value] of canonical(expected).entries()) {
    if (value===guess[i]) s.hits++
    s.total++
  }
  if (guess.join()===canonical(expected).join()) s.exact++
  if (!trainKeys.has(guess.join())) s.new++
  s.draws++
}

for (const [name,index] of [['Full caption',-1],['Half of terms retained on average',3]]) {
  const scores={}
  let count=0
  for (const row of data.validation) {
    const caption=row.captions.at(index),matches=nearest(caption)
    if (!matches.length) continue
    count++
    for (let j=0;j<3;j++) {
      const seed=row.id+'-'+j, random=seededRandom(seed)(0,0,7)
      measure(scores,'Retrieval',row.plan,matches[Math.floor(random*matches.length)])
      measure(scores,'Plain classifier',row.plan,plain(caption,seed))
      measure(scores,'All masks at once',row.plan,once(caption,seed))
      measure(scores,'Workshop',row.plan,sample(caption,seed,1).tokens)
    }
  }
  console.log(name,count,'buildings')
  for (const [method,s] of Object.entries(scores)) {
    console.log(method,s.hits+'/'+s.total,(100*s.hits/s.total).toFixed(1)+'% fields',
      (100*s.exact/s.draws).toFixed(1)+'% identical plans',(100*s.new/s.draws).toFixed(1)+'% unseen plans')
  }
}
