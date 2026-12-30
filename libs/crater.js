import { blocks } from './blocks.js'
import { floorY, ceiling, index, word, bit } from './height.js'

export const blastRadius = 4
// What a blast does to a body, from `most` at the heart of TNT down to nothing
// `reach` blocks away. A bigger bomb reaches further and hits harder.
export function blastHarm (distance,radius,most,reach) {
  return most*Math.max(0,1-distance*blastRadius/radius/reach)*Math.max(.6,Math.min(1.6,Math.sqrt(radius/blastRadius)))
}

// How a blast throws somebody whose feet are at `feet`, as a push east, up and
// south in blocks a second, or nothing when they are too far off. It always
// lifts, and one right underneath mostly lifts. Even the biggest stays slower
// than what counts as a crash.
export function blastThrow (feet,[x,y,z],radius) {
  const way = [feet[0]-x-.5,feet[1]+.4-y,feet[2]-z-.5], d = Math.hypot(...way) || 1
  const force = 27*Math.max(0,1-d*blastRadius/radius/8)*Math.max(.6,Math.min(1.4,Math.sqrt(radius/blastRadius)))
  if (force<2) return
  const side = Math.min(25,force)/d
  return [way[0]*side,Math.min(30,force*(.5+.5*Math.max(0,way[1]/d))),way[2]*side]
}

const cracked = new Map([
  [blocks.grass.index,blocks.dirt.index], [blocks.moonGrass.index,blocks.dirt.index],
  [blocks.goldGrass.index,blocks.dirt.index], [blocks.heather.index,blocks.dirt.index], [blocks.redRock.index,blocks.redSand.index], [blocks.magma.index,blocks.basalt.index],
  [blocks.sandstone.index,blocks.sand.index],
  ...[blocks.stone,blocks.limestone,blocks.shale,blocks.marble,blocks.granite,blocks.gabbro]
    .map(b=>[b.index,blocks.cobblestone.index]),
  [blocks.stoneBrick.index,blocks.cobblestone.index],
  [blocks.slateBrick.index,blocks.cobblestone.index],
  [blocks.basalt.index,blocks.stone.index]
])
export const soften = kind => cracked.get(kind)

export const maxFragments = 640

// A blast is recorded as [x,y,z,r,kind]. Plain ones, and `impact`, which also
// cracks what is around it, are the round craters of older saves and must stay
// as they are. New ones are lumpy: `burst` and, with cracks, `rough`. Their `r`
// is the farthest a lump may reach, so nothing outside it ever changes.
const lumpy = kind => kind==='burst' || kind==='rough'
export const cracks = kind => kind==='impact' || kind==='rough'
export const blastEdit = ([x,y,z],r,impact) => [x,y,z,Math.ceil(r*1.2),impact ? 'rough' : 'burst']
export const blastSize = ([,,,r,kind]) => lumpy(kind) ? Math.floor(r/1.2) : r
// How far a blast reaches in one direction. Its place alone decides the lumps,
// so everybody digs the same hole, now and after loading. The rolls are whole
// number hashes, since browsers differ in the last digits of a sine.
function roll (x,y,z,n) {
  let h = Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1274126177)^Math.imul(n+1,1103515245)
  h = Math.imul(h^(h>>>15),2246822519)
  h = Math.imul(h^(h>>>13),3266489917)
  return ((h^(h>>>16))>>>0)/4294967296
}
function shape (edit) {
  const [x,y,z,r,kind] = edit
  if (!lumpy(kind)) return () => r
  const size = blastSize(edit)
  const waves = [[1.9,.12],[3.4,.09],[5.8,.06]].map(([pace,tall],n)=>{
    const a = roll(x,y,z,n)*Math.PI*2, up = roll(x,y,z,n+9)*2-1, flat = Math.sqrt(1-up*up)
    return [Math.cos(a)*flat*pace,up*pace,Math.sin(a)*flat*pace,roll(x,y,z,n+20)*Math.PI*2,tall]
  })
  return (a,b,c) => {
    const d = Math.hypot(a,b,c) || 1
    let far = 1
    for (const [i,j,k,turn,tall] of waves) far += tall*Math.sin((a*i+b*j+c*k)/d+turn)
    return Math.min(r,size*far+(roll(x,y+b,z+c,40)-.5)*.9)
  }
}
export function inCrater (edit) {
  const far = shape(edit), [x,y,z] = edit
  return (a,b,c) => Math.hypot(a-x,b-y,c-z)<=far(a-x,b-y,c-z)
}

// Inclusive horizontal spans. The shell is outside [left,right]. When a
// row is all shell, left = right+1 so the two halves meet at the center.
export function craterRows (edit,shell,visit,back=-Infinity,front=Infinity) {
  const [x,y,z,r] = edit, far = shape(edit), reach = shell ? r+1 : r
  // The end of a row on one side, or -1 where the row misses the hole.
  function end (side,dy,dz,more) {
    const d = dy*dy+dz*dz
    let a = 0
    for (let i=0;i<3;i++) {
      const left = (far(a*side,dy,dz)+more)**2-d
      if (left<0) return i ? Math.floor(a) : -1
      a = Math.sqrt(left)
    }
    return Math.floor(a)
  }
  for (let dz=Math.max(-reach,back-z);dz<=Math.min(reach,front-z);dz++) {
    for (let dy=Math.max(-reach,floorY+1-y);dy<=Math.min(reach,ceiling-1-y);dy++) {
      const low = end(-1,dy,dz,shell ? 1 : 0), high = end(1,dy,dz,shell ? 1 : 0)
      if (low<0 || high<0) continue
      const left = shell ? end(-1,dy,dz,0) : low, right = shell ? end(1,dy,dz,0) : high
      const none = left<0 || right<0
      visit(x-low,x+high,y+dy,z+dz,none ? x : x-left,none ? x-1 : x+right)
    }
  }
}

export function crater (edit,visit) {
  craterRows(edit,cracks(edit[4]),(lo,hi,b,c,left,right)=>{
    for (let a=lo;a<=hi;a++) visit(a,b,c,a<left || a>right)
  })
}

// Clear the support under the jumper on confirmation, before the
// replacement mesh arrives. Only the local nine columns need this.
export function openFloor (column,edit) {
  const [x,,z] = edit
  if (!column || Math.abs(column.x-(x>>4))>1 || Math.abs(column.z-(z>>4))>1) return
  const start=column.x*16, back=column.z*16
  craterRows(edit,false,(lo,hi,b,c)=>{
    lo=Math.max(lo,start)
    hi=Math.min(hi,start+15)
    if (lo>hi) return
    const first=index(lo,b,c)
    const base=word(first)
    const mask=~bit(first)
    column.kinds.fill(0,first,first+hi-lo+1)
    for (let i=base;i<=base+hi-lo;i++) column.occupancy[i]&=mask
  },back,back+15)
}

// A saved impact is applied only when its column is generated. This never
// causes live effects, item drops or the creation of neighboring columns.
export function restoreImpact (data,cx,cz,edit) {
  const start=cx*16
  craterRows(edit,cracks(edit[4]),(lo,hi,b,c,left,right)=>{
    lo=Math.max(start,lo)
    hi=Math.min(start+15,hi)
    if (lo>hi) return
    const base=index(start,b,c)-start
    const end=Math.min(hi,right)
    if (Math.max(lo,left)<=end) data.fill(0,base+Math.max(lo,left),base+end+1)
    for (let a=lo;a<=hi;a++) {
      if (a>=left && a<=right) { a=right; continue }
      const kind=soften((data[base+a]>>5)-1)
      if (kind!==undefined) data[base+a]=((kind+1)<<5)|24
    }
  },cz*16,cz*16+15)
}
