import { box, grow, sides, tiles, within } from '../libs/roof.js'
export { box, grow, sides, tiles, within }
export const rim = (inside,x,z) => sides.some(([dx,dz]) => !inside(x+dx,z+dz))
export const disc = (x,z,r) => x*x+z*z<=r*r+r/2

export function construction () {
  let rows = []
  const put = (x,y,z,kind,turn) => rows.push(turn===undefined ? [x,y,z,kind] : [x,y,z,kind,turn])
  function slab (bounds,y,kind) {
    for (const [x,z] of tiles(bounds)) put(x,y,z,kind)
  }
  function post (x,z,from,to,kind) {
    for (let y=from;y<=to;y++) put(x,y,z,kind)
  }
  function roof (bounds,level,kind) {
    for (const [x,z] of tiles(bounds)) {
      const y = level(x,z)
      if (!y) continue
      const low = Math.min(y,...sides.map(([dx,dz])=>level(x+dx,z+dz) || y))
      post(x,z,low,y,kind)
    }
  }
  function stage (name) {
    const done = rows
    rows = []
    return [name,done]
  }
  return { put,slab,post,roof,stage }
}

// The inset measures how far a roof position lies from the two eaves.
export function gable (bounds,base,pitch,alongX = false) {
  return (x,z) => {
    if (!within(bounds,x,z)) return 0
    const inset = alongX ? Math.min(z-bounds.back,bounds.front-z) : Math.min(x-bounds.left,bounds.right-x)
    return base+Math.floor(inset*pitch)
  }
}
