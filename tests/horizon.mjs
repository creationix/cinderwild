import assert from 'node:assert/strict'
import { createWorld } from '../libs/world.js'
import terrain, { index } from '../libs/chunk-data.js'
import { farTile, tileSize, inset } from '../libs/far-mesh.js'
import { stepFor } from '../libs/far.js'
import { waterLayer } from '../libs/tiles.js'
import { blocks } from '../libs/blocks.js'

// Plants come from the seed, and leave with the block they grow on.
const mesh = fill => { fill(new Uint16Array(18*18*18)); return new Float32Array(4) }
const load = edits => {
  const next = createWorld('valley',mesh,new Map(),true)
  let c = next([300,20,306],null,5)
  while (c.x!==18 || c.z!==19) c = next([300,20,306],null,5)
  if (!edits) return c
  c = next([300,20,306],edits(c),5)
  while (c.x!==18 || c.z!==19) c = next([300,20,306],null,5)
  return c
}
const first = load()
assert.ok(first.growth.length>60)
assert.deepEqual(load().growth,first.growth)
const spot = first.growth.findIndex((k,i) => i%2 && k===5)-1, slot = first.growth[spot]
const at = [18*16+(slot&15),slot>>8,19*16+(slot>>4&15)]
const cut = load(() => [[...at,0]])
assert.ok(!cut.growth.some((s,i) => i%2===0 && s===slot))
assert.equal(cut.edited,true)
const covered = load(() => [[at[0],at[1]+1,at[2],0,blocks.stone.index]])
assert.ok(!covered.growth.some((s,i) => i%2===0 && s===slot))

// Distant ground stands at the height the real blocks will have.
const generate = terrain('valley',true)
for (const step of [4,8,16]) {
  const { vertices,ranges } = farTile(generate,4,4,step)
  assert.equal(ranges.length,32)
  assert.equal(ranges.at(-2)+ranges.at(-1),vertices.length/4)
  // Each corner takes the height between the four samples around it. Skirts
  // hang below, marked by a darker foot.
  let tops = 0
  for (let i=0;i<vertices.length;i+=4) {
    const meta = vertices[i+3], layer = meta&63|meta>>15&64
    if ((meta>>16&7)!==2 || (meta>>19&3)!==3) continue
    if (![blocks.grass[2],blocks.stone[0],blocks.snow[0]].includes(layer)) continue
    const x = vertices[i]-inset, z = vertices[i+2]
    if (x%step || z%step || x<0 || x>tileSize) continue
    const near = [[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b]) => [4*tileSize+x+a*step/2,4*tileSize+z+b*step/2])
    const samples = near.map(([a,b]) => generate.distant(a>>4<<4,b>>4<<4).ground(a,b))
    if (samples.some(c => c.wet)) continue
    assert.equal(vertices[i+1],samples.reduce((sum,c) => sum+c.h+1,0)/4)
    tops++
  }
  assert.ok(tops>8)
  assert.ok([...vertices].every(Number.isFinite))
  assert.ok(vertices.every((v,i) => i%4 || (v>=0 && v<128)))
}

// A tower built before its column unloaded still stands in the distance.
const tops = new Int8Array(256).fill(9), kinds = new Uint8Array(256).fill(blocks.grass.index)
tops[5+5*16] = 40
kinds[5+5*16] = blocks.oakPlanks.index
const changed = farTile(generate,4,4,4,new Map([['16,16',{ tops,kinds }]]))
let highest = 0
for (let i=0;i<changed.ranges[1];i++) highest = Math.max(highest,changed.vertices[(changed.ranges[0]+i)*4+1])
assert.equal(highest,41)

// Detail doesn't flicker at the border between two distances.
assert.equal(stepFor(250),4)
assert.equal(stepFor(270),8)
assert.equal(stepFor(270,4),4)
assert.equal(stepFor(330,4),8)
assert.equal(stepFor(250,8),4)
console.log('Plants and the distant horizon passed')
