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
// Homes in a city have a test of their own, cities.mjs.
for (const { id } of lands) for (const seed of seeds) {
  assert.ok(hearths.includes(id))
  const make = terrain(seed,5+lands.length+lands.findIndex(l => l.id===id)), { home } = make, name = id+' '+seed, columns = new Map(), wet = new Set()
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
  const record = { morning:0,keepsake:false }, got = [], wells = [], fox = { home:'friend',p:home.nest.slice() }
  const game = { apply:(op,p) => op==='pour' ? wells.push(p) : edits.add(p.join()),gear:{ record,durability:{},survival:true,save () {},collect:(n,_,k) => got.push([n,k]) },mobs:{ animals:[fox] },liquids:{ get () {} },booms:{ add () {} } }
  const morning = makeMorning(game,{ solid,loaded:() => true,roof:() => 8 },home), feet = home.wake.map((n,i) => i===1 ? n : n+.5)
  let now = 0
  // Each opening line waits to be read, and a double press turns one page.
  morning.asks = true
  for (const line of morning.story.open) {
    for (let k=0;k<200;k++) morning.tick(now += 100,feet)
    assert.ok(morning.asking && morning.line===line && record.morning===1,name+' waits')
    morning.next(now)
    morning.next(now+100)
  }
  assert.ok(!morning.asking && !morning.line,name+' has told its story')
  assert.equal(record.morning,1,name)
  morning.tick(now += 100,feet)
  assert.ok(morning.lead().title && morning.lead().p,name+' shows the way')
  const { story,kind:task } = morning
  if (task==='clear') for (const v of story.clear) for (const h of [y,y+1]) edits.add([home.x,h,home.z+v].join())
  if (task==='dig') edits.add([home.x+story.dig[0],story.dig[1],home.z+story.dig[2]].join())
  if (task==='chest') morning.open(home.chest,now)
  for (let k=0;k<200 && record.morning<2;k++) {
    if ((task==='run' || task==='reach') && morning.errand) { fox.p = morning.errand.p.slice(); feet.splice(0,3,...fox.p) }
    morning.tick(now += 100,feet)
  }
  assert.equal(record.morning,2,name+' ends')
  if (story.tool) assert.ok(game.gear.durability[story.tool],name+' gives the tool back')
  assert.equal(wells.length,id==='dunes' ? 2 : 0,name+' floats whoever dug the well')
  if (id==='dunes') assert.ok(at(home.x+4,3,home.z+3)===0 && wet.has([home.x+4,3,home.z+3].join()),name+' has water under the sand')
  if (task!=='chest') assert.equal(morning.lead().p,home.chest)
  assert.ok(!morning.open([0,0,0],now) && morning.open(home.chest,now) && record.keepsake && got.length)
  assert.ok(morning.remark===story.said && !morning.remark,name+' is remarked on once')

  // On foot from the bed to open country, one step up at a time.
  function walk (from) {
    const queue = [from], seen = new Set([from[0]+','+from[2]])
    for (const [a,h,c] of queue) for (const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const u = a+p, w = c+q
      if (seen.has(u+','+w) || Math.hypot(u-home.x,w-home.z)>44) continue
      const g = [h+1,h,h-1,h-2,h-3].find(g => solid(u,g-1,w) && !solid(u,g,w) && !solid(u,g+1,w))
      if (g===undefined || g>h && solid(a,h+2,c)) continue
      seen.add(u+','+w)
      queue.push([u,g,w])
    }
    return { seen,end:queue.find(p => p[0]===home.x && p[2]===home.z),out:queue.filter(p => Math.hypot(p[0]-home.x,p[2]-home.z)>40) }
  }
  const { end,out } = walk([x,y,z])
  assert.ok(out.length>60,name+' can be left on foot: '+out.length)
  assert.ok(end,name+' leads to the gate')
  // Straight out of the door, there's no ledge too tall to step back up.
  const tops = Array.from({ length:12 },(_,k) => { let h = y+1; while (!solid(home.x,h-1,home.door[2]-2+k)) h--; return h })
  assert.ok(tops.every((h,k) => !k || tops[k-1]-h<2),name+' has a ledge by the door: '+tops)
  assert.ok(walk(end).seen.has(x+','+z),name+' lets you back in from the gate')
  assert.ok(walk(out[0]).seen.has(x+','+z),name+' lets you back in from the wild')

  let village = Infinity
  for (let a=-2;a<=1;a++) for (let b=-2;b<=1;b++) for (const s of make.homes(a*192+5,b*192+5)) village = Math.min(village,Math.hypot(s.x-home.x,s.z-home.z))
  assert.ok(village<200,name+' has a village at '+village)
}
assert.equal(terrain('valley',4).home,undefined)
console.log('Every home has a bed, a chest, a fox, a way out, a village in reach and a first morning')
