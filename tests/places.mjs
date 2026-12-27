import assert from 'node:assert/strict'
import { atlas } from '../libs/places.js'

// A made-up world with one mill every so often. Looking at a tile takes a while.
let looks = 0
const gen = { open:true, sites (i,j) {
  looks++
  for (const until=performance.now()+1;performance.now()<until;);
  return (i*7+j*13)%97===50 ? [{ type:0,x:8+i*64,y:9,z:8+j*64,turn:0,build:mill }] : []
} }
const { mill } = await import('../libs/regional.js')
const whole = atlas(gen).nearest([8,9,8],p=>p.kind==='mill')
assert.ok(whole)
const places = atlas(gen)
let found = null, tries = 0
while (found===null && tries++<500) {
  looks = 0
  found = places.nearest([8,9,8],p=>p.kind==='mill',undefined,4)
  assert.ok(looks<=6,'stops soon after its limit')
}
assert.deepEqual(found,whole,'asking again gets the same answer in the end')
assert.ok(tries>1)
console.log('A limited search picks up where it left off, in '+tries+' goes')
