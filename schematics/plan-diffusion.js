import { seededRandom } from '../libs/noise.js'
import { compilePlan, planSizes } from './building-plan.js'

export function fieldDenoiser (model,sizes,requiredFields=sizes.length,guidance=1.8,network) {
  if (model?.format!=='cinderwild-caption-denoiser-1' || model.sizes.join()!==sizes.join())
    throw Error('Unsupported building model.')
  const { vocabulary,layers }=model
  const inputSize=vocabulary.length+sizes.reduce((sum,size)=>sum+size+1,0)
  const wordIndex=new Map(vocabulary.map((word,i)=>[word,i]))
  function predict (input) {
    if (network) return network(input)
    for (const [index,{ weights,bias }] of layers.entries()) {
      input=weights.map((row,i)=>{
        let value=bias[i]
        for (let j=0;j<row.length;j++) value+=row[j]*input[j]
        return index+1===layers.length ? value : Math.max(0,value)
      })
    }
    return input
  }
  return (prompt,seed,creativity = .7,known=[]) => {
    const words=[...new Set(prompt.toLowerCase().match(/[a-z]+/g) || [])].filter(word=>wordIndex.has(word))
    const random=seededRandom(seed)
    const conditional=new Float32Array(inputSize), unconditional=new Float32Array(inputSize)
    for (const word of words) conditional[wordIndex.get(word)]=1
    const tokens=sizes.map((size,i)=>known[i]??size)
    const order=tokens.map((_,i)=>i).sort((a,b)=>{
      // Sample the main volume before any optional wing dimensions.
      if ((a<requiredFields)!==(b<requiredFields)) return a-b
      return random(a,0,2)-random(b,0,2)
    })
    for (const field of order) {
      // The optional group describes the wing. With no wing the first
      // six choices already specify the complete house.
      if (field>=requiredFields && tokens[requiredFields-1]===0) break
      if (tokens[field]!==sizes[field]) continue
      let offset=vocabulary.length
      for (const [i,size] of sizes.entries()) {
        conditional.fill(0,offset,offset+size+1)
        conditional[offset+tokens[i]]=1
        offset+=size+1
      }
      unconditional.set(conditional.subarray(vocabulary.length),vocabulary.length)
      const conditioned=predict(conditional), baseline=predict(unconditional)
      const start=sizes.slice(0,field).reduce((sum,size)=>sum+size,0)
      let best=-Infinity
      for (let i=0;i<sizes[field];i++) {
        const noise=-Math.log(-Math.log(Math.max(1e-8,Math.min(1-1e-8,random(field,i,3)))))
        const index=start+i
        const score=conditioned[index]*guidance-baseline[index]*(guidance-1)+creativity*noise
        if (score>best) {
          best=score
          tokens[field]=i
        }
      }
    }
    return { tokens,words }
  }
}

export function planDenoiser (model,network) {
  const sample=fieldDenoiser(model,planSizes,planSizes.length,1.8,network)
  return (prompt,seed,creativity)=>{
    const { tokens,words }=sample(prompt,seed,creativity)
    if (!words.length) throw Error('Try describing a hall, rotunda, or gatehouse. Add roof, wall, or porch details.')
    return { ...compilePlan(tokens),tokens,words }
  }
}

export async function loadPlanDenoiser () {
  const response=await fetch(new URL('./plan-model.json',import.meta.url))
  if (!response.ok) throw Error('The building model is unavailable.')
  return planDenoiser(await response.json())
}
