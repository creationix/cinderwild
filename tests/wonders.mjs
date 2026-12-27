import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { launchers } from '../libs/launchers.js'
import { blocks } from '../libs/blocks.js'
import { realmX } from '../libs/realm-place.js'
import { makeWonders, wonderView, wonderBoxes, kinds, lasts, mostWonders } from '../libs/wonders.js'
import { volleyView, boxesPerShot } from '../libs/volley-view.js'

// Flat stone up to Y 8 beyond the lakes, or at home.
function arena (x0) {
  const cells = new Map(), key = (...p) => p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<=8 ? blocks.stone.index : -1)
  const world = { edits:[],loaded:()=>true,solid:(x,y,z)=>at(x,y,z)>=0,kindAt:at,flammable:()=>false,
    melt:(x,y,z)=>{ cells.set(key(x,y,z),-1); world.edits.push([x,y,z,0]) },
    place:(x,y,z,kind)=>{ cells.set(key(x,y,z),kind); world.edits.push([x,y,z,0,kind]) } }
  const sounds = [], sent = [], game = makeBlast(world,n=>sounds.push(n))
  const feet = [x0+.5,9,.5], eye = [x0+.5,10.62,.5]
  let now = 1000
  return { game,world,sounds,sent,feet,eye,get now () { return now },
    run (s,input,each) { for (let i=0;i<s*60;i++) { game.update(now += 1000/60,i ? null : input,feet,eye); each?.() } } }
}
// No launcher but the bow changes anything there, or uses itself up.
for (const { id,does,uses } of launchers) {
  const t = arena(realmX), { gear } = t.game
  if (!gear.survival) gear.toggleMode(0)
  t.game.gear.toggleMode(0)
  gear.hold(id)
  let most = 0
  t.run(4,{ origin:t.eye,direction:[.97,-.2,0],build:true },()=>{
    let n = 0
    volleyView((...b)=>{ n++; assert.ok(b.every(Number.isFinite)) },t.game.volley,t.game.now)
    most = Math.max(most,n)
  })
  assert.ok(most>0 && most<=boxesPerShot*2,id+' '+most)
  assert.equal(t.world.edits.length,0,id+' leaves the ground alone')
  assert.equal(t.game.liquids.cells.size+t.game.flames.size,0,id)
  assert.equal(t.sounds.includes('wonder') || t.sounds.includes('fizzle'),does!=='pierce',id+' '+t.sounds)
  assert.ok(!t.sounds.includes('boom'))
}
// TNT, chained, is a show. Nobody is hurt and creatures float off unharmed.
for (const [x0,magic] of [[realmX,true],[0,false]]) {
  const t = arena(x0), { game } = t
  if (!game.gear.survival) game.gear.toggleMode(0)
  const sent = []
  game.coop = { hosting:true,players:new Map(),command:(...a)=>game.apply(...a),wonder:(...a)=>sent.push(a) }
  for (const d of [3,5]) game.apply('plant',[x0+d,9,0])
  game.apply('light',[x0+3,9,0])
  const hearts = game.mobs.stats.hearts
  t.run(4)
  assert.equal(game.charges.length,0)
  assert.equal(t.world.edits.length>0,!magic)
  assert.equal(game.mobs.stats.hearts===hearts,magic,'hearts '+game.mobs.stats.hearts)
  assert.equal(sent.length,magic ? 2 : 0,'everyone sees it')
  assert.equal(game.wonders.list.length+(magic ? 0 : 1)>0,true)
  t.run(6)
  assert.equal(game.wonders.list.length,0)
}
// A long fall blooms and throws you back up.
{
  const t = arena(realmX), { game } = t
  if (!game.gear.survival) game.gear.toggleMode(0)
  const hearts = game.mobs.stats.hearts
  game.update(1100,null,t.feet,t.eye,{ fall:70,p:[realmX,8,0],wetCheck:[...t.feet] })
  assert.equal(game.mobs.stats.hearts,hearts)
  assert.ok(game.gear.pull[1]>t.feet[1]+3)
  assert.equal(t.world.edits.length,0)
  assert.equal(game.wonders.list[0].kind,'grand')
}
// Every kind stays inside its share of the batch, for its whole life.
const w = makeWonders()
for (const kind of [...kinds,'grand']) {
  w.reset()
  for (let i=0;i<mostWonders+2;i++) w.add([realmX+i,9,i],i+1,0,kind)
  assert.equal(w.list.length,mostWonders)
  let most = 0
  for (let at=0;at<lasts;at+=120) {
    let n = 0
    wonderView((...b)=>{ n++; assert.ok(b.every(Number.isFinite),kind) },w,[realmX,10,9],at)
    most = Math.max(most,n)
  }
  assert.ok(most>20 && most<=wonderBoxes,kind+' '+most+' of '+wonderBoxes)
}
const seen = new Set()
for (let i=0;i<200;i++) seen.add(w.add([realmX+i*3,9,i*7],2,0))
assert.equal(seen.size,kinds.length,'all of them turn up')
assert.equal(w.add([5,6,7],2,0),w.add([5,6,7],2,9),'the same for everyone')
console.log('Beyond the lakes nothing explodes')
