import assert from 'node:assert/strict'
import { chosen, levels } from '../libs/graphics.js'
import { makeDay, dayLength } from '../libs/day.js'

const desktop = { tv:false, xr:false, cores:12, memory:16 }
assert.equal(chosen(null,null,desktop),'beautiful')
assert.equal(chosen(null,null,{ ...desktop, tv:true }),'classic')
assert.equal(chosen(null,null,{ ...desktop, cores:4 }),'classic')
assert.equal(chosen(null,null,{ ...desktop, xr:true }),'classic')
assert.equal(chosen(null,null,{ ...desktop, memory:2 }),'classic')
// Safari and Firefox don't report memory. That alone isn't a small device.
assert.equal(chosen(null,null,{ ...desktop, memory:undefined }),'beautiful')
assert.equal(chosen(null,'cinematic',{ ...desktop, tv:true }),'cinematic')
assert.equal(chosen('classic','cinematic',desktop),'classic')
assert.equal(chosen('nonsense','nonsense',desktop),'beautiful')
assert.equal(levels.classic.glow,false)

// The air stays in range all day, and mist gathers around sunset.
const day = makeDay(0), damp = []
for (let hour=0;hour<24;hour++) {
  day.update(hour*dayLength/24)
  assert.ok(day.damp>=0 && day.damp<=1)
  damp[hour] = day.damp
}
assert.ok(damp[18]>damp[12]+.4)
assert.ok(damp[18]>damp[0])
day.update(0,12,false,1)
assert.ok(day.damp>damp[12])
console.log('Graphics levels and evening mist passed')
