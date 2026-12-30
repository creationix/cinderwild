// The network receives Gaussian noise, a clock and optional descriptive
// tags. No starting shape, floor plan record or building type is an input.
import { seededRandom } from '../libs/noise.js'

export const shapeWords=['compact','sprawling','narrow','broad','simple','irregular','low','tall','flat','steep','tiered','hipped']
const synonyms={
  small:'compact',little:'compact',large:'sprawling',big:'sprawling',
  wide:'broad',square:'broad',long:'narrow',slender:'narrow',
  rectangular:'simple',plain:'simple',complex:'irregular',rambling:'irregular',
  short:'low',high:'tall',pitched:'steep',terraced:'tiered',stepped:'tiered',hip:'hipped'
}
export function surfaceTags (prompt,tags) {
  const words=new Set((prompt.toLowerCase().match(/[a-z]+/g) || []).map(w=>Object.hasOwn(synonyms,w) ? synonyms[w] : w))
  return tags.filter(name=>words.has(name))
}

export function diffuseField (net,{seed,prompt='',passes=32,guidance=1.5},progress) {
  if (typeof seed!=='string' || !seed || seed.length>80 || typeof prompt!=='string' || prompt.length>240 ||
      !Number.isInteger(passes) || passes<1 || passes>1024 ||
      !Number.isFinite(guidance) || guidance<0 || guidance>3) throw Error('Invalid layout settings.')
  const { input,condition,predict,meta }=net
  const words=surfaceTags(prompt,meta.tags)
  const tags=meta.tags.map(name=>Number(words.includes(name)))
  const guided=words.length && guidance!==0
  const random=seededRandom(seed)
  for (let i=0;i<input.length;i+=2) {
    const r=Math.sqrt(-2*Math.log(1-random(i,0,475)))
    const theta=random(i,1,475)*2*Math.PI
    input[i]=r*Math.cos(theta)
    input[i+1]=r*Math.sin(theta)
  }
  // Deterministic diffusion sampling in velocity form. Both the signed
  // distance to a wall and every roof height can move at every step.
  const delta=Math.PI/(2*passes), cos=Math.cos(delta),sin=Math.sin(delta)
  const start=performance.now(), guess=new Float32Array(input.length)
  for (let step=1;step<=passes;step++) {
    const t=(passes+1-step)/passes, a=Math.cos(t*Math.PI/2), b=Math.sin(t*Math.PI/2)
    for (let j=0;j<6;j++) {
      const phase=t*Math.PI*(1<<j)
      condition[j]=Math.sin(phase)
      condition[j+6]=Math.cos(phase)
    }
    condition.fill(0,12)
    const base=guided && guidance!==1 ? predict().slice() : null
    if (guided) condition.set(tags,12)
    const v=predict()
    for (let i=0;i<input.length;i++) {
      const velocity=base ? base[i]+guidance*(v[i]-base[i]) : v[i]
      guess[i]=Math.max(-1,Math.min(1,a*input[i]-b*velocity))
      input[i]=cos*input[i]-sin*velocity
    }
    progress?.({ step,passes,elapsed:performance.now()-start },guess)
  }
  return { field:guess,words,trainingSteps:meta.step,elapsed:performance.now()-start }
}
