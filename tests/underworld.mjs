import assert from 'node:assert/strict'
import terrain from '../libs/chunk-data.js'
import { lands } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { index, slotY, floorY, word, bit } from '../libs/height.js'
import { makeLiquids, liquidLimit } from '../libs/liquids.js'
import { createWorld } from '../libs/world.js'
import { street } from '../libs/underworld.js'
import { makeTopple } from '../libs/topple.js'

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
  const roof = (x,z) => { let y = street+1; while (!solid(x,y,z)) y++; return y-street-1 }
  let tallest = 0, lake = 0, floor = 0
  for (let u=-60;u<=60;u+=3) for (let v=-60;v<=60;v+=3) {
    const x = city.x+u, z = city.z+v
    if (!solid(x,street+1,z)) tallest = Math.max(tallest,roof(x,z))
    if (sea(x,street,z)) lake++
    if (solid(x,street,z)) floor++
    assert.ok(solid(x,floorY,z),'the floor of the world holds')
  }
  assert.ok(tallest>=30 && tallest<=50,'a mega cavern: '+tallest)
  assert.ok(lake>250 && floor>500,'a lake and streets: '+[lake,floor])
  assert.ok(gen.homes(city.x,city.z).length>=6,'homes for its people')

  // Nothing in it hangs in the air, and the boats float on the lake.
  const kindAt = (x,y,z) => (column(x,z).kinds[index(x,y,z)]>>5)-1
  const water = (x,y,z) => sea(x,y,z) ? { type:'water',level:8 } : undefined
  const hanging = lake => {
    const { adrift } = makeTopple({ liquids:{ get:lake } },{ edits:[],loaded:()=>true,solid,kindAt,roof:()=>street+90 })
    const found = []
    for (let u=-66;u<=66;u++) for (let v=-66;v<=66;v++) for (let y=street-6;y<street+48;y++) {
      const x = city.x+u, z = city.z+v
      if (solid(x,y,z) && !solid(x,y-1,z) && adrift(x,y,z)) found.push([u,y-street,v,kindAt(x,y,z)].join())
    }
    return found
  }
  assert.deepEqual(hanging(water),[])
  assert.ok(hanging(()=>{}).length>40,'only the lake holds the boat at the middle pier')

  // Somebody on foot can climb from the square to daylight, a block at a time.
  const stand = (x,y,z) => solid(x,y-1,z) && !solid(x,y,z) && !solid(x,y+1,z)
  const from = [city.x+7,street+1,city.z-1], seen = new Set([from.join()]), queue = [from]
  assert.ok(stand(...from))
  let out
  while (queue.length && !out) {
    const [x,y,z] = queue.shift()
    if (y>city.stair.y && Math.hypot(x-city.stair.x,z-city.stair.z)>7) out = [x,y,z]
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const c of [0,1,-1,-2]) {
      const p = [x+a,y+c,z+b]
      if (Math.hypot(p[0]-city.x,p[2]-city.z)>85 || seen.has(p.join()) || !stand(...p)) continue
      if (c>0 && solid(x,y+2,z) || c<0 && solid(p[0],y+1,p[2])) continue
      seen.add(p.join())
      queue.push(p)
      break
    }
  }
  assert.ok(out,'the stair leads out')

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
