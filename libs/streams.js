import { simplex2 } from './noise.js'

// Where rain would really run. Water leaves each spot by the lowest way out,
// so it gathers in the valleys, small streams join larger ones and each goes
// on until it reaches a pond, a hollow or the edge of the area.
export const ways = [[1,0],[-1,0],[0,1],[0,-1]]
export const reach = 44
const size = reach*2+1, fine = 8, sip = 20
export const leastFlow = 80, leastLength = 12

// `ground(x,z)` is the first open Y, or undefined where no water may go.
// `water(x,y,z)` is true for ponds and for streams already there. `open`
// holds the last cells of streams that ran off the edge and may go on now.
export function findStreams ({ground,water},cx,cz,open=[]) {
  const total = size*size, left = cx-reach, back = cz-reach
  const h = new Int16Array(total).fill(-1), own = new Int16Array(total), end = new Uint8Array(total)
  const X = c => left+Math.floor(c/size), Z = c => back+c%size
  const at = (x,z) => x<left || z<back || x>=left+size || z>=back+size ? -1 : (x-left)*size+z-back
  for (let c=0;c<total;c++) {
    const x = X(c), z = Z(c)
    let y = ground(x,z)
    if (y===undefined) continue
    if (water(x,y,z)) {
      while (water(x,y+1,z)) y++
      end[c] = 1
    }
    h[c] = y
    // Uneven within a level, so a stream wanders over flat ground.
    const n = .5+.36*simplex2(x/13+40,z/13)+.14*simplex2(x/5,z/5+70)
    own[c] = y*fine+Math.max(0,Math.min(fine-1,Math.floor(n*fine)))
  }
  for (const [x,,z] of open) { const c = at(x,z); if (c>=0) end[c] = 0 }

  let full, down, order
  // Spread uphill from every way out, always from the lowest place reached.
  function flood () {
    full = new Int16Array(total).fill(-1)
    down = new Int32Array(total).fill(-1)
    order = []
    const levels = Array.from({length:66*fine},()=>[])
    const start = c => { full[c] = own[c]; levels[own[c]].push(c) }
    for (let c=0;c<total;c++) {
      const i = Math.floor(c/size), j = c%size
      if (h[c]>=0 && (end[c] || !i || !j || i===size-1 || j===size-1)) start(c)
    }
    for (let l=0;l<levels.length;l++) for (let k=0;k<levels[l].length;k++) {
      const c = levels[l][k]
      order.push(c)
      for (const [a,b] of ways) {
        const n = at(X(c)+a,Z(c)+b)
        if (n<0 || h[n]<0 || full[n]>=0) continue
        full[n] = Math.max(l,own[n])
        down[n] = c
        levels[full[n]].push(n)
      }
    }
  }
  const depth = c => Math.floor(full[c]/fine)-h[c]
  flood()
  // A small dip fills and spills over. A larger hollow keeps its water.
  const seen = new Uint8Array(total), dips = new Map()
  let hollow = false
  for (const first of order) {
    if (seen[first] || !depth(first)) continue
    const dip = [first]
    seen[first] = 1
    let low = first, deep = 0
    for (const c of dip) {
      deep = Math.max(deep,depth(c))
      if (own[c]<own[low]) low = c
      for (const [a,b] of ways) {
        const n = at(X(c)+a,Z(c)+b)
        if (n>=0 && h[n]>=0 && full[n]>=0 && !seen[n] && depth(n)) { seen[n] = 1; dip.push(n) }
      }
    }
    if (dip.length>sip || deep>1) { end[low] = 2; hollow = true }
    else for (const c of dip) dips.set(c,dip)
  }
  if (hollow) flood()

  const flow = new Int32Array(total).fill(1)
  for (let k=order.length;k--;) { const c = order[k]; if (down[c]>=0) flow[down[c]] += flow[c] }
  const middle = new Set(), stems = []
  const level = c => Math.floor(full[c]/fine)
  // From the mouth up, keep to the larger branch and leave the rest for later.
  const mouths = order.filter(c=>!end[c] && flow[c]>=leastFlow && (down[c]<0 || end[down[c]]))
  for (const mouth of mouths) {
    const stem = []
    for (let c=mouth;c!==undefined;) {
      stem.push(c)
      let next
      for (const [a,b] of ways) {
        const n = at(X(c)+a,Z(c)+b)
        if (n<0 || down[n]!==c || flow[n]<leastFlow) continue
        if (next===undefined || flow[n]>flow[next]) { if (next!==undefined) mouths.push(next); next = n }
        else mouths.push(n)
      }
      c = next
    }
    stem.reverse()
    if (stem.length>=leastLength && level(stem[0])>level(mouth)) stems.push(stem)
  }
  // A stream that ran off the old edge carries on from where it stopped.
  const more = []
  for (const [x,y,z] of open) {
    const from = at(x,z)
    if (from<0 || full[from]<0) continue
    const stem = []
    for (let c=down[from];c>=0;c=down[c]) { stem.push(c); if (end[c]) break }
    if (stem.length>2 && level(stem[0])<=y) more.push({stem,after:[x,y,z]})
  }
  const all = [...more,...stems.sort((a,b)=>flow[b.at(-1)]-flow[a.at(-1)]).map(stem=>({stem}))]
  for (const {stem} of all) for (const c of stem) middle.add(c)

  return all.map(({stem,after})=>{
    const cells = []
    let high = after?.[1] ?? level(stem[0])
    for (const c of stem) {
      const x = X(c), z = Z(c), y = level(c), next = down[c], heavy = flow[c]/leastFlow
      const way = next<0 ? cells.at(-1)?.way ?? 0 : ways.findIndex(([a,b])=>a===X(next)-x && b===Z(next)-z)
      const wide = after ? 2 : .5+Math.min(2.3,Math.log2(Math.max(1,heavy))*.6)
      // Over an edge it falls to the ground below.
      for (let b=Math.max(high,y);b>=h[c];b--) cells.push({x,y:b,z,level:wide,way})
      high = y
      for (const d of dips.get(c) || []) if (!middle.has(d)) for (let b=level(d);b>=h[d];b--) cells.push({x:X(d),y:b,z:Z(d),level:wide,way})
      // Shallow edges widen a stream that has gathered enough.
      for (const [i,s] of [[3,1],[7,-1]]) {
        if (heavy<i && !after) continue
        const n = at(x+ways[way][1]*s,z+ways[way][0]*s)
        if (n>=0 && h[n]===y && !end[n] && !middle.has(n)) cells.push({x:X(n),y,z:Z(n),level:0,way})
      }
    }
    const mouth = stem.at(-1), last = down[mouth]>=0 ? down[mouth] : mouth
    // In a hollow the water spreads into a pool.
    if (end[last]===2) {
      const pool = [last], got = new Set(pool)
      for (const c of pool) {
        cells.push({x:X(c),y:h[c],z:Z(c),level:1.6})
        for (const [a,b] of ways) {
          const n = at(X(c)+a,Z(c)+b)
          if (n<0 || got.has(n) || h[n]!==h[last] || Math.hypot(X(n)-X(last),Z(n)-Z(last))>3.3) continue
          got.add(n)
          pool.push(n)
        }
      }
    }
    return {cells,open:!end[last] && down[mouth]<0 ? [X(mouth),level(mouth),Z(mouth)] : undefined,after}
  })
}
