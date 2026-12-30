// Exercise the same regional houses as the game. No model, login,
// network request or training cache is needed to build these worlds.
import assert from 'node:assert/strict'
import terrain,{ index } from '../libs/chunk-data.js'
import { makeBlast } from '../libs/blast.js'
import { settlementLife } from '../libs/town.js'
import { lands } from '../libs/lands.js'
import { blockNames } from '../libs/blocks.js'
import { rotations } from '../libs/orientation.js'
import { villageTour } from '../libs/village-tour.js'
import { villageHouse,placeHouse,furniture } from '../libs/village-house.js'
import { villagePlans } from '../schematics/village-plans.js'
import { keyOf,width,height } from '../schematics/format.js'
import { checkShell } from '../dev/diffusion/check-shell.mjs'
import { groundAccess } from '../dev/diffusion/lot-metrics.mjs'

const area=width*width
const tile=Object.fromEntries(blockNames.map((name,i)=>[name,(i+1)<<5|24]))
const directions=[[1,0],[-1,0],[0,1],[0,-1]]
let houses=0, upper=0
for (const {id:land} of lands) {
  const shapes=new Set()
  assert.equal(villagePlans[land].length,16)
  for (const plan of villagePlans[land]) {
    const label=land+' '+plan.id, {blocks,entry}=villageHouse(land,plan)
    const check=checkShell(blocks,entry)
    assert.ok(check.grounded && check.clear && check.step && check.closed,label)
    assert.deepEqual(plan.door,[entry.x,entry.z])
    const grid=new Uint8Array(area*height),roof=new Uint8Array(area)
    let radius=0,top=0
    for (const [x,y,z,name,turn] of blocks) {
      assert.ok(tile[name] && turn===undefined)
      const col=keyOf(x,0,z)
      roof[col]=Math.max(roof[col],y)
      grid[keyOf(x,y,z)]=1
      radius=Math.max(radius,Math.abs(x),Math.abs(z))
      top=Math.max(top,y)
    }
    shapes.add(roof.join())
    assert.equal(plan.r,radius)
    assert.equal(plan.h,top)
    const reached=groundAccess(grid)
    const walk=(x,y,z)=>reached[keyOf(x,y+1,z)]
    if (plan.levels.length>2) {
      const up=blocks.filter(([x,y,z,name])=>name==='oakPlanks' && y===plan.levels[1] &&
        !grid[keyOf(x,y+1,z)] && !grid[keyOf(x,y+2,z)])
      assert.ok(up.length>=12 && up.every(row=>walk(...row)),'Upstairs '+label)
      upper++
    }
    for (const [i,[x,z,dx,dz]] of plan.fittings.entries()) {
      assert.ok(directions.some(([a,b])=>walk(x+a,0,z+b)),label+' '+furniture[i])
      if (i>=3) continue
      assert.ok(walk(x+dx,0,z+dz))
      for (let turn=0;turn<4;turn++) {
        let block
        placeHouse({plan,land,turn},x,z,(y,v)=>{ if (y===1) block=v },tile)
        assert.equal(blockNames[(block>>5)-1],furniture[i])
        const m=rotations[block&31],sign=i===0?1:-1
        assert.ok(m[6]===sign*[dx,dz,-dx,-dz][turn] && m[8]===sign*[dz,-dx,-dz,dx][turn])
      }
    }
    houses++
  }
  assert.equal(shapes.size,16,'distinct roof silhouettes in '+land)
}
console.log(houses+' grounded, enclosed houses with usable workstations, '+upper+' walkable upper floors')

// Use the game's collision and walking code for one morning and afternoon.
// Keep the streets free of random wildlife and wandering visitors.
function commute (gen,square,chunks,at) {
  const {x,y,z,land}=square
  const world={columns:chunks,edits:[],rebuild(){},loaded:(a,b)=>chunks.has((a>>4)+','+(b>>4)),solid:(a,h,b)=>!!at(a,h,b)}
  const game=makeBlast(world)
  game.quest={chapter:()=>5,state:{tasks:511}}
  game.weather={calmAt:()=>true}
  const life=game.town=settlementLife(game,world,gen)
  life.folk=()=>[]
  const feet=[x+.5,y+1,z+.5],eye=[x+.5,y+2.62,z+.5]
  const random=Math.random
  let salt=421
  try {
    Math.random=()=>(salt=(Math.imul(1664525,salt)+1013904223)>>>0)/4294967296
    for (let t=0;t<=245000;t+=100) {
      const morning=t<120000
      life.tick(t,feet,morning?8:13)
      game.mobs.update(t,eye,false,feet)
      if (t!==119900 && t!==245000) continue
      const residents=game.mobs.animals.filter(m=>m.town)
      assert.equal(residents.length,6,land)
      for (const m of residents) {
        const [a,b]=morning ? life.route(m.town,m.resident).at(-1) : [x+.5,z+.5]
        assert.ok(Math.hypot(m.p[0]-a,m.p[2]-b)<(morning?2:6),
          land+' resident '+m.resident+(morning?' walking to work':' returning to the market'))
      }
    }
  } finally { Math.random=random }
}

// Validate the rendered terrain data, after rivers, caves, stairs, guardians
// and trees. Walk out from the market without jumping, teleporting or swimming.
assert.equal(villageTour(new URLSearchParams('village=bogus')),undefined)
assert.equal(villageTour(new URLSearchParams('village=meadow&coop=new')),undefined)
let doors=0,placed=0,planks=0,roads=0
const turns=new Set(), networks=new Map()
// These worlds used to have a stand, cottage, cave entrance, underground
// staircase or side wing in the road. Supply a number for a wider sweep.
const extra=process.argv[2] ? Array.from({length:Number(process.argv[2])},(_,i)=>i) : [7,10,14,18,41,64]
const samples=[
  ...lands.flatMap(({id})=>[1,2,3,4].map(visit=>({id,visit}))),
  // Wet meadows and steep mesas used to yield zero and one home.
  {id:'meadow',seed:'38f278a2'}, {id:'mesas',seed:'a9d1d941'},
  ...extra.map(i=>({id:lands[i%lands.length].id,seed:'parcel'+i}))
]
for (const {id,seed,visit} of samples) {
  const tour=villageTour(new URLSearchParams({village:id,visit}))
  const gen=terrain(seed || tour.seed,tour.open)
  tour.arrive(gen)
  const {x,y,z}=tour.square, lots=gen.homes(x,z)
  assert.equal(gen.land(x,z).id,id)
  assert.ok(Math.hypot(x-14,z-20)<180,'nearby market in '+(seed||id))
  assert.ok(lots.length>=(seed?6:10) && lots.length<=16,seed||id)
  assert.equal(new Set(lots.map(s=>s.plan.id)).size,lots.length)
  if (!seed) {
    assert.equal(tour.visit,visit)
    if (!networks.has(id)) networks.set(id,new Set())
    networks.get(id).add(directions.map(([a,b])=>gen.street(x+a*10,z+b*10)).join())
  }
  const chunks=new Map()
  function column (u,v) {
    const a=u>>4,b=v>>4,key=a+','+b
    if (!chunks.has(key)) {
      const water=[],still=[],lava=[]
      const data=gen(a,b,water,[],lava,[],still)
      chunks.set(key,{data,wet:new Set([...water,...still,...lava]),kinds:seed ? null : Uint8Array.from(data,n=>n>>5)})
    }
    return chunks.get(key)
  }
  const at=(u,h,v)=>column(u,v).data[index(u,h,v)]
  const dry=(u,h,v)=>!column(u,v).wet.has(index(u,h,v))
  const key=(u,v)=>u+256*v
  const todo=[[x,z]],seen=new Set()
  for (const [u,v] of todo) {
    if (Math.abs(u-x)>79 || Math.abs(v-z)>79 || seen.has(key(u,v))) continue
    if (!at(u,y,v) || at(u,y+1,v) || at(u,y+2,v) || !dry(u,y+1,v)) continue
    seen.add(key(u,v))
    for (const [a,b] of directions) todo.push([u+a,v+b])
  }
  for (let a=x-79;a<=x+79;a++) for (let b=z-79;b<=z+79;b++) {
    const street=gen.street(a,b)
    if (!street) continue
    assert.ok(dry(a,y,b) && dry(a,y+1,b),'dry road at '+[a,b])
    if (street===4) assert.equal(at(a,y+3,b),tile.lantern)
    else assert.ok(seen.has(key(a,b)),(seed||id)+' blocked road at '+[a,b])
    roads++
  }
  if (!seed) {
    const street=villageTour(new URLSearchParams({village:id,visit,at:'street'}))
    street.arrive(gen)
    assert.ok(seen.has(key(Math.floor(street.feet[0]),Math.floor(street.feet[2]))),id+' street camera')
    commute(gen,tour.square,chunks,at)
  }
  for (const s of lots) {
    turns.add(s.turn)
    const world=(u,v)=>[s.x+[u,v,-u,-v][s.turn],s.z+[v,-u,-v,u][s.turn]]
    const [a,b]=world(...s.plan.door)
    assert.equal(s.land,id)
    assert.equal(gen.market(a,b).x,x)
    assert.equal(gen.market(a,b).z,z)
    assert.ok(seen.has(key(a,b)),id+' door at '+[a,b])
    assert.equal(new Set(s.route.map(p=>p.join())).size,s.route.length,'no backtracking')
    let last=[x+.5,z+.5]
    for (const [p,q] of s.route) {
      const u=Math.floor(p),v=Math.floor(q)
      assert.ok(Math.hypot(p-last[0],q-last[1])<1.5,'gap in lane')
      assert.ok(seen.has(key(u,v)),id+' blocked lane at '+[u,v])
      assert.ok(gen.street(u,v) && dry(u,y,v))
      if (at(u,y,v)===tile.oakPlanks) planks++
      last=[p,q]
    }
    assert.deepEqual(last,world(s.plan.door[0],s.plan.door[1]+5).map(n=>n+.5))
    for (const [u,h,v,name] of villageHouse(s.land,s.plan).blocks) {
      const [p,q]=world(u,v)
      assert.equal(blockNames[(at(p,s.y+h,q)>>5)-1],name,id+' at '+[p,s.y+h,q])
      assert.ok(dry(p,s.y+h,q),'dry foundations')
      placed++
    }
    doors++
  }
  if (seed) continue
  // The same chunks can stream in the other order, with a fresh generator.
  const other=terrain(tour.seed,tour.open)
  for (const s of lots.slice().reverse()) {
    const [a,b]=[s.x>>4,s.z>>4]
    assert.deepEqual(other(a,b,[],[],[],[],[]),column(s.x,s.z).data,id+' chunk order')
  }
}
assert.equal(turns.size,4)
assert.ok(planks>0)
for (const [land,examples] of networks) assert.equal(examples.size,4,land+' different junctions')
console.log(doors+' street routes from door to square, '+placed+' house blocks, '+roads+' street cells in '+samples.length+' real villages')
