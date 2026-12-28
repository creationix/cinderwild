import { slotY } from './height.js'
import { createProgram, instances, air, setAir } from './gl.js'
import { graphics } from './graphics.js'
import { styled } from './style.js'

// Nearby flowers, grass, moss and leafy tips share one instance buffer and one draw per eye. They
// don't add faces to the terrain mesh or obstruct movement and mining.
const vertex = `#version 300 es
in vec4 flower;
uniform mat4 vp;
uniform vec3 eye;
uniform float time;
out vec2 uv;
flat out float seed;
out vec3 way;
flat out int kind;
void main () {
  vec3 p = flower.xyz - eye;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec3 right = normalize(vec3(-p.z, 0., p.x) + vec3(.0001,0.,0.));
  float fade = 1.-smoothstep(31.,46.,length(p));
  float scale = fade*(flower.w<5. ? .49+.045*flower.w : flower.w<6. ? .52 : flower.w<7. || flower.w>=10. ? .86 : flower.w<8. ? .5 : .62);
  p += right*(corner.x-.5)*scale*(flower.w<5. ? .78 : flower.w<7. || flower.w>=10. ? .95 : 1.5);
  // A light wind crosses the meadow. Moss and leaves keep still.
  if (flower.w<7. || flower.w>=10.) p.xz += vec2(.055,.03)*corner.y*fade*sin(time*1.7+flower.x*.35+flower.z*.23);
  seed = fract(flower.x*7.31+flower.z*3.77);
  p.y += corner.y*scale;
  gl_Position = vp*vec4(p,1.);
  way = p;
  uv = corner;
  kind = int(flower.w);
}`
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
in vec3 way;
flat in float seed;
flat in int kind;
uniform vec3 tint;
uniform vec3 eye;
${air}
out vec4 color;
void main () {
  vec2 pixel = floor(uv*vec2(9.,12.));
  float x = abs(pixel.x-4.), y = abs(pixel.y-8.);
  vec3 petals[5] = vec3[5](vec3(1.,.22,.2),vec3(1.,.76,.05),vec3(.99,.97,.91),
    vec3(.64,.39,1.),vec3(1.,.39,.68));
  vec3 c;
#if defined(SOFT) && !defined(LEAN)
  // A television shows the pixel flowers beside its pixel blocks.
  vec2 q = uv-vec2(.5,.70);
  float r = length(q), turn = atan(q.y,q.x)+seed*6.;
  if (kind>=7 && kind<10) {
    // A low cushion of leaves.
    float hump = (kind==7 ? .20 : .42)*(1.-pow(abs(uv.x-.5)*2.05,2.))+.035*sin(uv.x*31.+seed*9.);
    if (uv.y>hump) discard;
    c = (kind==7 ? vec3(.34,.50,.18) : kind==8 ? vec3(.24,.48,.20) : vec3(.10,.34,.30))*(.7+uv.y*1.3);
  } else if (kind>=5) {
    // A few blades, each bending its own way to a point.
    float best = 0.;
    for (int i=0;i<6;i++) {
      float s = fract(sin(float(i)*12.99+seed*78.2)*43758.5), tall = .45+.55*fract(s*7.);
      float up = uv.y/tall, x = .12+.76*(float(i)+.5)/6.+(s-.5)*.55*up*up;
      if (up<1. && abs(uv.x-x)<.055*(1.-up*up)) best = max(best,.55+.45*s);
    }
    if (best==0.) discard;
    c = kind==10 ? mix(vec3(.62,.44,.18),vec3(1.,.86,.46),uv.y) : kind==11 ? mix(vec3(.25,.33,.24),vec3(.80,.42,.74),smoothstep(.15,.55,uv.y)) :
      mix(vec3(.13,.36,.22),vec3(.58,.72,.25),uv.y*.9);
    c *= best*1.15;
  } else if (r<.075) c = vec3(1.,.66,.14);
  else if (r<.27*(.70+.30*abs(cos(turn*2.5)))) c = petals[kind]*(.78+r*1.1);
  else if (uv.y<.66 && abs(uv.x-.5-.05*sin(uv.y*4.+seed*6.))<.022) c = vec3(.20,.46,.18);
  else if (length((uv-vec2(.5+(uv.x>.5 ? .13 : -.13),.24+abs(uv.x-.5)*.5))*vec2(1.,2.4))<.13) c = vec3(.28,.58,.22);
  else discard;
#else
  if (kind>=5) {
    // Blades of uneven height, or a low clump for moss and leaves.
    float blade = fract(sin(pixel.x*12.99+seed*78.2)*43758.5);
    float top = kind==5 || kind>=10 ? 2.+blade*6. : kind==6 ? 5.+blade*6. : (kind==7 ? 1.6 : 4.6)-x*x*(kind==7 ? .09 : .24)+blade*1.6;
    if (pixel.y>top || ((kind<7 || kind>=10) && blade<.3)) discard;
    float light = pixel.y/11.+blade*.16;
    c = kind==10 ? mix(vec3(.55,.40,.14),vec3(.90,.76,.34),light) : kind==11 ? mix(vec3(.30,.34,.22),vec3(.66,.36,.60),light) : kind<7 ? mix(vec3(.15,.33,.07),vec3(.42,.62,.17),light*1.1) : kind==7 ? vec3(.30,.44,.13)*(.8+blade*.5) :
      kind==8 ? vec3(.16,.36,.13)*(.75+blade*.6) : vec3(.09,.27,.22)*(.75+blade*.6);
  }
  else if (max(x,y)<=1.) c = vec3(1.,.55,.02);
  else if (max(x,y)<=3. && x+y<=4.) c = petals[kind];
  else if (pixel.y<=5. && x==0.) c = vec3(.15,.48,.08);
  else if (pixel.y<5. && x<=3. && abs(pixel.y-x-1.)<=.5) c = vec3(.42,.76,.12);
  else discard;
#endif
  // Petals let a low sun through.
  vec3 petal = c;
  c *= tint+ember*.55*(.4+.6*uv.y);
  c += petal*warmth(way,vec3(0.,1.,0.));
  color = vec4(air(c,way,way.y+eye.y),1.);
}`

export function makeFlowers (gl, columns) {
  const { program, attributes, uniforms } = createProgram(gl,vertex,styled(fragment))
  const batch = instances(gl,attributes,[['flower',4]],14336)
  const { data } = batch
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  let dirty = true, count = 0
  function draw (vp, eye, sky, horizon, cx, cz) {
    if (dirty) {
      dirty = false
      const { plants } = graphics()
      count = 0
      const left = cx*16, back = cz*16
      for (const column of columns.values()) {
        const { x,z } = column
        if (Math.abs(x-cx)>3 || Math.abs(z-cz)>3) continue
        for (const list of [column.flowers,column.growth]) for (let i=0; i<list.length && count<data.length; i+=2) {
          const slot = list[i]
          // A lighter setting leaves out the same tufts every time.
          if (list===column.growth && ((slot*37+x*11+z*5)&63)>=plants*64) continue
          data[count++] = x*16-left+(slot&15)+.28+((slot*13)%47)*.01
          data[count++] = slotY(slot)+1
          data[count++] = z*16-back+((slot>>4)&15)+.28+((slot*17)%43)*.01
          data[count++] = list[i+1]
        }
      }
      batch.upload(count)
    }
    if (!count) return
    gl.useProgram(program)
    gl.uniformMatrix4fv(uniforms.vp,false,vp)
    gl.uniform3fv(uniforms.tint,sky.tint)
    gl.uniform1f(uniforms.time,still ? 0 : performance.now()/1000%3600)
    setAir(gl,uniforms,sky,horizon)
    gl.uniform3f(uniforms.eye,eye[0]-cx*16,eye[1],eye[2]-cz*16)
    batch.draw(count,4,gl.TRIANGLE_STRIP)
  }
  function dispose () {
    batch.dispose()
    gl.deleteProgram(program)
  }
  return { draw, dispose, refresh () { dirty = true } }
}
