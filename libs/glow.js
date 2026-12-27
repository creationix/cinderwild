import { createProgram } from './gl.js'

// Soft light around fire, crystals and lamps. Shaders mark what shines in
// alpha (1 is nothing), so snow, pale fur and clouds never bloom. The scene
// is resolved once, blurred at a quarter of its size and smaller, then drawn
// back with a light grade. Controls come later and stay sharp.
const vertex = `#version 300 es
out vec2 uv;
void main () {
  uv = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  gl_Position = vec4(uv*2.-1.,0.,1.);
}`
const head = `#version 300 es
precision mediump float;
in highp vec2 uv;
uniform sampler2D image;
uniform highp vec2 texel;
out vec4 color;
`
const pick = head+`
vec3 lit (vec2 at) { vec4 c = texture(image,at); return c.rgb*(1.-c.a); }
void main () {
  color = vec4((lit(uv+texel*vec2(-1.,-1.))+lit(uv+texel*vec2(1.,-1.))+lit(uv+texel*vec2(-1.,1.))+lit(uv+texel))*.11,1.);
}`
const shrink = head+`
void main () {
  color = texture(image,uv)*.5;
  for (int i=0;i<4;i++) color += texture(image,uv+texel*vec2(i&1,i>>1)*2.-texel)*.125;
}`
const grow = head+`
void main () {
  color = vec4(0.);
  for (int i=0;i<4;i++) {
    vec2 way = vec2(i&1,i>>1)*2.-1.;
    color += texture(image,uv+texel*way*.5)/6. + texture(image,uv+texel*vec2(i<2 ? way.x : 0.,i<2 ? 0. : way.x))/12.;
  }
}`
// Light spreads from the sun past whatever stands in front of it.
const shaft = head+`
uniform vec3 source;
void main () {
  vec2 step = (source.xy-uv)/28.*.9, at = uv+step*fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5);
  vec3 sum = vec3(0.);
  float weight = 1.;
  for (int i=0;i<28;i++) {
    sum += texture(image,at).rgb*weight;
    weight *= .965;
    at += step;
  }
  color = vec4(sum*vec3(1.,.80,.58)*source.z*.085,1.);
}`
const finish = head+`
uniform sampler2D soft;
void main () {
  vec3 c = texture(image,uv).rgb;
  vec3 g = texture(soft,uv).rgb;
  // Screen, so a bright sky behind a spark keeps its color.
  c = 1.-(1.-c)*(1.-min(g,vec3(1.)));
  // A touch more depth and color. Black and white stay where they are.
  c = mix(c,c*c*(3.-2.*c),.16);
  c = mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.07);
  color = vec4(c,1.);
}`

const steps = 4

export function makeGlow (gl) {
  const programs = [pick,shrink,grow,finish,shaft].map(f => createProgram(gl,vertex,f))
  const [first,down,up,last,rays] = programs
  gl.useProgram(last.program)
  gl.uniform1i(last.uniforms.soft,1)
  let width = 0, height = 0, scene, chain = [], beam
  function target (w,h) {
    const texture = gl.createTexture(), framebuffer = gl.createFramebuffer()
    gl.bindTexture(gl.TEXTURE_2D,texture)
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,w,h)
    for (const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
      [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D,k,v)
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
    return { texture,framebuffer,w,h }
  }
  function clear () {
    for (const t of scene ? [scene,beam,...chain] : []) {
      gl.deleteTexture(t.texture)
      gl.deleteFramebuffer(t.framebuffer)
    }
  }
  function resize () {
    clear()
    width = gl.drawingBufferWidth
    height = gl.drawingBufferHeight
    scene = target(width,height)
    beam = target(Math.max(1,width>>2),Math.max(1,height>>2))
    chain = Array.from({length:steps},(_,i) => target(Math.max(1,width>>(i+2)),Math.max(1,height>>(i+2))))
  }
  function pass ({ program,uniforms },from,to,size = from) {
    gl.useProgram(program)
    gl.bindFramebuffer(gl.FRAMEBUFFER,to?.framebuffer ?? null)
    gl.viewport(0,0,to?.w ?? width,to?.h ?? height)
    gl.bindTexture(gl.TEXTURE_2D,from.texture)
    if (uniforms.texel) gl.uniform2f(uniforms.texel,1/size.w,1/size.h)
    gl.drawArrays(gl.TRIANGLES,0,3)
  }
  // Where the sun is on the screen, and how strongly it streams from there.
  function source (vp,{ sun,ember,gloom = 0 }) {
    const at = i => vp[i]*sun[0]+vp[i+4]*sun[1]+vp[i+8]*sun[2], w = at(3)
    if (w<=.05 || sun[1]<-.02) return
    const x = at(0)/w, y = at(1)/w, edge = Math.max(Math.abs(x),Math.abs(y))
    const power = Math.min(1,Math.max(0,(1.5-edge)*2))*(1-gloom)*(.35+.65*Math.min(1,ember[0]*1.8))
    return power>.01 && [x*.5+.5,y*.5+.5,power]
  }
  function draw (vp,day) {
    if (width!==gl.drawingBufferWidth || height!==gl.drawingBufferHeight) resize()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,scene.framebuffer)
    gl.blitFramebuffer(0,0,width,height,0,0,width,height,gl.COLOR_BUFFER_BIT,gl.NEAREST)
    gl.disable(gl.DEPTH_TEST)
    gl.activeTexture(gl.TEXTURE0)
    pass(first,scene,chain[0])
    for (let i=1;i<steps;i++) pass(down,chain[i-1],chain[i])
    const from = vp && source(vp,day)
    if (from) {
      gl.useProgram(rays.program)
      gl.uniform3fv(rays.uniforms.source,from)
      pass(rays,chain[0],beam)
    }
    // Add each wider blur to the one before it on the way back up.
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE)
    for (let i=steps-1;i;i--) pass(up,chain[i],chain[i-1])
    if (from) pass(up,beam,chain[0])
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D,chain[0].texture)
    gl.activeTexture(gl.TEXTURE0)
    pass(last,scene)
    gl.enable(gl.DEPTH_TEST)
  }
  function dispose () {
    clear()
    for (const { program } of programs) gl.deleteProgram(program)
  }
  return { draw, dispose }
}
