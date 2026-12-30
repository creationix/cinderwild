// The lake beside a city isn't kept block by block. A hole blown in its shore
// fills all the same, up to the level of the lake and no further.
import assert from 'node:assert/strict'
import terrain from '../libs/chunk-data.js'
import { cities, street } from '../libs/cities.js'
import { index } from '../libs/height.js'
import { blastEdit, inCrater } from '../libs/crater.js'
import { makeLiquids, full } from '../libs/liquids.js'

const land = 11
for (const [n,{ id }] of cities.entries()) {
  const gen = terrain('valley',5+(3+n)*land), city = gen.home.city(), columns = new Map(), holes = []
  function column (x,z) {
    const key = (x>>4)+','+(z>>4)
    if (!columns.has(key)) { const still = []; columns.set(key,{ kinds:gen(x>>4,z>>4,[],[],[],[],still),still:new Set(still) }) }
    return columns.get(key)
  }
  // Under the ice, the water stands a block lower.
  const level = id==='rime' ? street-1 : street
  let now = 1000
  // The ground goes a little after the blast, as it does in the game.
  const solid = (x,y,z) => !!column(x,z).kinds[index(x,y,z)] && !holes.some(h => now>h.at && h.within(x,y,z))
  const still = (x,y,z) => column(x,z).still.has(index(x,y,z)) && !solid(x,y,z)
  const world = { edits:[],loaded:() => true,solid,still }
  let flow = makeLiquids(world), saved = new Map()
  world.sourceChanged = (x,y,z,type) => saved.set([x,y,z].join(),[x,y,z,type])
  let slowest = 0
  const run = ms => { for (const end = now+ms;now<end;) { const from = performance.now(); flow.update(now += 100); slowest = Math.max(slowest,performance.now()-from) } }
  // Open cells of the holes that the lake doesn't reach by itself.
  function dry () {
    const list = [], beside = new Set()
    let cells = 0
    for (const { edit:[a,b,c,r],within } of holes) for (let x=a-r;x<=a+r;x++) for (let y=b-r;y<=b+r;y++) for (let z=c-r;z<=c+r;z++) {
      if (y>level || !within(x,y,z) || solid(x,y,z) || still(x,y,z) || beside.has([x,y,z].join())) continue
      beside.add([x,y,z].join())
      cells++
      if (!(flow.get(x,y,z)?.level>=full-1)) list.push([x-city.x,y-street,z-city.z,flow.get(x,y,z)?.level])
    }
    return { cells,list }
  }
  const blast = (u,v,r) => {
    const edit = blastEdit([city.x+u,street,city.z+v],r,true), within = inCrater(edit)
    holes.push({ edit,within,at:now+300 })
    flow.blast(edit)
  }
  // At the water's edge.
  let shore = 12
  while (!still(city.x-6,street-1,city.z+shore)) shore++
  blast(-6,shore-3,6)
  run(4000)
  const early = dry()
  run(8000)
  let after = dry()
  assert.ok(early.list.length<after.cells*.6,id+' pours in at once')
  assert.ok(after.cells>60 && after.list.length<=after.cells*.03,id+' fills: '+after.list.slice(0,5).join(' '))
  // Dig on from there: the lake runs through one hole into the next.
  blast(-6,shore-11,6)
  run(20000)
  after = dry()
  assert.ok(after.list.length<=after.cells*.03,id+' fills the next: '+after.list.length+' of '+after.cells)
  // Blocks that go one by one, the nearest to the lake last, as when a quay burns.
  const gone = new Set(), quay = [[21,0],[21,-1],[21,1],[22,-1],[22,1],[22,0]].map(([u,k]) => [city.x+u,city.z+k])
  let edge = 8
  while (!quay.some(([x,z]) => still(x,level,z+edge+1))) edge++
  for (const back of [2,1,0]) for (const [x,z] of quay) {
    const p = [x,level,z+edge-back]
    holes.push({ edit:[...p,0],within:(a,b,c) => a===p[0] && b===p[1] && c===p[2],at:now+300 })
    world.dug(...p)
    gone.add(p.join())
    run(500)
  }
  run(4000)
  for (const p of gone) { const q = p.split(',').map(Number); assert.ok(solid(...q) || flow.get(...q),id+' floods a burned quay at '+[q[0]-city.x,q[2]-city.z]) }
  // The middle of a pier goes first, with planks all round it and the lake under them.
  const deck = new Map()
  let far = 12
  while (![-25,-24,-23].some(u => still(city.x+u,level,city.z+far))) far++
  for (let u=-25;u<=-23;u++) for (let v=far-2;v<far+3;v++) deck.set([u,v].join(),[city.x+u,level,city.z+v])
  for (const [,p] of [...deck].sort((a,b) => Math.abs(a[1][0]-city.x+24)-Math.abs(b[1][0]-city.x+24))) {
    if (!solid(...p)) continue
    holes.push({ edit:[...p,0],within:(a,b,c) => a===p[0] && b===p[1] && c===p[2],at:now+300 })
    world.dug(...p)
    run(500)
  }
  run(4000)
  for (const p of deck.values()) assert.ok(flow.get(...p),id+' floods a burned pier at '+[p[0]-city.x,p[2]-city.z])
  // It is still joined to the lake when the player comes back to it.
  run(3000)
  flow = makeLiquids(world)
  for (const [x,y,z,type] of saved.values()) flow.restore(x,y,z,type)
  for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) flow.columnReady((city.x>>4)+i,(city.z+shore>>4)+j)
  blast(2,shore-11,5)
  run(20000)
  after = dry()
  assert.ok(after.list.length<=after.cells*.03,id+' fills after a reload: '+after.list.length+' of '+after.cells)
  assert.ok([...flow.cells.values()].every(c => c.y<=level),id+' keeps the street dry')
  const at = flow.version
  run(3000)
  assert.equal(flow.version,at,id+' comes to rest')
  console.log(id+': '+after.cells+' blocks of holes filled, '+slowest.toFixed(1)+' ms for the slowest tick')
}
console.log('Lakes pour into what is dug beside them and stop at their own level')
