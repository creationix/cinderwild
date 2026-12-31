import assert from 'node:assert/strict'
import { explorer } from '../libs/avatar.js'
import { creatures } from '../libs/creatures.js'

// Everybody can be drawn, plain or special, in every way the game asks for.
// One part that throws leaves the whole screen black.
const poses = [undefined,{ fly:1 },{ fall:1,crouch:.2 }]
for (const name of ['Tim',...Object.keys(creatures)]) for (const pose of poses) for (const armOnly of [false,true]) for (const glance of [0,.4]) {
  const parts = [], look = { name,coat:1,trim:2,skin:1,hair:1,hat:1,outfit:1,pack:1 }
  explorer((...args) => parts.push(args),{ look,seat:0,pose,armOnly,glance,feet:[0,0,0],eye:[0,1.62,0] },1234,false,{ phase:1,amount:.5 })
  assert.ok(parts.length>(armOnly ? 0 : 12),name)
  assert.ok(parts.flat().every(Number.isFinite),name+' has a part that is not a number')
}
console.log('Every character draws in every pose')
