export { simplex2 } from './simplex.js'

export function seededRandom (seed) {
  let key = 2166136261
  for (const c of seed) key = Math.imul(key ^ c.codePointAt(0), 16777619)
  return function random (x, z, salt) {
    let h = key ^ Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ salt
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
}

export const clamp = t => Math.max(0,Math.min(1,t))
export const smooth = t => clamp(t)**2*(3-2*clamp(t))

// Keeps the latest answers of a slow question about a place in the world.
const slots = 2048
export function remembered (find) {
  const keys = new Float64Array(slots*2).fill(NaN), kept = new Array(slots)
  return (x,z) => {
    const slot = (Math.imul(x,73)^Math.imul(z,1217))&(slots-1)
    if (keys[slot*2]!==x || keys[slot*2+1]!==z) {
      keys[slot*2] = x
      keys[slot*2+1] = z
      kept[slot] = find(x,z)
    }
    return kept[slot]
  }
}

// Every place up to `r` away from (x,z) along either axis, row by row.
export function grid (r,x = 0,z = 0) {
  const list = []
  for (let a=x-r;a<=x+r;a++) for (let b=z-r;b<=z+r;b++) list.push([a,b])
  return list
}

// The same places, nearest ring first.
export const rings = (r,x,z) => grid(r,x,z).sort((p,q) => ring(p,x,z)-ring(q,x,z))
const ring = ([a,b],x,z) => Math.max(Math.abs(a-x),Math.abs(b-z))

// The block column `r` away from p, in the direction `a`.
export const beside = (p,a,r) => [Math.floor(p[0]+Math.sin(a)*r),Math.floor(p[2]+Math.cos(a)*r)]

export const compass = [[1,0],[0,1],[-1,0],[0,-1]]
