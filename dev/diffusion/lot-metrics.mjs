// Diagnostics for full-lot checkpoint comparisons. All coordinates refer
// to the native lot. The player has one cell of width and two of height.
import { keyOf,height,width } from '../../schematics/format.js'
import { supported,lotRows } from '../../schematics/lot-sampler.js'
import { checkShell } from './check-shell.mjs'

const area=width*width
const horizontal=[1,-1,width,-width]
const edge=i=>i%64===0 || i%64===63 || i%area<64 || i%area>=area-64

export function groundAccess (grid) {
  const queue=new Uint32Array(grid.length), reached=new Uint8Array(grid.length)
  let tail=0
  function canStand (i) {
    return i>=0 && i<grid.length-area && !grid[i] && !grid[i+area] && (i<area || grid[i-area])
  }
  function add (i) {
    if (!reached[i] && canStand(i)) {
      reached[i]=1
      queue[tail++]=i
    }
  }
  for (let i=0;i<area;i++) if (edge(i)) add(i)
  for (let head=0;head<tail;head++) {
    const i=queue[head]
    for (const d of horizontal) {
      const j=i+d
      if ((d===1 && i%64===63) || (d===-1 && i%64===0) || i>>12!==j>>12) continue
      add(j)
      // When stepping up or down there must be room to pass under
      // the higher ceiling at both ends of the horizontal movement.
      if (!grid[i+2*area]) add(j+area)
      if (!grid[j+area]) add(j-area)
    }
  }
  return reached
}

// In a free sample the model gives us no door label. Detect the narrow
// openings that look like thresholds. A jamb on both sides, a lintel,
// floor and clear landing on at least one side exclude most random holes.
// Count a missing door as a failure, never a vacuous success.
function portals (grid,reached) {
  const clear=p=>!grid[p] && !grid[p+area]
  const wall=p=>grid[p] && grid[p+area]
  const found=[]
  for (let y=1;y<height-5;y++) for (let z=3;z<60;z++) for (let x=3;x<60;x++) {
    const p=y*area+z*64+x
    if (!grid[p-area] || !clear(p)) continue
    for (const [along,out] of [[1,64],[64,1]]) {
      if (!wall(p-along) || !wall(p-2*along)) continue
      let span=1
      while (span<=3 && clear(p+span*along)) span++
      if (span>3 || !wall(p+span*along) || !wall(p+(span+1)*along)) continue
      const center=p+Math.floor(span/2)*along
      if (!grid[center-area] || !(grid[center+2*area] || grid[center+3*area] || grid[center+4*area])) continue
      // The inner landing has a floor and the other side has an open
      // approach. The same test works for all four facade directions.
      for (const d of [out,-out]) {
        if (!clear(center+d) || !clear(center-d) || !grid[center-d-area] ||
            !clear(center-2*d) || !grid[center-2*d-area]) continue
        if (!grid[center-2*d+3*area] && !grid[center-2*d+4*area] &&
            !grid[center-2*d+5*area] && !grid[center-2*d+6*area]) continue
        found.push({cell:center,accessible:!!(reached[center] && reached[center-d])})
        break
      }
    }
  }
  return found
}

function symmetry (grid) {
  // Inspect the highest roofing or ridge tile in each column and reflect
  // its height map around the midpoint of the roof extent on either axis.
  const roof=new Uint8Array(area)
  let l=64,r=0,b=64,f=0
  for (let i=0;i<grid.length;i++) {
    if (grid[i]!==5 && grid[i]!==10) continue
    const x=i%64,z=(i>>6)%64
    roof[i%area]=1+(i>>12)
    l=Math.min(l,x); r=Math.max(r,x)
    b=Math.min(b,z); f=Math.max(f,z)
  }
  let n=0, xx=0,zz=0
  for (let z=b;z<=f;z++) for (let x=l;x<=r;x++) {
    const h=roof[z*64+x]
    if (!h) continue
    n++
    if (h===roof[z*64+l+r-x]) xx++
    if (h===roof[(f+b-z)*64+x]) zz++
  }
  return {columns:n,mirrorX:n ? xx/n : 0,mirrorZ:n ? zz/n : 0,symmetry:n ? Math.max(xx,zz)/n : 0}
}

export function measureLot (raw,mode,entry,reference) {
  const grid=new Uint8Array(raw)
  const keep=supported(grid)
  let total=0,floating=0,removed=0
  for (let i=0;i<grid.length;i++) {
    if (!grid[i]) continue
    total++
    if (keep[i]) continue
    floating++
    if ((mode==='wing' && i%64<34) || (mode==='roof' && i<12*area)) continue
    grid[i]=0
    removed++
  }
  const reached=groundAccess(grid)
  const detected=portals(grid,reached)
  const known=mode!=='whole'
  let doors=detected
  if (known) {
    // Every original Design a house test case has one documented portal.
    const threshold=keyOf(entry.x,1,entry.z)
    const accessible=!!(reached[threshold] && reached[threshold-64] &&
      !grid[threshold+64] && !grid[threshold+64+area])
    // A missing facade can also leave the threshold clear. Require an
    // actual doorway, with upright jambs and a lintel over the opening.
    const jamb=d=>[1,2].some(n=>grid[threshold+d*n] && grid[threshold+d*n+area])
    const lintel=[2,3,4].some(n=>grid[threshold+n*area])
    const present=!grid[threshold] && !grid[threshold+area] && !!grid[threshold-area] &&
      jamb(-1) && jamb(1) && lintel
    doors=present ? [{cell:threshold,accessible}] : []
  }
  const accessible=doors.filter(p=>p.accessible).length
  let intersection=0,union=0,correct=0,target=0
  if (known && reference) for (let i=0;i<grid.length;i++) {
    if (mode==='roof' && i<12*area || mode==='wing' && i%64<34) {
      if (grid[i]!==reference[i]) throw Error('Redraw replaced protected blocks')
      continue
    }
    if (grid[i] || reference[i]) union++
    if (grid[i] && reference[i]) intersection++
    if (!reference[i]) continue
    target++
    if (grid[i]===reference[i]) correct++
  }
  const stats={raw:total,blocks:total-removed,floating,removed,
    ...symmetry(grid),doorType:known ? 'planned' : 'inferred',
    doors:doors.length,accessible,allReachable:doors.length>0 && accessible===doors.length,
    detected:detected.length,detectedReachable:detected.filter(p=>p.accessible).length}
  if (known) {
    // A usable entry says nothing about holes through the other walls.
    // Close the intended portal and test the connected room behind it.
    const room=checkShell(lotRows(grid),entry)
    stats.enclosed=room.closed
    stats.interior=room.volume
  }
  if (union) {
    stats.occupancy=intersection/union
    stats.material=correct/target
  }
  return {grid,stats}
}
