import { seededRandom } from '../libs/noise.js'
import { box, grow, within } from './construction.js'
import model from './house-model.js'
import { houseFields, housePlan, houseSizes } from './house-plan.js'
import { fieldDenoiser } from './plan-diffusion.js'
import { storeys as elevations } from './storeys.js'

export const houseSampler=network=>fieldDenoiser(model,houseSizes,6,1.2,network)
const defaultSampler=houseSampler()
export const houseSource={
  credit:model.source.credit, license:model.source.license,
  changes:'Generated from a model of measured roof edges and attached volumes in 3DBAG '+model.source.release+
    '. Facades, interiors and planting are procedural.'
}

// All distances are between block centers. The horizontal ridge is the
// intersection of two planes. A hip adds two more, one at either end.
export function volume (walls,alongX,eave,pitch,shape='gable') {
  const bounds=grow(walls)
  const half=(alongX ? bounds.front-bounds.back : bounds.right-bounds.left)/2
  const drop=shape==='gable' ? Infinity : shape==='clipped' ? Math.ceil(half*.55) : 0
  function roof (x,z) {
    if (!within(bounds,x,z)) return 0
    const u=Math.min(x-bounds.left,bounds.right-x)
    const v=Math.min(z-bounds.back,bounds.front-z)
    const run=alongX ? Math.min(v,u+drop) : Math.min(u,v+drop)
    return eave+Math.round(run*pitch)
  }
  const ridge=roof((walls.left+walls.right)/2,(walls.back+walls.front)/2)
  return { walls,bounds,alongX,eave,pitch,shape,roof,ridge }
}

export function layoutHouse (plan,seed,heights='fixed') {
  const { span,length,storeys,pitch,roof,wing }=plan
  const random=seededRandom(seed)
  const levels=elevations(seed,storeys,heights)
  const eave=levels.at(-1)+1
  const half=Math.max(length/2,roof==='gable' ? 0 : span/2+2)
  // A long narrow lot can present its gable to the street. Wings define
  // their own street frontage and always run out of the long elevation.
  const alongX=wing!=='none' || roof==='hip' || random(2,0,91)>(length>=span ? .24 : .6)
  const core=alongX ? box(-half,half,-span/2,span/2) : box(-span/2,span/2,-half,half)
  const main=volume(core,alongX,eave,pitch,roof)
  const volumes=[main]
  let entry={ x:0,z:core.front }
  if (wing!=='none') {
    const cross=wing==='cross', radius=Math.min(half-2,plan.wingSpan/2)
    const spare=half-radius
    // Reserve space for the valley and the main gable's projecting verge.
    const offset=plan.offset===1 ? spare : Math.min(Math.round(spare*plan.offset),Math.max(0,spare-4))
    const x=offset && random(0,0,91)<.5 ? -offset : offset
    const z=span/2+plan.reach
    const walls=box(x-radius,x+radius,cross ? 0 : span/2-2,z)
    const base=plan.lower && storeys>1 ? levels.at(-2)+1 : eave
    // The secondary ridge runs into the main roof. Limit its rise at
    // the join, preserving a constant pitch all the way out to the gable.
    const run=cross ? radius+1 : (walls.front-walls.back)/2+1
    const slope=Math.min(plan.wingPitch,(main.roof(x,0)-base)/run)
    volumes.push(volume(walls,!cross,base,slope))
    entry={ x,z }
  }
  const street=volumes.at(-1)
  const radius=(street.walls.right-street.walls.left)/2
  const roll=random(1,0,91)
  const porch=roll<.39 || radius<5 ? 'gable' : roll>.68 && street.eave>levels[1]+1 ? 'balcony' : 'veranda'
  return { main,volumes,entry:{...entry,radius,porch},plan,seed,levels,heights }
}

export function sampleHouse (prompt,seed,creativity=1,locks={},sample=defaultSampler) {
  const known=Object.entries(houseFields).map(([name,options])=>{
    if (!Object.hasOwn(locks,name)) return
    const index=options.indexOf(locks[name])
    if (index<0) throw Error('Unsupported house setting for '+name)
    return index
  })
  const { tokens,words }=sample(prompt,seed,creativity,known)
  return { plan:housePlan(tokens),seed,words }
}

export function designHouse (prompt,seed,creativity,locks,heights) {
  const { plan,words }=sampleHouse(prompt,seed,creativity,locks)
  return { ...layoutHouse(plan,seed,heights),words }
}
