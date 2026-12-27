import assert from 'node:assert/strict'
import { makeLiquids, full, liquidLimit } from '../libs/liquids.js'
import { index } from '../libs/height.js'

// A river along X, two deep and five wide, that drops from 12 to 9 at X 0.
const level = x => x<0 ? 12 : 9
const wet = (x,y,z) => Math.abs(z)<=2 && y<level(x) && y>=level(x)-2
function valley () {
  const set = new Map(), key = (...p)=>p.join(), heard = new Map()
  const world = { edits:[],loaded:(x,z)=>x>=-80 && x<80 && z>=-48 && z<48,
    solid:(x,y,z)=>set.get(key(x,y,z)) ?? (y<level(x) && !wet(x,y,z)),
    place:(x,y,z)=>set.set(key(x,y,z),true),kindAt:()=>-1,sourceChanged:(x,y,z,t)=>heard.set(key(x,y,z),t) }
  const flow = makeLiquids(world)
  let now = 0, worst = 0
  const t = { world,flow,heard,
    slots (cx,cz) {
      const list = []
      for (let x=cx*16;x<cx*16+16;x++) for (let z=cz*16;z<cz*16+16;z++) for (let y=0;y<14;y++) if (wet(x,y,z)) list.push(index(x,y,z))
      return list
    },
    enter (cx,cz) { const s = t.slots(cx,cz); flow.columnReady(cx,cz,s,[],s) },
    dig (x,y,z) { set.set(key(x,y,z),false); flow.columnReady(x>>4,z>>4) },
    crater (x,y,z,r) {
      for (let a=-r;a<=r;a++) for (let b=-r;b<=r;b++) for (let c=-r;c<=r;c++) if (a*a+b*b+c*c<=r*r && y+b>0) set.set(key(x+a,y+b,z+c),false)
      flow.blast([x,y,z],r)
    },
    run (seconds) { for (let i=0;i<seconds*10;i++) { const at = performance.now(); flow.update(now += 100,null); worst = Math.max(worst,performance.now()-at) } },
    get worst () { return worst },
    // How high water stands in a column, in units.
    at (x,z) { let y = 13; while (y>0 && (!flow.get(x,y,z) || flow.get(x,y,z).rain)) y--; return y ? y*full+flow.get(x,y,z).level : 0 },
    real: () => [...flow.cells.values()].filter(c=>!c.rain) }
  for (let cx=-5;cx<5;cx++) for (let cz=-3;cz<3;cz++) t.enter(cx,cz)
  return t
}
const calm = (t,seconds=3) => { const v = t.flow.version; t.run(seconds); assert.equal(t.flow.version,v,'at rest') }
const brim = (t,x) => { for (let z=-2;z<=2;z++) assert.equal(t.at(x,z),level(x)*full,'full at '+x+','+z) }

// Left alone it keeps its level, with a curtain of water over the step.
let t = valley()
const whole = t.real().length
assert.equal(whole,160*5*2)
assert.ok(t.flow.springs.size>=3)
t.run(1)
for (let z=-2;z<=2;z++) for (let y=9;y<12;y++) assert.equal(t.flow.get(0,y,z)?.flow,4)
calm(t,20)
assert.ok(t.real().every(c=>c.natural))
assert.equal(t.heard.size,0)

// A broken bank floods the crater to the river's level. The river runs low,
// then comes back.
t.crater(-30,10,6,5)
let low = Infinity
for (let i=0;i<60;i++) { t.run(1); low = Math.min(low,t.at(-50,0)) }
assert.ok(low<12*full-2,'runs low '+low)
t.run(60)
calm(t)
for (const x of [-70,-50,-30,-1,5,60]) brim(t,x)
assert.ok(t.at(-30,8)>=12*full-1,'the crater is full '+t.at(-30,8))
assert.ok(t.real().every(c=>c.level<=full))
const flooded = t.real().length

// Digging out the ground under the only spring left dries that reach alone.
t = valley()
const upper = [...t.flow.springs.values()].filter(s=>s.x<0)
for (const s of upper.slice(1)) t.dig(s.x,s.y-1,s.z)
t.run(90)
brim(t,-60)
t.dig(upper[0].x,upper[0].y-1,upper[0].z)
t.run(150)
assert.equal(t.at(-60,0),0,'dry')
assert.equal(t.flow.get(0,10,0),undefined,'and no fall')
brim(t,40)
calm(t)
// It stays dry after leaving and coming back, as the ground stays dug.
for (let cz=-3;cz<3;cz++) t.flow.columnGone(-4,cz)
for (let cz=-3;cz<3;cz++) t.enter(-4,cz)
t.run(5)
assert.equal(t.at(-60,0),0)
// Putting the ground back brings the river back.
t.world.place(upper[0].x,upper[0].y-1,upper[0].z)
t.run(320)
calm(t)
brim(t,-60)
brim(t,-2)

// A hole through the step joins the two reaches, and stays within bounds.
t = valley()
t.crater(0,8,0,5)
t.run(120)
assert.ok(t.real().length<whole+700)
assert.ok(t.at(20,0)<=9*full)
brim(t,60)
const worst = t.worst

// Water let go beside a river runs in and is carried off.
t = valley()
for (let y=9;y<13;y++) for (let x=30;x<34;x++) t.flow.pour(x,y,4,'water')
t.run(60)
assert.ok(t.real().filter(c=>!wet(c.x,c.y,c.z)).length<40)
brim(t,40)
t.flow.pour(40,9,0,'water')
assert.equal(t.flow.get(40,9,0),undefined)
// So is what a block pushes aside. Buckets come back.
t.flow.displace(50,8,0)
t.world.place(50,8,0)
t.flow.scoop(45,8,0)
// The last ripple can take a minute to die down.
t.run(120)
calm(t)
brim(t,45)
assert.ok(flooded>whole && flooded<liquidLimit)
// A guest makes the untouched river from the seed and hears about the rest.
{
  const host = valley(), guest = valley()
  guest.world.remote = true
  host.crater(-30,10,6,5)
  guest.crater(-30,10,6,5)
  for (let i=0;i<40;i++) {
    host.run(3)
    guest.flow.replace(JSON.parse(JSON.stringify([...host.flow.drained])),guest.flow.unpack(JSON.parse(JSON.stringify(host.flow.pack()))))
    const list = f => [...f.cells.values()].map(c=>[c.x,c.y,c.z,Math.round(c.level*4),c.natural ? undefined : c.flow,!!c.rain].join()).sort()
    assert.deepEqual(list(guest.flow),list(host.flow))
  }
}
console.log('Springs: rest, falls, breaches, recovery, drying, returning, overflow and guests passed. Worst tick',worst.toFixed(1),'ms')
