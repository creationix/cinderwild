// Wreck enough of a village and its people come after you, until it is built
// back. A fed fox fights monsters. Nothing burns beyond the lakes.
import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { blocks } from '../libs/blocks.js'
import { settlementLife } from '../libs/town.js'
import { adventure } from '../libs/quest.js'
import { cities } from '../libs/cities.js'
import { hearth } from '../libs/hearths.js'
import { friendId } from '../libs/friend.js'
import { furious } from '../libs/mobs.js'
import { manners, cityFolk } from '../libs/manners.js'
import { lands } from '../libs/lands.js'
import { comet } from '../libs/comet.js'
import { village } from './support/village.mjs'
import { realmX } from '../libs/realm-place.js'

const columns = new Map(), kinds = new Uint8Array(8192).fill(blocks.grass.index+1,8*256,9*256), occupancy = new Uint32Array(256).fill(511)
for (let i=-6;i<8;i++) for (let j=-6;j<8;j++) columns.set(i+','+j,{ kinds,occupancy })
const loaded = (x,z) => columns.has((x>>4)+','+(z>>4)) || Math.abs(x-realmX)<100
function scene () {
  const world = { columns,loaded,edits:[],rebuild () {},place () {},kindAt:() => -1,solid:(x,y) => y<=8 }
  const game = makeBlast(world), town = game.gear.town = game.town = settlementLife(game,world,village())
  game.look = { name:'Kit' }
  const badges = [], quest = game.quest = adventure(game,world,{ tower () {},home:() => [0,-90,0],gate () {} },() => {})
  const feet = [22.5,9,24.5], eye = [22.5,10.62,24.5], hits = []
  let now = 0
  const run = (ms,each) => { for (const end = now+ms;now<end;) { now += 50; each?.(); eye.splice(0,3,feet[0],feet[1]+1.62,feet[2]); game.update(now,null,feet,eye) } }
  // Everybody in it has been met.
  town.tick(0,[13,9,15],10)
  return { game,town,quest,badges,feet,eye,hits,run,get now () { return now },people:() => game.mobs.animals.filter(m => m.town && !m.dead) }
}
const wreck = by => ({ by,storm:false,night:false,saw:[],left:0 })

for (const survival of [true,false]) {
  const t = scene(), { stats,gear } = t.game.mobs, [v] = t.town.towns
  if (gear.survival!==survival) gear.toggleMode(0)
  t.run(2000)
  assert.ok(t.people().length>=4 && t.people().every(m => !m.hostile))
  const { records } = t.town.homes
  records[v.key+'#0'] = wreck('Kit')
  records[v.key+'#1'] = wreck('Kit')
  records[v.key+'#2'] = wreck('Bea')
  t.run(1500)
  assert.ok(t.people().every(m => !m.hostile),'two homes are forgiven, and each player answers for their own')
  records[v.key+'#2'].by = 'Kit'
  t.run(1000)
  assert.ok(t.people().every(m => m.hostile && m.hp===furious))
  assert.deepEqual([...new Set(t.people().map(m => m.type))].sort(),['archer','bandit'])
  assert.equal(t.town.refuge(t.feet),null,'nobody wakes up among them')
  let least = 5
  t.run(20000,() => { least = Math.min(least,stats.hearts) })
  assert.equal(least,0,(survival ? 'Survival' : 'Creative')+': they fight to win')
  assert.equal(stats.cause,'villager')
  assert.ok(t.people().every(m => m.hp===furious),'and not each other')
  // One built back, and they put their swords away.
  records[v.key+'#1'].mended = true
  t.run(1500)
  assert.ok(t.people().length && t.people().every(m => !m.hostile && m.type==='villager' && m.hp===2))
  // Killing one is still a loss to the village.
  records[v.key+'#1'].mended = false
  stats.respawn = 1e9
  t.run(1000)
  const m = t.people()[0], defenses = v.defenses
  t.game.mobs.wound(m,99,t.now)
  assert.ok(v.gone.includes(m.resident) && v.defenses===defenses)
}
// A friend who did nothing is left alone.
{
  const t = scene(), [v] = t.town.towns
  for (const k of [0,1,2]) t.town.homes.records[v.key+'#'+k] = wreck('Bea')
  t.run(15000)
  assert.ok(t.people().some(m => m.hostile))
  assert.equal(t.game.mobs.stats.hearts,5)
}
// Every land has its own way of talking, and so do the cities below.
for (const id of [...lands,...cities].map(l => l.id)) {
  const w = manners[id], all = [...w.hello,...w.life,...w.strange,w.road,w.quiet,w.wait]
  assert.ok(all.length===12 && all.every(s => s.length>5 && s.length<130 && !s.includes("'")),id)
}
assert.equal(new Set(Object.values(manners).flatMap(w => [...w.hello,...w.life,...w.strange,w.road,w.quiet,w.wait])).size,12*15)
for (let i=0;i<6;i++) assert.equal(cityFolk(i).length,5)
// The same person says other things in the dunes than under them.
for (const [y,way] of [[9,manners.dunes],[-81,manners.lamps]]) {
  const t = scene(), [v] = t.town.towns, { chat } = t.town
  t.game.land = () => ({ id:'dunes' })
  v.y = y
  t.town.tick(t.now+1000,[v.x,y,v.z],10)
  chat.meet({ resident:1,home:v.name+'/1' })
  assert.ok(chat.current.line.startsWith(way.hello[1]),chat.current.line)
  chat.choose(chat.current.answers.findIndex(a => /subject/.test(a[0])))
  chat.choose(chat.current.answers.findIndex(a => /yourself/.test(a[0])))
  assert.ok(chat.current.line.startsWith(way.life[1]) && chat.current.line.includes(cityFolk(1)[2])===(y<0),chat.current.line)
}

// The fox: hungry it only warns, fed it fights, and its meal wears off.
{
  const t = scene(), { mobs,gear } = t.game, home = hearth('meadow')
  t.game.home = home
  // The sun would burn the monster before the fox got to it.
  t.game.sun = [0,-1,0]
  t.feet.splice(0,3,70.5,9,70.5)
  t.run(1500)
  const fox = () => mobs.animals.find(m => m.home===friendId)
  assert.ok(fox())
  const pet = () => {
    const f = fox(), from = [f.p[0],f.p[1]+4,f.p[2]]
    f.petUntil = 0
    mobs.interact(from,[0,-1,0],null,t.now,false,24,m => m===f)
  }
  pet()
  assert.ok(!fox().fed)
  assert.match(gear.message,/hungry/)
  const foe = () => {
    mobs.animals.push(Object.assign(structuredClone({ ...fox(),sweep:0,tread:0 }),{ sweep:() => 0,tread:{ settle () {},walk:() => 0,down () {},lift:0 },
      type:'bandit',home:'foe'+t.now,friend:false,fed:false,hostile:true,hp:12,maxHP:12,r:.43,height:1.89,loot:0,p:[t.feet[0]+4,9,t.feet[2]],tactical:true }))
    return mobs.animals.at(-1)
  }
  let m = foe()
  mobs.stats.immune = 1e9
  t.run(4000)
  assert.equal(m.hp,12,'a hungry fox does not fight')
  m.dead = 1
  gear.collect('Pumpkin',t.now)
  pet()
  assert.ok(fox().fed && !gear.count('Pumpkin'))
  m = foe()
  t.run(9000)
  assert.ok(m.dead || m.hp<=6,'a fed fox does: '+m.hp)
  assert.ok(!fox().dead)
  mobs.animals.splice(mobs.animals.indexOf(m)>>>0,1)
  t.run(600000)
  assert.ok(!fox().fed)
}
// Air lasts five times as long in Creative.
for (const [survival,seconds] of [[true,10],[false,50]]) {
  const t = scene(), { stats,gear } = t.game.mobs
  if (gear.survival!==survival) gear.toggleMode(0)
  t.game.liquids.underwater = () => true
  t.run((seconds-1)*1000)
  assert.ok(stats.air>0 && stats.hearts===5)
  t.run(3000)
  assert.ok(!stats.air && stats.hearts<5)
}
// No records for falls, heights and landings there, and no fire.
{
  const t = scene(), { record } = t.game.gear, { stats } = t.game.mobs
  t.game.comet = .8
  const land = p => t.quest.event('impact',{ x:p[0],y:p[1],z:p[2],radius:30 })
  const there = [realmX+.5,600,.5]
  t.quest.tick(5000,there,0)
  t.quest.tick(6000,[realmX+.5,-40,.5],0)
  land(there)
  assert.deepEqual(record.badges,[])
  stats.burning = 1e9
  t.feet.splice(0,3,realmX+.5,9,.5)
  t.run(200)
  assert.equal(stats.burning,0)
  assert.equal(stats.hearts,5)
  t.quest.tick(9000,[70,600,70],0)
  land([70,9,70])
  assert.deepEqual([...record.badges].sort(),['comet','crater','high'])
  const seen = [], hues = [1,2,3]
  for (const first of [false,true]) comet((...a) => seen.push(a),1,1234,0,-1.62,first ? 0 : 6,[0,0,1],first,hues)
  assert.ok(seen.length>60 && seen.every(a => hues.includes(a[6]) && a.slice(0,6).every(Number.isFinite)))
}
console.log('Angry villages, ways of talking, a fed fox, longer breath and a world without fire passed')
