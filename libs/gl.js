import { extraTiles } from './tiles.js'
import { firelight, setLamps } from './firelight.js'
import { useSpecks } from './style.js'
import { graphics, density } from './graphics.js'

// Test a cube against each clip plane using its most positive corner.
export function visible (m, x, y, z, size = 16, tall = size) {
  for (let axis = 0; axis < 3; axis++) {
    for (let sign = -1; sign <= 1; sign += 2) {
      const a = m[3] + sign * m[axis]
      const b = m[7] + sign * m[axis + 4]
      const c = m[11] + sign * m[axis + 8]
      if (a * x + b * y + c * z + m[15] + sign * m[axis + 12] +
          size * (Math.max(a, 0) + Math.max(c, 0)) + tall * Math.max(b, 0) < 0) return false
    }
  }
  return true
}

// GLSL for one corner of a unit cube centered on the origin, from the face
// and a vertex number 0 to 5. Faces run +z, -z, +x, -x, +y, -y.
export const cubeCorner = `
vec3 cubeCorner(int face, int vertex, out vec2 uv) {
  int corner = int[6](0,1,2,2,1,3)[vertex];
  float side = (face & 1) == 0 ? 1. : -1.;
  uv = vec2(corner & 1, corner >> 1);
  vec3 v = vec3((uv.x-.5)*side, uv.y-.5, side*.5);
  return face >= 4 ? v.yzx : face >= 2 ? v.zxy : v;
}`

// Far things fade into mist. It warms toward a low sun and stays violet
// behind you, in the ground's shaders and the sky's alike, so they meet.
export const mist = `
uniform vec3 haze;
uniform vec3 ember;
uniform vec3 sun;
vec3 mist (highp vec3 way) {
  float a = max(0., dot(way.xz,sun.xz)/(length(way)+.001));
  a *= a*a;
  return haze + ember*a*a;
}
// What eyes make of a color once they have opened wide in the dark. What is dim
// comes up a lot and what is bright hardly at all, with its hue kept. See
// makeEyes in day.js.
uniform float pupil;
vec3 see (vec3 color) { return color*(1.+pupil)/(1.+pupil*max(color.r,max(color.g,color.b))); }`

// What the air does to a color on its way to the eye. Hills fade through
// cooler, violet layers before they reach the horizon's own color, and
// ground mist pools below about Y 12. `height` is the point's own Y.
export const air = `${mist}${firelight}
// The mist's ember takes blue away. Light on a surface must not.
vec3 gold () { return ember.r*vec3(1.,.66,.30); }
uniform float horizon;
uniform float damp;
uniform float thick;
vec3 air (vec3 color, highp vec3 way, highp float height) {
#ifdef LEAN
  // A television's air: one fade to the mist, thick weather included.
  highp float far = length(way);
  return see(mix(color, mist(way), clamp(smoothstep(horizon*.45,horizon,length(way.xz))+far*thick,0.,1.)));
#else
  highp float far = length(way.xz);
  vec3 end = mist(way);
  float layer = 1.-exp(-far*.0036);
  color = mix(color, end*mix(vec3(.70,.72,.98),vec3(1.),smoothstep(.35,1.,far/horizon)), layer);
  if (far>22.) color = mix(color, end*1.04, damp*exp(-max(0.,height-9.)*.16)*.8*(1.-exp((22.-far)*.009)));
  // Snow, dust or ash in the air hides everything a little way off.
  if (thick>0.) color = mix(color, end, 1.-exp(-length(way)*thick));
  return see(mix(color, end, smoothstep(horizon*.6,horizon,far)));
#endif
}`
// Everything about the light and air that the shaders share. A shader without
// one of these has no place for it, and WebGL lets that pass.
export function setAir (gl, uniforms, { fog, ember, sun, tint, damp = 0, thick = 0, gleam = 0, pupil = 0, lamp, fires, lamps }, horizon = 46, { eyePos, light1Pos, light2Pos }) {
  setLamps(gl,uniforms,lamps)
  if (fires && uniforms['fires[0]']) gl.uniform4fv(uniforms['fires[0]'],fires)
  for (const [uniform,at] of [[uniforms.light1Pos,light1Pos],[uniforms.light2Pos,light2Pos]]) {
    if (uniform && at) gl.uniform3f(uniform,at[0]-eyePos[0],at[1]-eyePos[1],at[2]-eyePos[2])
  }
  gl.uniform1f(uniforms.eyeY,eyePos[1])
  gl.uniform3fv(uniforms.tint,tint)
  gl.uniform1f(uniforms.gleam,gleam)
  gl.uniform1f(uniforms.pupil,pupil)
  gl.uniform1f(uniforms.lamp,lamp ? 1 : 0)
  gl.uniform3fv(uniforms.haze,fog)
  gl.uniform3fv(uniforms.ember,ember)
  gl.uniform3fv(uniforms.sun,sun)
  gl.uniform1f(uniforms.horizon,horizon)
  gl.uniform1f(uniforms.damp,damp)
  gl.uniform1f(uniforms.thick,thick)
}

/**
 * Load an image as a promise
 * @param {string} src
 */
export async function loadImage (src) {
  const img = document.createElement('img')
  img.setAttribute('src', src)
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
  })
  return img
}

/**
 * Create a program from shader source and look up its attribute and uniform locations.
 * @param {WebGL2RenderingContext} gl
 * @param {string} vertSource
 * @param {string} fragSource
 * @returns {{program:WebGLProgram,uniforms:{[name:string]:WebGLUniformLocation},attributes:{[name:string]:number}}}
 */
export function createProgram (gl, vertSource, fragSource) {
  const vert = gl.createShader(gl.VERTEX_SHADER)
  if (!vert) throw new Error('Problem creating new vertex shader')
  const frag = gl.createShader(gl.FRAGMENT_SHADER)
  if (!frag) throw new Error('Problem creating new fragment shader')
  gl.shaderSource(vert, vertSource)
  gl.shaderSource(frag, fragSource)
  gl.compileShader(vert)
  gl.compileShader(frag)
  const program = gl.createProgram()
  if (!program) throw new Error('Problem creating new shader program')
  gl.attachShader(program, vert)
  gl.attachShader(program, frag)
  // Attributes take locations in the order the vertex shader declares them,
  // so programs that read the same buffers agree on where each attribute lies.
  // That lets one vertex array serve them all.
  let location = 0
  for (const [, name] of vertSource.matchAll(/\bin\s+\w+\s+(\w+)\s*;/g)) gl.bindAttribLocation(program, location++, name)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const messages = [gl.getProgramInfoLog(program)]
    const vertMessage = gl.getShaderInfoLog(vert)
    if (vertMessage) messages.push(vertMessage)
    const fragMessage = gl.getShaderInfoLog(frag)
    if (fragMessage) messages.push(fragMessage)
    throw new Error(messages.join('\n'))
  }
  const uniforms = {}, attributes = {}
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i--;) {
    const { name } = gl.getActiveUniform(program, i)
    uniforms[name] = gl.getUniformLocation(program, name)
  }
  for (let i = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES); i--;) {
    const { name } = gl.getActiveAttrib(program, i)
    attributes[name] = gl.getAttribLocation(program, name)
  }
  useSpecks(gl,program,uniforms.specks)
  return { program, uniforms, attributes }
}

/**
 * One buffer of per-instance attributes. Fill `data`, then upload and draw
 * by the number of floats written.
 * @param {WebGL2RenderingContext} gl
 * @param {{[name:string]:number}} attributes
 * @param {Array<[string,number]>} layout Each attribute and its number of floats
 * @param {number} capacity Most instances ever drawn
 */
export function instances (gl, attributes, layout, capacity) {
  const stride = layout.reduce((sum, [, size]) => sum + size, 0)
  const data = new Float32Array(capacity * stride)
  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW)
  let offset = 0
  for (const [name, size] of layout) {
    const location = attributes[name]
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride * 4, offset)
    gl.vertexAttribDivisor(location, 1)
    offset += size * 4
  }
  gl.bindVertexArray(null)
  function upload (floats) {
    if (!floats) return // A zero length would send the whole array.
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, floats)
  }
  function draw (floats, vertices = 36, mode = gl.TRIANGLES) {
    gl.bindVertexArray(vao)
    gl.drawArraysInstanced(mode, 0, vertices, floats / stride)
    gl.bindVertexArray(null)
  }
  function dispose () {
    gl.deleteVertexArray(vao)
    gl.deleteBuffer(buffer)
  }
  return { data, upload, draw, dispose }
}

/**
 * Create a cubemap from a single texture.
 * The texture needs to be 2 wide by 3 tall in the following arrangement.
 *   +x -x
 *   +y -x
 *   +z -z
 * @param {WebGL2RenderingContext} gl
 * @param {HTMLImageElement} img
 */
export function createCubeMap (gl, img) {
  const width = img.width / 2
  const height = img.height / 3
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const texture = gl.createTexture()
  if (!texture) throw new Error('Problem creating cubemap texture')
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture)
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, texture)
  ctx.drawImage(img, 0, 0, width, height, 0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  ctx.drawImage(img, width, 0, width, height, 0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_CUBE_MAP_NEGATIVE_X, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  ctx.drawImage(img, 0, height, width, height, 0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_Y, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  ctx.drawImage(img, width, height, width, height, 0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_CUBE_MAP_NEGATIVE_Y, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  ctx.drawImage(img, 0, height * 2, width, height, 0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_Z, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  ctx.drawImage(img, width, height * 2, width, height, 0, 0, width, height)
  gl.texImage2D(gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP)
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, null)
  return texture
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {number} w
 * @param {number} h
 * @param {number} d
 * @param {HTMLImageElement} img
 */
export function createArrayTexture (gl, w, h, d, img) {
  const texture = gl.createTexture()
  if (!texture) throw new Error('Problem creating array texture')
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture)
  // A television filters one level of the blocks at a time; the others blend two.
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, graphics().lean ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1 + Math.floor(Math.log2(w)), gl.RGBA8, w, h, d + extraTiles.length)
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, 0, w, h, d, gl.RGBA, gl.UNSIGNED_BYTE, img)
  extraTiles.forEach((pixels,i) => {
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, d+i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  })
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null)
  return texture
}

// TV WebViews expose a logical viewport (often 960×540 on a 1080p surface).
// Resize only the backing buffer, leaving the CSS layout and controls alone.
export function resizeView (gl, width, height, tv) {
  const scale = (tv ? Math.min(window.devicePixelRatio || 1,1920/width,1080/height) : density(width,height,window.devicePixelRatio))*(graphics().sharp ?? 1)
  const w = Math.round(width*scale), h = Math.round(height*scale)
  const canvas = gl.canvas
  if (canvas.width===w && canvas.height===h) return false
  canvas.width = w
  canvas.height = h
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
  return true
}

// Blend between the pixels of the bound texture, and stop at its edges.
export function smoothTexture (gl,...more) {
  for (const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],
    [gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE],...more]) gl.texParameteri(gl.TEXTURE_2D,k,v)
}

// Send a mesh that never changes. `layout` says where each attribute lies.
export function upload (gl,data,layout) {
  const buffer = gl.createBuffer(), vao = gl.createVertexArray()
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
  gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  gl.bindVertexArray(vao)
  for (const [at,size,type,stride,offset] of layout) {
    gl.enableVertexAttribArray(at)
    gl.vertexAttribPointer(at,size,type,false,stride,offset)
  }
  gl.bindVertexArray(null)
  return { buffer,vao }
}
