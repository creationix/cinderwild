import { roofing } from '../libs/blocks.js'
import { keyOf } from './format.js'

const materials = new Set(roofing.split(' '))
const offsets = [[-1,0],[1,0],[0,-1],[0,1]]
const neighbors = [[0,-1,0],[0,1,0],...offsets.map(([x,z])=>[x,0,z])]
const column = (x,z) => keyOf(x,0,z)

function topOfRoof (cells) {
  const surface=new Map()
  for (const row of cells.values()) {
    const [x,y,z,kind]=row, key=column(x,z)
    if (materials.has(kind) && y>(surface.get(key)?.[1] ?? -1)) surface.set(key,row)
  }
  return surface
}

function smoothed (surface) {
  const edits=[], holes=new Map()
  for (const row of surface.values()) {
    const [x,y,z,kind]=row
    const adjacent=[]
    for (const [a,b] of offsets) {
      const key=column(x+a,z+b), next=surface.get(key)
      if (next) adjacent.push(next[1])
      else {
        if (!holes.has(key)) holes.set(key,{ x:x+a,z:z+b,heights:[],kind })
        holes.get(key).heights.push(y)
      }
    }
    if (adjacent.length<3) continue
    adjacent.sort((a,b)=>a-b)
    const low=adjacent[(adjacent.length-1)>>1], high=adjacent[adjacent.length>>1]
    const to=Math.max(y-2,Math.min(y+2,Math.max(low,Math.min(high,y))))
    if (to!==y && adjacent.at(-1)-adjacent[0]<=4) edits.push([x,to,z,kind])
  }
  for (const { x,z,heights,kind } of holes.values()) {
    if (heights.length===4 && Math.max(...heights)-Math.min(...heights)<=2)
      edits.push([x,Math.round(heights.reduce((a,b)=>a+b,0)/4),z,kind])
  }
  return edits
}

function reflected (row,axis,twice) {
  const [x,,z]=row
  return axis===0 ? column(twice-x,z) : column(x,twice-z)
}

function symmetry (surface,locked) {
  const rows=[...surface.values()]
  if (rows.length<12) return []
  const heights=rows.map(row=>row[1]).sort((a,b)=>a-b)
  const main=rows.filter(row=>row[1]>=heights[Math.floor(heights.length*.35)])
  let best
  for (const axis of [0,2]) {
    const values=main.map(row=>row[axis]), center=Math.min(...values)+Math.max(...values)
    for (let twice=center-2;twice<=center+2;twice++) {
      let close=0, difference=0
      for (const row of main) {
        const opposite=surface.get(reflected(row,axis,twice))
        const delta=opposite && Math.abs(row[1]-opposite[1])
        if (opposite && delta<=2) { close++; difference+=delta }
      }
      if (close<main.length*.76) continue
      const score=(close-.16*difference)/main.length
      if (!best || score>best.score) best={ axis,twice,score }
    }
  }
  if (!best) return []
  const edits=[]
  for (const row of main) {
    const [x,y,z,kind]=row, opposite=surface.get(reflected(row,best.axis,best.twice))
    if (!opposite || Math.abs(y-opposite[1])>2 || locked(x,z)) continue
    const to=locked(opposite[0],opposite[2]) ? opposite[1] : Math.round((y+opposite[1])/2)
    if (to!==y) edits.push([x,to,z,kind])
  }
  return edits
}

const median = values => values.sort((a,b)=>a-b)[values.length>>1]

function fittedRoof (surface,family) {
  const rows=[...surface.values()]
  if (rows.length<24) return []
  const heights=rows.map(row=>row[1]).sort((a,b)=>a-b)
  const upper=rows.filter(row=>row[1]>=heights[heights.length>>1])
  const centerX=median(upper.map(row=>row[0])), centerZ=median(upper.map(row=>row[2]))
  const distances=family==='roundhouse'
    ? [(x,z)=>Math.round(Math.hypot(x-centerX,z-centerZ))]
    : [x=>Math.abs(x-centerX),(_x,z)=>Math.abs(z-centerZ)]
  const floor=heights[Math.floor(heights.length*.23)]
  const main=rows.filter(row=>row[1]>=floor)
  let best
  for (const distance of distances) {
    const rings=[]
    for (const [x,y,z] of main) (rings[distance(x,z)] ??= []).push(y)
    let last=Infinity
    const levels=rings.map(ring=>{ last=Math.min(last,median(ring)); return last })
    const error=main.reduce((sum,[x,y,z])=>sum+Math.abs(y-levels[distance(x,z)]),0)/main.length
    if (!best || error<best.error) best={ distance,levels,error }
  }
  if (best.error>1.6) return []
  const edits=[]
  for (const [x,y,z,kind] of main) {
    const to=best.levels[best.distance(x,z)]
    if (y!==to && Math.abs(to-y)<=3) edits.push([x,to,z,kind])
  }
  return edits
}

function grounded (cells) {
  const open=[], seen=new Set()
  for (const [key,row] of cells) if (row[1]===0) { open.push(row); seen.add(key) }
  for (let at=0;at<open.length;at++) {
    const [x,y,z]=open[at]
    for (const [a,b,c] of neighbors) {
      const key=keyOf(x+a,y+b,z+c), row=cells.get(key)
      if (row && !seen.has(key)) { open.push(row); seen.add(key) }
    }
  }
  return seen
}

function retainSupport (original,cells,lock) {
  const before=grounded(original)
  let after=grounded(cells)
  // If a corrected roof carried a fixed block, restore the removed support.
  const lost=[...cells].some(([key,[x,,z,kind]])=>before.has(key) && !after.has(key) && (lock(x,z) || !materials.has(kind)))
  if (lost) {
    for (const [key,row] of original) if (!cells.has(key)) cells.set(key,row)
    after=grounded(cells)
  }
  for (const [key,[x,,z,kind]] of cells) {
    if (materials.has(kind) && !lock(x,z) && !after.has(key) && (!original.has(key) || before.has(key))) cells.delete(key)
  }
}

export function finishRoof (rows,method,lock = () => false,family) {
  if (method==='raw') return { blocks:rows,changed:0 }
  const original=new Map(rows.map(row=>[keyOf(...row),row])), cells=new Map(original)
  function apply (surface,edits) {
    for (const row of edits) {
      const [x,y,z,kind]=row, key=column(x,z), old=surface.get(key)
      if (lock(x,z)) continue
      const start=Math.min(y,old?.[1] ?? y), end=Math.max(y,old?.[1] ?? y)
      let available=true
      for (let h=start;h<=end;h++) {
        const cell=cells.get(keyOf(x,h,z))
        if (cell && !materials.has(cell[3])) available=false
      }
      if (!available) continue
      if (old && old[1]>y) {
        for (let h=y+1;h<=old[1];h++) cells.delete(keyOf(x,h,z))
      }
      for (let h=start;h<=y;h++) cells.set(keyOf(x,h,z),[x,h,z,kind])
    }
  }
  for (let pass=0;pass<2;pass++) {
    const surface=topOfRoof(cells)
    apply(surface,smoothed(surface))
  }
  if (method==='balanced' || method==='fit') {
    const surface=topOfRoof(cells)
    const edits=method==='fit' ? fittedRoof(surface,family) : symmetry(surface,lock)
    apply(surface,edits)
  }
  retainSupport(original,cells,lock)
  const changed=new Set()
  for (const [key,[x,,z,kind]] of original) if (cells.get(key)?.[3]!==kind) changed.add(column(x,z))
  for (const [key,[x,,z]] of cells) if (!original.has(key)) changed.add(column(x,z))
  return { blocks:[...cells.values()],changed:changed.size }
}
