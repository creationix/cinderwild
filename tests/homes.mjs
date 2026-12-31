// A wrecked home changes what its people say, and who saw it matters.
import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { first } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { settlementLife } from '../libs/town.js'

const gen = terrain('valley',first+10)
function scene () {
  const chunks = new Map(), edits = new Map(), notices = []
  const voxel = (x,y,z) => {
    const id = [x,y,z].join()
    if (edits.has(id)) return edits.get(id)
    const c = (x>>4)+','+(z>>4)
    if (!chunks.has(c)) chunks.set(c,gen(x>>4,z>>4,[],[],[],[]))
    return y<0 || y>90 ? 0 : chunks.get(c)[index(x&15,y,z&15)]
  }
  const world = { loaded:() => true,solid:(x,y,z) => !!voxel(x,y,z),kindAt:(x,y,z) => (voxel(x,y,z)>>5)-1 }
  const gear = { survival:true,stats:{},version:0,notice:t => notices.push(t),gem () {} }
  const game = { now:1000,gear,look:{ name:'Kit' },mobs:{ animals:[] },quest:{ chapter:() => 0,state:{ tasks:0 } } }
  const town = game.town = settlementLife(game,world,gen)
  const square = town.find(0,[14,9,20])
  const run = (ms = 6000,hour = 10,at = [square.x,square.y,square.z]) => { for (const end = game.now+ms;game.now<end;) town.tick(game.now += 500,at,hour) }
  run()
  const lots = gen.homes(square.x,square.z)
  const boom = (s,r) => {
    // Houses come in all sizes. A big enough blast takes all of any of them.
    const { r:wide,h:tall } = r>5 && s.plan || { r,h:r }
    for (let a=-wide;a<=wide;a++) for (let b=-r;b<=tall;b++) for (let c=-wide;c<=wide;c++) if (r>5 || Math.hypot(a,b,c)<=r) edits.set([s.x+a,s.y+2+b,s.z+c].join(),0)
    town.disaster([s.x,s.y+2,s.z],r)
    town.homes.blast([s.x,s.y+2,s.z],r)
  }
  // Someone standing up in the open, high over the roofs, so that nothing is in the way.
  const over = s => (s.plan?.h ?? 10)+4
  const stand = (slot,s,up = over(s)) => {
    const m = { type:'villager',resident:slot,town:town.towns[0],home:town.towns[0].name+'/'+slot,p:[s.x+12.5,s.y+up,s.z+.5],r:.3 }
    game.mobs.animals.push(m)
    return m
  }
  const talk = slot => town.chat.meet({ resident:slot,home:town.towns[0].name+'/'+slot })
  const reply = pattern => {
    const i = town.chat.current.answers.findIndex(([label]) => pattern.test(label))
    assert.ok(i>=0,pattern+' in '+town.chat.current.answers.map(a => a[0]))
    town.chat.choose(i)
  }
  return { world,game,town,edits,notices,run,lots,boom,stand,talk,reply,line:() => town.chat.current.line,name:slot => town.name(town.towns[0],slot),
    key:k => town.towns[0].key+'#'+k,eyes:(s,up = over(s)) => { game.eye = [s.x+2.5,s.y+up,s.z+.5] } }
}

// Two players called Kit: nobody can say which one, so neither is accused.
{
  const t = scene(), s = t.lots[1]
  t.stand(1,s)
  t.eyes(s)
  t.game.coop = { players:new Map([['b',{ look:{ name:'Kit' },feet:[0,0,0],eye:[0,0,0] }]]) }
  t.town.homes.deed([s.x,s.y+2,s.z])
  t.boom(s,6)
  t.run()
  assert.equal(t.town.homes.records[t.key(1)].by,'One of the Kits')
}

// Watched by the owner: they say so, and an apology changes it.
{
  const t = scene(), s = t.lots[1]
  t.stand(1,s)
  t.eyes(s)
  t.talk(1)
  assert.ok(!/home/.test(t.line()))
  t.town.homes.deed([s.x,s.y+2,s.z])
  t.boom(s,2)
  t.run()
  assert.deepEqual(t.town.homes.records,{},'a small hole is not a wreck')
  t.town.homes.deed([s.x,s.y+2,s.z])
  t.boom(s,6)
  t.run()
  const r = t.town.homes.records[t.key(1)]
  assert.equal(r.by,'Kit')
  assert.deepEqual(r.saw,[t.town.towns[0].key+'/1'])
  assert.match(t.notices.at(-1),new RegExp('^'+t.name(1)+'.*’s home is wrecked · '+t.name(1)+' saw you$'))
  assert.match(t.town.towns[0].news[0],/saw Kit do it/)
  t.talk(1)
  assert.match(t.line(),/watched you wreck my home/)
  assert.ok(t.town.chat.current.answers.length<=4)
  t.reply(/in my way/)
  t.reply(/You’re right/)
  assert.match(t.line(),/I heard you/)
  assert.ok(r.sorry)
  t.talk(1)
  assert.match(t.line(),/still sleeping under the stars/)
  // Once said, they still have work and stories to talk about.
  t.talk(1)
  assert.ok(!/stars\./.test(t.line()))
  t.reply(/subject|yourself/)
  // Built back on the same spot, in any shape.
  t.town.homes.built([s.x,s.y+2,s.z])
  const { r:wide,h:tall } = s.plan
  for (let a=-wide;a<=wide;a++) for (let c=-wide;c<=wide;c++) for (let b=1;b<=tall/2;b++) t.edits.set([s.x+a,s.y+b,s.z+c].join(),(blocks.oakPlanks.index+1)<<5|24)
  t.run()
  assert.ok(r.mended)
  t.talk(1)
  assert.match(t.line(),/We’re even/)
}
// Seen by a neighbor. The owner has heard, and the neighbor has an opinion.
{
  const t = scene(), s = t.lots[2]
  t.stand(4,s)
  t.eyes(s)
  t.town.homes.deed([s.x,s.y+2,s.z])
  t.boom(s,6)
  t.run()
  t.talk(2)
  assert.ok(t.line().includes(t.name(4)+' says it was you'))
  t.reply(/wasn’t me/)
  assert.match(t.line(),/never lied to me/)
  t.reply(/It was me/)
  assert.ok(t.town.homes.records[t.key(2)].sorry)
  assert.equal(t.town.homes.records[t.key(2)].saw.length,1)
  t.town.homes.records[t.key(2)].sorry = undefined
  t.talk(4)
  assert.ok(t.line().startsWith('I saw what you did to '+t.name(2)+'’s home'))
  t.reply(/put it right/)
  // To someone else, it is a warning about Kit.
  t.game.look = { name:'Ada' }
  t.talk(2)
  assert.ok(t.line().includes(t.name(4)+' saw Kit do it'))
  assert.equal(t.town.decide(0,'home',2,[s.x,s.y,s.z],'Ada'),'That isn’t yours to answer for')
}
// Behind a hill nobody sees, at night nobody is up, and owning up still counts.
{
  const t = scene(), s = t.lots[3]
  const m = t.stand(3,s)
  t.eyes(s)
  m.p[1] = 2
  t.town.homes.deed([s.x,s.y+2,s.z])
  t.boom(s,6)
  t.run(6000,23)
  assert.deepEqual(t.town.homes.records[t.key(3)].saw,[])
  t.talk(3)
  assert.match(t.line(),/^I woke up .* Nobody saw who did it/)
  t.reply(/It was me/)
  assert.match(t.line(),/Thank you for telling me/)
}
// A chain of blasts and a fire carry the blame along, but a storm has its own.
{
  const t = scene(), s = t.lots[0]
  t.stand(0,s)
  t.eyes(s)
  t.town.homes.deed([s.x+9,s.y+2,s.z])
  t.town.homes.blast([s.x+7,s.y+2,s.z],4)
  t.game.now += 40000
  t.town.homes.blast([s.x+2,s.y+2,s.z],4)
  t.game.now += 40000
  t.boom(s,6)
  t.run()
  assert.equal(t.town.homes.records[t.key(0)].by,'Kit')
  const u = scene()
  u.town.homes.deed([s.x,s.y+2,s.z])
  u.town.homes.deed([s.x,s.y+2,s.z],undefined,true)
  u.boom(s,6)
  u.run()
  u.talk(0)
  assert.match(u.line(),/The storm took my home/)
}
// A hermit stays beside the ruin. Saves and guests carry all of it.
{
  const t = scene(), mill = t.town.find(2,[14,9,20]), s = { x:mill.x,y:mill.y-1,z:mill.z }, at = [mill.x,mill.y,mill.z]
  t.game.eye = [s.x+2.5,s.y+22,s.z+.5]
  t.game.mobs.animals.push({ type:'villager',place:mill,home:'@'+mill.key,p:[s.x+9.5,s.y+22,s.z+.5],r:.3 })
  t.town.homes.deed([s.x,s.y+3,s.z])
  t.boom({ ...s,y:s.y+4 },7)
  t.run(6000,10,at)
  assert.ok(!t.town.gone(mill.key))
  t.town.chat.meet({ role:2,place:mill,home:'@'+mill.key })
  assert.match(t.line(),/watched you wreck my home/)
  t.reply(/I’m sorry/)
  const copy = settlementLife(t.game,t.world,gen)
  copy.receive(structuredClone(t.town.shared))
  assert.deepEqual(copy.shared,t.town.shared)
  let saved
  t.town.bind({ towns:t.town.towns,homes:t.town.homes.records },d => saved = d)
  t.run(1000,10,at)
  t.town.decide(0,'home',6,at,'Kit')
  assert.ok(saved.homes[mill.key].sorry)
  copy.receive({ towns:[],homes:{ a:{ by:5,saw:[] },b:null,c:{ by:'Kit',saw:'x' } } })
  assert.deepEqual(copy.homes.records,{})
}
console.log('Wrecked homes, who saw it, owning up, storms, rebuilding and saving passed')
