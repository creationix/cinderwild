import assert from 'node:assert/strict'
import { makeClock, makeTrack } from '../libs/playback.js'

// Someone runs at 6 blocks a second. Their messages leave unevenly and take
// between 20 and `jitter` ms longer to arrive, always in order.
function watch (jitter, stall) {
  let seed = 7
  const random = () => (seed = Math.imul(seed,48271)>>>0)/2**32
  const sent = []
  let free = 0
  for (let t=0;t<20000;t+=100+random()*30) {
    free = Math.max(free,t+20+random()*jitter+(stall && t>9000 && t<9100+stall ? 9100+stall-t : 0))
    sent.push({ t:t+5e6,x:t*.006,arrives:free })
  }
  const clock = makeClock(), track = makeTrack(), steps = []
  let old, from = 0, goal = 0, at = 0, before, plain, worstOld = 0, behind = 0
  for (let now=0;now<19000;now+=16) {
    while (sent[0]?.arrives<=now) {
      const m = sent.shift()
      if (clock.hear(m.t,now)) track.add(m.t,{ feet:[m.x,0,0],yaw:0 })
      from = goal; goal = m.x; at = now
    }
    if (now<3000) continue
    const x = track.at(clock.time(now)).feet[0], was = from+(goal-from)*Math.min(1,(now-at)/100)
    if (before!==undefined) { steps.push((x-before)/.096); worstOld = Math.max(worstOld,(was-plain)/.096) }
    before = x
    plain = was
    behind = Math.max(behind,now-x/.006)
  }
  return { slowest:Math.min(...steps),fastest:Math.max(...steps),worstOld,behind }
}
const even = watch(10), rough = watch(120), stalled = watch(40,700)
assert.ok(even.slowest>.8 && even.fastest<1.1,JSON.stringify(even))
assert.ok(even.behind<260)
assert.ok(rough.slowest>.35 && rough.fastest<1.1,JSON.stringify(rough))
assert.ok(rough.worstOld>2,JSON.stringify(rough))
assert.ok(rough.behind<420)
// After a stall it goes on from where it stood, and never leaps to catch up.
assert.ok(stalled.fastest<1.1,JSON.stringify(stalled))
console.log('Steady playback: at most '+rough.fastest.toFixed(2)+' times the real speed, where it used to reach '+rough.worstOld.toFixed(1))

const track = makeTrack()
track.add(0,{ feet:[0,0,0],yaw:3,hands:null })
track.add(100,{ feet:[1,2,0],yaw:-3,hands:[[1,1,1,0,0,0],null] })
const half = track.at(50)
assert.deepEqual(half.feet,[.5,1,0])
assert.ok(Math.abs(Math.abs(half.yaw)-Math.PI)<.01)
assert.deepEqual(half.hands[0],[1,1,1,0,0,0])
track.add(200,{ feet:[90,0,0],yaw:0 })
assert.deepEqual(track.at(110).feet,[90,0,0])
// The same message twice, and a sender that starts over.
const clock = makeClock()
assert.deepEqual([clock.hear(9000,0),clock.hear(9000,5),clock.hear(9100,100),clock.hear(10,200)],[true,false,true,true])
assert.ok(clock.time(400)<=10)
