import assert from 'node:assert/strict'
import { followCamera, facing, spectatorRotation } from '../fly/camera.js'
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

const watch = spectatorRotation()
const look = { viewYaw:Math.PI-.1, viewPitch:-.25 }
assert.deepEqual({...watch(look,16)},{yaw:look.viewYaw,pitch:look.viewPitch})
// A quick look around moves the watcher's view a little at a time, the short
// way round, and settles without passing it.
const across = { viewYaw:-Math.PI+.4, viewPitch:.25 }
let turned = look.viewYaw, most = 0
for (let i=0;i<90;i++) {
  const { yaw,pitch } = watch(across,16)
  most = Math.max(most,yaw-turned<Math.PI ? Math.abs(Math.atan2(Math.sin(yaw-turned),Math.cos(yaw-turned))) : 0)
  turned = yaw
  assert.ok(pitch<=.2500001)
}
assert.ok(most<.04 && Math.abs(Math.atan2(Math.sin(turned-across.viewYaw),Math.cos(turned-across.viewYaw)))<.01)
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
console.log('A watcher sees turns, walls and trees eased')
