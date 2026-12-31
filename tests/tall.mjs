import assert from 'node:assert/strict'
import * as height from '../libs/height.js'
import { createWorld } from '../libs/world.js'
import { blocks } from '../libs/blocks.js'
import { makeLiquids } from '../libs/liquids.js'

// Worlds hold 256 blocks. Every place in a column has one address, and saved
// builds rely on the ones between -32 and 63 being where they always were.
{
  const { floorY,ceiling,index,slotY } = height
  assert.equal(ceiling-floorY,256)
  const seen = new Set()
  for (let y=floorY;y<ceiling;y++) {
    const slot = index(3,y,5)
    assert.equal(slotY(slot),y)
    if (y>=0 && y<64) assert.equal(slot,83+y*256)
    if (y>=0 && y<ceiling-1) assert.equal(slotY(height.above(slot)),y+1)
    seen.add(slot)
    const mask = new Uint32Array(height.maskSize)
    mask[height.word(slot)] |= height.bit(slot)
    if (y>=0) assert.equal(height.surface(mask,slot&255),y+1)
  }
  assert.equal(seen.size,256)
  assert.deepEqual([-1,-16,-17,-32].map(y => index(0,y,0)>>8),[79,64,95,80])
  assert.equal(height.above(index(3,ceiling-1,5))>=height.layers*256,true)
}

// Building at the very bottom and the very top is drawn and saved.
const saved = new Map(), mesh = fill => { const input = new Uint16Array(18**3); fill(input); return input }
const make = () => createWorld('craft',mesh,saved)
const edits = [[4,-90,5,0],[4,-90,5,0,blocks.marble.index],[5,height.ceiling-1,5,0,blocks.oakLog.index]]
const c = make()([5,9,5],edits,0)
assert.equal(c.meshes.length,16)
for (const again of [c,make()([5,9,5],[],0)]) {
  assert.equal(again.kinds[height.index(4,-90,5)]-1,blocks.marble.index)
  assert.equal(again.kinds[height.index(5,height.ceiling-1,5)]-1,blocks.oakLog.index)
  assert.equal(again.kinds[height.index(5,height.floorY,5)]-1,blocks.stone.index)
}

// Water at one height isn't mistaken for water at another, however far apart.
const world = { edits:[],loaded:()=>true,solid:()=>false }, liquids = makeLiquids(world)
liquids.cells.clear()
for (const y of [-95,33,159]) liquids.trickle(1,y,1,3)
for (let y=-95;y<160;y++) assert.equal(!!liquids.get(1,y,1),[-95,33,159].includes(y),'water at '+y)
console.log('Worlds hold 256 blocks and older saves keep their addresses')
