import { stackLimit } from './salvage.js'
import { rotations } from './orientation.js'
import { fireLimit } from './fire.js'
import { blastGravity, maxCharges } from './blast.js'
import { maxFragments } from './crater.js'
import { blocks, blockNames } from './blocks.js'
import { mostDrawn } from './wreck.js'
import { air, createProgram, cubeCorner, instances, setAir } from './gl.js'
import { daylight, paint, styled } from './style.js'

// One instanced draw for charges, the targeting outline and flying chips.
const vertex = `#version 300 es
in vec4 cube;
in vec2 style;
in vec3 origin;
uniform mat4 vp;
uniform mat3 previewRotation;
uniform ivec3 tiles[${blockNames.length * 2}];
flat out int layer;
mat2 rotation(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}
vec3 tip(vec3 v, vec2 d, float a) {
  float along = dot(v.xz, d);
  float move = along * cos(a) + v.y * sin(a) - along;
  return vec3(v.x + move * d.x, v.y * cos(a) - along * sin(a), v.z + move * d.y);
}
out vec2 uv;
out float light;
flat out vec2 look;
flat out vec3 normal;
flat out vec3 lie;
out highp vec3 world;
out highp vec3 position;
flat out int face;
${cubeCorner}
void main() {
  face = gl_VertexID / 6;
  float side = (face & 1) == 0 ? 1.0 : -1.0;
  vec3 v = cubeCorner(face, gl_VertexID % 6, uv);
  // East and west faces come lying on their side. Stand their picture up,
  // so flames rise and labels read.
  if (face == 2 || face == 3) uv = vec2(.5-side*v.z, v.y+.5);
  light = face >= 4 ? (side > 0.0 ? 1.15 : 0.54) : face >= 2 ? 0.75 : 1.0;
  if (style.x == -1.0) v.y = v.y * 1.55 + 0.275;
  // Two boxes in local stair space share the terrain's uphill rotation.
  bool preview = style.y <= -100.0;
  bool outlineStep = style.x > 7.0 && style.x < 8.0;
  if (outlineStep || (preview && style.x == ${8+blocks.stair.index}.0)) {
    bool upper = outlineStep ? style.x == 7.5 : style.y == -101.0;
    v.y = v.y*.5 + (upper ? .25 : -.25);
    if (upper) v.z = v.z*.5 + .25;
    if (outlineStep) v = previewRotation * v;
  }
  layer = -1;
  normal = face >= 4 ? vec3(0,side,0) : face >= 2 ? vec3(side,0,0) : vec3(0,0,side);
  // Painted by the place it came from, however far it has gone.
  lie = normal;
  world = origin+v+.5;
  if (style.x >= 8.0) {
    int kind = int(style.x) - 8;
    int sideIndex = (face + 4) % 6;
    layer = tiles[kind * 2 + sideIndex / 3][sideIndex % 3];
    if (face >= 4) uv = vec2(side * v.x, v.z) + 0.5;
    else if (face >= 2) uv = vec2(-side * v.z, -v.y) + 0.5;
    else uv.y = 1.0 - uv.y;
    if (preview) {
      v = previewRotation * v;
      normal = previewRotation * normal;
    }
    float angle = preview ? 0.0 : style.y;
    mat2 pitch = rotation(angle);
    mat2 yaw = rotation(angle * 0.71);
    int way = int(fract(style.x) * 8.0 + .5) - 1;
    if (way >= 0) {
      // Part of something tipping over. See swing in ruins.js.
      vec2 d = way == 0 ? vec2(1,0) : way == 1 ? vec2(-1,0) : way == 2 ? vec2(0,1) : vec2(0,-1);
      v = tip(v,d,angle);
      normal = tip(normal,d,angle);
    } else {
      v.yz = pitch * v.yz;
      v.xz = yaw * v.xz;
      normal.yz = pitch * normal.yz;
      normal.xz = yaw * normal.xz;
    }
    light = 0.84 + dot(normal, vec3(0.12, 0.29, 0.10));
  }
  position = cube.xyz + v * cube.w;
  gl_Position = vp * vec4(position, 1.0);
  look = style;
}`
// Mesa 26.2 crashes on AMD chips compiling this one at mediump, which takes
// down all of the browser's graphics.
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
in float light;
flat in vec2 look;
flat in vec3 normal;
flat in vec3 lie;
in highp vec3 world;
in highp vec3 position;
flat in highp int face;
uniform sampler2D label;
uniform highp sampler2DArray blocks;
uniform float gleam;
uniform float eyeY;
flat in highp int layer;
${air}
${paint}
${daylight}
out vec4 color;
// Lit like the ground it came from, and seen through the same air.
vec4 lit(vec3 tile, float id) {
  highp float height = position.y+eyeY;
  vec3 c = tile*(daylight(normal,position,height,0.)+warmth(position,normal));
  float shine = selfLit(id,tile,c);
  return vec4(air(c,position,height), 1.-gleam*shine*exp(-length(position)*.012));
}
void main() {
  int kind = int(look.x);
  if (kind < -1) {
    vec2 edge = min(uv, 1.0 - uv);
    if (min(edge.x,edge.y) > .035 && mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),4.) > 0.) discard;
    color = vec4(kind == -2 ? vec3(.25,.88,1.) : vec3(1.,.54,.08),1.);
  } else if (kind == -1) {
    if (face >= 4) discard;
    vec2 cell = floor(uv * vec2(12.0, 18.0));
    float t = look.y;
    float wave = sin(cell.x * 1.1 + t) + 0.6 * sin(cell.x * 2.4 - t * 1.6);
    float heat = 0.66 + wave * 0.17 - cell.y / 18.0;
    if (heat < 0.0) discard;
    color = vec4(heat > 0.52 ? vec3(1,.93,.40) :
                 heat > 0.29 ? vec3(1,.64,.05) :
                 heat > 0.12 ? vec3(1,.29,.02) : vec3(.93,.10,.02), 1.-.7*gleam);
  } else if (layer >= 0) {
    highp vec3 at = vec3(uv, float(layer));
    vec4 texel = texture(blocks, at);
    if (look.y <= -100.0) {
      vec2 edge = min(uv, 1.0 - uv);
      if (min(edge.x, edge.y) < 0.027) color = vec4(.52,1.,.85,1.);
      else {
        if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 1.0) discard;
        color = vec4(mix(texel.rgb * light, vec3(.25,.95,.83), .25), 1.);
      }
    } else {
      if (texel.a < 0.5) discard;
#if defined(SOFT) && !defined(LEAN)
      texel.rgb = painted(texel.rgb, at, world, lie);
#endif
      color = lit(texel.rgb, at.z);
    }
  } else if (kind == 0) {
    vec3 c = texture(label, vec2((uv.x + (face >= 4 ? 1.0 : 0.0)) * 0.5, 1.0 - uv.y)).rgb;
    color = mix(lit(c,0.), vec4(1.0,0.88,0.4,1.0), look.y);
  } else if (kind == 7) {
    vec2 edge = min(uv, 1.0-uv);
    float border = min(edge.x,edge.y);
    vec2 pixel = floor(uv * 16.0);
    vec2 d = abs(pixel - vec2(8.0));
    bool chip = abs(d.x - d.y) < 1.0 || pixel.x == 7.0 + floor(mod(pixel.y, 5.0)/2.0)
      || (pixel.x > 8.0 && pixel.y == 8.0 + floor(mod(pixel.x, 4.0)/2.0));
    if (border < 0.023) color = vec4(1.0,0.94,0.56,1.0);
    else if (chip && length(d) < look.y * 13.0) color = vec4(0.12,0.07,0.04,1.0);
    else discard;
  } else {
    vec3 colors[6] = vec3[6](vec3(1,.95,.57), vec3(1,.55,.04), vec3(1,.19,.03),
      vec3(.27,.24,.24),vec3(.52,.33,.17),vec3(.68,.63,.55));
    if (kind == 6 && look.y > .5) colors[5] = mix(vec3(.10,.44,.86),vec3(.45,.82,1.),light-.54);
    color = kind<=3 ? vec4(colors[kind-1] * light,1.-.7*gleam) : lit(colors[kind-1],0.);
  }
}`

function makeLabel () {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 64
  const c = canvas.getContext('2d')
  function rect (color, ...args) {
    c.fillStyle = color
    c.fillRect(...args)
  }
  rect('#651e22', 0, 0, 128, 64)
  for (let i = 0; i < 8; i++) {
    rect('#e93424', i * 8 + 1, 2, 6, 60)
    rect('#ff7742', i * 8 + 2, 2, 2, 58)
    for (let j = 0; j < 8; j++) {
      rect('#e73922', 65 + i * 8, 1 + j * 8, 7, 7)
      rect('#ff7b37', 66 + i * 8, 2 + j * 8, 4, 3)
    }
  }
  rect('#311d25', 0, 13, 64, 38)
  rect('#ffce4c', 0, 16, 64, 32)
  rect('#fff1a3', 0, 16, 64, 3)
  c.fillStyle = '#361b1e'
  c.textAlign = 'center'
  c.font = '900 25px sans-serif'
  c.fillText('TNT', 32, 41, 56)
  rect('#331d29', 86, 22, 20, 20)
  rect('#ffbf35', 91, 27, 10, 10)
  return canvas
}

export function makeBlastView (gl, game, terrain) {
  const { program, attributes, uniforms } = createProgram(gl, vertex, styled(fragment))
  gl.useProgram(program)
  gl.uniform1i(uniforms.blocks, 1)
  gl.uniform3iv(uniforms['tiles[0]'], new Int32Array(blockNames.flatMap(name => blocks[name])))
  const batch = instances(gl,attributes,[['cube',4],['style',2],['origin',3]],
    720 + mostDrawn + stackLimit*3 + maxCharges*6 + maxFragments*3 + fireLimit*4)
  const { data } = batch
  const label = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, label)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeLabel())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.generateMipmap(gl.TEXTURE_2D)

  function draw (vp, { eyePos, light1Pos, light2Pos }, sky) {
    let n = 0
    function cube (p, size, kind, progress = 0, x = 0, y = 0, z = 0, from = p) {
      data[n++] = p[0] + 0.5 - eyePos[0] + x
      data[n++] = p[1] + 0.5 - eyePos[1] + y
      data[n++] = p[2] + 0.5 - eyePos[2] + z
      data[n++] = size
      data[n++] = kind
      data[n++] = progress
      for (let i=0;i<3;i++) data[n++] = from[i]-Math.floor(from[i]/512)*512
    }
    const { now, target, mining } = game
    for (const {p,kind,count} of game.piles) {
      const rise = -.27+.05*Math.sin(now/210+p[0])
      const size = Math.min(3,count)
      for (let i=0;i<size;i++) cube(p,.29,8+kind,now/850,i*.11,rise+i*.12,i*.07)
    }
    for (const { p, item } of game.drops) {
      const rise = 0.07 + 0.045 * Math.sin(now / 210)
      if (item === 'gem' || item === 'cache') continue // Draw colored gem facets in the mob batch.
      if (item === 'mine') {
        for (let i = 0; i < 3; i++) cube(p, 0.09, 5, 0, i * 0.06, rise + i * 0.06)
        cube(p, 0.15, 6, 0, 0.12, rise + 0.15)
      } else if (item === 'tnt') cube(p, 0.28, 0, 0, 0, rise)
      else if (item === 'fire') cube(p, 0.21, -1, now / 150, 0, rise)
      else if (item.liquid) cube(p, 0.26, item.liquid === 'water' ? -2 : -3, 0, 0, rise)
      else cube(p, 0.25, 8 + item.kind, now / 850, 0, rise)
    }
    for (const { p, due } of game.charges) {
      if (!game.loaded(Math.floor(p[0] + 0.5), Math.floor(p[2] + 0.5))) continue
      if (Math.abs(p[0] - eyePos[0]) > 56 || Math.abs(p[2] - eyePos[2]) > 56) continue
      const lit = due !== Infinity
      cube(p, 0.995, 0, lit ? 0.28 + 0.23 * Math.cos((due - now) * 0.013) : 0)
      cube(p, 0.12, 4, 0, 0, 0.55)
      if (lit) {
        for (let i = 0; i < 4; i++) {
          const a = now / 110 + i * 3
          cube(p, 0.09, 1 + i % 2, 0, 0.13 * Math.cos(a), 0.72 + 0.17 * Math.sin(a), 0.12 * Math.sin(a))
        }
      }
    }
    for (const { p, start, surface } of game.flames.values()) {
      const age = (now - start) / 1000
      const phase = age * 6 + (p[0] * 3 + p[2] * 7 + p[1]) % 17
      if (surface) {
        const size = 0.52 * Math.min(1, (1 - age) * 4)
        if (size <= 0) continue
        const offset = 0.5 + size * 0.49
        const x = (surface[0] - p[0]) * offset
        const y = (surface[1] - p[1]) * offset
        const z = (surface[2] - p[2]) * offset
        cube(p, size, -1, phase, x, y, z)
        cube(p, size * 0.38, 2, 0, x, y, z)
        continue
      }
      cube(p, 1.018, -1, phase)
      for (let i = 0; i < 3; i++) {
        const rise = (phase * 0.15 + i / 3 + 3) % 1
        const angle = phase * 0.36 + i * 2.1
        cube(p, 0.36 * (1 - rise * 0.8), 1 + i % 3, 0, Math.sin(angle) * 0.33,
          0.47 + rise * 1.15, Math.cos(angle) * 0.33)
      }
    }
    for (const d of game.debris) {
      const t = (now - d.born) / 1000
      cube(d.p, d.size * Math.max(0, 1 - t), d.color, d.wet ? 1 : 0, d.vx * t, d.vy * t - 0.5 * d.gravity * t * t, d.vz * t)
    }
    // Water in the air is a clump with drops strung out behind it.
    for (const { p, v, units } of game.splash.blobs) {
      const size = Math.min(.62, .2 + Math.cbrt(units / 8) * .16)
      for (let i=0;i<3;i++) cube(p, size * (1 - i * .28), 6, 1, -.5 - v[0]*i*.03, -.5 - v[1]*i*.03, -.5 - v[2]*i*.03)
    }
    game.wreck?.draw(cube)
    for (const d of game.fragments) {
      const t = (now - d.born) / 1000
      const age = t - d.split
      if (age >= 0.5) continue
      const x = d.vx * t, y = d.vy * t - 0.5 * blastGravity * t * t, z = d.vz * t
      const spin = d.spin * t
      if (age < 0) {
        cube(d.p, 0.9 - 0.46 * t, 8 + d.kind, spin, x, y, z)
      } else {
        const size = 0.3 * (1 - age * 2)
        const spread = age * 1.7
        cube(d.p, size, 8 + d.kind, spin, x + spread, y, z)
        cube(d.p, size, 8 + d.kind, -spin, x - spread, y + spread, z + spread)
        cube(d.p, size, 8 + d.kind, spin * 2, x, y - spread, z - spread)
      }
    }
    const focus = mining?.p ?? target
    const stair = !game.preview && focus && game.stairAt?.(...focus)
    if (stair) {
      const progress = mining ? (now-mining.start)/mining.duration : 0
      cube(focus,1.009,7.25,progress)
      cube(focus,1.009,7.5,progress)
    } else if (game.preview?.kind===blocks.stair.index) {
      cube(game.preview.p,.99,8+blocks.stair.index,-100)
      cube(game.preview.p,.99,8+blocks.stair.index,-101)
    } else if (game.preview?.liquid) cube(game.preview.p, 0.97, game.preview.liquid === 'water' ? -2 : -3)
    else if (game.preview) cube(game.preview.p, 0.99, 8 + game.preview.kind, -100)
    else if (mining) cube(mining.p, 1.009, 7, (now - mining.start) / mining.duration)
    else if (target) cube(target, 1.009, 7)
    if (!n) return
    gl.useProgram(program)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, terrain)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, label)
    batch.upload(n)
    if (stair || game.preview?.rotation !== undefined) gl.uniformMatrix3fv(uniforms.previewRotation, false, rotations[stair || game.preview.rotation])
    gl.uniformMatrix4fv(uniforms.vp, false, vp)
    gl.uniform1f(uniforms.gleam,sky.gleam || 0)
    gl.uniform1f(uniforms.eyeY,eyePos[1])
    gl.uniform1f(uniforms.lamp,sky.lamp ? 1 : 0)
    gl.uniform3fv(uniforms.tint,sky.tint)
    const [x,y,z] = eyePos
    gl.uniform3f(uniforms.light1Pos,light1Pos[0]-x,light1Pos[1]-y,light1Pos[2]-z)
    gl.uniform3f(uniforms.light2Pos,light2Pos[0]-x,light2Pos[1]-y,light2Pos[2]-z)
    setAir(gl,uniforms,sky,game.horizon ?? 46)
    batch.draw(n)
  }
  function dispose () {
    gl.deleteTexture(label)
    gl.deleteProgram(program)
    batch.dispose()
  }
  return { draw, dispose }
}
