import assert from 'node:assert/strict'
import { blocks } from '../libs/blocks.js'
import { createWorld } from '../libs/world.js'
import { index, slotY, bit, word, floorY, ceiling, surface } from '../libs/height.js'
import terrain from '../libs/chunk-data.js'
import { lands, first } from '../libs/lands.js'

// Somewhere in the giants' land a trunk stands 26 blocks tall, the same each time.
const generate = terrain('craft',first+lands.findIndex(l => l.id==='giants'))
let tallest = 0
for (let i=-4;i<=4;i++) for (let j=-4;j<=4;j++) {
  const chunk = generate(i,j,[],[],[],[])
  for (let slot=0;slot<256;slot++) for (let y=0,run=0;y<ceiling;y++) {
    run = chunk[index(slot&15,y,slot>>4)]>>5===blocks.oakLog.index+1 ? run+1 : 0
    tallest = Math.max(tallest,run)
  }
}
assert.ok(tallest>=26,'the tallest trunk is '+tallest)

const edits = new Map()
const mesh = fill => {
  const input = new Uint16Array(18**3)
  fill(input)
  return input
}
const next = createWorld('craft',mesh,edits)
const load = changes => next([5,9,5],changes,0)
const before = load([])
assert.equal(before.meshes.length,(ceiling-floorY)/16)
assert.equal(before.meshes.at(-1),null)
const top = ceiling-1
const c = load([[4,-27,5,0],[4,-27,5,0,blocks.marble.index],[5,top,5,0,blocks.oakLog.index],[5,-12,5,2,'impact'],[11,-12,5,2],[5,floorY,12,3]])
const kind = (x,y)=>c.kinds[index(x,y,5)]-1
assert.equal(kind(5,-12),-1)
assert.equal(kind(5,-15),blocks.cobblestone.index)
assert.equal(kind(11,-15),before.kinds[index(11,-15,5)]-1)
assert.equal(kind(4,-27),blocks.marble.index)
assert.equal(c.kinds[index(5,floorY,12)]-1,blocks.stone.index)
assert.equal(kind(5,top),blocks.oakLog.index)
assert.equal(surface(c.occupancy,index(5,0,5)),ceiling)
for(let y=floorY;y<ceiling;y++) {
  const slot = index(5,y,5)
  assert.equal(slotY(slot),y)
  assert.equal(!!(c.occupancy[word(slot)] & bit(slot)),kind(5,y)!==-1)
  assert.equal(!!(c.fuel[word(slot)] & bit(slot)),y===top || !!(before.fuel[word(slot)] & bit(slot)))
}
const reload = createWorld('craft',mesh,edits)([5,9,5],[],0)
assert.deepEqual(reload.kinds,c.kinds)
console.log('Giant trunks, vertical masks, crater rims and floor passed')
