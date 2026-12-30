import assert from 'node:assert/strict'
import terrain from '../libs/chunk-data.js'
import { lands } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { index, slotY, floorY, word, bit } from '../libs/height.js'
import { makeLiquids, liquidLimit } from '../libs/liquids.js'
import { createWorld } from '../libs/world.js'

// Seas, high country, rivers of lava and the cities below, in worlds 256 tall.
const tall = 5+2*lands.length
for (const seed of ['craft','valley']) {
  const gen = terrain(seed,tall), columns = new Map()
  function column (x,z) {
    const id = (x>>4)+','+(z>>4)
    if (!columns.has(id)) {
      const pond = [], lava = [], still = []
      const kinds = gen(x>>4,z>>4,pond,[],lava,[],still)
      columns.set(id,{ kinds,lava,still:new Set(still),pond:new Set(pond) })
    }
    return columns.get(id)
  }
  const solid = (x,y,z) => !!column(x,z).kinds[index(x,y,z)]
  const sea = (x,y,z) => !solid(x,y,z) && column(x,z).still.has(index(x,y,z))

  // Home is on dry land. The sea is some way off, and deep.
  let low = Infinity, high = -Infinity, deepest
  for (let x=-1200;x<=1200;x+=24) for (let z=-1200;z<=1200;z+=24) {
    const h = gen.height(x,z)
    if (h<low) { low = h; deepest = [x,z] }
    high = Math.max(high,h)
    if (Math.hypot(x-12,z-15)<200) assert.ok(h>=3,'no sea by the start: '+[x,z,h])
  }
  assert.ok(low<-25 && low>=-45,'deep sea: '+low)
  assert.ok(high>80 && high<152,'high ground: '+high)
  const [X,Z] = deepest
  for (let y=low+1;y<6;y++) assert.ok(sea(X,y,Z),'full of water at '+y)
  assert.ok(!sea(X,7,Z))

  // The nearest city, a short walk away.
  let city
  for (let r=0;r<330 && !city;r+=15) for (let a=0;a<40 && !city;a++) city = gen.city(Math.round(12+r*Math.sin(a*.157)),Math.round(15+r*Math.cos(a*.157)))
  assert.ok(city && Math.hypot(city.x-12,city.z-15)<300,'a city near the start')
  assert.ok(gen.homes(city.x,city.z).length>=6,'homes for its people')
  // All four kinds lie about, and neighbors differ.
  const kinds = new Set()
  for (let x=-1600;x<=1600;x+=80) for (let z=-1600;z<=1600;z+=80) { const c = gen.city(x,z); if (c) kinds.add(c.kind) }
  assert.equal(kinds.size,4,[...kinds].join())

  // Lava runs deep down, and rests on something.
  let lava = 0, holes = 0
  for (let i=-12;i<12;i+=2) for (let j=-12;j<12;j+=2) {
    const c = column(i*16,j*16), slots = new Set(c.lava)
    for (const slot of c.lava) {
      const y = slotY(slot)
      if (y>-40) continue
      lava++
      if (!c.kinds[index(slot&15,y-1,slot>>4&15)] && !slots.has(index(slot&15,y-1,slot>>4&15))) holes++
    }
  }
  assert.ok(lava>400,'rivers of lava: '+lava)
  assert.equal(holes,0)

  // A hole dug beside the sea fills. The sea itself never moves or runs out.
  const dug = new Set()
  const world = { edits:[],loaded:()=>true,solid:(x,y,z)=>!dug.has([x,y,z].join()) && solid(x,y,z),
    still:(x,y,z)=>!dug.has([x,y,z].join()) && sea(x,y,z) }
  const flow = makeLiquids(world)
  assert.ok(flow.underwater([X+.5,0,Z+.5]))
  let now = 1000, bed = low+2
  while (!solid(X,bed,Z)) bed--
  for (let y=bed;y>bed-4;y--) { dug.add([X,y,Z].join()); flow.breach(X,y,Z,now) }
  for (let i=0;i<120;i++) flow.update(now += 100)
  for (let y=bed;y>bed-4;y--) assert.equal(flow.get(X,y,Z)?.type,'water','flooded at '+y)
  assert.ok(flow.cells.size<liquidLimit*.9)
  assert.ok(![...flow.cells.values()].some(c => c.still),'the sea is not kept block by block')

  // The sea sinks into a crater in its bed, and is still there after a reload.
  const saved = new Map(), eye = [X,20,Z], middle = [X,bed-1,Z,4]
  const wet = (c,y) => !c.kinds[index(X,y,Z)] && !!(c.still[word(index(X,y,Z))] & bit(index(X,y,Z)))
  const live = createWorld(seed,() => new Uint32Array(),saved,tall), before = live(eye,[],0)
  assert.ok(wet(before,bed+1) && !wet(before,bed))
  let after
  for (let i=0;i<20 && !after;i++) { const c = live(eye,i ? [] : [middle],0); if (c?.x===X>>4 && c.z===Z>>4) after = c }
  for (const c of [after,createWorld(seed,() => new Uint32Array(),saved,tall)(eye,[],0)]) {
    for (let y=bed;y>bed-4;y--) assert.ok(wet(c,y),'the crater holds sea at '+y)
    assert.ok(!wet(c,bed-9))
  }
}
console.log('Seas, high country, lava rivers and underground cities hold together')
