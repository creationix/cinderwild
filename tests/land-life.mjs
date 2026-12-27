import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { lands } from '../libs/lands.js'
import { kins, wildlife, drawKin } from '../libs/land-mobs.js'
import { makeBlast } from '../libs/blast.js'
import { blocks, blockNames } from '../libs/blocks.js'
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

const gen = terrain('valley',4), old = terrain('valley',3)
assert.equal(old.land,undefined)
// The first cottage of each land, and what its walls are made of.
const cottages = {}
for (let i=-14;i<=22;i++) for (let j=-14;j<=22;j++) for (const s of gen.sites(i,j)) {
  if (s.type===0 && !s.build) cottages[gen.land(s.x,s.z).id] ??= s
}
const looks = new Map()
for (const { id } of lands) {
  const s = cottages[id]
  assert.ok(s,'a cottage in '+id)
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

// On real ground, the animals that turn up are the land's own.
function meet (id,night) {
  const { x:X,z:Z } = cottages[id], x = X+20, z = Z+20, columns = new Map()
  for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) {
    const a = (x>>4)+i, b = (z>>4)+j, data = gen(a,b,[],[],[],[]), occupancy = new Uint32Array(maskSize), kinds = new Uint8Array(layers*256)
    for (let s=0;s<data.length;s++) if (data[s]) { occupancy[word(s)] |= bit(s); kinds[s] = data[s]>>5 }
    columns.set(a+','+b,{ data,occupancy,kinds,fuel:new Uint32Array(maskSize) })
  }
  const col = (a,b) => columns.get((a>>4)+','+(b>>4))
  const world = { seed:'valley',edits:[],columns,loaded:(a,b) => !!col(a,b),solid:(a,b,c) => b<-31 || !col(a,c) || !!col(a,c).data[index(a,b,c)],
    kindAt:(a,b,c) => (col(a,c)?.kinds[index(a,b,c)] ?? 0)-1,roof:(a,c) => surface(col(a,c).occupancy,(a&15)+(c&15)*16),flammable:() => false }
  const game = makeBlast(world)
  game.land = gen.land
  game.night = night
  const feet = [x+.5,world.roof(x,z),z+.5], met = new Set(), all = Object.values(wildlife[id]).flat()
  for (let i=0,now=1000;i<240;i++) {
    game.update(now += 50,null,feet,[feet[0],feet[1]+1.62,feet[2]])
    game.mobs.stats.hearts = 5
    for (const m of game.mobs.animals) {
      assert.ok(m.p.every(Number.isFinite))
      if (!m.kin) continue
      met.add(m.kin)
      if (gen.land(m.x,m.z).id===id) assert.ok(all.includes(m.kin),m.kin+' in '+id)
      assert.equal(m.hostile,!!enemyHealth[kins[m.kin].base])
    }
  }
  assert.ok(game.mobs.animals.length<=mobLimit+hostileLimit)
  return met
}
for (const id of ['dunes','steppe','snows','amber']) assert.ok(meet(id,false).size,'animals by day in '+id)
assert.ok(['dunes','snows','giants','cinder'].some(id => [...meet(id,true)].some(k => enemyHealth[kins[k].base])),'hunters by night')
console.log('ok',[...looks.values()].length)
