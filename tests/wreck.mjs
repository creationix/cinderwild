import assert from 'node:assert/strict'
import { blocks } from '../libs/blocks.js'
import { makeWreck, mostBlocks, mostWrecks } from '../libs/wreck.js'

// Flat ground with houses and trees on it.
function stage () {
  const cells = new Map(), key = (...p)=>p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<8 ? blocks.dirt.index : -1)
  const salvaged = [], booms = [], world = { loaded:(x,z)=>Math.abs(x)<150 && Math.abs(z)<150,kindAt:at,solid:(x,y,z)=>at(x,y,z)>=0,
    roof (x,z) { for (let y=63;y>=0;y--) if (at(x,y,z)>=0) return y+1; return 0 },salvage:list=>salvaged.push(...list) }
  let roll = 7
  const random = () => (roll = roll*16807%2147483647)/2147483647
  const game = { fragments:[],volley:{ clear:(x,y,z)=>cells.set(key(x,y,z),-1) },explode:(...a)=>booms.push(a) }
  const wreck = makeWreck(game,world,random,(x,y,z)=>y>0 && at(x,y,z)>=0 && at(x,y,z)!==blocks.dirt.index)
  for (let x=-15;x<=15;x+=6) for (let z=-15;z<=15;z+=6) for (let y=8;y<13;y++) for (const [i,k] of y<11 ? [[0,0]] : [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) cells.set(key(x+i,y,z+k),(y<11 ? blocks.oakLog : blocks.leaves).index)
  return { game,world,wreck,cells,at,salvaged,booms }
}

let s = stage(), now = 1000
const count = () => [...s.cells.values()].filter(k=>k>=0).length, before = count()
const twister = { p:[0,8,0] }
let most = 0, high = 0, apart = 0
for (let i=0;i<30*12;i++) {
  now += 1000/30
  const old = new Map(s.wreck.wrecks.map(w=>[w.id,w.p]))
  s.wreck.update(now,1/30,twister)
  most = Math.max(most,s.wreck.wrecks.length)
  for (const w of s.wreck.wrecks) {
    assert.ok(w.p.every(Number.isFinite) && w.blocks.length>=4 && w.blocks.length<=mostBlocks)
    high = Math.max(high,w.p[1])
    if (old.has(w.id)) apart = Math.max(apart,Math.hypot(...w.p.map((n,k)=>n-old.get(w.id)[k])))
  }
}
assert.ok(most>1 && most<=mostWrecks && high>20,JSON.stringify({ most,high }))
assert.ok(apart<3,'no jumps '+apart)
assert.ok(count()<before,'taken out of the world')
for (let x=-20;x<20;x++) for (let z=-20;z<20;z++) assert.ok(s.at(x,7,z)>=0,'the ground holds')

// Losing the tornado lets go of the rest. Each lands, explodes and leaves drops.
for (let i=0;i<30*8;i++) s.wreck.update(now += 1000/30,1/30,null)
assert.equal(s.wreck.wrecks.length,0)
assert.ok(s.booms.length>1 && s.salvaged.length>0 && s.salvaged.every(d=>d.count>0 && d.p.every(Number.isInteger)))
assert.ok(s.booms.some(([p])=>Math.hypot(p[0],p[2])>20),'thrown clear')

// A guest builds the same pieces, even one who comes late, and drops bad ones.
s = stage()
while (!s.wreck.wrecks.length) s.wreck.update(now += 1000/30,1/30,twister)
const [w] = s.wreck.wrecks
for (const wait of [0,5000]) {
  const guest = stage().wreck
  for (let i=0;i<10 && !guest.wrecks.length;i++) guest.receive(JSON.parse(JSON.stringify(s.wreck.shared(w.born+wait+i*100))),now)
  assert.deepEqual(guest.wrecks[0].blocks.map(String).sort(),w.blocks.map(String).sort())
  guest.follow(.1)
  assert.ok(guest.wrecks[0].p.every(Number.isFinite))
  guest.receive(undefined,now)
  assert.equal(guest.wrecks.length,0)
  for (const bad of ['x',[[1,0,0,0,0]],[[1,0,0,0,0,[0,0,0,9999,1],-2]],[[1,0,0,0,0,[99,0,0,1,1],-2]],[[1,0,0,0,0,[0,0,0,1,999999],-2]],[[1,0,0,0,0,[0,0,0,1,1],9]],[[1,null,0,0,0,[0,0,0,1,1],-2]]]) guest.receive(bad,now)
  assert.equal(guest.wrecks.length,0)
}

// A turned piece stays whole: neighbours are still one block apart.
w.spin = 1.3
const drawn = []
const origins = []
s.wreck.draw((p,size,kind,spin,x,y,z,from)=>{ drawn.push(p); origins.push(from) })
// However it has turned and moved, each block is painted as where it came from.
const first = (w.skin ?? w.blocks)[0]
for (const [i,b] of (w.skin ?? w.blocks).entries()) assert.deepEqual(origins[i].map((n,k)=>n-origins[0][k]),b.slice(0,3).map((n,k)=>n-first[k]))
assert.ok(origins.flat().every(Number.isInteger))
w.blocks.forEach((a,i)=>w.blocks.forEach((b,j)=>assert.ok(Math.abs(Math.hypot(...a.slice(0,3).map((n,k)=>n-b[k]))-Math.hypot(...drawn[i].map((n,k)=>n-drawn[j][k])))<1e-6)))
console.log('Tornado wreckage checks passed')
