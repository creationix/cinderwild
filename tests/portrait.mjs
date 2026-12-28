import assert from 'node:assert/strict'
import { pose } from '../app/portrait.js'
import { explorer } from '../libs/avatar.js'

for (const action of ['walk','look','inspect','wave']) {
  for (const side of [-1,1]) {
    for (let frame=0; frame<=130; frame++) {
      const body = pose(action,frame/24,side)
      body.look = {coat:0,trim:3,hat:5,pack:4,skin:1,hair:5}
      assert.ok(Math.abs(body.feet[0]) <= .38)
      explorer((...box)=>assert.ok(box.every(Number.isFinite)),body,0,false,body.stride)
      if (frame===0 || frame===130) {
        assert.ok(Math.abs(body.yaw-.38)<1e-6)
        assert.ok(body.feet[0]===0)
        assert.equal(body.eye[1],1.62)
        assert.ok(Math.abs(body.glance)<1e-6)
      }
    }
  }
}
console.log('Lobby actions return to center with finite avatar geometry')

// The lobby draws a player with no game around them. The graphics calls here
// do nothing, so only our own code can fail.
globalThis.location ??= { search:'',pathname:'/app/' }
globalThis.document ??= { body:{ classList:{ contains:() => false } } }
const calls = new Set()
const gl = new Proxy({},{ get:(_,name) => /^[A-Z]/.test(name) ? 1 : (...args) => {
  calls.add(name)
  return name==='getProgramParameter' ? args[1]===gl.LINK_STATUS && 1 : name==='getContextAttributes' ? {} : 1
} })
const { makeMobView } = await import('../libs/mob-view.js')
const model = makeMobView(gl)
const avatar = { feet:[0,0,0],eye:[0,1.62,0],seat:0,look:{},yaw:.4,stride:{ phase:0,amount:0 } }
const flat = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1])
model.draw(flat,{ eyePos:[0,0,0],avatar },{ tint:[1,1,1],fog:[0,0,0],ember:[0,0,0],sun:[0,1,0] })
assert.ok([...calls].some(name => name.startsWith('draw')))
console.log('The lobby draws its player without a game')
