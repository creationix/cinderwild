import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { slotY } from '../libs/height.js'
import { createWorld } from '../libs/world.js'
import { makeBlast } from '../libs/blast.js'
import { makePlayer } from '../libs/player.js'
import { adventure } from '../libs/quest.js'
import { dreams } from '../libs/dream.js'
import { blocks } from '../libs/blocks.js'
import { extraTiles } from '../libs/tiles.js'
import { realmX, inRealm, across } from '../libs/realm-place.js'

const name = Object.fromEntries(Object.entries(blocks).map(([k,b])=>[b.index,k]))
const kindAt = (data,x,y,z) => { const v = data[index(x,y,z)]; return v ? name[(v>>5)-1] : null }

for (const seed of ['craft','lantern','8494d654']) {
  const gen = terrain(seed), again = terrain(seed)
  // The same ground whatever order the columns are built in.
  const cx = (realmX>>4)+3
  const water = []
  const first = gen(cx,2,water).slice()
  again(cx+1,2); again(cx-1,3)
  assert.deepEqual(again(cx,2),first)
  // Moss, glowing plants and pools all turn up, and home has none of them.
  const seen = new Set(), wet = []
  let chests = 0
  for (let i=0;i<14;i++) for (let j=0;j<14;j++) {
    const pool = []
    const data = gen((realmX>>4)+i,j,pool)
    for (const v of data) if (v) seen.add(name[(v>>5)-1])
    for (const v of data) if (v && name[(v>>5)-1]==='treasure') chests++
    wet.push(...pool)
  }
  for (const k of ['moonGrass','moonwood','glowLeaves','blueCap','pinkCap','goldCap','crystal','treasure']) assert.ok(seen.has(k),seed+' has no '+k)
  assert.ok(!seen.has('grass') && !seen.has('oakLog'))
  assert.ok(wet.length>200,'pools hold water')
  assert.ok(chests>=2)
  // Nobody lives there and no caves or sites reach it.
  assert.equal(gen.site(realmX+20,20),undefined)
  assert.equal(gen.cave(realmX+20,20),undefined)
  // Every arrival has a floor and room to stand.
  for (let k=0;k<60;k++) {
    const [x,y,z] = gen.arrive(across(k*37-900),k*53-1400)
    const data = gen(x>>4,z>>4)
    assert.ok(inRealm(x))
    assert.ok(kindAt(data,x,y-1,z),'floor')
    assert.equal(kindAt(data,x,y,z),null)
    assert.equal(kindAt(data,x,y+1,z),null)
  }
  // Water deep enough to drown in is never far from where anyone lands.
  for (let k=0;k<12;k++) {
    const [x,,z] = gen.arrive(across(k*211),k*97)
    let best = Infinity
    for (let i=-9;i<=9;i++) for (let j=-9;j<=9;j++) {
      const far = Math.hypot(i,j)*16
      if (far>=best) continue
      const pool = [], sea = [], data = gen((x>>4)+i,(z>>4)+j,pool,[],[],[],sea)
      const deep = new Set([...pool,...sea].filter(s=>!data[s]))
      if ([...deep].some(s=>deep.has(s+256))) best = far
    }
    assert.ok(best<130,seed+' nearest deep water '+best)
  }
  // Rivers and the sea run through it. Every river keeps to its bed, stepping
  // down only into more water, and lava never touches water.
  const cells = new Map(), kinds = [0,0,0]
  const key = (x,y,z) => (x*4096+z)*512+y+64
  for (let i=0;i<24;i++) for (let j=0;j<24;j++) {
    const pool = [], lava = [], run = [], sea = [], data = gen((realmX>>4)+i,j,pool,[],lava,run,sea)
    for (let s=0;s<data.length;s++) if (data[s] && slotY(s)>=0) cells.set(key(i*16+(s&15),slotY(s),j*16+(s>>4&15)),0)
    for (const [k,list] of [pool,lava,sea].entries()) for (const s of list) if (!data[s] && slotY(s)>=0) cells.set(key(i*16+(s&15),slotY(s),j*16+(s>>4&15)),k+1)
    kinds[0] += run.length; kinds[1] += lava.length; kinds[2] += sea.length
  }
  assert.ok(kinds[0]>2000 && kinds[1]>100,'rivers of both kinds '+kinds)
  let spills = 0, meets = 0
  for (const [id,kind] of cells) if (kind) {
    const y = id%512-64, xz = Math.floor(id/512), x = Math.floor(xz/4096), z = xz%4096
    if (!x || !z || x===383 || z===383) continue
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let h = y, to
      while (h>=0 && h>y-9 && (to = cells.get(key(x+a,h,z+b)))===undefined) h--
      if (h<0) continue
      if (!to && h<y) spills++
      if (to && (to===2)!==(kind===2)) meets++
    }
  }
  assert.ok(spills<20,seed+' spills '+spills)
  assert.equal(meets,0,seed+' lava meets water')
  // Glowing lakes at home: some, not all.
  let glowing = 0
  for (let i=-20;i<20;i++) for (let j=-20;j<20;j++) glowing += gen.lakes(i*16,j*16).length
  assert.ok(glowing>0)
  assert.ok(gen.lakes(-9,-7).some(p=>p.x===-9 && p.z===-7),'the village pond glows')
}
assert.ok(!inRealm(0) && !inRealm(500000) && inRealm(across(0)) && inRealm(across(9e6)) && inRealm(across(-9e6)))

// There and back, with the real physics, water, air and saved pack.
function play (at) {
  const gen = terrain('craft')
  const next = createWorld('craft',()=>null)
  const columns = new Map()
  const near = p => { for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
    const x=(Math.floor(p[0])>>4)+i, z=(Math.floor(p[2])>>4)+j, id=x+','+z
    if (!columns.has(id)) { const pond=[]; columns.set(id,{x,z,data:gen(x,z,pond).slice(),pond}) ; game.columnReady(x,z,0,pond) }
  } }
  const get = (x,y,z) => columns.get((x>>4)+','+(z>>4))?.data[index(x,y,z)] || 0
  const world = { solid:(x,y,z)=>y<=-32 || !!get(x,y,z), loaded:(x,z)=>columns.has((x>>4)+','+(z>>4)), edits:[], rebuild () {}, seed:'craft' }
  const game = makeBlast(world)
  game.quest = adventure(game,world,{...gen.sky,site:gen.site,cave:gen.cave},()=>{})
  game.dream = dreams(game,gen)
  near(at)
  const player = makePlayer(world.solid,...at)
  let now = 0
  return { game,player,world,get now () { return now },
    run (seconds,{sink=false}={}) {
      for (let i=0;i<seconds*30;i++) {
        now += 1000/30
        near(player.feet)
        // Hold still at the bottom: swimming up would find air.
        if (!sink) player.move(1/30,0,0,false,null,1.62,false,null,false,false,game.gear)
        else if (game.quest.warp) player.move(1/30,0,0,false,null,1.62,false,null,false,false,game.gear)
        game.update(now,null,player.feet,player.eye)
      }
    } }
}
const gen = terrain('craft')
const lake = gen.lakes(-9,-7).find(p=>p.x===-9 && p.z===-7)
const floor = [lake.x+.5,lake.y-3,lake.z+.5]

// By day it is only a pond, and drowning hurts as it always has.
let t = play(floor)
t.game.night = false
t.run(10.5,{sink:true})
assert.ok(!inRealm(t.player.feet[0]))
assert.ok(t.game.mobs.stats.hearts<5)

// By night running out of air opens the forest and costs nothing.
t = play(floor)
t.game.night = true
t.run(9,{sink:true})
assert.ok(!inRealm(t.player.feet[0]),'not before the air is gone')
assert.match(t.game.gear.message,/light calls/)
t.run(2,{sink:true})
assert.ok(inRealm(t.player.feet[0]))
assert.equal(t.game.mobs.stats.hearts,5)
assert.equal(t.game.mobs.stats.airUntil,null)
assert.ok(t.game.gear.record.badges.includes('dream'))
t.run(2)
assert.ok(t.world.solid(Math.floor(t.player.feet[0]),Math.floor(t.player.feet[1])-1,Math.floor(t.player.feet[2])),'standing on the forest floor')
const shore = t.game.gear.record.shore
assert.ok(shore && !inRealm(shore[0]))
// The way home is part of the saved pack.
assert.deepEqual(t.game.gear.snapshot().record.shore,shore)

// Drowning in a pool there leads home, in day or night.
t.game.night = false
let pool
for (let r=0;!pool;r+=16) pool = gen.lakes(Math.floor(t.player.feet[0])+r,Math.floor(t.player.feet[2])).find(p=>p.away(p.x,p.z)<p.size-3)
Object.assign(t.player.feet,[pool.x+.5,pool.y-3,pool.z+.5])
Object.assign(t.player.eye,[pool.x+.5,pool.y-3+1.62,pool.z+.5])
t.run(11,{sink:true})
assert.deepEqual(t.player.feet.map(Math.floor),shore)
assert.equal(t.game.mobs.stats.hearts,5)

// Noise added to a bright channel must not spill into the next one.
for (const [name,strong,weak] of [['blueCap',2,0],['goldCap',0,2],['pinkCap',0,1]]) {
  const pixels = extraTiles[blocks[name][0]-32]
  for (let i=0;i<pixels.length;i+=4) assert.ok(pixels[i+strong]>=pixels[i+weak],name)
}

console.log('The glowing lakes lead to the forest and back')
