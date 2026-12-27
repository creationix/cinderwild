import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { makeRegrow, quiet } from '../libs/regrow.js'
import { createWorld } from '../libs/world.js'
import { buildSave, appendBuild } from '../libs/build-save.js'
import { blastEdit, crater } from '../libs/crater.js'
import { blocks, blockNames } from '../libs/blocks.js'
import { index } from '../libs/height.js'
import { materials } from '../libs/materials.js'
import { realmX } from '../libs/realm-place.js'

// Flat ground, grass on dirt on stone, with each edit applied at once.
function stage (height=10,middle=0,turf=blocks.grass) {
  const cells = new Map(), key = (...p)=>p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<height ? (y===height-1 ? turf : y>height-4 ? blocks.dirt : blocks.stone).index : -1)
  const put = (x,y,z,kind) => { cells.set(key(x,y,z),kind); changed.push([x,y,z,kind]) }
  const changed = []
  const built = new Map()
  const world = { edits:[],loaded:x=>Math.abs(x-middle)<96,solid:(x,y,z)=>y<-31 || at(x,y,z)>=0,kindAt:at,
    roof (x,z) { for (let y=63;y>=0;y--) if (at(x,y,z)>=0) return y+1; return 0 },
    flammable:()=>false,
    melt:(x,y,z)=>put(x,y,z,-1), place:(x,y,z,kind)=>put(x,y,z,kind),
    save:{placed:(x,y,z)=>built.get(key(x,y,z))} }
  const game = makeBlast(world)
  let dice = 11
  const regrow = game.regrow = makeRegrow(game,world,()=>(dice = dice*16807%2147483647)/2147483647)
  let now = 1000
  game.now = now
  return { game,world,regrow,at,put,changed,
    build (x,y,z,b) { built.set(key(x,y,z),b.index); put(x,y,z,b.index) },
    explode (p,r,impact) {
      game.explode(p,now,r,impact)
      crater(blastEdit(p,r,impact),(a,b,c,rim)=>{ if (!rim && at(a,b,c)>=0) put(a,b,c,-1) })
      changed.length = 0
    },
    run (seconds,each) { for (let i=0;i<seconds*4;i++) { now += 250; game.now = now; regrow.update(now); each?.() } } }
}
const floor = (t,x,z) => { let y = 63; while (t.at(x,y,z)<0 || [blocks.leaves.index,blocks.oakLog.index,blocks.strippedOak.index].includes(t.at(x,y,z))) y--; return y }
const bareIn = (t,r,cx=0) => { let n = 0; for (let x=cx-r;x<=cx+r;x++) for (let z=-r;z<=r;z++) if (Math.hypot(x-cx,z)<=r && t.at(x,floor(t,x,z),z)!==blocks.grass.index) n++; return n }

// A TNT crater waits, then turns green from the rim without filling in.
let t = stage()
t.explode([0,9,0],4,false)
const bare = bareIn(t,4), depth = floor(t,0,0)
assert.ok(bare>30)
t.run(quiet/1000-2)
assert.equal(t.changed.length,0,'nothing grows right after a blast')
let most = 0
t.run(4,()=>{ const chunks = new Set(t.changed.splice(0).map(([x,,z])=>(x>>4)+','+(z>>4))); most = Math.max(most,chunks.size) })
assert.ok(bareIn(t,4)>0 && bareIn(t,4)<bare,'slowly')
t.run(200,()=>{ const chunks = new Set(t.changed.filter(c=>c[3]===blocks.grass.index).splice(0).map(([x,,z])=>(x>>4)+','+(z>>4))); t.changed.length = 0; most = Math.max(most,chunks.size) })
assert.equal(bareIn(t,4),0)
assert.equal(floor(t,0,0),depth,'the hole stays')
assert.equal(most,1,'one chunk at a time')

// A big one into stone gets trees. What somebody built there stays.
t = stage()
t.explode([0,10,0],14,true)
const home = []
for (let x=-2;x<=2;x++) for (let z=-2;z<=2;z++) { const y = floor(t,x,z)+1; t.build(x,y,z,blocks.cobblestone); home.push([x,y,z]) }
t.run(1500)
assert.ok(home.every(p=>t.at(...p)===blocks.cobblestone.index && t.at(p[0],p[1]+1,p[2])<0))
assert.ok(bareIn(t,14)<=25,'only the build is bare, '+bareIn(t,14))
let trunks = 0
for (let x=-14;x<=14;x++) for (let z=-14;z<=14;z++) if ([blocks.oakLog.index,blocks.strippedOak.index].includes(t.at(x,floor(t,x,z)+1,z))) trunks++
assert.ok(trunks>2 && trunks<40,'trees '+trunks)
// Fresh blasts start the wait again, and a new world forgets its craters.
t.explode([0,floor(t,8,8),8],4,false)
t.run(quiet/1000-2)
assert.equal(t.changed.filter(([x,,z])=>x>>4===0 && z>>4===0).length,0)
t.regrow.reset()
assert.equal(t.regrow.areas.size,0)

// Snow up high. In the glowing forest nothing explodes any more, but craters
// in older saves still heal over with moon grass.
t = stage(40)
t.explode([0,39,0],4,false)
t.run(200)
assert.equal(t.at(0,floor(t,0,0),0),blocks.snow.index)
t = stage(10,realmX)
t.explode([realmX,9,0],4,false)
assert.equal(t.world.edits.length+t.regrow.areas.size,0)
t.regrow.blast([realmX,9,0],4,1000)
t.run(400)
assert.equal(t.at(realmX,floor(t,realmX,0),0),blocks.moonGrass.index)
// A guest refuses edits with a block that isn't a material.
for (const b of [blocks.grass,blocks.moonGrass,blocks.snow,blocks.leaves,blocks.oakLog]) assert.ok(materials.some(m=>m.kind===b.index),blockNames[b.index])

// Each land grows its own grass back. A desert grows none.
t = stage(10,0,blocks.goldGrass)
t.explode([0,10,0],12,true)
t.run(300)
assert.equal(t.at(0,floor(t,0,0),0),blocks.goldGrass.index)
assert.ok(!t.changed.some(c=>c[3]===blocks.grass.index))
t = stage(10,0,blocks.redSand)
t.explode([0,9,0],5,false)
t.run(100)
assert.equal(t.changed.length,0)

// Leave guests to the host.
t = stage()
t.explode([0,9,0],4,false)
t.game.coop = {hosting:false}
t.run(200)
assert.equal(t.changed.length,0)

// Regrown grass flowers the same on every device and after a reload. Grass
// that a player lays, which is turned to face them, doesn't.
const edits = [[8,8,8,6,'impact']], laid = [[8,8,8,6,'impact']]
const plain = createWorld('regrow',()=>null)([8,20,8],[],0)
for (let x=0;x<16;x++) for (let z=0;z<16;z++) {
  let y = 40
  while (!plain.kinds[index(x,y,z)]) y--
  edits.push([x,y+1,z,0,blocks.grass.index,24])
  laid.push([x,y+1,z,0,blocks.grass.index,10])
}
const near = log => createWorld('regrow',()=>null)([8,20,8],log,0).flowers
const live = near(edits)
assert.ok(live.length>20 && live.length<200,'flowers '+live.length/2)
assert.ok(new Set(live.filter((_,i)=>i%2)).size>=4)
assert.equal(new Set(live.filter((_,i)=>i%2===0)).size,live.length/2)
assert.equal(near(laid).length,0)
const data = new Map(), storage = {keys:()=>data.keys(),getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
const liquids = {blast () {},restore () {}}
const open = () => { const world = {edits:[]}; return {world,save:buildSave(storage,'regrow',false,world,liquids)} }
const first = open()
first.world.edits.push(...edits)
first.save.flush()
const again = open()
assert.deepEqual(again.save.impacts,[[8,8,8,6,'impact']])
assert.equal(again.save.placed(edits[5][0],edits[5][1],edits[5][2]),blocks.grass.index)
assert.equal(again.save.placed(8,-20,8),undefined)
const sorted = f => f.map((v,i)=>i%2 ? '' : v+':'+f[i+1]).filter(Boolean).sort()
assert.deepEqual(sorted(createWorld('regrow',()=>null,again.world.saved)([8,20,8],[],0).flowers),sorted(live))
const log = []
appendBuild(log,again.world.saved)
assert.deepEqual(sorted(near(log)),sorted(live),'a guest who joins later sees them too')
console.log('Craters green over, plant trees, spare builds, and flower alike everywhere')
