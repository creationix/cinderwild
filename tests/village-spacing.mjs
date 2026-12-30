import assert from 'node:assert/strict'
import terrain from '../libs/chunk-data.js'
import { atlas } from '../libs/places.js'
import { lands } from '../libs/lands.js'
import { makeBlast } from '../libs/blast.js'
import { settlementLife } from '../libs/town.js'

// Villages are spread out, about one to a land, in every kind of tall world.
const first = 5+2*lands.length
const list = (gen,r,order = 1) => {
  const found = []
  for (let i=-r;i<=r;i++) for (let j=-r;j<=r;j++) for (const s of gen.sites(i*order,j*order)) if (s.type===-2) found.push(s)
  return found
}
let count = 0
for (const [k,seed] of ['valley','craft','abc','q1','q2','q3'].entries()) {
  const open = first+(k*5)%lands.length, gen = terrain(seed,open), all = list(gen,24)
  assert.ok(all.length>=7 && all.length<=32,seed+' has '+all.length)
  for (const a of all) {
    for (const b of all) if (a!==b) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=250,seed+': '+[a.x,a.z]+' is close to '+[b.x,b.z])
    assert.deepEqual(gen.market(a.x,a.z),a)
    assert.equal(gen.homes(a.x,a.z)[0].land,gen.land(a.x,a.z).id)
  }
  assert.ok(Math.min(...all.map(s=>Math.hypot(s.x-14,s.z-20)))<180,seed+' starts near one')
  // Whichever way they are come upon.
  const at = v => v.map(s=>[s.x,s.y,s.z].join()).sort().join(' ')
  if (k<2) assert.equal(at(list(terrain(seed,open),24,-1)),at(all),seed+' order')
  // The quick search for a village agrees with the thorough one.
  const places = atlas(gen), quick = places.nearest([700,8,-300],p=>p.kind==='village',18,Infinity,true)
  assert.equal(quick.key,places.nearest([700,8,-300],p=>p.kind==='village').key)
  count += all.length
}

// A save from when they stood wall to wall.
const gen = terrain('abc',first), [real,other] = list(gen,24), home = p => 'village:'+p.x+','+p.z
const world = { solid:(x,y)=>y<9,loaded:()=>true,edits:[],rebuild () {} }
const game = makeBlast(world), town = settlementLife(game,world,gen)
const old = (x,y,z,name) => ({ x,y,z,name,key:'village:'+x+','+z,level:2,given:0,orders:3,path:[1,0],news:[],gone:[1] })
town.bind({ towns:[old(real.x+190,9,real.z,'Foxwick'),old(real.x,real.y+1,real.z,'Rowanmere'),old(real.x-190,9,real.z,'Mistfall'),{ ...old(5000,-80,40,'Kilnhold'),key:'city:5000,40' }],letter:{ to:'village:'+(real.x-190)+','+real.z,from:home(real) } },() => {})
assert.deepEqual(town.towns.map(t=>t.name),['Foxwick','Rowanmere','Kilnhold'])
const moved = town.towns[0]
assert.deepEqual(moved.path,[1,0])
assert.equal(moved.level,2)
assert.equal(gen.market(moved.x,moved.z).x,moved.x,'the story moves to a village that is there')
assert.notEqual(moved.key,home(real))
assert.equal(town.letter,null)
town.bind({ towns:[old(real.x,real.y+1,real.z,'Rowanmere')],letter:{ to:home(other),from:home(real) } },() => {})
assert.equal(town.towns[0].key,home(real))
assert.equal(town.letter.to,home(other),'a good letter stays')
const mill = atlas(gen).nearest([0,0,0],p=>p.kind==='mill').key
town.bind({ towns:[old(real.x,real.y+1,real.z,'Rowanmere')],letter:{ to:mill,from:home(real) } },() => {})
assert.equal(town.letter.to,mill)
town.bind({ towns:[old(real.x,real.y+1,real.z,'Rowanmere')],letter:{ to:'mill:900,900',from:home(real) } },() => {})
assert.equal(town.letter,null,'nor does one go to a mill that is gone')
console.log(count+' villages in six worlds, one to a land and never crowded')
