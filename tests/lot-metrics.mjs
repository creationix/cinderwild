import assert from 'node:assert/strict'
import { measureLot } from '../dev/diffusion/lot-metrics.mjs'
import { housePair } from '../schematics/lot-sampler.js'
import { designHouse } from '../schematics/house-geometry.js'
import { lotTokens } from '../schematics/lot-roles.js'
import { keyOf } from '../schematics/format.js'

const plan=designHouse('two floors','lot-2',1.45,{wing:'cross'})
const {entry,full}=housePair(plan)
const original=lotTokens(full())
const {x,z}=entry
const read=grid=>measureLot(grid,'details',entry,original).stats
const good=read(original)
assert.equal(good.allReachable,true)
assert.equal(good.enclosed,true)
assert.equal(good.removed,0)
assert.equal(good.occupancy,1)
assert.equal(good.material,1)
assert.ok(good.interior>100)
const edited=original.slice()
edited[keyOf(x,1,z)]=2
assert.equal(read(edited).allReachable,false)
edited.set(original)
// Opening another hole can leave the door accessible while leaking air.
for (let y=1;y<48;y++) edited[keyOf(x,y,z-1)]=0
assert.equal(read(edited).allReachable,true)
assert.equal(read(edited).enclosed,false)
edited.set(original)
for (let u=x-2;u<=x+2;u++) for (let y=1;y<=5;y++) edited[keyOf(u,y,z)]=0
assert.equal(read(edited).allReachable,false)
edited.set(original)
edited[keyOf(-32,47,31)]=4
const result=measureLot(edited,'details',entry,original)
assert.equal(result.stats.removed,1)
assert.deepEqual(result.grid,original)
assert.equal(edited[keyOf(-32,47,31)],4)
assert.throws(()=>measureLot(edited,'wing',entry,original),/protected/)
edited.fill(0)
assert.equal(measureLot(edited,'whole').stats.allReachable,false)
for (let x=-2;x<=2;x++) for (let z=0;z<=2;z++) {
  const h=4-Math.abs(x)
  for (let y=0;y<=h;y++) edited[keyOf(x,y,z)]=y===h ? 5 : 1
}
const mirror=measureLot(edited,'whole').stats
assert.equal(mirror.symmetry,1)
assert.equal(mirror.columns,15)
edited[keyOf(-2,2,0)]=1
assert.ok(measureLot(edited,'whole').stats.symmetry<1)
console.log('Ground access, missing frames, room leaks, roof mirrors, floating removal and edit masks passed.')
