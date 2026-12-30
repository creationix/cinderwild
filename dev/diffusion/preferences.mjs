// An offline Bradley–Terry baseline. Nothing in the workshop loads these
// weights. A preference between two buildings and willingness to keep
// one building are separate targets.
import {readBallot,voteFormat} from '../../schematics/ballot.js'
import {keyOf} from '../../schematics/format.js'
import {fingerprint} from './lot-fingerprint.mjs'

// Invariant under horizontal translations, rotations and mirrors. The
// generator, land, seed, review source and which side was shown never
// enter the score. A top surface can include chimneys, trees and trim.
export const axes=['logBlocks','aspect','height','outline','density','levelTop','roughness','glass','palette']
export function features (blocks) {
  const cells=new Map()
  for (const [x,y,z,name] of blocks) cells.set(keyOf(x,y,z),name)
  if (!cells.size) throw Error('Empty building')
  const heights=new Map(),counts=new Map(),materials=new Map()
  let left=64,right=0,back=64,front=0,top=0,glass=0
  for (const [key,name] of cells) {
    const p=key&4095,x=p%64,z=p>>6,h=(key>>12)+1
    left=Math.min(left,x)
    right=Math.max(right,x)
    back=Math.min(back,z)
    front=Math.max(front,z)
    top=Math.max(top,h)
    heights.set(p,Math.max(h,heights.get(p)||0))
    materials.set(name,(materials.get(name)||0)+1)
    if (/glass/i.test(name)) glass++
  }
  let changes=0,edges=0,level=0,entropy=0
  for (const [p,h] of heights) {
    const n=(counts.get(h)||0)+1
    counts.set(h,n)
    level=Math.max(level,n)
    for (const step of [1,64]) {
      if (step===1 && p%64===63 || !heights.has(p+step)) continue
      changes+=Math.abs(h-heights.get(p+step))
      edges++
    }
  }
  for (const n of [...materials.values()].sort((a,b)=>a-b)) {
    const share=n/cells.size
    entropy-=share*Math.log(share)
  }
  const a=right-left+1,b=front-back+1,area=heights.size
  return [Math.log(cells.size),Math.log(Math.max(a,b)/Math.min(a,b)),top/Math.sqrt(area),
    area/(a*b),cells.size/(area*top),level/area,changes/Math.max(1,edges),glass/cells.size,entropy]
}

function deck (build) {
  if (build.storeys!==undefined) return 'heights'
  if (build.design==='field-finish') return 'invention finishes'
  if (build.design.startsWith('lot-')) return 'finishes'
  if (build.design.startsWith('voxel-')) return 'voxel'
  if (['field','regional','field-custom'].includes(build.design)) return 'invented'
  return build.design==='house' ? 'plans' : 'collection'
}

// Group transitively before assigning folds. Even a skipped target
// (tie or neither) can connect two seeds or two copies of a building.
export function prepare (source) {
  if (source.format!==voteFormat || !Array.isArray(source.votes)) throw Error('Expected a workshop vote export')
  const links=new Map(),parent=[],rows=[]
  function root (i) {
    while (i!==parent[i]) i=parent[i]=parent[parent[i]]
    return i
  }
  for (const raw of source.votes) {
    const {builds,reviewer,mode,answer}=readBallot(raw)
    const index=parent.length
    parent.push(index)
    const values=builds.map(({seed,blocks})=>{
      const cells=[...new Set(blocks.map(([x,y,z])=>keyOf(x,y,z)))]
      const shape=Array.from({length:8},(_,i)=>fingerprint(cells,i)).sort()[0]
      for (const key of ['seed/'+seed,'shape/'+shape]) {
        if (links.has(key)) parent[root(index)]=root(links.get(key))
        links.set(key,index)
      }
      return features(blocks)
    })
    const x=mode==='pair' ? values[0].map((a,j)=>a-values[1][j]) : values[0]
    rows.push({index,x,reviewer,mode,answer,deck:deck(builds[0])})
  }
  // Only anonymous component numbers and physical measurements leave
  // this function. Do not log individual rows or publish vote exports.
  const ids=new Map()
  return rows.map(({index,...row})=>{
    const key=root(index)
    if (!ids.has(key)) ids.set(key,ids.size)
    return {...row,group:ids.get(key)}
  })
}

const dot=(w,x)=>w.reduce((v,a,j)=>v+a*x[j],0)
const sigmoid=z=>1/(1+Math.exp(-z))
const positive=r=>Number(r.answer==='a'||r.answer==='good')
const decisive=r=>r.answer!=='tie' && r.answer!=='neither'
const zero=()=>axes.map(()=>0)

// Penalized logistic regression. Pair rows are A minus B and have no
// intercept, so swapping A and B always complements the probability.
// Fit centering and scale on training rows only.
export function fit (rows) {
  if (!rows.length) return null
  const n=rows.length,single=rows[0].mode==='single'
  if (rows.some(r=>!decisive(r) || r.mode!==rows[0].mode || r.reviewer!==rows[0].reviewer ||
      r.x.length!==axes.length || !r.x.every(Number.isFinite))) throw Error('Expected a single task and reviewer group')
  if (single && new Set(rows.map(positive)).size<2) return null
  const center=zero(),scale=zero(),w=zero()
  if (single) for (const {x} of rows) x.forEach((a,j)=>{center[j]+=a/n})
  for (const {x} of rows) x.forEach((a,j)=>{scale[j]+=(a-center[j])**2/n})
  const inverse=scale.map(a=>a<1e-12 ? 0 : 1/Math.sqrt(a))
  const inputs=rows.map(({x})=>x.map((a,j)=>(a-center[j])*inverse[j]))
  const penalty=.125,step=1/(.25*(axes.length+1)+penalty)
  let bias=0
  for (let k=0;k<160;k++) {
    let intercept=0
    const grad=w.map(a=>a*penalty)
    for (let i=0;i<n;i++) {
      const err=(sigmoid(bias+dot(w,inputs[i]))-positive(rows[i]))/n
      if (single) intercept+=err
      for (let j=0;j<w.length;j++) grad[j]+=err*inputs[i][j]
    }
    bias-=step*intercept
    for (let j=0;j<w.length;j++) w[j]-=step*grad[j]
  }
  const weights=w.map((a,j)=>a*inverse[j])
  return {weights,bias:bias-dot(weights,center)}
}

export const utility=(model,x)=>dot(model.weights,x)+model.bias
export const probability=(model,x)=>sigmoid(utility(model,x))

function summarize (items) {
  if (!items.length) return null
  let points=0,errors=0,larger=0,left=0
  for (const {row,p} of items) {
    const y=positive(row)
    left+=y
    points+=p===.5 ? .5 : Number((p>.5)===!!y)
    errors+=(p-y)**2
    if (row.mode==='pair') larger+=!row.x[0] ? .5 : Number((row.x[0]>0)===!!y)
  }
  return {tested:items.length,points,brier:+(errors/items.length).toFixed(4),
    ...(items[0].row.mode==='pair' ? {preferMoreBlocks:larger,preferLeft:left} : {})}
}

export function trial (rows,reviewer,mode,trainer=reviewer) {
  const wanted=rows.filter(r=>r.reviewer===reviewer && r.mode===mode)
  const tests=wanted.filter(decisive)
  const training=rows.filter(r=>r.reviewer===trainer && r.mode===mode && decisive(r))
  const groups=new Set(tests.map(r=>r.group))
  const scores=[],folds=groups.size>128 ? 10 : groups.size
  const fold=new Map([...groups].map((group,i)=>[group,i%folds]))
  for (let i=0;i<folds;i++) {
    // No connected component crosses the split, even for transfer
    // between people and agents. Bound the work for larger collections.
    const model=fit(training.filter(r=>fold.get(r.group)!==i))
    if (!model) continue
    for (const row of tests) if (fold.get(row.group)===i) scores.push({row,p:probability(model,row.x)})
  }
  const decks={}
  for (const d of new Set(scores.map(({row})=>row.deck)))
    decks[d]=summarize(scores.filter(({row})=>row.deck===d))
  return {reviewer,trainer,mode,training:training.length,eligible:tests.length,groups:groups.size,folds,
    ties:wanted.filter(r=>r.answer==='tie').length,neither:wanted.filter(r=>r.answer==='neither').length,
    validation:summarize(scores),decks}
}

export function report (rows,candidates=[]) {
  const trials=[],estimates=[]
  for (const reviewer of ['human','agent']) {
    for (const mode of ['pair','single']) {
      const own=trial(rows,reviewer,mode)
      if (own.eligible || own.ties || own.neither) {
        // Collection votes can reward different features from invention
        // votes. Compare pooled training to a model for that task alone.
        for (const [name,score] of Object.entries(own.decks)) {
          const local=trial(rows.filter(r=>r.deck===name),reviewer,mode)
          score.trainedWithinDeck=local.validation
        }
        trials.push(own)
      }
      if (own.eligible && mode==='pair')
        trials.push(trial(rows,reviewer,mode,reviewer==='human' ? 'agent' : 'human'))
      if (!own.validation || candidates.length!==(mode==='single' ? 1 : 2)) continue
      const model=fit(rows.filter(r=>r.reviewer===reviewer && r.mode===mode && decisive(r)))
      const [a,b]=candidates
      const x=b ? a.map((v,i)=>v-b[i]) : a
      estimates.push({reviewer,mode,[b ? 'prefersA' : 'wouldKeep']:+probability(model,x).toFixed(4)})
    }
  }
  return {votes:rows.length,trials,estimates}
}
