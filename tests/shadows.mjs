import assert from 'node:assert/strict'
import * as mat4 from '../vendor/gl-matrix-3.3.0/mat4.js'
import { visible } from '../libs/gl.js'
import { aimSun } from '../libs/shadows.js'

const size = 1024, span = 35, away = 72
const projection = mat4.ortho(mat4.create(),-span,span,-span,span,1,away*2+1)
const aim = (sun,at) => {
  const map = { size,origin:[0,0,0],vp:mat4.create(),cull:mat4.create() }
  aimSun(map,projection,sun,at,away)
  return map
}
const place = ({ vp,origin },p) => [0,1,2].map(k => p.reduce((sum,n,i) => sum+vp[k+i*4]*(n-origin[i]),vp[k+12]))
const sun = [-.5,.77,-.39]

// The map is centred on the land it is given, high country too.
for (const at of [[0,13,0],[140,96,823]]) {
  const [x,y,z] = place(aim(sun,at),at)
  assert.ok(Math.abs(x)<.002 && Math.abs(y)<.002 && Math.abs(z)<.02,'The land under the player is in the middle')
}

// Moving the map moves it by whole texels, so a shadow's edge holds still.
const still = [12.3,20,-7.7], a = place(aim(sun,[0,13,0]),still)
for (const at of [[1,13,0],[7,14,-5],[-11,19,8]]) {
  const b = place(aim(sun,at),still)
  for (const k of [0,1]) {
    const moved = (b[k]-a[k])*size/2
    assert.ok(Math.abs(moved-Math.round(moved))<.01,'Whole texels, not '+moved)
  }
}

// A tower above the sun's own camera still casts, and what lies beside the map doesn't.
const noon = aim([0,1,0],[0,13,0])
assert.ok(!visible(noon.vp,-8,120,-8) && visible(noon.cull,-8,120,-8),'High ground is drawn into the map')
assert.ok(!visible(noon.cull,span+20,0,0),'Ground off to the side is not')
console.log('Shadow map placement, steady edges and tall casters passed')
