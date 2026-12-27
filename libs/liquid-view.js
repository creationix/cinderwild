import { slotY } from './height.js'
import { createProgram, cubeCorner, instances, mist } from './gl.js'
import { liquidLimit } from './liquids.js'

// Each instance describes one exposed quad. Neighbors share the height of the
// corner between them, so a surface is one smooth sheet and never needs walls
// inside it. `rim` holds those heights at -X-Z, +X-Z, -X+Z and +X+Z.
const vertex = `#version 300 es
in vec4 cell;
in vec3 shape;
in vec4 rim;
uniform mat4 vp;
uniform vec3 eye;
out vec2 uv;
out vec3 way;
flat out float kind;
flat out float shade;
${cubeCorner}
void main() {
  int face = int(cell.w);
  vec3 p = cubeCorner(face, gl_VertexID, uv) + .5;
  uv = face >= 4 ? p.xz : vec2(face >= 2 ? p.z : p.x, p.y);
  float lip = p.z < .5 ? (p.x < .5 ? rim.x : rim.y) : (p.x < .5 ? rim.z : rim.w);
  p.y = p.y < .5 ? shape.x : lip;
  vec3 rel = cell.xyz - eye + p;
  way = rel;
  gl_Position = vp * vec4(rel, 1.0);
  kind = shape.z;
  shade = face == 4 ? 1.0 : face >= 2 ? .77 : .86;
  uv += (face >= 4 ? cell.xz : vec2(face >= 2 ? cell.z : cell.x, cell.y));
}`

const fragment = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 way;
flat in float kind;
flat in float shade;
uniform float time;
uniform vec3 tint;
${mist}
uniform float horizon;
uniform float glow;
out vec4 color;
void main() {
  bool lava = kind < 0.;
  // 4 to 7 is a stream running along +X, -X, +Z or -Z.
  bool stream = kind > 3.5;
  vec2 pixel = floor(uv * 16.) / 16.;
  float t = time * (lava ? .65 : 1.6);
  float wave = shade < .9
    ? sin(pixel.x*14. + sin(pixel.y*4. + t*4.)) + sin(pixel.y*7. + t*5.)
    : sin(pixel.x*8. + t + sin(pixel.y*12. - t)) + sin(pixel.y*17. - t*1.6);
  if (stream && shade > .9) {
    vec2 way = kind < 4.5 ? vec2(1.,0.) : kind < 5.5 ? vec2(-1.,0.) : kind < 6.5 ? vec2(0.,1.) : vec2(0.,-1.);
    float along = dot(pixel,way), across = dot(pixel,abs(way.yx));
    wave = sin(across*9. + sin(along*2. - t*2.5)) + sin(along*3.5 - t*7. + 1.6*sin(across*7.));
  }
  vec3 c = lava ? mix(vec3(.89, .13, .01), vec3(1., .54, .02), wave*.25+.5)
                : mix(vec3(.015, .33, .81), vec3(.06, .79, 1.), wave*.2+.5);
  if (wave > 1.55) c = lava ? vec3(1., .86, .19) : vec3(.55, .96, 1.);
  vec2 d = abs(fract(pixel) - .5);
  bool lit = kind > 2.5 && !stream;
  if (abs(kind) > 1. && !lit && !stream && max(d.x, d.y) == .3125) c = mix(c, vec3(1.), .58);
  float depth = length(way.xz);
  float fog = smoothstep(horizon*.53, horizon, depth);
  vec3 far = mist(way);
  if (!lava) c *= tint;
  // Seen from low down, still water mirrors the sky.
  if (!lava && shade > .9) c = mix(c, far, .42*smoothstep(3., 34., depth));
  if (lit) {
    // Slow bands of teal and violet, bright enough to see from the hills.
    float band = .5+.5*sin(pixel.x*.7 + pixel.y*.5 + time*.7 + wave*.4);
    vec3 shine = mix(vec3(.10,.95,.80), vec3(.60,.38,1.), band)*(.82+.09*wave);
    c = mix(c, shine, glow);
  }
  color = vec4(mix(c*shade, far, fog), lava ? 1. : lit ? mix(.68,.86,glow) : .68);
}`

export function makeLiquidView (gl, game, world) {
  const { program, attributes, uniforms } = createProgram(gl, vertex, fragment)
  const batch = instances(gl,attributes,[['cell',4],['shape',3],['rim',4]],liquidLimit*6)
  const { data } = batch
  const flow = game.liquids
  const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]]
  let version = -1, waterVersion = -1, n = 0
  const origin = [0, 0, 0]
  const height = flow.height
  // A pond's slots never change, so find the ones with no water above once.
  const surfaces = new WeakMap()
  function surface (pond) {
    if (!surfaces.has(pond)) {
      const slots = new Set(pond)
      surfaces.set(pond,pond.filter(slot => !slots.has(slot+256)))
    }
    return surfaces.get(pond)
  }
  function rebuild (eye) {
    n = 0
    origin[0] = Math.floor(eye[0])
    origin[2] = Math.floor(eye[2])
    // The average over the water that meets at a corner, or all the way up
    // where some of it goes on above.
    function corner (cell, dx, dz) {
      let sum = 0, count = 0
      for (const [a,b] of [[0,0],[dx,0],[0,dz],[dx,dz]]) {
        const n = flow.get(cell.x+a,cell.y,cell.z+b)
        if (n?.type !== cell.type || (n.rain && !cell.rain)) continue
        const h = height(n)
        if (h >= 1) return 1
        sum += h
        count++
      }
      return count ? sum/count : .9
    }
    const rim = [.9,.9,.9,.9]
    function quad (cell, face, bottom, top) {
      data[n++] = cell.x - origin[0]
      data[n++] = cell.y
      data[n++] = cell.z - origin[2]
      data[n++] = face
      data[n++] = bottom
      data[n++] = top
      data[n++] = (cell.type === 'water' ? 1 : -1) * (cell.flow>=0 && cell.flow<4 ? 4+cell.flow : cell.type==='lava' && cell.source && !cell.natural ? 2 : cell.type==='water' && game.dream?.glows(cell.x,cell.z) ? 3 : 1)
      for (const h of rim) data[n++] = h
    }
    for (const cell of flow.cells.values()) {
      const { x, y, z } = cell
      if (!game.loaded(x, z)) continue
      const top = height(cell)
      if (top >= 1) rim.fill(1)
      else for (let i=0; i<4; i++) rim[i] = corner(cell, i&1 ? 1 : -1, i&2 ? 1 : -1)
      if (top < 1) quad(cell, 4, 0, top)
      if (!flow.get(x, y - 1, z)) quad(cell, 5, 0, top)
      for (let i = 0; i < sides.length; i++) {
        const [dx, dz] = sides[i]
        const next = flow.get(x+dx, y, z+dz)
        // Only the edge shows, or the part of a fall above the next surface.
        if (next?.type === cell.type && (top < 1 || height(next) >= 1)) continue
        const bottom = height(next)
        if (bottom < top) quad(cell, i, bottom, top)
      }
    }
    rim.fill(.9)
    // Beyond the active area only the top of each pond is visible.
    for (const c of world.columns.values()) {
      if (c.active || !c.pond?.length) continue
      for (const slot of surface(c.pond)) {
        if (n+11>data.length) break
        const x=c.x*16+(slot&15), y=slotY(slot), z=c.z*16+((slot>>4)&15)
        if (c.kinds[slot] || flow.missing(x,y,z)) continue
        quad({x,y,z,type:'water'},4,0,.9)
      }
    }
    waterVersion = world.waterVersion
    batch.upload(n)
    version = flow.version
  }
  function draw (vp, { eyePos }, sky) {
    if (waterVersion !== world.waterVersion || version !== flow.version) rebuild(eyePos)
    if (!n) return
    gl.useProgram(program)
    gl.uniformMatrix4fv(uniforms.vp, false, vp)
    gl.uniform3f(uniforms.eye, eyePos[0]-origin[0], eyePos[1], eyePos[2]-origin[2])
    gl.uniform3fv(uniforms.tint, sky.tint)
    gl.uniform3fv(uniforms.haze, sky.fog)
    gl.uniform3fv(uniforms.ember, sky.ember)
    gl.uniform3fv(uniforms.sun, sky.sun)
    gl.uniform1f(uniforms.horizon,world.horizon)
    gl.uniform1f(uniforms.glow,Math.min(1,Math.max(0,(.12-sky.sun[1])*5)))
    gl.uniform1f(uniforms.time, (game.now % 60000) / 1000)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    batch.draw(n, 6)
    gl.disable(gl.BLEND)
  }
  function dispose () {
    batch.dispose()
    gl.deleteProgram(program)
  }
  return { draw, dispose }
}
