import assert from 'node:assert/strict'
import { cruise, cruiseLimit, crashSpeed, moveSpeed, makePlayer } from '../libs/player.js'
import { makeBlast, craterRadius } from '../libs/blast.js'
import { blastEdit, blastSize } from '../libs/crater.js'

const base = moveSpeed(true,false,false)
const near = (a,b,slack=.3) => assert.ok(Math.abs(a-b)<=slack,a+' is not '+b)
function pilot () {
  const step = cruise()
  const t = { step, x:0, get speed () { return Math.hypot(...step.velocity) },
    fly (seconds,heading,pace=base,gathers=true) { for (let i=0;i<Math.round(seconds*60);i++) { step(1/60,heading,pace,gathers); t.x += step.velocity[0]/60 } return t.speed } }
  return t
}
// The stick answers at once, then speed builds slowly to a top.
let t = pilot()
near(t.fly(1/60,[1,0,0]),base,.01)
near(t.fly(.9,[1,0,0]),base,.01)
near(t.fly(2.1,[1,0,0]),base+12)
assert.equal(Math.round(t.fly(20,[1,0,0])),base+cruiseLimit)
// Letting go at top speed coasts a long way, then stops.
const from = t.x
assert.ok(t.fly(1,null)>40)
assert.ok(t.fly(1,null)>20)
assert.equal(t.fly(2,null),0)
assert.ok(t.x-from>80 && t.x-from<130,'coasted '+(t.x-from))
// At a plain pace it stops short, so building stays exact.
t = pilot()
t.fly(.5,[1,0,0])
t.x = 0
assert.equal(t.fly(.25,null),0)
assert.ok(t.x<1.5)
// Pushing again while coasting picks up from there.
t = pilot()
t.fly(20,[1,0,0])
t.fly(1,null)
assert.ok(t.fly(.5,[1,0,0])>38)

// Turns keep most of the speed: 20, 45 and 90 degrees, and a slow curve.
const turn = (degrees,seconds=1) => {
  const t = pilot(), a = degrees*Math.PI/180
  t.fly(20,[1,0,0])
  t.fly(seconds,[Math.cos(a),0,Math.sin(a)])
  const [x,,z] = t.step.velocity
  near(Math.atan2(z,x)*180/Math.PI,degrees,2)
  return t.speed
}
assert.ok(turn(20)>56,'20: '+turn(20))
assert.ok(turn(45)>50,'45: '+turn(45))
assert.ok(turn(90,1.5)>30 && turn(90,1.5)<turn(45),'90: '+turn(90,1.5))
t = pilot()
t.fly(20,[1,0,0])
for (let i=0;i<240;i++) t.fly(1/60,[Math.cos(i*.02),0,Math.sin(i*.02)])
assert.ok(t.speed>57,'curve '+t.speed)
// The turn takes a moment, so the player swings wide.
t = pilot()
t.fly(20,[1,0,0])
t.fly(.1,[0,0,1])
assert.ok(t.step.velocity[0]>30)
// Doubling back brakes harder than coasting, then goes.
t = pilot()
t.fly(20,[1,0,0])
assert.ok(t.fly(1,[-1,0,0])<22)
t.fly(1,[-1,0,0])
near(t.step.velocity[0],-base,7)
// Letting go of boost eases back. Survival never builds up. Half a stick is half the pace.
t = pilot()
t.fly(.5,[1,0,0],24,false)
assert.ok(t.fly(.2,[1,0,0],12,false)>19)
near(t.fly(1,[1,0,0],12,false),12)
assert.equal(pilot().fly(20,[1,0,0],12,false),12)
assert.equal(pilot().fly(20,[.3,0,0]),base*.3)

// Meeting things: a wall at X 10, the ground at 5 and a ceiling at 20.
const solid = (x,y,z) => x>=10 || y<5 || y>=20
const hit = (vx,vy,vz=0) => {
  const p = makePlayer(solid,5,10,0)
  for (let i=0;i<120;i++) {
    const landing = p.move(1/60,vx/60,vz/60,false,vy/60)
    if (landing || p.hit.includes(1)) return { landing,hit:[...p.hit],p }
  }
}
for (const [v,axis] of [[[60,0],0],[[0,-60],1],[[0,60],1]]) {
  const { landing,hit:axes } = hit(...v)
  assert.equal(landing.crash,true)
  near(landing.fall,60*60/66,.01)
  assert.deepEqual(axes,[0,1,2].map(k=>k===axis ? 1 : 0))
}
assert.equal(hit(crashSpeed-2,0).landing,undefined,'a plain boost only bumps')
assert.equal(hit(20,0,60).landing,undefined,'and a graze is harmless')
t = pilot()
t.fly(20,[1,0,0])
t.step.stop([1,0,0],true)
assert.equal(t.speed,0)
assert.ok(t.fly(1/60,[1,0,0])<=base+.01,'the wall takes the build-up')

// The crash blasts a hole as wide as a fall at that speed would.
const crash = speed => {
  const world = { edits:[],loaded:()=>true,solid,rebuild(){} }, game = makeBlast(world)
  game.gear.toggleMode(0)
  const { landing,p } = hit(speed,0)
  game.update(1000,null,p.feet,p.eye,landing)
  return world.edits
}
assert.deepEqual(crash(60),[blastEdit([10,10,-1],craterRadius(55),true)])
assert.equal(blastSize(crash(28)[0]),2)
assert.ok(crash(72)[0][3]>crash(60)[0][3])
console.log('Flight build-up, coasting, turns, braking and crashes passed')
