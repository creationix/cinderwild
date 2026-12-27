import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { blocks } from '../libs/blocks.js'
import { maxHearts, enemyHealth } from '../libs/mobs.js'
import { makeSweep } from '../libs/player.js'
import { makeTread } from '../libs/tread.js'
import { knock } from '../libs/combat.js'

const kinds = new Uint8Array(8192)
kinds.fill(blocks.grass.index + 1, 8*256, 9*256)
const occupancy = new Uint32Array(256).fill(511)
const world = {
  columns: new Map([['0,0', { kinds, occupancy }]]),
  solid: (x,y,z) => y <= 8,
  loaded: () => true,
  edits: [],
  rebuild () {}
}
const game = makeBlast(world)
game.night = true
const { stats, animals } = game.mobs
const eye = [14.5,10.62,23.5], feet = [14.5,9,23.5]
const tick = (now, input = null) => game.update(now, input, feet, eye)
tick(0)
const hopper = animals.find(m => m.type === 'hopper')
assert.ok(hopper)
hopper.loot=1
let warning = false, now = 0
for (; now < 10000 && stats.hearts === maxHearts; now += 50) {
  tick(now)
  if (hopper.warning) warning = true
}
assert.ok(warning)
assert.equal(stats.hearts, maxHearts-1)
const strike = () => {
  const delta = hopper.p.map((v,i) => v-eye[i]+(i === 1 ? .55 : 0))
  tick(now, { mine:true, origin:eye, direction:delta.map(v => v/Math.hypot(...delta)) })
}
strike()
assert.equal(hopper.hp, 5)
now += 100
strike()
assert.equal(hopper.hp, 5, 'cooldown')
// Swings land whether it is walking, winding up or in the air, and the third
// in a row throws it.
let thrown = false
const began = now
while (!hopper.dead && now<began+4000) {
  now += 50
  strike()
  if (hopper.push && Math.hypot(...hopper.push)>6) thrown = true
}
assert.ok(hopper.dead,'held swings win')
assert.ok(thrown,'a heavy swing throws it')
assert.equal(game.drops.length, 1)
assert.equal(game.drops[0].item, 'gem')
assert.equal(game.mining, null)
tick(now+600)
assert.ok(!animals.includes(hopper))
if (game.drops.length) {
  const p = game.drops[0].p
  feet[0] = p[0]+.5
  feet[2] = p[2]+.5
  tick(now+800)
}
assert.equal(stats.hearts, maxHearts)
assert.equal(stats.gems, 1)
game.rebuild()
assert.equal(stats.gems, 0)
feet[0] = eye[0] = 14.5
feet[2] = eye[2] = 23.5
tick(12000)
const second=animals.find(m=>m.type==='hopper')
second.loot=0
game.mobs.frighten([14,9,13],12001)
assert.ok(second.dead)
assert.equal(game.drops.length,0)
game.rebuild()
for (let t=0; t<25000 && !stats.respawn; t+=50) tick(t)
assert.ok(stats.respawn)
assert.equal(stats.hearts, 0)
console.log('Chase, warning, damage, cooldown, drops, healing and defeat passed')

game.rebuild()
game.night = true
feet.splice(0,3,14.5,9,23.5)
eye.splice(0,3,14.5,10.62,23.5)
tick(30000)
const enemy = animals.find(m=>m.type==='hopper')
enemy.p.splice(0,3,14.5,9,22)
enemy.ready = 0
enemy.grounded = true
enemy.think = Infinity
tick(30050)
assert.ok(enemy.warning)
game.gear.toggleMode(30100)
for (now=30100; now<31500; now+=50) {
  tick(now)
  assert.equal(enemy.warning,0)
  assert.equal(enemy.charge,0)
}
assert.equal(stats.hearts,maxHearts)
assert.ok(game.mobs.interact([14.5,9.5,23.5],[0,0,-1],null,now))
assert.equal(enemy.hp,5)
assert.equal(enemy.angry,true)
for (;now<35000 && stats.hearts===maxHearts;now+=50) tick(now)
assert.equal(stats.hearts,maxHearts-.25)
console.log('Creative cancels unprovoked attacks and allows retaliation after a direct hit')
enemy.p.splice(0,3,14.5,9,7.5)
enemy.recoil = enemy.charge = enemy.warning = enemy.speed = 0
enemy.yaw = enemy.goal = 0
enemy.moving = false
enemy.think = Infinity
tick(now)
assert.equal(enemy.moving,false)
game.gear.toggleMode(now+50)
tick(now+50)
assert.equal(enemy.angry,true)
assert.equal(enemy.moving,true)
assert.ok(enemy.speed > 0)
game.gear.toggleMode(now+100)
tick(now+100)
assert.equal(enemy.angry,true)
assert.equal(enemy.charge,0)
console.log('Anger survives mode changes and extends pursuit in Survival')

// Run full movement, attack and weapon loops at several frame rates.
function arena () {
  const game = makeBlast({...world,edits:[]})
  game.night = true
  const pos = [14.5,9,23.5], view = [14.5,10.62,23.5]
  game.update(0,null,pos,view)
  const { animals,stats,gear } = game.mobs, m = animals[0]
  animals.length = 1
  for (const home of ['a','b']) {
    const p = [...m.p], sweep = makeSweep(world.solid,p,[-.3,0,-.3],[.3,.9,.3])
    animals.push({...m,home,p,sweep,tread:makeTread(world.solid,p,sweep),current:[0,0,0]})
  }
  gear.durability.sword = 64
  gear.hold('sword')
  const place = (m,type,x,z) => {
    Object.assign(m,{type,hp:enemyHealth[type],ready:0,recover:0,stunned:0,grounded:true,yaw:0,goal:0,loot:0})
    m.p.splice(0,3,x,9,z)
  }
  return { game,pos,view,animals,stats,m,place,toward:m => {
    const v = m.p.map((n,i)=>n-view[i]+(i===1 ? .5 : 0)), d = Math.hypot(...v)
    return v.map(n=>n/d)
  } }
}
function duel (type,dodge,dt) {
  Math.random = () => .9 // no second go
  const { game,pos,view,animals,stats,m,place,toward } = arena()
  animals.length = 1
  place(m,type,14.5,20.5)
  let warning = false
  for (let t=dt;t<=2300;t+=dt) {
    if (dodge && warning && t>=200 && t<700) {
      const axis = type==='bandit' ? 2 : 0
      view[axis] = pos[axis] += 5*dt/1000
    }
    game.update(t,null,pos,view)
    if (m.warning) warning = true
    if (stats.hearts<maxHearts || m.exposed>t) {
      assert.ok(warning)
      assert.equal(stats.hearts===maxHearts,dodge,type+' dodge at '+dt+'ms')
      if (dodge) {
        const way = toward(m), hp = m.hp
        assert.ok(game.mobs.interact(view,way,null,t+50,false,9))
        assert.equal(m.hp,hp-4,'a counter does double')
        assert.equal(m.exposed,0)
      }
      return
    }
  }
  assert.fail(type+' never resolved its attack')
}
for (const type of ['hopper','ram','bandit']) for (const dt of [16,50,100]) {
  duel(type,false,dt)
  duel(type,true,dt)
  // Holding the sword on it wins, sooner or later.
  const { game,pos,view,animals,m,place,toward } = arena()
  animals.length = 1
  place(m,type,14.5,21)
  let t = dt
  for (;t<6000 && !m.dead;t+=dt) game.update(t,{origin:view,mine:true,direction:toward(m)},pos,view)
  assert.ok(m.dead,type+' falls to a held sword at '+dt+'ms')
}
console.log('Dodges, counters and a held sword passed at 16, 50 and 100 ms')

// A sword catches everything in front, and nothing behind.
{
  const { game,view,animals,m,place,toward } = arena()
  const [,a,b] = animals
  place(m,'ram',14.5,21.5)
  place(a,'ram',15.7,21.6)
  place(b,'ram',14.5,25)
  game.mobs.interact(view,toward(m),null,1000,false,9)
  assert.deepEqual([m,a,b].map(m=>m.hp),[8,9,10])
}
// A slash that lands on a friend starts a fight between them, until the
// player hits one of them.
{
  const { game,pos,view,animals,m,place,toward } = arena()
  const [,a] = animals
  animals.length = 2
  game.town = { victory () {}, fallen () {}, tick () {}, near () {}, folk:()=>[] }
  place(m,'bandit',14.5,21.4)
  place(a,'ram',15.3,22.4)
  a.ready = Infinity
  let t = 0
  for (;t<2500 && a.foe!==m;t+=50) game.update(t,null,pos,view)
  assert.equal(a.foe,m,'the ram turns on the bandit')
  assert.ok(a.hp<10)
  a.ready = 0
  const hearts = m.hp
  pos[0] = view[0] = 24
  for (;t<9000 && !m.dead && m.hp===hearts;t+=50) game.update(t,null,pos,view)
  assert.ok(m.hp<hearts,'and hits back')
  assert.equal(m.foe,a)
  strikeAt(a)
  assert.ok(!a.foe,'a blow from the player takes its mind off it')
  function strikeAt (m) { game.mobs.interact(view,toward(m),null,t+400,false,20) }
}
// A heavy swing throws one into another.
{
  const { game,pos,view,animals,m,place } = arena()
  const [,a] = animals
  animals.length = 2
  place(m,'hopper',14.5,21.5)
  place(a,'bandit',14.5,19.6)
  m.ready = a.ready = Infinity
  knock(m,view,9)
  for (let t=0;t<600;t+=16) game.update(t,null,pos,view)
  assert.ok(a.hp<8 && a.foe===m,'bowled over, and cross about it')
}
console.log('Wide swings, monsters turning on each other and bowling them over passed')
// At night one that hasn't seen the player comes looking, but not between waves
// and not in Creative.
function prowl (start,creative) {
  const { game,pos,view,animals,m,place } = arena()
  animals.length = 1
  game.town = { victory () {}, fallen () {}, tick () {}, near () {}, folk:()=>[] }
  if (creative) game.mobs.gear.toggleMode(0)
  place(m,'ram',14.5,0.5)
  m.ready = Infinity
  const far = () => Math.hypot(m.p[0]-pos[0],m.p[2]-pos[2]), before = far()
  for (let t=start;t<start+4000;t+=50) { animals.length = 1; game.update(t,null,pos,view) }
  return before-far()
}
assert.ok(prowl(70000)>4,'it closes in')
assert.ok(prowl(70000+45000)<4,'a rest between waves')
assert.ok(prowl(70000,true)<4,'Creative is left alone')
console.log('Monsters come looking at night, in waves')
