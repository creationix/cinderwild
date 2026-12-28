import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { blocks } from '../libs/blocks.js'
import { levels, harm, slack } from '../libs/gear.js'
import { pursue, open } from '../libs/combat.js'
import { encounter } from '../libs/guardian.js'

assert.deepEqual(levels,['Easy','Normal','Hard'])
const world = {solid:(x,y,z)=>y<=8,loaded:()=>true,edits:[],kindAt:()=>blocks.dirt.index}
const game = makeBlast(world)
const { gear } = game, stats = game.mobs.stats
gear.survival = true

// A new player starts on Normal. The choice is saved with the player and
// comes back, and a broken save can't set a level that doesn't exist.
assert.equal(gear.level,1)
let saved
gear.bind(null,data => { saved=data })
gear.setLevel(0,1000)
assert.equal(gear.level,0)
assert.equal(saved.level,0)
assert.equal(gear.message,'Monsters · Easy')
gear.setLevel(7,1000)
assert.equal(gear.level,0)
const other = makeBlast(world).gear
other.bind({...saved,level:2})
assert.equal(other.level,2)
other.bind({...saved,level:9})
assert.equal(other.level,2)

// Monsters and guardians cost half a heart on Easy, one on Normal and one
// and a half on Hard. Falls, fire, water and blasts cost the same on all three.
let now = 10000
const lose = (cause,damage=1) => {
  stats.hearts = 5
  stats.immune = 0
  game.mobs.hurtPlayer(now+=5000,damage,cause)
  return 5-stats.hearts
}
for (const [level,cost] of [[0,.5],[1,1],[2,1.5]]) {
  gear.setLevel(level,now)
  assert.equal(lose('guardian'),cost)
  assert.equal(lose('bandit'),cost)
  assert.equal(lose(undefined),cost,'A hit passed on by the host counts as a monster')
  assert.equal(lose('ram',1.5),1.5*cost)
  for (const cause of ['fall','burn','drown','blast']) assert.equal(lose(cause),1)
}
// Creative still takes a quarter.
gear.setLevel(2,now)
gear.survival = false
assert.equal(lose('guardian'),.375)
gear.survival = true

// A monster's warning, its opening and its wait before the next attack all
// stretch on Easy and shrink on Hard.
const clear = () => true, noop = () => {}
const roll = Math.random
try {
  Math.random = () => 0
  const spans = slack.map(give => {
    const ram = {type:'ram',p:[0,0,0],grounded:true,ready:0,slack:give}
    pursue(ram,1000,[0,0,5],5,0,false,clear,noop,noop)
    const warning = ram.warning-1000
    open(ram,1000,1400)
    return [warning,Math.round(ram.exposed-1000)]
  })
  assert.deepEqual(spans,[[1080,2174],[800,1610],[600,1208]])
  // A monster with no level set behaves as on Normal.
  const plain = {type:'ram',p:[0,0,0],grounded:true,ready:0}
  pursue(plain,1000,[0,0,5],5,0,false,clear,noop,noop)
  assert.equal(plain.warning,1800)
} finally { Math.random = roll }

// A guardian's warning is as long as the player's own level makes it.
function warning (level) {
  const hits = []
  const fight = encounter({gear:{survival:true,level,notice:noop},mobs:{hurtPlayer:(t,n,cause) => hits.push([n,cause])}},noop,noop)
  const state = {wins:0,hp:44}
  let length = 0
  for (let t=0;t<4000;t+=10) {
    fight.tick([0,10,0],state,[0,10,3],t)
    if (fight.warn) length += 10
    else if (length) break
  }
  assert.equal(hits.length,1,'Standing still is hit once')
  // Fire that misses never reaches the floor of the arena.
  assert.equal(fight.attack({ignite:true,origin:[0,11.6,3]},[0,-1,0]),true)
  assert.equal(fight.attack({mine:true,origin:[0,11.6,3]},[0,-1,0]),false)
  return length
}
const [easy,normal,hard] = [0,1,2].map(warning)
assert.ok(Math.abs(normal-1100)<=20,'Normal warns for '+normal)
assert.ok(Math.abs(easy-1100*1.35)<=20,'Easy warns for '+easy)
assert.ok(Math.abs(hard-1100*.75)<=20,'Hard warns for '+hard)
const { guardians } = await import('../libs/quest-book.js')
// A tap with the pickaxe cracks rock armor, as holding a finger does.
for (const tap of [{build:true,finger:{}},{mine:true}]) {
  const gear = {survival:true,level:1,held:'pick',notice:noop,wear:noop,count:() => 0}
  const fight = encounter({gear,mobs:{stats:{hearts:5},hurtPlayer:noop}},noop,noop)
  for (let t=0;t<200;t+=20) fight.tick([0,10,0],{wins:2,hp:guardians[2][4]},[.5,10,3.5],t)
  const origin = [.5,11.6,3.5], to = fight.p.map((n,i) => n+[.5,1.6,.5][i]-origin[i]), l = Math.hypot(...to)
  fight.attack({origin,...tap},to.map(n => n/l))
  fight.tick([0,10,0],{wins:2,hp:guardians[2][4]},[.5,10,3.5],220)
  assert.ok(fight.open,'the pickaxe cracks the Colossus')
}
// Every guardian's own move is called out, and hits whoever ignores it once.
for (const [id,moves] of [['cage'],['flood'],['hurl'],['freeze'],['lava'],['cage','hurl','flood','freeze','lava'],['gale'],['coil'],['split']].entries()) {
  const hits = {}, called = {}, stats = {hearts:5}
  const fight = encounter({gear:{survival:true,level:1,notice:noop,count:() => 1},mobs:{stats,hurtPlayer:() => { hits[fight.pattern] = (hits[fight.pattern]||0)+1 }}},noop,noop)
  const state = {wins:id,hp:Math.floor(guardians[id][4]/2)}, start = [.5,10,3.5]
  let last, crust
  for (let t=0;t<60000 && (moves.some(m => !hits[m]) || id===4 && !crust);t+=20) {
    // The gale carries off a player who does nothing about it.
    if (!fight.wind) last = id===4 && last?.[0]>5 ? last : [...start]
    else for (const i of [0,2]) last[i] += fight.wind[i]*.02
    fight.tick([0,10,0],state,last,t)
    if (fight.call && fight.warn) called[fight.pattern] = fight.call
    // The burning floor covers the pools, and holds whoever stands over one.
    if (id===4 && fight.pattern==='lava') last = [5.5,10,5.5]
    if (id===4 && last[0]>5) {
      assert.ok(fight.pattern!=='lava' || !fight.warn || fight.blocks(5,9,5),'a crust covers the pools')
      if (fight.pattern!=='lava') {
        assert.ok(fight.blocks(5,9,5),'and stays under the player')
        fight.tick([0,10,0],state,last = [...start],t+1)
        assert.ok(!fight.blocks(5,9,5),'until they step off')
        crust = true
      }
    }
  }
  if (id===4) assert.ok(crust)
  for (const move of moves) assert.ok(hits[move] && called[move],guardians[id][1]+' '+move+' hits, and says what to do')
}
console.log('Monster levels save, scale hits from monsters and guardians only, and stretch or trim every warning and opening')
