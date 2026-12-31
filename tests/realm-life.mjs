import { makeTread } from '../libs/tread.js'
import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { biomes } from '../libs/realm-biomes.js'
import { kins, nativeBody, watched } from '../libs/realm-mobs.js'
import { makeBlast } from '../libs/blast.js'
import { blocks } from '../libs/blocks.js'
import { realmX, inRealm } from '../libs/realm-place.js'
import { surface, maskSize, word, bit, layers } from '../libs/height.js'

const names = Object.fromEntries(Object.entries(blocks).map(([k,b])=>[b.index,k]))
const signs = { forest:'moonGrass',spires:'violet',ember:'basalt',frost:'snow',reef:'sand' }
const spot = {}, gen = terrain('craft')
for (const seed of ['craft','lantern']) {
  const gen = terrain(seed)
  // Every land lies within a short walk of anywhere, and looks like itself.
  for (const [x,z] of [[realmX,0],[realmX+3000,-900],[realmX-1700,2400]]) {
    const seen = new Set()
    for (let a=-320;a<=320;a+=16) for (let b=-320;b<=320;b+=16) seen.add(gen.realm.biome(x+a,z+b).id)
    assert.equal(seen.size,5,[...seen].join())
  }
  for (const { id } of biomes) {
    let at
    for (let r=0;r<40 && !at;r++) for (let k=0;k<8 && !at;k++) {
      const x = realmX+Math.round(Math.sin(k*.785)*r*16), z = Math.round(Math.cos(k*.785)*r*16)
      if ([[0,0],[40,0],[-40,0],[0,40],[0,-40]].every(([a,b])=>gen.realm.biome(x+a,z+b).id===id)) at = [x,z]
    }
    assert.ok(at,seed+' has a wide '+id)
    if (seed==='craft') spot[id] = at
    const found = new Set(), lava = []
    for (let i=-1;i<2;i++) for (let j=-1;j<2;j++) for (const v of gen((at[0]>>4)+i,(at[1]>>4)+j,[],[],lava)) if (v) found.add(names[(v>>5)-1])
    assert.ok(found.has(signs[id]),id+' '+[...found])
  }
  // Bare ground meets across borders. Only mouths, terraces and the sides of
  // the tall mountains step far, about as often as at home.
  let steep = 0, count = 0
  for (let x=realmX;x<realmX+800;x++) for (const z of [40,240]) {
    const d = Math.abs(gen.realm.level(x+1,z)-gen.realm.level(x,z))
    count++
    if (d>4) steep++
  }
  assert.ok(steep<count*.05,steep+' steep of '+count)
  // Tunnels below are dry, deep and hold treasure and lava, as at home.
  let open = 0, chests = 0, lit = 0
  const lava = []
  for (let i=0;i<14;i++) for (let j=0;j<14;j++) {
    const data = gen((realmX>>4)+i,j,[],[],lava)
    for (let y=-30;y<-2;y++) for (let k=0;k<256;k++) {
      const v = data[index(k&15,y,k>>4)]
      if (!v) open++
      else if (names[(v>>5)-1]==='treasure') chests++
      else if (['blueCap','pinkCap','goldCap','glowLeaves','ice','violet','ruby','lime'].includes(names[(v>>5)-1])) lit++
    }
  }
  assert.ok(open>4000 && chests>1 && lit>30 && lava.length>10,JSON.stringify({ open,chests,lit,lava:lava.length }))
}

// Live creatures on the real ground.
function stage ([x,z],y) {
  const columns = new Map()
  const load = (i,j) => {
    const data = gen(i,j,[],[],[]), occupancy = new Uint32Array(maskSize), kinds = new Uint8Array(layers*256)
    for (let s=0;s<data.length;s++) if (data[s]) { occupancy[word(s)] |= bit(s); kinds[s] = data[s]>>5 }
    columns.set(i+','+j,{ data,occupancy,kinds,fuel:new Uint32Array(maskSize) })
  }
  for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) load((x>>4)+i,(z>>4)+j)
  const col = (a,b) => columns.get((a>>4)+','+(b>>4))
  const world = { seed:'craft',edits:[],columns,loaded:(a,b)=>!!col(a,b),solid:(a,b,c)=>b<-31 || !col(a,c) || !!col(a,c).data[index(a,b,c)],
    kindAt:(a,b,c)=>(col(a,c)?.kinds[index(a,b,c)] ?? 0)-1,roof:(a,c)=>surface(col(a,c).occupancy,(a&15)+(c&15)*16),flammable:()=>false }
  const game = makeBlast(world)
  game.realm = gen.realm
  game.night = true
  const feet = [x+.5,y ?? world.roof(x,z),z+.5]
  let now = 1000
  return { game,world,feet,get now () { return now },mobs:game.mobs.animals,
    run (seconds,each) { for (let i=0;i<seconds*30;i++) { now += 1000/30; game.update(now,null,feet,[feet[0],feet[1]+1.62,feet[2]]); game.mobs.stats.hearts = 5; each?.() } } }
}
const met = new Set()
for (const { id } of biomes) {
  const s = stage(spot[id])
  if (s.game.gear.survival) s.game.gear.toggleMode(0)
  s.run(8,()=>{
    for (const m of s.mobs) { met.add(m.kin); assert.ok(kins[m.kin] && m.p.every(Number.isFinite),m.type) }
    assert.ok(s.mobs.filter(m=>m.hostile).length<=7 && s.mobs.length<=16)
  })
  assert.ok(s.mobs.length>2,id+' is empty')
  for (const m of s.mobs.filter(m=>kins[m.kin].hover)) assert.ok(!m.dead,'floats')
}
// Tunnels have stalkers.
const cave = gen.realm.caves(...spot.forest)
let below
for (let r=8;r<50 && !below;r++) for (let k=0;k<12 && !below;k++) {
  const x = cave.x+Math.round(Math.sin(k)*r), z = cave.z+Math.round(Math.cos(k)*r), s = cave.slot(x,z)
  if (cave.clearance[s]>3 && cave.floor[s]<-4 && gen.realm.caves(x,z)===cave) below = [[x,z],cave.floor[s]+1]
}
let s = stage(...below)
s.game.gear.toggleMode(0)
s.run(20,()=>s.mobs.forEach(m=>met.add(m.kin)))
assert.ok(met.has('stalker'),'stalkers below')
for (const kin of Object.keys(kins)) assert.ok(met.has(kin),kin+' never seen: '+[...met])

// Flat ground for the habits.
function arena (kin,at) {
  const world = { edits:[],columns:new Map(),loaded:()=>true,solid:(x,y)=>y<10,kindAt:(x,y)=>y<10 ? 1 : -1,roof:()=>10,flammable:()=>false }
  const game = makeBlast(world)
  if (!game.gear.survival) game.gear.toggleMode(0)
  game.town = { victory () {},fallen () {},near () {},folk:()=>[],tick () {} }
  const spec = kins[kin], m = { kin,type:spec.base,home:'x',p:[...at],x:at[0],z:at[2],r:spec.r,height:spec.height,hp:spec.hp,maxHP:spec.hp,hostile:true,tactical:true,
    yaw:Math.PI,goal:Math.PI,speed:0,moving:false,sweep:()=>0,warning:0,charge:0,ready:0,recover:0,exposed:0,hurt:0,dead:0,recoil:0,hop:0,stride:0,vy:0,grounded:true,petUntil:0,scared:0,think:0,staggerReady:0,stunned:0,loot:0 }
  m.sweep = (axis,d) => axis===1 && m.p[1]+d<10 ? 10-m.p[1] : d
  m.tread = makeTread(world.solid,m.p,m.sweep)
  game.mobs.animals.push(m)
  const feet = [.5,10,.5]
  let now = 1000
  return { game,m,feet,run (seconds,yaw) { for (let i=0;i<seconds*30;i++) { now += 1000/30; game.viewYaw = yaw; game.night = true; game.update(now,null,feet,[.5,11.62,.5]) } },get now () { return now } }
}
// Dream magic floats a creature for a few seconds. It harms nothing.
{
  const f = arena('stalker',[.5,10,-9.5]), hp = f.m.hp
  f.game.mobs.charm([0,10,-10],3,f.now)
  let top = 0
  for (let i=0;i<10;i++) { f.run(.3,0); top = Math.max(top,f.m.p[1]) }
  assert.ok(top>11.5 && top<13.5 && f.m.hp===hp,'floats to '+top)
  f.run(1.5,0)
  assert.ok(f.m.p[1]<10.2,'and lands '+f.m.p[1])
}
// A stalker stands still while watched, and closes in when nobody looks.
let a = arena('stalker',[.5,10,-9.5])
a.run(1,0)
assert.ok(a.m.still && Math.abs(a.m.p[2]+9.5)<.3,'frozen '+a.m.p[2])
a.run(1,Math.PI)
assert.ok(!a.m.still && a.m.p[2]>-7,'moves '+a.m.p[2])
assert.ok(watched({ p:[0,0,-5] },[0,0,0],0,()=>true) && !watched({ p:[0,0,-5] },[0,0,0],Math.PI,()=>true) && !watched({ p:[0,0,-5] },[0,0,0],0,()=>false))
// A beaten sporeling leaves two small ones, and those leave none.
a = arena('sporeling',[.5,10,-5.5])
a.game.mobs.wound(a.m,99,a.now)
const young = a.game.mobs.animals.filter(m=>m.small)
assert.equal(young.length,2)
for (const m of young) a.game.mobs.wound(m,99,a.now)
assert.equal(a.game.mobs.animals.length,3)
// Crystal turns small hits until it folds.
a = arena('shardback',[.5,10,-5.5])
a.game.mobs.wound(a.m,2,a.now)
assert.equal(a.m.hp,kins.shardback.hp-1)
a.m.exposed = a.now+999999
a.game.mobs.wound(a.m,2,a.now)
assert.equal(a.m.hp,kins.shardback.hp-3)
// A howler's hit throws its target back.
a = arena('howler',[.5,10,-8.5])
for (let i=0;i<40 && !a.game.gear.pull;i++) a.run(.2,0)
assert.ok(a.game.gear.pull?.[2]>4,'thrown back')

// Every body draws a bounded number of boxes, each finite.
for (const kin of Object.keys(kins)) for (const extra of [{},{ fuse:9e9 },{ small:true }]) {
  let n = 0
  nativeBody((...v)=>{ n++; assert.ok(v.every(Number.isFinite),kin) },{ kin,x:3,grounded:true,...extra },5000,.5,false,true)
  assert.ok(n>4 && n<=48,kin+' '+n)
}
console.log('Five lands with caves, eleven creatures and their habits: ok')
