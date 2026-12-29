import assert from 'node:assert/strict'
import { makePuddles,mostPuddles,rise,deepest } from '../libs/puddles.js'

// Level ground at 10 with a pond, a dip and a cliff.
const pond = (x,z) => Math.hypot(x-8,z-8)<4, low = (x,z) => Math.hypot(x-26,z-8)<2.5
const floor = (x,z) => pond(x,z) ? 7 : low(x,z) ? 9 : x>40 ? 4 : 10
function stage () {
  const dug = new Set()
  let wet = true, now = 0
  const world = { columns:new Map(),solid:(x,y,z)=>y<floor(x,z) && !dug.has([x,y,z].join()) }
  for (let x=-2;x<4;x++) for (let z=-2;z<3;z++) world.columns.set(x+','+z,{x,z,active:true})
  const puddles = makePuddles(world,{ snowAt:()=>24,wetAt:x=>wet && x<1000,wasWet:()=>false,
    ground:(x,z)=>x===20 ? undefined : floor(x,z),level:(x,y,z)=>pond(x,z) && y>=7 && y<10 ? 1 : 0 })
  const eye = [8,12,8]
  return { puddles,world,dug,eye,dry:()=>{ wet = false },
    run (s) { for (let i=0;i<s*20;i++) puddles.update(now += 50,eye) },
    list () { const l = []; puddles.each((c,rim)=>l.push({...c,rim:[...rim]})); return l } }
}
let t = stage()
t.run(4)
const early = t.list()
t.run(60)
const full = t.list()
assert.ok(full.length>early.length && full.length<=mostPuddles,early.length+' then '+full.length)
const high = l => Math.max(...l.flatMap(c=>c.rim))
assert.ok(high(full)<=rise && full.flatMap(c=>c.rim).every(h=>Number.isFinite(h) && h>-.11))
// The pond rises over its banks and thins out on the way.
const at = (l,x,z) => l.find(c=>c.x===x && c.z===z)
assert.ok(Math.min(...at(full,8,8).rim)>.25 && at(full,8,8).y===10)
assert.ok(high([at(full,12,8)])>.1 && !(high([at(full,13,8) ?? {rim:[0]}])>.3),'laps over')
// A dip holds water, a building sheds it and nothing hangs over a cliff.
assert.ok(at(full,26,8).y===9 && at(full,26,8).rim[0]>.2)
assert.ok(!full.some(c=>c.x===20 || c.x===40))
// Puddles leave most of level ground dry. Neighbors agree at their corners.
const open = full.filter(c=>c.x<0)
assert.ok(open.length>40 && open.length<32*80*.35,open.length+' of 2560')
let joins = 0
for (const c of open) {
  const n = at(full,c.x+1,c.z)
  if (!n || n.y!==c.y) continue
  joins++
  assert.ok(Math.abs(n.rim[0]-c.rim[1])<1e-9 && Math.abs(n.rim[2]-c.rim[3])<1e-9)
}
assert.ok(joins>20)
assert.ok(high(open)>.15 && high(open)<=deepest)
// Digging one out empties it at once.
t.dug.add([26,8,8].join())
assert.ok(!at(t.list(),26,8))
// It all sinks away in a couple of minutes.
t.dry()
t.run(35)
assert.ok(t.list().length<full.length && high(t.list().filter(c=>c.pond))<high(full.filter(c=>c.pond)))
t.run(60)
assert.equal(t.list().length+t.puddles.columns.size,0)
// Under another sky, or in the realm, there are none.
t = stage()
t.eye[0] = 2097152+8
t.run(5)
assert.equal(t.puddles.columns.size,0)
const start = performance.now(), many = stage()
for (let i=0;i<20;i++) many.puddles.survey(i,0)
const each = (performance.now()-start)/20
assert.ok(each<8,'a column takes '+each+' ms')
console.log('Puddles fill, ponds rise and all of it drains.',full.length,'cells,',each.toFixed(2),'ms a column')
