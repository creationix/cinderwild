import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { lands, first } from '../libs/lands.js'
import { kins, wildlife, drawKin } from '../libs/land-mobs.js'
import { makeBlast } from '../libs/blast.js'
import { blocks, blockNames, ofKind, slopes } from '../libs/blocks.js'
import { mobLimit, hostileLimit, enemyHealth } from '../libs/mobs.js'
import { surface, maskSize, word, bit, layers } from '../libs/height.js'

// Every land has a list, and every name in one is a real creature.
const farm = ['pig','sheep','chicken']
for (const { id } of lands) {
  const [day,night=[]] = wildlife[id]
  assert.ok(day.length,id)
  for (const n of day) assert.ok(farm.includes(n) || kins[n] && !enemyHealth[kins[n].base],id+' by day: '+n)
  for (const n of night) assert.ok(enemyHealth[kins[n]?.base],id+' by night: '+n)
}
// Each body fits its share of the batch, stands on the ground and has numbers in it.
for (const [kin,own] of Object.entries(kins)) for (const warning of [false,true]) {
  let count = 0, low = 9, high = 0
  const box = (x,y,z,w,h,l,color,yaw=0,tilt=0) => {
    assert.ok([x,y,z,w,h,l,color,yaw,tilt].every(Number.isFinite),kin)
    count++
    low = Math.min(low,y-Math.abs(h)/2)
    high = Math.max(high,y+Math.abs(h)/2)
  }
  drawKin(box,{ kin,x:-900,grounded:true,exposed:0 },1200,.5,false,warning)
  assert.ok(count>8 && count<=54,kin+' '+count)
  if (own.land) assert.ok(high>own.height*.75 && high<own.height*1.45,kin+' '+high)
  if (own.land && !own.hover) assert.ok(low>-.12 && low<.12,kin+' '+low)
}

const gen = terrain('valley',first+10)
// The first cottage of each land, and what its walls are made of.
const cottages = {}
for (let i=-30;i<=30;i++) for (let j=-30;j<=30;j++) for (const s of gen.sites(i,j)) {
  if (s.type===0 && !s.build && !s.plan) cottages[gen.land(s.x,s.z).id] ??= s
}
const looks = new Map()
for (const { id } of lands) {
  const s = cottages[id]
  if (!s) continue
  const count = {}
  for (let x=s.x-5;x<=s.x+5;x++) for (let z=s.z-5;z<=s.z+5;z++) {
    const data = gen(x>>4,z>>4,[],[],[],[])
    for (let y=s.y+1;y<=s.y+9;y++) {
      const v = data[index(x&15,y,z&15)]
      if (v) count[blockNames[(v>>5)-1]] = (count[blockNames[(v>>5)-1]] || 0)+1
    }
  }
  const main = Object.keys(count).sort((a,b) => count[b]-count[a]).slice(0,3).join()
  assert.ok(!looks.has(main),id+' builds like '+looks.get(main)+': '+main)
  looks.set(main,id)
}

assert.ok(looks.size>=9,looks.size+' lands have a cottage out on its own')

// On real ground, the animals that turn up are the land's own.
const sloping = ofKind(slopes)
function meet (id,night,sloped = true) {
  const { x:X,z:Z } = cottages[id], x = X+20, z = Z+20, columns = new Map()
  for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) {
    const a = (x>>4)+i, b = (z>>4)+j, data = gen(a,b,[],[],[],[]), occupancy = new Uint32Array(maskSize), kinds = new Uint8Array(layers*256)
    for (let s=0;s<data.length;s++) if (data[s]) { occupancy[word(s)] |= bit(s); kinds[s] = data[s]>>5 }
    columns.set(a+','+b,{ data,occupancy,kinds,fuel:new Uint32Array(maskSize) })
  }
  const col = (a,b) => columns.get((a>>4)+','+(b>>4))
  const world = { seed:'valley',edits:[],columns,loaded:(a,b) => !!col(a,b),solid:(a,b,c) => b<-31 || !col(a,c) || !!col(a,c).data[index(a,b,c)],
    kindAt:(a,b,c) => (col(a,c)?.kinds[index(a,b,c)] ?? 0)-1,roof:(a,c) => surface(col(a,c).occupancy,(a&15)+(c&15)*16),flammable:() => false }
  if (sloped) world.solid.slope = (a,b,c) => sloping.has(world.kindAt(a,b,c))
  const game = makeBlast(world)
  game.land = gen.land
  game.night = night
  const feet = [x+.5,world.roof(x,z),z+.5], met = new Set(), seen = new Map(), all = Object.values(wildlife[id]).flat()
  let hops = 0
  for (let i=0,now=1000;i<700;i++) {
    game.update(now += 50,null,feet,[feet[0],feet[1]+1.62,feet[2]])
    game.mobs.stats.hearts = 5
    for (const m of game.mobs.animals) {
      assert.ok(m.p.every(Number.isFinite))
      if (!m.kin) continue
      met.add(m.kin)
      // How often a walker hops, and whether its body ever takes a whole step at
      // once. Easing a drop of two moves it about .7 in one of these long frames.
      if (kins[m.kin].hover || kins[m.kin].bouncy || m.hostile) continue
      const y = m.p[1]+m.tread.lift, was = seen.get(m)
      seen.set(m,m.grounded ? y : null)
      if (was!=null && m.vy>5) hops++
      if (was!=null && m.grounded && sloped) assert.ok(Math.abs(y-was)<.95,m.kin+' jerks '+(y-was))
      assert.equal(m.hostile,!!enemyHealth[kins[m.kin].base])
    }
  }
  assert.ok(game.mobs.animals.length<=mobLimit+hostileLimit)
  met.hops = hops
  return met
}
{
  // Herds walk over the hills instead of hopping up them.
  const count = sloped => ['dunes','moor','blossom'].reduce((n,id) => n+meet(id,false,sloped).hops,0)
  const smooth = count(true), before = count(false)
  assert.ok(before>10 && smooth<before/4,smooth+' hops, and '+before+' without slopes')
  console.log(smooth,'hops, and',before,'without slopes')
}
for (const id of ['dunes','steppe','snows','amber']) assert.ok(meet(id,false).size,'animals by day in '+id)
assert.ok(['dunes','snows','giants','cinder'].some(id => [...meet(id,true)].some(k => enemyHealth[kins[k].base])),'hunters by night')
console.log('ok',[...looks.values()].length)
