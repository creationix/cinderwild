import { lands } from './lands.js'

// How far down and up this world goes. Worlds from the tall layouts on are
// 256 blocks from bottom to top, 96 of them underground. Everyone who imports these sees the change,
// so nobody may keep a copy from before a world is made.
export let floorY = -32, ceiling = 64, layers = 96, maskSize = 768
export const isTall = open => open>=5+2*lands.length
export function setHeight (open) {
  [floorY,ceiling] = isTall(open) ? [-96,160] : [-32,64]
  layers = ceiling - floorY
  maskSize = Math.ceil(layers/32)*256
}
// The bottom of the caves every world has. Older worlds end there.
export const shelf = -32
export const editable = y => y > floorY && y < ceiling
// Append underground slices in descending order, keeping rows within
// each slice bottom-up so existing saved block addresses stay stable.
// The heights a tall world adds come after all of those.
const row = y => y>=64 ? y+96 : y>=0 ? y : 64 + ((-1-y)&~15) + (y&15)
export const index = (x,y,z) => (x&15) + (z&15)*16 + row(y)*256
export function slotY (slot) {
  const r = slot>>8
  return r<64 ? r : r>=160 ? r-96 : (r&15)-16-((r-64)&~15)
}
// Where in the world a slot of the column (cx,cz) is.
export const placeOf = (slot,cx,cz) => [cx*16+(slot&15),slotY(slot),cz*16+((slot>>4)&15)]
// The slot over one at or above sea level. It may lie past the end.
export const above = slot => slot>>8===63 ? slot+97*256 : slot+256
export const word = slot => (slot&255) + (slot>>13)*256
export const bit = slot => 1 << ((slot>>8)&31)
export function surface (mask,i) {
  for (let w=7;w>4;w--) if (mask[i+w*256]) return w*32-64-Math.clz32(mask[i+w*256])
  return mask[i+256] ? 64-Math.clz32(mask[i+256]) : 32-Math.clz32(mask[i])
}

// The six ways out of a block, in the mesher's order.
export const sides = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
