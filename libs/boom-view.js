import { air, createProgram, setAir } from './gl.js'
import { noise, styled } from './style.js'
import { lasts, puffs, sparks } from './booms.js'
import { graphics } from './graphics.js'
import { makeSmoke, rises } from './smoke.js'

// An explosion: a white-hot heart that swells into rolling fire, cools into
// smoke and climbs, with a ring of dust along the ground, a shock wave and
// sparks that arc away. Every piece is one square turned to the eye, placed
// by its number, so an explosion costs no work outside the shaders.
const vertex = `#version 300 es
precision highp float;
uniform mat4 vp;
uniform vec3 middle;
uniform float size;
uniform float age;
uniform float seed;
// When a fire under a column of smoke went out.
uniform float ended;
uniform int look;
// 0 smoke and fire, 1 dust along the ground, 2 sparks, 3 the shock wave, 4 the flash, 5 the smoke of a fire.
uniform int part;
out vec2 at;
out vec3 position;
out vec3 across;
out vec3 above;
flat out float heat;
flat out float life;
flat out float number;
#ifdef LEAN
// A television works out the light and the haze once for each piece.
uniform vec3 tint;
${air}
flat out vec3 dark;
flat out vec3 pale;
flat out vec3 sunward;
flat out vec4 veil;
#endif
float rand (float k) { return fract(sin(float(gl_InstanceID)*12.9898+k*78.233+seed)*43758.5453); }
void main () {
  int corner = int[6](0,1,2,2,1,3)[gl_VertexID];
  at = vec2(corner&1,corner>>1)*2.-1.;
  number = rand(9.)*50.;
  float a = rand(1.)*6.2832, wide = 0.;
  vec3 p = middle;
  heat = 0.;
  life = 1.;
  vec3 fall = vec3(0.);
  if (part==0) {
    // Out fast and then slowing, while the hot middle climbs into a cap.
    float up = rand(2.)*1.7-.55, late = rand(3.)*.10;
    float t = max(0.,age-late), out1 = 1.-exp(-t*6.);
    vec3 way = normalize(vec3(sin(a)*(1.1-abs(up)*.5),up+.25,cos(a)*(1.1-abs(up)*.5)));
    float shell = .35+.65*rand(4.);
    p += way*size*out1*shell*.95;
    float rise = (1.-exp(-t*.9))*size*(.5+1.1*rand(5.))*(1.15-shell*.55);
    p.y += rise;
    p.xz += way.xz*rise*.32;
    p.x += t*t*.12;
    float gone = (1.5+1.9*rand(6.));
    life = clamp(1.-t/gone,0.,1.);
    heat = clamp(1.25-t*(1.25+1.5*rand(7.))-shell*.18,0.,1.1);
    wide = size*(.30+.24*rand(8.))*(.25+out1)*(1.+t*.30);
    if (t<=0.) wide = 0.;
  } else if (part==1) {
    float out1 = 1.-exp(-age*3.2);
    p += vec3(sin(a),0.,cos(a))*size*(.5+2.0*out1*(.75+.35*rand(2.)));
    p.y += -size*.35+.5+size*.16*rand(3.)+age*.5;
    life = clamp(1.-age/(1.1+.9*rand(4.)),0.,1.);
    wide = size*(.24+.20*rand(5.))*(.4+out1);
  } else if (part==2) {
    float up = rand(2.), speed = size*(2.2+3.6*rand(3.)), drag = 1.4;
    vec3 way = normalize(vec3(sin(a),.25+1.5*up,cos(a)));
    float t = age, slow = (1.-exp(-t*drag))/drag;
    p += way*speed*slow;
    p.y -= 7.*t*t*.5;
    vec3 v = way*speed*exp(-t*drag);
    v.y -= 7.*t;
    fall = v;
    life = clamp(1.-t/(.6+1.3*rand(5.)),0.,1.);
    heat = life;
    wide = (.045+.05*rand(6.))*(.5+.5*life)*(1.+size*.05);
  } else if (part==3) {
    p.y += .25-size*.3;
    wide = size*(.5+3.4*(1.-exp(-age*4.5)));
    life = clamp(1.-age/.62,0.,1.)*(size>12. ? 1.25 : 1.);
  } else if (part==5) {
    // Each puff climbs, leans on the wind and spreads, then starts again.
    float full = ${rises/1000}, t = mod(age+rand(2.)*full,full), from = age-t, k = t/full;
    p += vec3(sin(a),0.,cos(a))*size*.45*rand(3.);
    // Over a volcano it stands far taller.
    p.y += .5+t*(1.15+.35*rand(4.)+size*(size>5. ? .34 : .12))-t*t*.04;
    p.x += t*t*.075+.35*sin(t*1.3+seed)*k;
    p.z += .5*sin(t*.9+seed*2.+from)*k;
    wide = (.28+.30*rand(5.)+.10*size)*(1.+k*3.2)*(size>12. ? 1.7 : 1.);
    life = from<0. || from>ended ? 0. : min(1.,1.15*(1.-k));
    heat = max(0.,1.-k*4.5);
  } else {
    wide = size*2.6*(.7+age*3.);
    life = clamp(1.-age/.16,0.,1.);
  }
  vec3 look1 = normalize(p);
#ifdef LEAN
  vec3 filter1 = mix(tint,vec3(1.),.2);
  dark = (look==2 ? vec3(.46,.62,.80) : part==1 || look==1 ? vec3(.42,.31,.27) : vec3(.14,.12,.17))*filter1;
  pale = (look==2 ? vec3(.93,.98,1.) : part==1 || look==1 ? vec3(.84,.68,.53) : vec3(.55,.49,.52))*filter1+ember.r*vec3(.5,.25,.11);
  // The fire lights its own smoke.
  if (part==5) { dark += heat*vec3(.57,.22,.05); pale += heat*vec3(.40,.15,.03); }
  float far = length(p);
  veil = vec4(mist(p),clamp(smoothstep(horizon*.45,horizon,length(p.xz))+far*thick,0.,1.));
  // A volcano shows through the haze from afar.
  if (size>12.) veil.a *= .4;
#endif
  across = normalize(vec3(-look1.z,0.,look1.x)+vec3(.0001,0.,0.));
  above = cross(across,look1);
  if (above.y<0.) above = -above;
#ifdef LEAN
  vec3 lamp = normalize(sun+vec3(0.,.4,0.));
  sunward = vec3(dot(across,lamp),dot(above,lamp),-dot(look1,lamp));
#endif
  if (part==2) {
    // Stretched along its own flight.
    vec3 run = fall*.035;
    above = run+normalize(run+vec3(0.,.0001,0.))*wide;
    across = normalize(cross(run+vec3(0.,.0001,0.),look1))*wide;
    p += across*at.x+above*at.y;
  } else if (part==3) p += vec3(at.x,0.,at.y)*wide;
  else p += (across*at.x+above*at.y)*wide;
  position = p;
  gl_Position = life>0. ? vp*vec4(p,1.) : vec4(2.,2.,2.,1.);
}`
const fragment = `#version 300 es
precision mediump float;
in highp vec2 at;
in highp vec3 position;
in vec3 across;
in vec3 above;
flat in float heat;
flat in float life;
flat in highp float number;
uniform highp int look;
uniform highp int part;
uniform highp float age;
uniform highp vec3 tint;
uniform highp float eyeY;
uniform bool mark;
uniform float calm;
#ifndef LEAN
${air}
#endif
out vec4 color;
${noise}
#ifdef LEAN
flat in vec3 dark;
flat in vec3 pale;
flat in vec3 sunward;
flat in vec4 veil;
#endif
void main () {
  float r = length(at), a = 0., shine = 0.;
  vec3 c = vec3(1.);
#ifdef LEAN
  // The same lumpy balls from one read of the noise.
  if (part==0 || part==1 || part==5) {
    if (r>1.) discard;
    float z = sqrt(1.-r*r), thin = .12+(1.-life)*(part==5 ? .45 : .75);
    highp vec3 ball = vec3(at,z);
    float lump = dab(ball*2.2+number-vec3(0.,age*.9,age*.5));
    float edge = part==5 ? z*.9-.32+(lump-.5)*1.9 : z*.95+(lump-.5)*1.05;
    a = smoothstep(0.,.34,edge-thin)*smoothstep(0.,.25,life)*(part==1 ? .62 : part==5 ? .72 : 1.);
    if (a<.004) discard;
    c = mix(dark,pale,smoothstep(.25,.85,.325+.325*dot(ball,sunward)+lump*.5));
    if (part==0 && look!=1) {
      float hot = clamp(heat*1.25+(lump-.55)*1.1-(1.-z)*.35,0.,1.);
      vec3 fire = look==2 ? mix(vec3(.20,.50,1.),vec3(.92,1.,1.),hot) :
        mix(mix(vec3(.45,.07,.03),vec3(1.,.40,.05),min(1.,hot*2.6)),vec3(1.,.92,.52),smoothstep(.38,.95,hot));
      c = mix(c,fire,smoothstep(.05,.40,hot));
    }
    c = mix(c,veil.rgb,veil.a);
    color = vec4(c*a,a);
    return;
  }
#else
  if (part==0 || part==1 || part==5) {
    if (r>1.) discard;
    // A lumpy ball: the noise rolls outward, so it boils.
    float z = sqrt(1.-r*r);
    highp vec3 ball = vec3(at,z);
    // Noise can't bring back an edge that has thinned this far.
    float thin = .12+(1.-life)*(part==5 ? .45 : .75);
    if ((part==5 ? z*.9+.73 : z*.95+.575)<thin) discard;
    vec3 n = normalize(across*at.x+above*at.y-normalize(position)*z);
    float broad = dab(ball*1.6+number-vec3(0.,age*.9,age*.5)), fine = dab(ball*4.1+number*2.-age*.7);
    float lump = broad*.65+fine*.35;
    float edge = z*.95+(lump-.5)*1.15;
    if (part==5) edge = z*.9-.32+(lump-.5)*2.1;
    // Smoke tears open as it thins, from the edges in.
    a = smoothstep(0.,.34,edge-thin)*smoothstep(0.,.25,life);
    float side = .5+.5*dot(n,normalize(sun+vec3(0.,.4,0.)));
    vec3 dark = look==2 ? vec3(.46,.62,.80) : part==1 || look==1 ? vec3(.42,.31,.27) : vec3(.14,.12,.17);
    vec3 pale = look==2 ? vec3(.93,.98,1.) : part==1 || look==1 ? vec3(.84,.68,.53) : vec3(.55,.49,.52);
    float tone = smoothstep(.25,.85,side*.65+lump*.5);
    c = mix(dark,pale,tone)*mix(tint,vec3(1.),.2)+ember.r*vec3(.9,.45,.2)*side*side*tone;
    if (part==1) a *= .62;
    // The fire lights its own smoke from below.
    if (part==5) { a *= .72*smoothstep(0.,.6,life); c += heat*vec3(.95,.36,.08)*(.6-.4*n.y); }
    float hot = part!=0 || look==1 ? 0. : clamp(heat*1.25+(lump-.55)*1.1-(1.-z)*.35,0.,1.);
    if (hot>0.) {
      vec3 fire = look==2 ? mix(vec3(.20,.50,1.),vec3(.92,1.,1.),hot) :
        hot>.72 ? mix(vec3(1.,.80,.22),vec3(1.,.98,.82),(hot-.72)/.28) :
        hot>.38 ? mix(vec3(1.,.40,.05),vec3(1.,.80,.22),(hot-.38)/.34) : mix(vec3(.45,.07,.03),vec3(1.,.40,.05),hot/.38);
      shine = smoothstep(.05,.40,hot);
      c = mix(c,fire,shine);
    }
    c = air(c,position,position.y+eyeY);
    a *= smoothstep(.3,1.8,length(position));
  } else
#endif
  if (part==2) {
    a = smoothstep(1.,.2,abs(at.x))*smoothstep(1.,.5,abs(at.y));
    c = look==2 ? mix(vec3(.35,.65,1.),vec3(1.),heat) : look==1 ? vec3(.62,.48,.38) : mix(vec3(1.,.28,.03),vec3(1.,.93,.60),heat);
    shine = look==1 ? 0. : 1.;
    a *= smoothstep(0.,.2,life);
  } else if (part==3) {
    if (r>1.) discard;
    a = min(1.,smoothstep(.80,.97,r)*smoothstep(1.,.97,r)*life*life*.75);
    c = mix(tint,vec3(1.,.95,.85),.6);
  } else {
    if (r>1.) discard;
    a = pow(1.-r,2.2)*life*(1.-.65*calm);
    c = look==2 ? vec3(.80,.94,1.) : vec3(1.,.93,.72);
    shine = 1.;
  }
  if (a<.004) discard;
  // One pass paints. Another only marks what glows, for the light to spread.
  color = mark ? vec4(0.,0.,0.,a*shine*(part==4 ? .5 : .8)) : vec4(c*a,a);
}`

export function makeBoomView (gl,game) {
  // Made as the world loads: the first blast is no time to stop for it.
  const made = createProgram(gl,styled(vertex),styled(fragment))
  const smoke = makeSmoke()
  function draw (vp,{ eyePos },sky,calm) {
    const list = game.booms?.list ?? []
    smoke.update(game.now,game.flames)
    // Puffs over puffs are what a television draws slowest.
    const fires = smoke.near(eyePos).slice(graphics().lean ? -7 : 0), { plume } = game.volcano ?? {}
    if (plume && game.now-plume.ended<rises) fires.unshift(plume)
    if (!list.length && !fires.length) return
    const { program,uniforms } = made, now = game.now
    const { lean,plants } = graphics(), share = lean ? .48 : Math.min(1,.45+plants*.6)
    gl.useProgram(program)
    gl.uniformMatrix4fv(uniforms.vp,false,vp)
    gl.uniform3fv(uniforms.tint,sky.tint)
    gl.uniform1f(uniforms.eyeY,eyePos[1])
    gl.uniform1f(uniforms.calm,calm ? 1 : 0)
    setAir(gl,uniforms,{ ...sky,damp:0 },game.horizon ?? 46)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.ONE,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE_MINUS_SRC_ALPHA)
    gl.depthMask(false)
    gl.disable(gl.CULL_FACE)
    gl.uniform1i(uniforms.part,5)
    gl.uniform1i(uniforms.look,0)
    gl.uniform1i(uniforms.mark,0)
    gl.colorMask(true,true,true,false)
    for (const { p,n,seed,born,ended,size } of fires) {
      gl.uniform3f(uniforms.middle,p[0]-eyePos[0],p[1]-eyePos[1],p[2]-eyePos[2])
      gl.uniform1f(uniforms.size,size ?? Math.min(4,.8+.5*Math.sqrt(n)))
      gl.uniform1f(uniforms.age,(now-born)/1000)
      gl.uniform1f(uniforms.ended,Math.min(1e6,(ended-born)/1000))
      gl.uniform1f(uniforms.seed,seed)
      gl.drawArraysInstanced(gl.TRIANGLES,0,6,Math.round((size ? 80 : Math.min(graphics().lean ? 20 : 30,12+4*Math.sqrt(n)))*share))
    }
    // On Classic a blast among others starts with fewer puffs, and keeps to it.
    const crowd = graphics().glow ? 1 : list.filter(b => now-b.born<2500).length
    const far = b => Math.hypot(...b.p.map((v,i) => v-eyePos[i]))
    for (const b of [...list].sort((a,b) => far(b)-far(a))) {
      const age = (now-b.born)/1000*b.pace, more = b.pace<1 ? 2 : 1
      if (age<0 || age*1000>lasts) continue
      gl.uniform3f(uniforms.middle,b.p[0]-eyePos[0],b.p[1]-eyePos[1],b.p[2]-eyePos[2])
      gl.uniform1f(uniforms.size,b.r*1.05+.6)
      gl.uniform1f(uniforms.age,age)
      gl.uniform1f(uniforms.seed,b.seed)
      gl.uniform1i(uniforms.look,b.look)
      const some = share*(b.some ??= Math.max(.35,Math.min(1,1.6/crowd)))
      for (const [part,count,until] of [[3,1,.62],[1,Math.round(26*some*more),2],[0,Math.round(puffs*some*more),9],[2,Math.round(sparks*share),2],[4,1,.16]]) {
        if (age>until) continue
        gl.uniform1i(uniforms.part,part)
        for (const mark of sky.gleam && (part===2 || part===4 || (!part && age<1.4)) ? [0,1] : [0]) {
          gl.uniform1i(uniforms.mark,mark)
          gl.colorMask(!mark,!mark,!mark,!!mark)
          gl.drawArraysInstanced(gl.TRIANGLES,0,6,count)
        }
      }
    }
    gl.colorMask(true,true,true,true)
    gl.enable(gl.CULL_FACE)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
  return { draw,dispose () { gl.deleteProgram(made.program) } }
}
