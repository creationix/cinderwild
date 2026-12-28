// The home a new world starts from, in each land that has one: a room that's
// ready to live in, a way out, a village in reach and a first thing to do.
import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { hearths } from '../libs/hearths.js'
import { lands } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { slotY } from '../libs/height.js'
import { makeMorning } from '../libs/morning.js'
import { coats } from '../libs/friend.js'

const seeds = ['valley','ember','q7','maple']
for (const id of hearths) for (const seed of seeds) {
  const make = terrain(seed,5+lands.findIndex(l => l.id===id)), { home } = make, name = id+' '+seed, columns = new Map(), wet = new Set()
  assert.equal(home.id,id)
  assert.ok(coats[id],name+' has a fox')
  for (const [x,z] of [[0,0],[0,40],[40,0],[-40,0]]) assert.equal(make.land(home.x+x,home.z+z).id,id,name)
  const at = (x,y,z) => {
    const cx = x>>4, cz = z>>4, key = cx+','+cz
    if (!columns.has(key)) {
      const water = []
      columns.set(key,make(cx,cz,water,[],[],[]))
      for (const s of water) wet.add([cx*16+(s&15),slotY(s),cz*16+(s>>4&15)].join())
    }
    return columns.get(key)[index(x,y,z)]
  }
  const kind = (x,y,z) => (at(x,y,z)>>5)-1, edits = new Set()
  const solid = (x,y,z) => !edits.has([x,y,z].join()) && !!at(x,y,z)
  const [x,y,z] = home.wake
  for (const u of [-1,0,1]) assert.ok(solid(x+u,y-1,z) && !solid(x+u,y,z) && !solid(x+u,y+1,z),name+' has room to wake')
  assert.ok(!solid(...home.nest) && solid(home.nest[0],home.nest[1]-1,home.nest[2]),name+' has a nest')
  assert.equal(kind(...home.chest),blocks.treasure.index,name+' has a chest')
  assert.ok(home.inside(home.wake) && home.safe(home.wake) && !home.safe([home.x,9,home.z+20]))
  // A roof overhead and walls round it, as a night under cover asks for.
  for (const [a,c] of [[0,0],[1,-2],[-1,-4]]) assert.ok([1,2,3,4,5].some(k => solid(x+a,y+k,z+c)),name+' has a roof')

  // The morning ends when its task is done, and the chest gives its keepsake once.
  const record = { morning:0,keepsake:false }, got = [], fox = { home:'friend',p:home.nest.slice() }
  const game = { gear:{ record,survival:true,save () {},collect:(n,_,k) => got.push([n,k]) },mobs:{ animals:[fox] },liquids:{ get () {} },booms:{ add () {} } }
  const morning = makeMorning(game,{ solid,loaded:() => true,roof:() => 8 },home), feet = home.wake.map((n,i) => i===1 ? n : n+.5)
  let now = 0
  for (let k=0;k<200;k++) morning.tick(now += 100,feet)
  assert.equal(record.morning,1,name)
  assert.ok(morning.lead().title && morning.lead().p,name+' shows the way')
  if (id==='snows') for (const v of [-10,-9]) for (const h of [9,10]) edits.add([home.x,h,home.z+v].join())
  if (id==='dunes') for (const h of [5,4]) edits.add([home.x+4,h,home.z+3].join())
  for (let k=0;k<200 && record.morning<2;k++) {
    if (id==='meadow' && morning.errand) { fox.p = morning.errand.p.slice(); feet.splice(0,3,...fox.p) }
    morning.tick(now += 100,feet)
  }
  assert.equal(record.morning,2,name+' ends')
  if (id==='dunes') assert.ok(at(home.x+4,3,home.z+3)===0 && wet.has([home.x+4,3,home.z+3].join()),name+' has water under the sand')
  assert.equal(morning.lead().p,home.chest)
  assert.ok(!morning.open([0,0,0],now) && morning.open(home.chest,now) && record.keepsake && got.length)

  // On foot from the bed to open country, one step up at a time.
  const queue = [[x,y,z]], seen = new Set([x+','+z])
  let out = 0
  for (const [a,h,c] of queue) for (const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const u = a+p, w = c+q
    if (seen.has(u+','+w) || Math.hypot(u-home.x,w-home.z)>44) continue
    const g = [h+1,h,h-1,h-2,h-3].find(g => solid(u,g-1,w) && !solid(u,g,w) && !solid(u,g+1,w))
    if (g===undefined || g>h && solid(a,h+2,c)) continue
    seen.add(u+','+w)
    queue.push([u,g,w])
    if (Math.hypot(u-home.x,w-home.z)>40) out++
  }
  assert.ok(out>60,name+' can be left on foot: '+out)
  assert.ok(seen.has(home.x+','+home.z),name+' leads to the gate')

  let village = Infinity
  for (let a=-2;a<=1;a++) for (let b=-2;b<=1;b++) for (const s of make.homes(a*192+5,b*192+5)) village = Math.min(village,Math.hypot(s.x-home.x,s.z-home.z))
  assert.ok(village<200,name+' has a village at '+village)
}
assert.equal(terrain('valley',4).home,undefined)
console.log('Every home has a bed, a chest, a fox, a way out, a village in reach and a first morning')
