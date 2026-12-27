import assert from 'node:assert/strict'
import { makeLiquids, full, liquidLimit } from '../libs/liquids.js'
import { blocks } from '../libs/blocks.js'
import { index } from '../libs/height.js'

// Solid ground below `height`, with holes and walls set by hand.
function stage (height=()=>8) {
  const set = new Map(), key = (...p)=>p.join(), heard = new Map()
  const world = { edits:[],loaded:(x,z)=>Math.abs(x)<90 && Math.abs(z)<90,
    solid:(x,y,z)=>set.get(key(x,y,z)) ?? y<height(x,z),
    place:(x,y,z)=>set.set(key(x,y,z),true),kindAt:()=>-1,sourceChanged:(x,y,z,t)=>heard.set(key(x,y,z),t) }
  const flow = makeLiquids(world)
  flow.raining = true // Nothing dries unless a test asks.
  let now = 0
  const cells = () => [...flow.cells.values()]
  return { world,flow,heard,cells,
    units:() => cells().reduce((n,c)=>n+c.level,0),
    dig (x,y,z) { set.set(key(x,y,z),false); flow.columnReady(x>>4,z>>4) },
    wall (x,y,z) { set.set(key(x,y,z),true) },
    run (seconds,each) { for (let i=0;i<seconds*10;i++) { flow.update(now += 100,null); each?.() } } }
}
const still = t => { const v = t.flow.version; t.run(4); assert.equal(t.flow.version,v,'it comes to rest') }

// One bucket makes a puddle of one block of water, and it dries up.
let t = stage()
t.flow.pour(0,8,0,'water')
t.run(5)
assert.equal(t.units(),full)
assert.ok(t.cells().length>=4 && t.cells().length<=8 && t.cells().every(c=>c.level<=2),'puddle '+t.cells().length)
still(t)
t.flow.raining = false
t.run(120)
assert.equal(t.cells().length,0)
// In a hole it stays, and a bucket takes it back.
t = stage()
t.dig(0,7,0)
t.flow.pour(0,7,0,'water')
t.flow.raining = false
t.run(60)
assert.equal(t.flow.get(0,7,0).level,full)
assert.ok(t.flow.scoopable(0,7,0))
t.flow.scoop(0,7,0)
assert.equal(t.cells().length,0)

// A generated pond rests until its bank breaks, then fills the hole beside it
// until the two are level. No water is made or lost.
function pond (t,r=4,x0=0) {
  const slots = new Map()
  for (let x=-r;x<=r;x++) for (let z=-r;z<=r;z++) for (let y=4;y<8;y++) {
    t.world.solid(x+x0,y,z) && t.dig(x+x0,y,z)
    const id = ((x+x0)>>4)+','+(z>>4)
    if (!slots.has(id)) slots.set(id,[])
    slots.get(id).push(index(x+x0,y,z))
  }
  for (const [id,list] of slots) t.flow.columnReady(...id.split(',').map(Number),list)
}
t = stage()
pond(t)
const was = t.units(), v = t.flow.version
assert.equal(was,81*4*full)
t.run(5)
assert.equal(t.flow.version,v,'a pond at rest does nothing')
for (let x=6;x<=14;x++) for (let z=-4;z<=4;z++) for (let y=4;y<8;y++) t.dig(x,y,z)
for (let y=4;y<8;y++) t.dig(5,y,0)
let pushed = 0, ticks = 0
const actor = {}
t.run(60,()=>{ ticks++; t.flow.contact(actor,[3.5,4,.5],.28,1.8,0); if (actor.current[0]>1) pushed++; assert.equal(t.units(),was) })
still(t)
const surface = (x,z) => { let y = 9; while (y>3 && !t.flow.get(x,y,z)) y--; return y*full+(t.flow.get(x,y,z)?.level ?? 0) }
const heights = []
for (let x=-4;x<=14;x++) heights.push(surface(x,0))
assert.ok(Math.max(...heights)-Math.min(...heights)<=1,'level on both sides '+heights)
assert.ok(pushed>10,'the rush carries a swimmer '+pushed)
t.flow.contact(actor,[3.5,4,.5],.28,1.8,0)
assert.deepEqual(actor.current,[0,0,0])
// The save hears where every unit went.
let kept = 0
for (const type of t.heard.values()) kept += type==='dry' ? 0 : Number(/^water(\d*)$/.exec(type)[1] || full)
const natural = t.cells().filter(c=>c.natural).length*full
assert.equal(kept+natural,was)

// Down a cliff: nothing stays up on the ledge or in the air.
t = stage(x=>x<6 ? 20 : 8)
for (let x=0;x<4;x++) for (let z=0;z<4;z++) { t.dig(x,19,z); t.flow.pour(x,19,z,'water') }
for (let x=4;x<6;x++) t.dig(x,19,1)
let falling = 0
t.run(40,()=>{ falling += t.cells().some(c=>c.flow===4) })
still(t)
assert.ok(falling>5)
assert.equal(t.units(),16*full)
assert.ok(t.cells().filter(c=>c.x>=6).every(c=>c.y===8))
assert.ok(t.cells().filter(c=>c.x<6).reduce((n,c)=>n+c.level,0)<=2*18,'the pool emptied')

// Joined underground, water climbs the other side.
t = stage()
for (let y=2;y<8;y++) { t.dig(0,y,0); t.dig(3,y,0) }
t.dig(1,2,0); t.dig(2,2,0)
for (let i=0;i<9;i++) t.flow.pour(0,7,0,'water')
t.run(20)
still(t)
assert.ok(Math.abs(surface(0,0)-surface(3,0))<=1)
assert.equal(t.units(),9*full)

// A block pushes water aside, and taking a bucket lowers the whole pool.
t = stage()
pond(t,2)
const before = t.units()
t.flow.displace(0,7,0)
t.wall(0,7,0)
t.run(10)
assert.equal(t.units(),before)
t.flow.scoop(1,7,1)
assert.equal(t.units(),before-full)
t.run(5)
still(t)

// Rain fills a drained pond to its old level and no further.
t = stage()
pond(t)
for (const c of t.cells()) t.flow.remove(c.x,c.y,c.z)
assert.equal(t.cells().length,0)
let took = 0
t.run(400,()=>{ if (t.units()<was*.98) took++; if (took%5===0 || t.units()>=was*.9) t.flow.rain(()=>true) })
assert.ok(t.units()>was*.9 && t.units()<=was,'refilled '+t.units()/was)
assert.ok(took>600,'over minutes, '+took/10+'s')
assert.ok(t.cells().every(c=>c.y<8 && Math.abs(c.x)<=4))

// Pools keep their level when they leave and come back.
t = stage()
pond(t,3,16)
t.flow.scoop(16,7,0)
t.run(5)
const amount = t.units()
for (const id of [0,1]) for (const j of [-1,0]) t.flow.columnGone(id,j)
assert.equal(t.cells().length,0)
pond(t,3,16)
assert.equal(t.units(),amount)
still(t)

// A great flood over open ground stays within bounds and calms down.
t = stage(x=>8)
for (let x=-8;x<8;x++) for (let z=-8;z<8;z++) for (let y=8;y<14;y++) t.flow.pour(x,y,z,'water')
let worst = 0
for (let i=0;i<120;i++) { const at = performance.now(); t.run(1); worst = Math.max(worst,(performance.now()-at)/10) }
assert.ok(t.cells().length<=liquidLimit)
assert.equal(t.units(),16*16*6*full)
console.log('Pools: puddles, breaches, falls, levelling, buckets, rain, streaming and floods passed. Flood',t.cells().length,'cells,',worst.toFixed(1),'ms a tick at worst')
