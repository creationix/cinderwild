import assert from 'node:assert/strict'
import { makePose, updatePose, updateScarves, updateTrail, embersKept, emberLife } from '../libs/pose.js'
import { gatherFires, most } from '../libs/firelight.js'
import { fox } from '../libs/fox.js'

const step = 1000/60
function travel (p,from,v,yaw,seconds,start,each) {
  const feet = [...from]
  let now = start
  for (let t=0;t<seconds*60;t++) {
    now += step
    for (let i=0;i<3;i++) feet[i] += v[i]*step/1000
    updatePose(p,feet,typeof yaw==='function' ? yaw(t/60) : yaw,now)
    each?.(feet,now)
  }
  return { feet,now }
}
const finite = o => assert.ok(o.every(Number.isFinite))

// Sprinting stays upright. A boost lies flat, and a slow stop stands up.
const p = makePose([0,10,0],0,0)
let at = travel(p,[0,10,0],[0,0,10.5],0,1,0)
assert.ok(p.pitch<.05)
at = travel(p,at.feet,[0,0,24],0,1,at.now)
assert.ok(Math.abs(p.pitch-Math.PI/2)<.12 && p.fly>.9)
at = travel(p,at.feet,[0,0,0],0,1.2,at.now)
assert.ok(p.pitch<.05)

// A turn banks, and never past the limit.
travel(p,at.feet,[0,0,24],t=>t*2,.4,at.now)
assert.ok(Math.abs(p.roll)<=.86)

// A fall spreads out. Touching down crouches for a moment.
const f = makePose([0,60,0],0,0)
at = travel(f,[0,60,0],[0,-22,0],0,1,0)
assert.ok(f.fall>.8 && f.pitch<.05)
at = travel(f,at.feet,[0,0,0],0,.15,at.now)
assert.ok(f.crouch>.05)
at = travel(f,at.feet,[0,0,0],0,.6,at.now)
assert.equal(f.crouch,0)

// The scarf keeps its length, streams behind in flight and hangs at rest.
const s = makePose([0,10,0],0,0)
let scarves
const cloth = (feet,now) => {
  scarves = updateScarves(s,[feet[0],feet[1]+1.3,feet[2]],now)
  for (const links of scarves) for (let i=1;i<links.length;i++) {
    finite(links[i].p)
    assert.ok(Math.abs(Math.hypot(...links[i].p.map((n,k)=>n-links[i-1].p[k]))-.2)<1e-6)
  }
}
at = travel(s,[0,10,0],[0,0,24],0,1.5,0,cloth)
assert.ok(scarves[0].at(-1).p[2]<at.feet[2]-.7)
at = travel(s,at.feet,[0,0,0],0,4,at.now,cloth)
assert.ok(scarves[0].at(-1).p[1]<at.feet[1]+.75)
// Being moved a long way drops the cloth's old place at once.
updatePose(s,[900,10,900],0,at.now+step)
assert.equal(s.scarves,null)
updateScarves(s,[900,11.3,900],at.now+step).forEach(l=>assert.ok(Math.hypot(l.at(-1).p[0]-900,l.at(-1).p[2]-900)<2))

// Embers are bounded and burn out where they were left.
const c = makePose([0,50,0],0,0)
at = travel(c,[0,50,0],[0,0,120],0,3,0,(feet,now)=>updateTrail(c,1,now))
assert.ok(c.trail.length>10 && c.trail.length<=embersKept)
updateTrail(c,0,at.now+emberLife+1)
assert.equal(c.trail.length,0)

// Never more lights than the shaders read, nearest first.
const flames = new Map(Array.from({length:40},(_,i)=>[i,{p:[i,0,0]}]))
const list = gatherFires({ flames,charges:[],heat:0 },null,[0,0,0],0,new Float32Array(most*4))
assert.equal(list.length,most*4)
assert.ok(list[0]<list[4] && list[4]<list[8] && list[15]>0)
assert.ok(gatherFires({ flames:new Map(),charges:[],heat:0 },null,[0,0,0],0,list).every(n=>!n))

fox((...b)=>finite(b),{x:3,petUntil:0},.5,false,1000)
console.log('Flight poses, scarf, embers and firelight passed')
