import { box, construction, gable, grow, rim, sides, tiles, within } from './construction.js'
import { keyOf, readBlocks } from './format.js'

export const planFields = {
  shape: ['Hall','Rotunda','Gatehouse'],
  span: [7,9,11,13],
  length: [9,12,15,18],
  height: [5,7,9,11],
  pitch: [.6,.85,1,1.25],
  wall: ['quartz','stoneBrick','redBrick','spruce'],
  roof: ['clayTile','slateTile','jadeTile','thatch'],
  windows: [1,2,3],
  wings: [0,1,2],
  portico: [0,2,4]
}
export const planSizes = Object.values(planFields).map(values=>values.length)

const octagon = (x,z,r) => Math.max(Math.abs(x),Math.abs(z))<=r && Math.abs(x)+Math.abs(z)<=Math.round(r*1.45)
const masonry = ['slateBrick','mossBrick','stoneBrick','cobblestone']

export function compilePlan (tokens) {
  if (tokens.length!==planSizes.length || !planSizes.every((size,i)=>Number.isInteger(tokens[i]) && tokens[i]>=0 && tokens[i]<size))
    throw Error('Invalid building plan.')
  const plan=Object.fromEntries(Object.entries(planFields).map(([key,values],i)=>[key,values[tokens[i]]]))
  const work=construction(), base=masonry[tokens[5]]
  const trim=plan.wall==='spruce' ? 'strippedOak' : plan.wall==='stoneBrick' ? 'slateBrick' : 'spruce'
  const { inside, level, front, span, crown }=layout(plan)
  const lot=box(-31,31,-31,31)
  for (const [x,z] of tiles(lot)) {
    if (!inside(x,z)) continue
    const boundary=rim(inside,x,z)
    work.put(x,0,z,boundary ? base : 'parquet')
    if (!boundary) continue
    const gate=plan.shape==='Gatehouse' && Math.abs(x)<=2 && Math.abs(z)===front
    const entry=(z===front && Math.abs(x)<=1) || gate
    const edge=sides.find(([dx,dz])=>!inside(x+dx,z+dz))
    const along=edge[0] ? z : x
    const pilaster=!entry && (Math.abs(along)%5===3 || Math.abs(x)===2 && z===front)
    const window=!pilaster && Math.abs(along)%5<2 && (Math.abs(x)>2 || z!==front)
    const sill=plan.height>=9 ? 2 : Math.min(3,plan.height-plan.windows-1)
    const doorHeight=gate ? 6-Math.abs(x) : 3+Number(x===0)
    const cladding=level(x,z)
    for (let y=1;y<cladding;y++) {
      if (entry && y<=doorHeight) continue
      const gableLight=z===front && Math.abs(x)<=1 && y>=plan.height+2 && y<plan.height+4 && y<cladding-1
      const storey=plan.height>=9 && window && y>=sill+5 && y<sill+5+Math.min(plan.windows,plan.height-sill-6)
      const band=y===plan.height-1 || entry && y===doorHeight+1
      const glazed=gableLight || storey || window && y>=sill && y<sill+plan.windows
      work.put(x,y,z,y===1 ? base : pilaster || band ? trim : glazed ? 'glass' : plan.wall)
    }
  }
  work.roof(lot,level,plan.roof)
  if (crown) {
    const { radius,y }=crown
    const cap=(x,z)=>octagon(x,z,radius+1) ? y+3+Math.floor((radius+1-Math.max(Math.abs(x),Math.abs(z)))*plan.pitch) : 0
    const insideCrown=(x,z)=>octagon(x,z,radius)
    for (const [x,z] of tiles(box(-radius,radius,-radius,radius))) {
      if (!insideCrown(x,z) || !rim(insideCrown,x,z)) continue
      for (let h=level(x,z)+1;h<cap(x,z);h++)
        work.put(x,h,z,h===y || h===y+1 ? 'glass' : trim)
    }
    work.roof(lot,cap,plan.roof)
    work.put(0,cap(0,0)+1,0,'copper')
    work.put(0,cap(0,0)+2,0,'lantern')
  }
  const step=Math.min(4,span-2), porchEnd=front+plan.portico
  work.slab(box(-step,step,front+1,porchEnd+2),0,base)
  if (plan.portico) {
    for (const x of [-step,step]) {
      work.post(x,porchEnd,1,4,trim)
      work.put(x,3,porchEnd+1,'lantern')
    }
    const porch=box(-step-1,step+1,front+1,porchEnd+1)
    const canopy=plan.shape==='Gatehouse' ? 7 : 5
    if (canopy>5) for (const x of [-step,step]) work.post(x,porchEnd,5,canopy-1,trim)
    work.roof(porch,gable(porch,canopy,.65),plan.roof)
  } else {
    for (const x of [-3,3]) work.put(x,3,front+1,'lantern')
  }
  const rows=new Map(work.stage('Building plan')[1].map(row=>[keyOf(...row),row]))
  return { name:plan.shape,blocks:readBlocks([...rows.values()]) }
}

function layout ({ shape,span,length,height,pitch,wings }) {
  if (shape==='Rotunda') {
    const r=span+1, eaves=r+1
    const inside=(x,z)=>octagon(x,z,r)
    const level=(x,z)=>{
      if (!octagon(x,z,eaves)) return 0
      const inset=Math.min(eaves-Math.max(Math.abs(x),Math.abs(z)),(Math.round(eaves*1.45)-Math.abs(x)-Math.abs(z))/1.45)
      return height+Math.floor(Math.min(r-3,inset)*pitch)
    }
    const crown=wings ? { radius:2+wings,y:level(0,0) } : null
    return { inside,level,front:r,span,crown }
  }
  const main=box(-span,span,-length,length)
  const rooms=[main], roofs=[gable(grow(main),height,pitch)]
  if (shape==='Gatehouse') {
    const radius=4+wings
    for (const sign of [-1,1]) {
      const x=sign*(span+radius-1), front=length-2
      const tower=box(x-radius,x+radius,front-2*radius,front)
      rooms.push(tower)
      const cap=grow(tower)
      roofs.push((x,z)=>within(cap,x,z) ? height+4+Math.floor(pitch*Math.min(x-cap.left,cap.right-x,z-cap.back,cap.front-z)) : 0)
    }
  } else {
    for (const sign of [-1,1].slice(0,wings)) {
      const end=span+4+Math.floor(span/3)
      const wing=box(Math.min(0,sign*end),Math.max(0,sign*end),-length+2,2)
      rooms.push(wing)
      roofs.push(gable(grow(wing),height-1,pitch,true))
    }
  }
  const inside=(x,z)=>rooms.some(room=>within(room,x,z))
  const level=(x,z)=>Math.max(...roofs.map(roof=>roof(x,z)))
  return { inside,level,front:length,span }
}
