// The four kinds of city under the ground, each as the place a new world starts.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import terrain from '../libs/chunk-data.js'
import { tower } from '../libs/towers.js'
import { cities, street, middle } from '../libs/cities.js'
import { lands } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { index, floorY } from '../libs/height.js'
import { makeTopple } from '../libs/topple.js'
import { makeMorning } from '../libs/morning.js'
import { manners } from '../libs/manners.js'
import { coats } from '../libs/friend.js'

const only = process.argv[2]
// All four at once, each on its own, as they take a while.
if (!only) {
  const codes = await Promise.all(cities.map(({ id }) => new Promise(done => spawn(process.execPath,[process.argv[1],id],{ stdio:'inherit' }).on('close',done))))
  process.exit(codes.every(code => code===0) ? 0 : 1)
}
const worlds = ['valley','q7'].flatMap((seed,i) => cities.map(({ id },n) => ({ seed,id,n,land:(n*3+i*5)%lands.length })))
for (const { seed,id,n,land } of worlds) {
  if (only && only!==id) continue
  const gen = terrain(seed,5+(3+n)*lands.length+land), { home } = gen, name = id+' '+seed, columns = new Map(), edits = new Set()
  const city = home.city()
  assert.ok(home.id===id && city.kind===id && coats[id] && manners[id],name)
  assert.equal(gen.land(12,15).id,lands[land].id,name+' lies under its land')
  function column (x,z) {
    const key = (x>>4)+','+(z>>4)
    if (!columns.has(key)) {
      const lava = [], still = [], pond = []
      columns.set(key,{ kinds:gen(x>>4,z>>4,pond,[],lava,[],still),lava:new Set(lava),still:new Set(still) })
    }
    return columns.get(key)
  }
  const solid = (x,y,z) => !edits.has([x,y,z].join()) && !!column(x,z).kinds[index(x,y,z)]
  const kindAt = (x,y,z) => (column(x,z).kinds[index(x,y,z)]>>5)-1
  const sea = (x,y,z) => !solid(x,y,z) && column(x,z).still.has(index(x,y,z))

  // A tall cavern, and a lake much wider than the town.
  let tallest = 0, lake = 0, left = 99, right = -99, front = 0
  for (let u=-80;u<=80;u+=2) for (let v=-62;v<=172;v+=2) {
    const x = city.x+u, z = city.z+v
    assert.ok(solid(x,floorY,z),name+' stands on something')
    if (sea(x,street-1,z)) { lake++; left = Math.min(left,u); right = Math.max(right,u); front = Math.max(front,v) }
    if (!solid(x,street+1,z)) { let y = street+1; while (!solid(x,y,z)) y++; tallest = Math.max(tallest,y-street-1) }
  }
  assert.ok(tallest>=30 && tallest<=50,name+' is tall: '+tallest)
  assert.ok(lake*4>9000 && right-left>120 && front>140,name+' has a great lake: '+[lake*4,left,right,front])
  // Open water, or ice, off every bow.
  for (const [u,v] of [[-18,34],[6,34],[30,34],[-10,68],[20,80]]) for (let k=0;k<6;k++) {
    const x = city.x+u, z = city.z+v+k
    assert.ok(sea(x,street-1,z) && !solid(x,street+1,z) || id==='rime' && u===30,name+' leaves room to sail at '+[u,v+k])
  }
  if (id==='kiln') assert.ok(column(city.x,city.z-52).lava.has(index(city.x,street+12,city.z-52)),'lava falls')
  // Check the final chunks, after the cavern, pillars, lava and shaft.
  // Only the end of the ground-level approach can run past a lot.
  const houses = gen.homes(city.x,city.z)
  assert.ok(houses.length>=6,name+' has homes for its people')
  assert.equal(new Set(houses.map(s => s.plan.id)).size,houses.length,name+' repeats no design')
  assert.ok(houses.some(s => s.plan.levels.length>=5),name+' has tall houses')
  const local = (s,u,y,v) => [s.x+[u,v,-u,-v][s.turn],street+y,s.z+[v,-u,-v,u][s.turn]]
  for (const s of houses) {
    const { plan,paint } = s
    const { blocks:rows } = tower(id,plan,paint)
    for (const [a,y,b,tile] of rows) {
      if (Math.max(Math.abs(a),Math.abs(b))>plan.r) continue
      const p = local(s,a,y,b)
      if (kindAt(...p)!==blocks[tile].index) assert.fail(name+' clipped '+plan.id+' at '+[a,y,b,tile]+' in '+p)
    }
    const [a,b] = plan.door
    for (let u=a-1;u<=a+1;u++) for (let v=b-1;v<=8;v++) {
      const p = local(s,u,0,v)
      assert.ok(solid(...p) && !solid(...local(s,u,1,v)) && !solid(...local(s,u,2,v)),name+' threshold '+p)
    }
  }

  // Nothing hangs in the air, and the boats float or stand on the ice.
  const { adrift } = makeTopple({ liquids:{ get:(x,y,z) => sea(x,y,z) ? { type:'water',level:8 } : undefined } },{ edits:[],loaded:()=>true,solid,kindAt,roof:()=>street+90 }), loose = []
  for (let u=-66;u<=66;u++) for (let v=-62;v<=100;v++) for (let y=street-6;y<street+48;y++) {
    const x = city.x+u, z = city.z+v
    if (solid(x,y,z) && !solid(x,y-1,z) && adrift(x,y,z)) loose.push([u,y-street,v,kindAt(x,y,z)].join())
  }
  assert.deepEqual(loose.slice(0,8),[],name+' '+loose.length)

  // The home is ready to live in.
  const [X,Y,Z] = home.wake
  for (const u of [-1,0,1]) assert.ok(solid(X+u,Y-1,Z) && !solid(X+u,Y,Z) && !solid(X+u,Y+1,Z),name+' has room to wake')
  assert.ok(!solid(...home.nest) && kindAt(...home.chest)===blocks.treasure.index && [2,3,4,5].some(k => solid(X,Y+k,Z)),name)
  // On foot from bed to the square, the quay, an island and up into daylight, a block at a time.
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
  const reached = (u,v,r) => queue.some(p => Math.hypot(p[0]-city.x-u,p[2]-city.z-v)<r)
  assert.ok(out,name+' has a stair that leads out')
  assert.ok(reached(7,-1,2) && reached(0,13,2) && reached(-38,79,3),name+' can be walked')

  for (const s of houses) {
    const [u,v] = s.plan.door
    assert.ok(seen.has(local(s,u,1,v).join()),name+' reaches door of '+s.plan.id)
    const rooms = tower(id,s.plan,s.paint).blocks
    for (const h of s.plan.levels.slice(1,-1)) {
      const upstairs = rooms.some(([a,y,b,tile]) =>
        y===h && tile==='oakPlanks' && seen.has(local(s,a,y+1,b).join()))
      assert.ok(upstairs,name+' reaches floor '+h+' of '+s.plan.id)
    }
  }

  // The first morning, then the way up.
  const record = { morning:0,keepsake:false,shown:false,sky:false }, fox = { home:'friend',p:home.nest.slice() }
  const game = { apply:(op,p) => edits.add(p.join()),gear:{ record,durability:{},survival:true,save () {},collect () {} },mobs:{ animals:[fox] },liquids:{ get () {} },booms:{ add () {} } }
  const morning = makeMorning(game,{ solid,loaded:() => true },home), feet = home.wake.map((q,i) => i===1 ? q : q+.5)
  let now = 0
  for (let k=0;k<400;k++) morning.tick(now += 100,feet)
  const { story,kind } = morning
  if (kind==='run' || kind==='reach') for (const [u,v] of kind==='run' ? story.run : [story.reach]) assert.ok(seen.has([home.x+u,Y,home.z+v].join()),name+' can follow the fox to '+[u,v])
  if (kind==='dig') { const [u,y,v] = story.dig; assert.ok(solid(home.x+u,y,home.z+v) && !solid(home.x+u,y+1,home.z+v),name+' has a heap'); edits.add([home.x+u,y,home.z+v].join()) }
  for (let k=0;k<400 && record.morning<2;k++) {
    if (kind!=='dig' && morning.errand) { fox.p = morning.errand.p.slice(); feet.splice(0,3,...fox.p) }
    morning.tick(now += 100,feet)
  }
  assert.equal(record.morning,2,name+' ends')
  assert.equal(morning.lead().p,home.chest)
  assert.ok(morning.open(home.chest,now) && /square/.test(morning.lead().title))
  assert.ok(morning.remark===story.said && /stair/.test(morning.lead().title))
  const foot = morning.lead().p
  assert.ok(Math.hypot(foot[0]-city.stair.x,foot[2]-city.stair.z)<1)
  morning.tick(now += 100,out)
  assert.ok(record.sky && morning.line && !morning.lead(),name+' comes out under the sky')
}
console.log(only+': both cities have a home, a great lake, a way up and nothing hanging in the air')
