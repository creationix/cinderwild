import { writeFile } from 'node:fs/promises'
import { seededRandom } from '../../libs/noise.js'
import { planSizes } from '../../schematics/building-plan.js'

// Each alternative phrase describes the same architectural field value.
const phrases = [
  [['hall','longhouse'],['rotunda','octagonal pavilion'],['gatehouse','fortified lodge']],
  [['compact','narrow'],['small'],['wide'],['grand','sprawling']],
  [['shallow'],['rectangular'],['long','deep'],['elongated']],
  [['low walls','low rise'],['mid height'],['high walls'],['tall walls','towering']],
  [['shallow roof','low pitched roof'],['sloped roof'],['pitched roof'],['steep roof','sharp roof']],
  [['white plaster','whitewashed'],['stone walls','gray masonry'],['red brick','brickwork'],['dark timber','spruce walls']],
  [['red roof','terracotta tiles'],['slate roof','dark tiles'],['green roof','jade tiles'],['thatched roof','straw roof']],
  [['slit windows','narrow windows'],['paired windows'],['tall windows','large windows']],
  [['simple massing','plain outline'],['annex','side wing'],['twin wings','two wings']],
  [['plain entry','uncovered entrance'],['short porch','covered entry'],['deep porch','long portico']]
]
const massing = [
  phrases[8],
  [['plain dome','simple roofline'],['cupola','small lantern tower'],['wide cupola','wide clerestory']],
  [['slender towers','slim turrets'],['square towers','flanking towers'],['broad towers','massive turrets']]
]

const output=process.argv[2]
if (!output) throw Error('Usage: node dev/diffusion/plan-corpus.mjs <data.json>')
const random=seededRandom('captioned-plans-v1')
const seen=new Set(), train=[], validation=[]
for (let n=0; train.length<7500 || validation.length<600; n++) {
  const rand=(slot,stream=0)=>random(n,slot,stream)
  const plan=planSizes.map((size,i)=>Math.floor(rand(i)*size))
  if (plan[0]===1) plan[2]=plan[1] // A rotunda has one width.
  if (plan[1]===0 && plan[3]===3 && rand(15)<.65) plan[3]=2
  if (plan[5]===3 && rand(16)<.45) plan[6]=3
  const key=plan.join(',')
  if (seen.has(key)) continue
  seen.add(key)
  const split=rand(17)<.09 ? validation : train
  if (split.length>=(split===train ? 7500 : 600)) continue
  const tags=plan.map((choice,i)=>(i===8 ? massing[plan[0]] : phrases[i])[choice])
  const describe=(chance,variant)=>tags.flatMap((alternatives,i)=>{
    if (plan[0]===1 && i===2 || i!==0 && rand(i,20+variant)>chance) return []
    return [alternatives[Math.floor(rand(i,30+variant)*alternatives.length)]]
  }).join(', ')
  const captions=[describe(.45,1),describe(.65,2),describe(1,3)]
  split.push({ plan,captions })
}
await writeFile(output,JSON.stringify({ sizes:planSizes,train,validation }))
