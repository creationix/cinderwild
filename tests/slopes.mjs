import assert from 'node:assert/strict'
import { makePlayer } from '../libs/player.js'
import { shapes } from '../libs/graphics.js'
import { stairRotation } from '../libs/orientation.js'

shapes.cubes = false
// Land as steps: `ground(x,z)` is the height of its top.
function land (ground, natural = true, roof = Infinity) {
  const solid = (x,y,z) => y<ground(x,z) || y>=ground(x,z)+roof
  if (natural) solid.slope = (x,y,z) => solid(x,y,z)
  return solid
}
// Walk along X at a steady pace and note where the eyes went.
function walk (solid, y, speed, fps, seconds, { from = .5, auto = true } = {}) {
  const p = makePlayer(solid,from,y,.5), path = []
  for (let i=0;i<fps/2;i++) p.move(1/fps,0,0,false,null,1.62,false,null,false,auto)
  for (let i=0;i<fps*seconds;i++) {
    p.move(1/fps,speed/fps,0,false,null,1.62,false,null,false,auto)
    assert.ok(!solid(Math.floor(p.feet[0]),Math.floor(p.feet[1]+.001),Math.floor(p.feet[2])),'never inside the ground')
    assert.ok(Math.abs(p.stance[1]-p.eye[1]+1.62)<1e-9)
    path.push([p.eye[0],p.eye[1]-1.62,p.velocity])
  }
  return { p,path }
}
// How far the eyes stray from a straight line, and the sharpest change of pace.
function bumps (path, slope) {
  const off = path.map(([x,y]) => y-slope*x), rate = path.slice(1).map(([,y],i) => y-path[i][1])
  return { sway:Math.max(...off)-Math.min(...off),jolt:Math.max(...rate.slice(1).map((v,i) => Math.abs(v-rate[i]))),rate }
}
for (const fps of [30,60,90]) for (const speed of [3,5.5,10.5]) for (const run of [1,2,3]) for (const way of [1,-1]) {
  const solid = land(x => 40+way*Math.floor(x/run)), { p,path } = walk(solid,40,speed,fps,2,{ from:.5 })
  const name = [fps,speed,run,way].join()
  assert.ok(Math.abs(p.feet[0]-.5-2*speed)<.01,name+' keeps its pace')
  assert.ok(path.every(q => q[2]===0),name+' never leaves the ground')
  const { sway,jolt,rate } = bumps(path.slice(fps/2),way/run)
  assert.ok(sway<(run<3 ? .22 : .5),name+' sways '+sway)
  assert.ok(jolt<.6*speed/fps/run+.01,name+' jolts '+jolt)
  assert.ok(rate.every(v => v*way>-1e-6),name+' never goes back')
}
// Built walls still take a hop, cliffs still stop you, and a drop of two is a fall.
const wall = walk(land(x => x<3 ? 0 : 1,false),0,4,60,2)
assert.ok(Math.max(...wall.path.map(q => q[1]))>1.15 && wall.p.feet[1]===1)
assert.ok(walk(land(x => x<3 ? 0 : 2),0,4,60,2).p.feet[0]<3)
const drop = walk(land(x => x<3 ? 2 : 0),2,4,60,2)
assert.ok(drop.path.some(q => q[2]<-5) && drop.p.feet[1]===0)
// So does the tall side of a stair, but without auto-jump it just stops you.
for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const auto of [true,false]) {
  const stair = (x,y,z) => y===0 && x===dx*3 && z===dz*3
  const solid = (x,y,z) => y<0 || stair(x,y,z)
  solid.step = (x,y,z) => stair(x,y,z) && stairRotation(-dx,-dz)
  const p = makePlayer(solid,.5,0,.5)
  let top = 0
  for (let i=0;i<60;i++) { p.move(1/60,dx/20,dz/20,false,null,1.62,false,null,false,auto); top = Math.max(top,p.feet[1]) }
  assert.ok(auto ? top>1 : top===0 && Math.hypot(p.feet[0]-.5,p.feet[2]-.5)<2.5,'stair from '+[dx,dz,auto,top])
}
// The land carries you up without auto-jump, and a low roof stops you.
assert.equal(walk(land(x => x<3 ? 0 : 1),0,4,60,2,{ auto:false }).p.feet[1],1)
const low = land(x => x<3 ? 0 : 1)
const roofed = (x,y,z) => low(x,y,z) || y===2
roofed.slope = low.slope
assert.ok(walk(roofed,0,4,60,2).p.feet[0]<3)
// On the flat nothing moves, and a jump on a slope is still a jump.
assert.ok(walk(land(() => 5),5,5.5,60,1).path.every(q => Math.abs(q[1]-5)<1e-9))
{
  const { p } = walk(land(x => 40+Math.floor(x)),40,5,60,1), start = p.eye[1]
  p.queueJump()
  let peak = 0
  for (let i=0;i<20;i++) { p.move(1/60,0,0,false); peak = Math.max(peak,p.eye[1]-start) }
  assert.ok(peak>1.1,'jumps '+peak)
}
// Among cubes the walk stays as easy, and the body comes to rest on top of them.
{
  shapes.cubes = true
  const solid = land(x => 40+Math.floor(x/2)), { p,path } = walk(solid,40,5.5,60,2)
  assert.ok(Math.abs(p.feet[0]-11.5)<.01 && path.every(q => q[2]===0))
  for (let i=0;i<60;i++) p.move(1/60,0,0,false)
  assert.ok(Math.abs(p.stance[1]-p.feet[1])<.01,'stands on the cube '+p.stance)
  shapes.cubes = false
}
// At the edge of a ledge that isn't land, the body stays on it until it falls.
for (const high of [1,2,3]) for (const slow of [.4,5.5]) {
  const ledge = (x,y,z) => y<10 || x<4 && y<10+high
  ledge.slope = (x,y,z) => y<10
  const p = makePlayer(ledge,2.5,10+high,.5)
  let edge = 0
  for (let i=0;i<900 && p.feet[1]===10+high;i++) {
    p.move(1/60,slow/60,0)
    if (p.feet[1]!==10+high) break
    if (p.feet[0]>4) edge++
    assert.ok(Math.abs(p.stance[1]-p.feet[1])<.01,high+' high, sinks '+(p.stance[1]-p.feet[1]))
  }
  assert.ok(edge>1,'stood over the edge')
}
console.log('Slopes are walked smoothly')
