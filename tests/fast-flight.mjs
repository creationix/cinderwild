import assert from 'node:assert/strict'
import { createWorld } from '../libs/world.js'

// Fly over the land one column at a time and count finer shapes made while
// ground was still missing beyond the nearest few columns.
let now = 0
performance.now = () => now
function fly (speed) {
  const next = createWorld('valley',() => null)
  let polished = 0, made = 0, hurried = 0, ahead = 0
  for (let i=0;i<220;i++) {
    now += 50
    const r = next([300-speed*now/1000,40,300],i ? null : [],6,null,undefined,4)
    if (r?.refine) polished++
    else if (r) { made++; if (r.hurry) hurried++; if (r.x*16+8<300-speed*now/1000) ahead++ }
  }
  return { polished,made,hurried,ahead }
}
const slow = fly(12), fast = fly(72)
assert.ok(slow.polished>20 && !slow.hurried,'walking polishes the ground nearby '+JSON.stringify(slow))
assert.ok(fast.hurried>50 && fast.polished<slow.polished/2 && fast.made>slow.made,'flying brings ground first '+JSON.stringify(fast))
assert.ok(fast.ahead>fast.made*.8,'and what lies ahead first '+JSON.stringify(fast))
console.log('Fast flight brings missing ground before finer shapes',JSON.stringify({ slow,fast }))
