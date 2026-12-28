import assert from 'node:assert/strict'
import { followCamera, facing, makeDirector } from '../fly/camera.js'
import { makeBlast } from '../libs/blast.js'

const eye = [.5, 2.5, .5]
const basis = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]
let wall = 9
const follow = followCamera((x,y,z) => z >= wall)
for (let i = 0; i < 30; i++) follow(eye,basis,16,1.6)
assert.ok(follow(eye,basis,16,1.6)[2] > 5)
assert.equal(follow(eye,basis,16,1.6)[0],eye[0])
const strafe = followCamera(()=>false)
for (const aspect of [.6,1.6,2.4]) {
  for (let i=0; i<40; i++) {
    const moving = [i*.1,2.5,.5]
    const camera = strafe(moving,basis,16,aspect)
    if (i>2) {
      assert.equal(camera[0],moving[0])
      assert.ok(camera[1]>moving[1])
    }
  }
}
wall = 3
const close = follow(eye,basis,16,1.6)[2]
assert.ok(close < 2.9 && close > 2)
wall = 9
const easing = follow(eye,basis,16,1.6)[2]
assert.ok(easing > close && easing < close+.3)
wall = 1
assert.equal(follow(eye,basis,16,1.6),eye)

let blocked = false
const game = makeBlast({
  solid: (x,y,z) => z === -4 || (blocked && x === 0 && z === -1),
  loaded: () => true, edits: []
})
const action = { origin: eye, camera: [1.5,2.5,4.5], direction: [0,0,-1] }
game.update(0,action)
assert.deepEqual(game.target,[1,2,-4])
blocked = true
game.update(100,action)
assert.deepEqual(game.target,[0,2,-1])
console.log('Follow distance, wall retraction, cursor alignment and blocked reach passed')

const face = facing()
assert.equal(face(0,16,0,true,[0,0,0]),0)
assert.equal(face(100,100,1.5,true,[0,0,0]),0, 'orbit while idle')
const turn = face(200,100,1.5,true,[-1,0,0])
assert.ok(turn > 0 && turn < Math.PI/2)
assert.ok(face(300,100,1.5,true,[-1,0,0],{ mine:true, direction:[0,0,1] }) < turn)
assert.equal(face(400,100,1.5,false,[-1,0,0]),1.5)
const jump = followCamera(()=>false)
for(let i=0;i<50;i++) jump(eye,basis,16,1.6)
const beforeJump = jump(eye,basis,16,1.6)[1]
const lifted = jump([.5,3,.5],basis,16,1.6)[1]
assert.ok(lifted > beforeJump && lifted < beforeJump+.5)
console.log('Independent orbit, tool facing and jump damping passed')

// Something passing behind the player eases a watcher's camera in.
let post = false
const calm = followCamera((x,y,z) => post && z>=3,true)
let far = 0
for (let i=0;i<300;i++) far = calm(eye,basis,16,1.6)[2]
post = true
const first = calm(eye,basis,16,1.6)[2]
assert.ok(first<far && far-first<1)
for (let i=0;i<40;i++) calm(eye,basis,16,1.6)
const near = calm(eye,basis,16,1.6)[2]
post = false
for (let i=0;i<20;i++) assert.ok(Math.abs(calm(eye,basis,16,1.6)[2]-near)<.05,'it waits before going back out')
console.log('A watcher sees walls and trees eased')

// Two watchers start on different sides, drift slowly and never jump.
const turnOf = (a,b) => Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
let count = 5
const random = () => (count = Math.imul(count,48271)>>>0)/2**32
function film (solid, place, seconds, view = 0) {
  const direct = makeDirector(solid,place,random), seen = []
  for (let i=0;i<seconds*60;i++) seen.push(direct(eye,view,1000/60))
  return seen
}
const [one,two] = [1,2].map(place => film(()=>false,place,120))
assert.ok(turnOf(one[0].yaw,two[0].yaw)>1)
for (const seen of [one,two]) {
  for (let i=1;i<seen.length;i++) assert.ok(turnOf(seen[i].yaw,seen[i-1].yaw)<.004 && Math.abs(seen[i].pitch-seen[i-1].pitch)<.012)
  assert.ok(Math.max(...seen.map(s=>s.pitch))-Math.min(...seen.map(s=>s.pitch))>.15,'high shots and low ones')
  assert.ok(turnOf(seen[0].yaw,seen[900].yaw)>.3,'it drifts')
}
// In a tunnel it looks along it, from either end, and stays there.
const tunnel = (x,y,z) => x<0 || x>0 || y<1 || y>2
for (let place=1;place<6;place++) for (const { yaw,pitch } of film(tunnel,place,60).slice(300)) {
  assert.ok(Math.abs(Math.sin(yaw))<.5 && pitch>-.3,'along the tunnel: '+yaw+' '+pitch)
}
// With its back to a wall it goes to the open side.
for (let place=1;place<6;place++) for (const { yaw } of film((x,y,z)=>z>1,place,60).slice(300)) assert.ok(Math.cos(yaw)<.45,'away from the wall: '+yaw)
// Down a shaft it looks from above.
assert.ok(film((x,y,z)=>y<4 && (Math.abs(x)>1 || Math.abs(z)>1),1,20).at(-1).pitch<-.6)
console.log('Watching drifts through slow shots, each screen from its own side, and finds the open side in tight places')
