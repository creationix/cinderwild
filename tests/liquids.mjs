import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { blocks } from '../libs/blocks.js'
import { materials } from '../libs/materials.js'

const stone = new Set()
const wood = new Set()
let boundary = 16
const world = {
  loaded: x => x < boundary,
  solid: (x, y, z) => y <= 0 || stone.has([x, y, z].join()) || wood.has([x, y, z].join()),
  flammable: (x, y, z) => wood.has([x, y, z].join()),
  clearFuel: (x, y, z) => wood.delete([x, y, z].join()),
  place (x, y, z, kind) {
    assert.ok([blocks.basalt.index,blocks.magma.index].includes(kind))
    stone.add([x, y, z].join())
  },
  edits: [],
  rebuild () { stone.clear(); wood.clear() }
}
const game = makeBlast(world)
game.gear.toggleMode(0) // Creative supplies
const flow = game.liquids
let now = 0
function run (ticks) {
  for (let i = 0; i < ticks; i++) game.update(now += 100, null)
}
const eye = [15.5, 5, 0.5]
const input = { origin: eye, direction: [0, -1, 0] }
game.update(now, { ...input, build: true, material: materials.findIndex(m => m.liquid === 'water') }, [15.5, 4, 0.5], eye)
const units = () => [...flow.cells.values()].reduce((n,c)=>n+(c.type==='water' ? c.level : 0),0)
flow.raining = true
run(20)
assert.ok(flow.get(14, 1, 0))
assert.ok(!flow.get(16, 1, 0))
boundary = Infinity
game.columnReady(1, 0, now)
for (let i=0;i<8;i++) flow.pour(15, 1, 0, 'water')
run(40)
assert.ok([...flow.cells.values()].some(c=>c.x>15)) // Round, but never the same twice.
assert.equal(units(),72)
game.gear.toggleMode(now)
game.update(now, { ...input, mine: true })
assert.equal(units(),72)
assert.deepEqual(game.target,[15,0,0])
game.gear.collect('Bucket',now)
game.update(now, { ...input, bucket:true, build:true })
assert.equal(game.gear.count('Bucket'),0)
assert.equal(game.gear.count('Water'),1)
game.gear.toggleMode(now)
run(30)
assert.equal(units(),64)
flow.raining = false
run(3500)
assert.equal(flow.cells.size, 0)
flow.raining = true
assert.deepEqual(world.edits, [])

flow.pour(1, 6, 1, 'water')
run(20)
assert.ok(flow.get(1, 1, 1))
assert.ok([...flow.cells.values()].every(c=>c.y===1))
flow.reset()

for (let z=-4;z<=4;z++) for (const x of [10,16]) for (const y of [1,2]) stone.add([x, y, z].join())
for (let x=10;x<=16;x++) for (const z of [-4,4]) for (const y of [1,2]) stone.add([x, y, z].join())
for (let i=0;i<30;i++) flow.pour(15, 1, 0, 'water')
run(20)
assert.ok(!flow.get(17, 1, 0))
assert.equal(units(),240)
stone.delete('16,1,0')
game.columnReady(1, 0, now)
run(20)
assert.ok(flow.get(17, 1, 0))
game.rebuild()
wood.add('16,1,0')
flow.pour(15, 1, 0, 'lava')
run(5)
assert.ok(game.flames.has('16,1,0'))
flow.pour(16, 2, 0, 'water')
run(3)
assert.equal(game.flames.size, 0)
assert.ok(wood.has('16,1,0'))
game.rebuild()
flow.pour(15, 1, 0, 'lava')
run(25)
// A bucketful stands in a mound a block wide. See tests/lava.mjs.
assert.ok(flow.cells.size>=4 && flow.cells.size<=9)
assert.equal([...flow.cells.values()].reduce((n,c)=>n+c.level,0),8)
for (let i=0;i<3;i++) flow.pour(15, 1, 0, 'lava')
flow.pour(18, 1, 0, 'water')
run(20)
assert.ok(stone.size>0,'hardens where it meets water')
game.rebuild()
assert.equal(flow.cells.size, 0)
console.log('Liquid range, source collection, draining, waterfalls, dams, fire, cooling and streaming passed')
flow.pour(16, 1, 3, 'water')
for (const [a,c] of [[-1,0],[1,0],[0,-1],[0,1]]) stone.add([16+a, 1, 3+c].join())
run(15)
boundary = 16
flow.columnGone(1, 0)
assert.ok(!flow.get(16, 1, 3))
boundary = Infinity
game.columnReady(1, 0, now)
run(15)
assert.ok(flow.source(16, 1, 3))
stone.delete('17,1,3')
game.columnReady(1, 0, now)
run(15)
assert.ok(flow.get(17, 1, 3))
game.rebuild()
game.apply('plant',[8,9,15])
flow.pour(9, 9, 15, 'lava')
run(4)
assert.ok(Number.isFinite(game.charges[0].due))
console.log('Returning to a source and lava ignition of TNT passed')

// A TNT sphere removes flowing and source cells across the column seam.
// A source one step outside survives and can flow back into the crater.
game.rebuild()
flow.pour(13,1,0,'water')
flow.pour(20,1,0,'lava')
run(4)
assert.ok(flow.get(14,1,0) && !flow.source(14,1,0))
game.charges.push({p:[16,1,0],due:now})
game.update(now,null)
for (const x of [13,14,20]) assert.ok(!flow.get(x,1,0))
flow.pour(11,1,0,'water')
game.apply('impact',[16,1,0],4)
assert.ok(!flow.get(12,1,0))
run(15)
// The water the TNT threw up came down again beside it.
assert.equal(units(),16)
assert.equal(game.splash.blobs.length,0)
console.log('TNT, landing blasts and refilling the rim passed')
