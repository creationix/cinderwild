import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { launchers, launcher, held } from '../libs/launchers.js'
import { choices, makeGear, sources } from '../libs/gear.js'
import { blocks, blockNames } from '../libs/blocks.js'
import { heldTool } from '../libs/held-tool.js'
import { volleyView, boxesPerShot } from '../libs/volley-view.js'
import { toolArt } from '../fly/tool-art.js'
import { ceiling } from '../libs/height.js'
import { blastSize } from '../libs/crater.js'

const { stone, ice, snow, dirt, oakLog, strippedOak, spruce, moonwood, fir, glowLeaves, leaves, glass, oakPlanks } = blocks
// A small world that applies its own edits at once: flat stone up to y=8.
function arena (build = () => {}) {
  const cells = new Map(), key = (...p) => p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<=8 ? stone.index : -1)
  const world = { edits:[], loaded:()=>true, solid:(x,y,z)=>at(x,y,z)>=0, kindAt:at,
    flammable:(x,y,z)=>at(x,y,z)===oakPlanks.index,
    melt:(x,y,z)=>{ cells.set(key(x,y,z),-1); world.edits.push([x,y,z,0]) },
    place:(x,y,z,kind,turn)=>{ cells.set(key(x,y,z),kind); world.edits.push([x,y,z,0,kind,turn]) } }
  const set = (x,y,z,block) => cells.set(key(x,y,z),block ? block.index : -1)
  build(set)
  const sounds = []
  const game = makeBlast(world,name=>sounds.push(name))
  game.gear.toggleMode(0)
  return { game,world,at,set,sounds }
}
const feet = [.5,9,.5], eye = [.5,10.62,.5]
function shoot (stage,id,way=[1,-.12,0],times=1,seconds=4) {
  const { game } = stage, size = Math.hypot(...way), direction = way.map(n=>n/size)
  game.gear.hold(id)
  let now = game.now || 0
  const path = []
  for (let i=0;i<seconds*60;i++) {
    now += 1000/60
    const click = i<times ? { origin:eye,direction,build:true } : null
    game.update(now,click,feet,eye)
    if (game.volley.shots[0] && !game.volley.shots[0].done) path.push([...game.volley.shots[0].p])
  }
  return path
}
const count = (stage,block) => {
  let n = 0
  for (let x=-5;x<50;x++) for (let y=0;y<30;y++) for (let z=-12;z<12;z++) if (stage.at(x,y,z)===block.index) n++
  return n
}

// Every one can be crafted from gathered materials, drawn, and used in Creative.
const names = new Set(choices.map(r=>r.name))
for (const spell of launchers) {
  assert.ok(names.has(spell.name) && held(spell.id)===spell)
  assert.ok(Object.keys(spell.cost).every(k=>k in sources),spell.id+' costs something that can be gathered')
  assert.ok(spell.range>0 && spell.range<=336)
  const pack = makeGear({},()=>{})
  for (const [k,n] of Object.entries(spell.cost)) pack.stats[k]=n
  assert.ok(pack.craft(choices.findIndex(r=>r.id===spell.id),0),spell.id)
  assert.equal(pack.durability[spell.id],spell.uses)
  pack.toggleMode(1)
  assert.equal(pack.status(spell),'Unlimited')
  const boxes = []
  heldTool((...b)=>boxes.push(b),spell.id,0,0,0,0,0,0,false)
  assert.ok(boxes.length && boxes.length<=16 && boxes.flat().every(Number.isFinite),spell.id)
  assert.match(toolArt(spell.id),/<path/)
}
assert.equal(held('star'),undefined)

// Wands and staffs outreach the rest, and an arc still gets there.
for (const id of ['lavastaff','waterstaff','treewand','fireball','blizzard']) {
  const { range,speed,drop } = held(id)
  assert.ok(range>=240 && speed*speed/drop>range,id)
}

// Shots take time, and stop at their range instead of crossing the world.
for (const spell of launchers) {
  const stage = arena(), path = shoot(stage,spell.id,[1,.02,0],1,.4)
  assert.ok(path.length>12,spell.id+' flies visibly')
  const far = path[10][0]-path[0][0]
  assert.ok(far>1.5 && far<15,spell.id+' moved '+far)
  const drop = path[10][1]-path[0][1]-far*.02
  if (!spell.drop) assert.ok(Math.abs(drop)<.12,spell.id+' ignores gravity')
  else assert.ok(drop<-.02,spell.id+' arcs')
  const sky = arena(), up = shoot(sky,spell.id,[1,3,0],1,14)
  if (!spell.drop) {
    const flown = Math.hypot(...up[up.length-1].map((n,i)=>n-eye[i]))
    assert.ok(flown<=spell.range+1.5 && sky.world.edits.length===0,spell.id+' fades out')
  }
  assert.equal(sky.game.volley.shots.length,0)
}

const after = (id,build,way) => {
  const stage = arena(build)
  shoot(stage,id,way)
  return stage
}
let s = after('fireball',set=>{ for (let z=-3;z<4;z++) set(14,8,z,oakPlanks) })
assert.ok(s.world.edits.some(e=>e[4]==='rough' && blastSize(e)===2))
s = after('rocket')
assert.ok(s.world.edits.some(e=>e[4]==='rough' && blastSize(e)===6))
for (const id of ['cannon','missile','blizzard']) {
  s = arena(set=>{ for (let x=4;x<30;x++) for (let z=-6;z<7;z++) set(x,8,z,oakPlanks) })
  shoot(s,id,undefined,1,1.2)
  assert.ok(s.world.edits.some(e=>e[4]==='rough' && blastSize(e)===launcher(id).r),id)
  assert.equal(s.game.flames.size,0,id+' starts no fire')
}
assert.ok(count(s,ice)+count(s,snow)>40,'a blizzard lines its crater with ice')
s = arena(set=>set(12,9,0,oakPlanks))
shoot(s,'crossbow',[11.5,-1.12,0],1,.8)
assert.ok(s.game.flames.size>0,'a fire bolt lights wood')
s = after('bow',set=>{ set(12,9,0,glass); set(12,10,0,glass) },[11.5,-.4,0])
assert.equal(count(s,glass),1)
s = after('bow')
assert.equal(s.world.edits.length,0,'an arrow does nothing to rock')
s = after('lavastaff')
assert.ok([...s.game.liquids.cells.values()].reduce((n,c)=>n+(c.type==='lava' ? c.level : 0),0)>16,'three blocks of lava')
s = after('waterstaff')
const wet = [...s.game.liquids.cells.values()].reduce((n,c)=>n+(c.type==='water' ? c.level : 0),0)
assert.ok(wet>12 && wet<=24,'three blocks of water, a little of it dried')
s = after('mortar')
assert.ok(count(s,dirt)>15)
s = after('treewand')
assert.ok([oakLog,strippedOak,spruce,moonwood].some(b=>count(s,b)>=4) && [leaves,fir,glowLeaves].some(b=>count(s,b)>12))
s = after('rainbow')
assert.ok(new Set(s.world.edits.map(e=>e[4]).filter(k=>/ruby|tangerine|lemon|lime|teal|blue|violet|pink/.test(blockNames[k]))).size>=5)
s = arena(set=>{ for (let x=8;x<30;x++) for (let y=9;y<16;y++) for (let z=-4;z<5;z++) set(x,y,z,stone) })
shoot(s,'drill',[1,0,0])
for (let x=8;x<17;x++) assert.equal(s.at(x,10,0),-1,'tunnel at '+x)
assert.equal(s.at(24,10,0),stone.index,'and it ends')
s = after('meteor')
assert.ok(s.world.edits.some(e=>e[4]==='rough' && blastSize(e)===16))
// Called under a roof, low or high above, it still comes from the sky and hits
// the roof, not what is below.
for (const top of [13,60]) {
  s = arena(set=>{ for (let x=-20;x<60;x++) for (let z=-20;z<20;z++) set(x,top,z,stone) })
  s.world.roof = () => top+1
  shoot(s,'meteor')
  const hits = s.world.edits.filter(e=>e[4]==='rough')
  assert.ok(hits.length===1 && hits[0][1]===top && blastSize(hits[0])===16,top+' '+JSON.stringify(hits))
}

// Frost stops on the surface of water and lava.
s = arena(set=>{ for (let x=5;x<22;x++) for (let z=-4;z<5;z++) set(x,8,z,null) })
for (let x=5;x<22;x++) for (let z=-4;z<5;z++) s.game.liquids.pour(x,8,z,z<0 ? 'lava' : 'water')
shoot(s,'frost',[1,-.18,0])
assert.ok(count(s,ice)>4 && [...s.world.edits].some(e=>e[4]===blocks.basalt.index))

// Monsters: a missile follows one, frost holds one still and disarms it.
const monster = (p,extra) => ({hostile:true,type:'hopper',home:'m',hp:10,maxHP:10,p,x:p[0],z:p[2],r:.43,height:1.05,staggerReady:0,stunned:0,ready:0,
  warning:0,charge:0,recover:0,exposed:0,recoil:0,hop:0,stride:0,vy:0,yaw:0,goal:0,speed:0,think:1e9,petUntil:0,scared:0,current:[0,0,0],
  grounded:true,sweep:(axis,d)=>d,hurt:0,dead:0,...extra})
s = arena()
let m = monster([14,9,4])
s.game.mobs.animals.push(m)
shoot(s,'missile',[1,0,.08])
assert.ok(m.hp<=6,'chased and hit, '+m.hp)
s = arena()
m = monster([12.5,9,.5],{type:'ember',fuse:9e9})
s.game.mobs.animals.push(m)
shoot(s,'frost',[12,-1,0],1,1)
assert.ok(m.hp<10 && !m.fuse && m.frozen>s.game.now)
// A press on somebody friendly pets them, from the eyes or from behind them.
const tap = (stage,p,more) => {
  const { game } = stage, from = more?.camera || eye, way = [p[0]-from[0],p[1]+.5-from[1],p[2]-from[2]], size = Math.hypot(...way)
  game.update((game.now || 0)+1000,{ origin:eye,direction:way.map(n=>n/size),build:true,...more },feet,eye)
  return game.volley.shots.length
}
const pig = (x,extra) => monster([x,9,.5],{hostile:false,type:'pig',...extra})
for (const more of [{},{build:false,mine:true},{camera:[-4,13,2.5]}]) for (const x of [4.5,12.5]) {
  s = arena()
  m = pig(x)
  s.game.mobs.animals.push(m)
  s.game.gear.hold('meteor')
  assert.equal(tap(s,m.p,more),0,JSON.stringify(more))
  assert.ok(m.petUntil>s.game.now,x+JSON.stringify(more))
}
// Survival has to walk up to it, and still doesn't fire.
s.game.gear.toggleMode(0)
s.game.gear.durability.meteor = 3
s.game.gear.hold('meteor')
m.petUntil = 0
assert.equal(tap(s,m.p),0)
assert.ok(!m.petUntil && /closer/.test(s.game.gear.message))
// A monster is shot at, and so is what lies beyond the fox.
for (const extra of [{hostile:true},{home:'friend',type:'fox'}]) {
  s = arena()
  s.game.mobs.animals.push(m = pig(9.5,extra))
  s.game.gear.hold('bow')
  assert.equal(tap(s,m.p),1)
}
// Fire that is already going passes an animal without hurting it.
s = arena()
shoot(s,'bow',[8,-1.1,0],1,.1)
s.game.mobs.animals.push(m = pig(8.5))
for (let i=0;i<120;i++) s.game.update(s.game.now+1000/60,{ origin:eye,direction:[.99,-.13,0],mine:true },feet,eye)
assert.ok(m.hp===10 && !m.petUntil && s.sounds.filter(n=>n==='bow').length>1)

// A gust at the feet lifts the player, and the landing after it is soft.
s = arena()
shoot(s,'gust',[.01,-1,0],1,.1)
assert.ok(s.game.gear.pull?.[1]>12)
assert.ok(s.game.soft>s.game.now)

// Holding the button keeps the weapon's own pace, and Survival counts shots.
s = arena()
s.game.gear.toggleMode(0)
s.game.gear.durability.bow = 3
shoot(s,'bow',undefined,240,5)
assert.equal(s.game.gear.durability.bow,undefined)
assert.equal(s.sounds.filter(n=>n==='bow').length,3)
assert.match(s.game.gear.message,/out of shots/)

// A guest decides the hit and asks the host to change the world.
s = arena()
const sent = [], flown = []
s.game.coop = { hosting:false,players:new Map(),command () {},cast:c=>sent.push(c),shot:(...shot)=>flown.push(shot) }
shoot(s,'cannon')
assert.equal(s.world.edits.length,0)
assert.deepEqual([sent.length,sent[0].id,flown.length],[1,'cannon',1])
const host = arena()
host.game.now = 100
host.game.volley.strike(sent[0],'guest')
assert.ok(host.world.edits.some(e=>e[4]==='rough'))
// The copies everyone else sees change nothing.
s = arena()
s.game.now = 1
s.game.volley.launch(...flown[0])
shoot(s,undefined,[1,0,0],0)
assert.equal(s.world.edits.length,0)

// Shots go on past the live ground to land that's only drawn, and to far hills.
for (const [id,drawn] of [['treewand',200],['treewand',50],['waterstaff',200],['missile',50]]) {
  const far = arena(), way = [1,.03,0], home = far.world.kindAt
  let near = 96
  far.world.loaded = x => x<near
  far.world.kindAt = (x,y,z) => x<drawn ? home(x,y,z) : undefined
  // Past what is drawn everything counts as solid.
  const solid = far.world.solid
  far.world.solid = (x,y,z) => x>=drawn || solid(x,y,z)
  far.game.ground = x => x>150 ? 40 : 8
  far.set(150,9,0,stone)
  for (let y=9;y<41;y++) far.set(151,y,0,stone)
  if (drawn<96) near = drawn
  shoot(far,id,launcher(id).drop ? [1,.22,0] : way,1,7)
  const does = launcher(id).does, edits = far.world.edits
  if (does==='rock') { assert.ok(edits.some(e=>e[4]==='rough' && e[0]>140),'a far hill takes a blast'); continue }
  if (does==='tree' && drawn===200) { assert.ok(edits.some(e=>e[0]>96),'a tree grows on drawn ground'); continue }
  assert.equal(edits.length+far.game.liquids.cells.size,0,id+' waits')
  near = Infinity
  far.world.kindAt = home
  far.world.solid = solid
  shoot(far,undefined,way,0,.1)
  assert.ok(edits.length+far.game.liquids.cells.size>0,id+' lands once somebody is near')
}

// The treasure survives, nothing is built outside the world or on a player.
s = arena(set=>set(14,8,0,blocks.treasure))
s.game.update(1,null,feet,eye)
for (const spell of launchers) if (!launcher(spell.id).r || ['paint','frost','drill'].includes(spell.does)) s.game.volley.strike({id:spell.id,p:[14,8,0],near:[14,9,0]})
assert.equal(s.at(14,8,0),blocks.treasure.index)
s.game.volley.strike({id:'mortar',p:[0,8,0],near:[0,9,0]})
assert.equal(s.at(0,9,0),-1)
for (const spell of launchers) s.game.volley.strike({id:spell.id,p:[4,ceiling-1,0],near:[4,ceiling,0]})
assert.ok(s.world.edits.every(e=>e[1]<=ceiling))

let boxes = 0
for (const spell of [...launchers,...['star','bomb','clot'].map(launcher)]) {
  const stage = arena()
  stage.game.volley.launch(spell.id,eye,[1,0,0])
  for (const t of [100,300,5000,5100]) {
    stage.game.volley.update(t)
    let n = 0
    volleyView((...b)=>{ n++; assert.ok(b.every(Number.isFinite),spell.id) },stage.game.volley,t)
    boxes = Math.max(boxes,n)
    if (spell.quiet) assert.ok(n<=6,'cheap by the hundred')
  }
}
assert.ok(boxes>5 && boxes<=boxesPerShot,boxes)
console.log('All '+launchers.length+' launchers craft, fly, land, hit, freeze, share and draw as they should')
