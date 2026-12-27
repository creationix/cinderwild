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

// Ground dug while only cubes show gets its rounded shape once those return.
{
  const next = createWorld('valley',() => null), eye = [8,20,8]
  const run = (near,edits = []) => {
    const made = []
    for (let r,first=edits;(r = next(eye,first,2,null,undefined,near));first=[]) { now += 50; made.push(r) }
    return made
  }
  assert.ok(run(4).filter(r => r.round?.length).length>8)
  const dug = run(0,[[8,8,8,0]])
  assert.ok(dug.length && dug.every(r => !r.round))
  const back = run(4)
  assert.ok(dug.every(d => back.some(r => r.refine && r.round?.length && r.x===d.x && r.z===d.z)),'rounded again')
  assert.equal(run(4).length,0)
}
