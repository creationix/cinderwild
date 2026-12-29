import * as mat4 from '../vendor/gl-matrix-3.3.0/mat4.js'
import { createProgram } from './gl.js'
import { pushScale } from './round.js'
import { graphics } from './graphics.js'

const vertex = `#version 300 es
in vec4 data;
uniform mat4 vp;
uniform vec3 offset;
void main() {
  // Skip transparent window panes, which have bit 23 set on every
  // vertex, and drop the edges that x carries above 128.
  gl_Position = data.w >= 8388608. ? vec4(2.,2.,2.,1.) : vp*vec4(vec3(mod(data.x,128.),data.yz)+offset,1.);
  // What rises past the sun's own camera still casts, from right in front of it.
  gl_Position.z = max(gl_Position.z,-1.);
}`
const fragment = `#version 300 es
precision mediump float;
void main() {}`

const roundVertex = `#version 300 es
// The same attributes, in the same order, as the worn ground's own shader,
// so both read one vertex array. Only the place and the push matter here.
in vec3 spot;
in vec2 skin;
in vec4 push;
in vec4 face;
in vec2 blend;
uniform mat4 vp;
uniform vec3 offset;
void main() {
  gl_Position = vp*vec4(spot/256.+push.xyz*${pushScale}+offset,1.);
  gl_Position.z = max(gl_Position.z,-1.);
}`

// How many frames share the work of drawing the wide map.
export const shares = 8

// A depth map of `span` blocks each way, seen from the sun `away` blocks off.
function makeMap (gl,size,span,away) {
  const depth = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,depth)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT16,size,size)
  for (const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D,k,v)
  gl.bindTexture(gl.TEXTURE_2D,null)
  const target = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER,target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
  gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  function dispose () {
    gl.deleteFramebuffer(target)
    gl.deleteTexture(depth)
  }
  if (!ok) return dispose()
  const projection = mat4.ortho(mat4.create(),-span,span,-span,span,1,away*2+1)
  return { size,span,depth,target,dispose, next:0, origin:[0,13,0], vp:mat4.create(), cull:mat4.create(),
    aim (sun,at) { aimSun(this,projection,sun,at,away) } }
}

// Look at `at` from the sun. The map only ever moves by whole texels, so
// edges hold still while the player moves. `cull` leaves out how far off
// things are, since anything between the sun and the ground casts.
export function aimSun (map,projection,sun,at,away) {
  const { size,origin,vp,cull } = map
  for (let i=0;i<3;i++) origin[i] = Math.round(at[i])
  mat4.lookAt(vp,sun.map(n => n*away),[0,0,0],[0,0,1])
  mat4.multiply(vp,projection,vp)
  for (const k of [0,1]) {
    const texel = -(vp[k]*origin[0]+vp[k+4]*origin[1]+vp[k+8]*origin[2])*size/2
    vp[k+12] += (Math.round(texel)-texel)*2/size
  }
  mat4.copy(cull,vp)
  cull[2] = cull[6] = cull[10] = cull[14] = 0
}

export function makeShadows (gl) {
  // A slow television's chip has no time for a shadow map.
  if (graphics().lean) return
  const setting = new URLSearchParams(location.search).get('shadows')
  const xr = location.pathname.startsWith('/xr/')
  const low = navigator.hardwareConcurrency<=4 || navigator.deviceMemory<=4
  if (setting==='off' || (low && !setting)) return
  const high = setting==='high' || (!setting && !xr && navigator.hardwareConcurrency>=8)
  // Sharp shadows close by, and a wide map of all the land around, so the
  // sharp ones never end at a line that follows whoever is flying.
  const near = makeMap(gl,high ? 1024 : 512,high ? 35 : 21,72)
  if (!near) return
  // The wide one is drawn a share at a time into a spare, then they trade places.
  const broad = () => xr ? null : makeMap(gl,high ? 2048 : 1024,288,300)
  let wide = broad(), spare = wide && broad(), share = 0

  const {program,uniforms} = createProgram(gl,vertex,fragment)
  let strength = 0, worn
  function cast ({ vp,cull,origin,size,span,target },terrain,rounded,distant,share) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,target)
    gl.viewport(0,0,size,size)
    if (!share) gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.enable(gl.POLYGON_OFFSET_FILL)
    gl.polygonOffset(1.4,2)
    gl.useProgram(program)
    gl.uniformMatrix4fv(uniforms.vp,false,vp)
    terrain(cull,origin,uniforms.offset,span+24,!!rounded,share)
    distant?.(cull,origin,uniforms.offset,share)
    if (rounded) {
      worn ??= createProgram(gl,roundVertex,fragment)
      gl.useProgram(worn.program)
      gl.uniformMatrix4fv(worn.uniforms.vp,false,vp)
      rounded(cull,origin,worn.uniforms.offset,span+24)
    }
    gl.disable(gl.POLYGON_OFFSET_FILL)
  }
  // `ground` is where the land lies under the player, however high they fly.
  function update (now,day,body,ground,framebuffer,{ terrain,distant,rounded },mobs) {
    strength = Math.min(1,Math.max(0,(day.sun[1]-.01)*11))*(1-(day.gloom || 0))
    if (!strength) return
    const sun = Array.from(day.sun), first = !near.next, close = now>=near.next, broad = spare && (share || now>=spare.next)
    if (!close && !broad) return
    if (broad) do {
      if (!share) spare.aim(sun,ground)
      cast(spare,terrain,null,distant,share)
      share = (share+1)%shares
      if (!share) {
        [wide,spare] = [spare,wide]
        spare.next = now+(high ? 400 : 900)
      }
    } while (first && share)
    if (close) {
      near.next = now+(high ? 50 : 110)
      near.aim(sun,ground)
      cast(near,terrain,rounded)
      mobs.draw(near.vp,{eyePos:near.origin,avatar:body.observer ? null : body,casting:true},day)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer)
    // XR sets the viewport for each eye directly after this shared pass.
    if (!framebuffer) gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
  }
  function bind (u,eye,level) {
    const from = ({ origin }) => eye.map((n,i) => n-origin[i])
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D,near.depth)
    gl.uniform1i(u.sunDepth,2)
    gl.uniformMatrix4fv(u.sunVP,false,near.vp)
    gl.uniform3fv(u.relativeEye,from(near))
    gl.uniform1f(u.shadowStrength,level || xr ? strength : 0)
    gl.uniform1f(u.softness,level ? (level>1 ? 1.25 : .8)/near.size : 0)
    if (spare) {
      gl.activeTexture(gl.TEXTURE5)
      gl.bindTexture(gl.TEXTURE_2D,wide.depth)
      gl.uniform1i(u.wideDepth,5)
      gl.uniformMatrix4fv(u.wideVP,false,wide.vp)
      gl.uniform3fv(u.wideEye,from(wide))
      gl.uniform1f(u.wideTexel,1/wide.size)
    }
    gl.activeTexture(gl.TEXTURE0)
  }
  function dispose () {
    gl.deleteProgram(program)
    if (worn) gl.deleteProgram(worn.program)
    near.dispose()
    wide?.dispose()
    spare?.dispose()
  }
  return {update,bind,dispose,wide:!!spare}
}
