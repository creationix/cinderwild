import assert from 'node:assert/strict'
import terrain from '../libs/chunk-data.js'
import { blocks } from '../libs/blocks.js'
import { materials } from '../libs/materials.js'
import { miningPlan } from '../libs/mining.js'
import { floorY, index, slotY } from '../libs/height.js'

const generate = terrain('craft')
const rocks = new Set()
let deepest = 0
for (let cx=-3;cx<=3;cx++) for (let cz=-3;cz<=3;cz++) {
  const data = generate(cx,cz,[],[],[])
  for (let i=0;i<256;i++) assert.equal(data[index(i,floorY,i>>4)]>>5,blocks.stone.index+1)
  for (let slot=64*256;slot<data.length;slot++) {
    if (data[slot]) rocks.add((data[slot]>>5)-1)
    else deepest = Math.min(deepest,slotY(slot))
  }
}
assert.ok(deepest<=-24,deepest)
for (const name of ['sandstone','limestone','shale','marble','granite','gabbro']) {
  const kind = blocks[name].index
  assert.ok(rocks.has(kind),name)
  assert.ok(materials.some(m=>m.kind===kind))
  assert.equal(miningPlan(kind,{survival:true}).harvest,false)
  assert.equal(miningPlan(kind,{survival:true,held:'pick'}).harvest,true)
}
console.log('Underground biomes, deep passages, protected floor and rock harvesting passed')

// The mesher keeps its own table of every block's faces, in the same order,
// and its own count of them. Send each block through it.
const { readFileSync } = await import('node:fs')
const file = name => readFileSync(new URL('../libs/'+name,import.meta.url))
const table = file('mesh.ents').toString().split('data textures = [')[1].split('\n]')[0].replace(':u8','')
assert.deepEqual([...table.matchAll(/\[([\d, ]+)\]/g)].map(m=>m[1].split(',').map(Number)),Object.values(blocks).map(b=>[...b]))
const mesher = (await WebAssembly.instantiate(file('mesh.wasm'))).instance.exports
const input = new Uint16Array(mesher.memory.buffer,mesher.chunk_ptr(),18**3)
for (const b of Object.values(blocks)) {
  input.fill(0)
  input[5*(1+18+324)] = (b.index+1)<<5|24
  assert.ok(mesher.generate_mesh()>=36*4)
}
