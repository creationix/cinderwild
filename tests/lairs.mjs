// The lairs: Harrison's and Jess's own beginnings, that nobody else ever comes across.
import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import { spawn } from 'node:child_process'
import terrain from '../libs/chunk-data.js'
import { cities, lairs, underground, street, middle } from '../libs/cities.js'
import { lands } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { index } from '../libs/height.js'
import { makeTopple } from '../libs/topple.js'
import { makeMorning } from '../libs/morning.js'
import { coats } from '../libs/friend.js'
import { lastSeed, worldSeed, openLayout, beginnings } from '../libs/world-seed.js'

// Each lair takes a while to walk, so they are walked at the same time.
const only = process.argv[2]
if (!only) {
  const codes = await Promise.all(lairs.map(({ id }) => new Promise(done => spawn(process.execPath,[process.argv[1],id],{ stdio:'inherit' }).on('close',done))))
  assert.ok(codes.every(c => c===0))
}

for (const lair of lairs.filter(l => l.id===only)) for (const [seed,land] of [['valley',0],['q7',6],['oak',9]]) {
  const first = 5+(3+underground.indexOf(lair))*lands.length
  const gen = terrain(seed,first+land), { home } = gen, columns = new Map(), city = home.city(), edits = new Set()
  assert.ok(home.id===lair.id && city.kind===lair.id && coats[lair.id])
  assert.equal(gen.land(12,15).id,lands[land].id)
  assert.equal(gen.homes(city.x,city.z).length,0,'nobody lives here')
  function column (x,z) {
    const key = (x>>4)+','+(z>>4)
    if (!columns.has(key)) { const still = []; columns.set(key,{ kinds:gen(x>>4,z>>4,[],[],[],[],still),still:new Set(still) }) }
    return columns.get(key)
  }
  const solid = (x,y,z) => !edits.has([x,y,z].join()) && !!column(x,z).kinds[index(x,y,z)]
  const kindAt = (x,y,z) => (column(x,z).kinds[index(x,y,z)]>>5)-1
  const sea = (x,y,z) => !solid(x,y,z) && column(x,z).still.has(index(x,y,z))
  const at = (u,y,v) => [city.x+u,street+y,city.z+v]

  const { adrift } = makeTopple({ liquids:{ get:(x,y,z) => sea(x,y,z) ? { type:'water',level:8 } : undefined } },{ edits:[],loaded:() => true,solid,kindAt,roof:() => street+90 }), loose = []
  const count = {}
  for (let u=-76;u<=76;u++) for (let v=-66;v<=110;v++) for (let y=-6;y<48;y++) {
    const p = at(u,y,v)
    if (!solid(...p)) continue
    const name = kindAt(...p)
    count[name] = (count[name] || 0)+1
    if (!solid(p[0],p[1]-1,p[2]) && adrift(...p)) loose.push([u,y,v,name].join())
  }
  assert.deepEqual(loose.slice(0,8),[],seed+' '+loose.length)
  if (lair.id==='hollow') {
    assert.ok(count[blocks.lantern.index]>60,'eyes in the walls')
    for (const side of [-5,5]) assert.ok([-6,-5,-4,-3].some(b => kindAt(...at(side,15,84+b))===blocks.magma.index),'the skull is awake')
    assert.equal(kindAt(...at(0,2,-10)),blocks.ruby.index,'a chair in the square')
    assert.ok([20,29,38].every(v => [22,23,24,25,26,27,28].some(u => solid(...at(u,3,v)) && solid(...at(-u,3,v)))),'ribs over the pier')
  } else {
    assert.equal(kindAt(...at(0,23,84)),blocks.ruby.index,'a blood moon over the lake')
    assert.ok(solid(...at(0,34,84)),'on a chain')
    assert.equal(kindAt(...at(0,5,-13)),blocks.ruby.index,'an open coffin')
    assert.equal(kindAt(...at(5,3,-8)),blocks.quartz.index,'guests on the dance floor')
    assert.equal(kindAt(...at(0,12,20)),blocks.lantern.index,'lamps over the pier')
  }

  // From bed to the chair, the end of the pier and out under the sky.
  const stand = (x,y,z) => solid(x,y-1,z) && !solid(x,y,z) && !solid(x,y+1,z)
  const seen = new Set([home.wake.join()]), queue = [home.wake]
  let out
  for (const [x,y,z] of queue) {
    if (y>city.stair.y && Math.hypot(x-city.stair.x,z-city.stair.z)>7) { out ??= [x,y,z]; continue }
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const c of [0,1,-1,-2]) {
      const p = [x+a,y+c,z+b]
      if (Math.hypot(p[0]-city.x,p[2]-city.z-middle)>125 || seen.has(p.join()) || !stand(...p)) continue
      if (c>0 && solid(x,y+2,z) || c<0 && solid(p[0],y+1,p[2])) continue
      seen.add(p.join())
      queue.push(p)
      break
    }
  }
  assert.ok(stand(...home.wake) && kindAt(...home.chest)===blocks.treasure.index)
  assert.ok(out,seed+' has a way out')
  for (const [u,v] of [[0,-4],[0,33],[-24,33],[24,33]]) assert.ok(queue.some(p => Math.hypot(p[0]-city.x-u,p[2]-city.z-v)<3),seed+' reaches '+[u,v])

  const record = { morning:0,keepsake:false,shown:false,sky:false }, fox = { home:'friend',p:home.nest.slice() }
  const game = { apply () {},gear:{ record,durability:{},survival:true,save () {},collect () {} },mobs:{ animals:[fox] },liquids:{ get () {} },booms:{ add () {} } }
  const morning = makeMorning(game,{ solid,loaded:() => true },home), feet = home.wake.map((q,i) => i===1 ? q : q+.5), { story } = morning
  let now = 0
  for (let k=0;k<400;k++) morning.tick(now += 100,feet)
  assert.ok(seen.has([home.x+story.reach[0],home.wake[1],home.z+story.reach[1]].join()),'follows the fox')
  for (let k=0;k<400 && record.morning<2;k++) {
    if (morning.errand) { fox.p = morning.errand.p.slice(); feet.splice(0,3,...fox.p) }
    morning.tick(now += 100,feet)
  }
  assert.equal(record.morning,2)
  assert.ok(morning.open(home.chest,now) && /stair/.test(morning.lead().title),'there is nobody to ask')
  morning.tick(now += 100,out)
  assert.equal(morning.line,story.outside[0])
}

if (only) process.exit()

// Only they begin there, every time, and nobody loses a world of their own.
globalThis.crypto ??= webcrypto
const store = {}
globalThis.localStorage = { getItem:k => store[k] ?? null,setItem:(k,v) => { store[k] = v } }
globalThis.sessionStorage = { getItem:() => null,setItem () {} }
globalThis.location = { hash:'' }
globalThis.history = { replaceState () {} }
const play = name => { store['craft.guest-roster'] = JSON.stringify({ migrated:true,players:[{ name }] }) }
const open = query => worldSeed(new URLSearchParams(query)), kind = seed => terrain(seed,openLayout(seed,false).open).home.id
assert.ok(lairs.every(l => !beginnings.includes(l) && !cities.includes(l)))
play('Pip')
const theirs = open('')
for (let k=0;k<30;k++) assert.ok(!lairs.some(l => l.id===kind(open('new'))))
const pip = lastSeed()
const own = {}
for (const [name,id] of [['Harrison','hollow'],['Jess','court']]) {
  play(name)
  assert.ok(!lastSeed())
  own[name] = open('')
  assert.equal(kind(own[name]),id)
  assert.equal(open(''),own[name],'and goes back to the same one')
  const next = open('new&land=meadow')
  assert.equal(kind(next),id)
  if (id==='court') assert.equal(terrain(next,openLayout(next,false).open).land(12,15).id,'dunes','the desert is on top')
}
play('Pip')
assert.equal(lastSeed(),pip)
assert.ok(theirs)
console.log('Harrison and Jess both wake up at home, and nothing there hangs in the air')
