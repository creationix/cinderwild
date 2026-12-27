import { air, createProgram, setAir } from './gl.js'
import { funnel, shape } from './twister.js'

// A tornado: thin turning skins of cloud, one inside another, that flare into
// the storm overhead. Real surfaces, so hills and houses stand in front of it
// or inside it, at every graphics level and for each eye.
const rows = 44, around = 40, skins = 5
const vertex = `#version 300 es
precision highp float;
uniform mat4 vp;
uniform vec3 foot;
uniform float time;
uniform float fade;
uniform bool inward;
out highp vec3 position;
out vec3 normal;
out highp vec2 at;
flat out float skin;
${shape}
// Kind 0 is the funnel and 1 the dust thrown out around its foot.
vec3 place (float h, float a) {
  float wide;
  float y;
  if (skin>${skins-1}.5) {
    // Dust billows out round the foot and is drawn back up into the column.
    float k = skin-${skins}., puff = 1.+.20*sin(a*3.+time*1.5+k*2.)+.13*sin(a*7.-time*2.3+h*9.)+.12*sin(h*14.-time*2.6+a*2.);
    wide = 2.+(6.+4.5*k)*pow(cos(h*1.5),.75)*puff*mix(.4,1.,fade);
    y = (5.2+1.6*k)*sin(h*1.5)*puff*fade;
    vec2 c = sway(y/tall,time);
    return vec3(c.x+sin(a)*wide,y-.35,c.y+cos(a)*wide);
  }
  float s = (skin+1.)/${skins}.;
  float horn = smoothstep(.70,1.,h);
  // Bulges climb it, and it pulls thin as it dies.
  float bulge = 1.+.13*sin(h*23.-time*3.1+a)+.07*sin(h*41.-time*4.7-a*2.);
  wide = radius(h)*bulge*(.42+.62*s)*mix(.22,1.,fade)+horn*horn*(24.+40.*s);
  y = h*tall-horn*horn*(1.-s)*7.;
  vec2 c = sway(h,time);
  return vec3(c.x+sin(a)*wide,y,c.y+cos(a)*wide);
}
void main () {
  int total = ${skins+2};
  skin = float(inward ? total-1-gl_InstanceID : gl_InstanceID);
  int cell = gl_VertexID/6, corner = int[6](0,1,2,2,1,3)[gl_VertexID%6];
  float h = float(cell/${around}+(corner>>1))/${rows}., a = float(cell%${around}+(corner&1))*${2*Math.PI/around};
  at = vec2(a,h);
  vec3 p = place(h,a), u = place(h,a+.05)-p, v = place(h+.01,a)-p;
  normal = normalize(cross(u,v));
  position = foot+p;
  gl_Position = vp*vec4(position,1.);
}`
const fragment = `#version 300 es
precision mediump float;
in highp vec3 position;
in vec3 normal;
in highp vec2 at;
flat in float skin;
uniform vec3 tint;
uniform float eyeY;
uniform highp float time;
uniform float grow;
uniform highp float fade;
uniform float flash;
uniform float pulse;
${air}
out vec4 color;
float dab (highp vec3 p) {
  highp vec3 i = floor(p), f = p-i;
  f = f*f*(3.-2.*f);
  highp vec4 n = fract(sin(vec4(0.,57.,113.,170.)+dot(i,vec3(1.,57.,113.)))*43758.5453);
  highp vec4 m = fract(sin(vec4(1.,58.,114.,171.)+dot(i,vec3(1.,57.,113.)))*43758.5453);
  vec4 x = mix(n,m,f.x);
  vec2 y = mix(x.xz,x.yw,f.y);
  return mix(y.x,y.y,f.z);
}
void main () {
  float a = at.x, h = at.y;
  bool dust = skin>${skins-1}.5;
  // Whole turns only, or the skin would shear itself apart in time.
  highp float turn = a-time*(dust ? 1.7+.5*(skin-${skins}.) : 3.4-.42*skin);
  highp float coil = turn+h*(dust ? 2.5 : 8.5);
  vec2 round1 = vec2(sin(coil),cos(coil));
  // Broad bands wound round it, then finer strokes along them.
  float broad = dab(vec3(round1*1.7+skin*7.,h*(dust ? 3. : 9.)-time*.8));
  float fine = dab(vec3(round1*(dust ? 4. : 6.5)+skin*3.,h*(dust ? 5. : 13.)-time*1.5));
  float ink = broad*.62+fine*.38;
  vec3 look = normalize(position), n = normalize(normal);
  if (dot(n,look)>0.) n = -n;
  // Each skin thins away at its outline, so none shows a hard edge.
  float facing = smoothstep(.02,dust ? .85 : .62,-dot(n,look));
  float side = .5+.5*dot(n,normalize(sun+vec3(0.,.25,0.)));
  float low = dust ? 1. : smoothstep(.30,.02,h);
  vec3 dark = mix(vec3(.12,.12,.21),vec3(.30,.19,.17),low), light = mix(vec3(.80,.80,.90),vec3(.90,.68,.47),low);
  float tone = smoothstep(.34,.72,ink*.74+side*.30);
  vec3 c = mix(dark,light,tone)*mix(tint,vec3(1.),.34);
  // A pale edge where light comes round it, so it stands off a dark sky.
  c += vec3(.20,.20,.27)*smoothstep(.75,.2,-dot(n,look))*(dust ? .2 : 1.);
  c += ember.r*vec3(.95,.50,.24)*side*side*tone*1.3;
  // Lightning in the cloud lights the funnel from inside.
  float inner = pulse*smoothstep(.45,.95,h)*(.35+.65*broad)*(1.-skin*.11);
  c += vec3(.62,.60,.95)*inner+vec3(.45,.42,.55)*flash*(.4+.6*tone);
  float thick;
  if (dust) thick = smoothstep(.22,.60,ink)*smoothstep(1.,.35,h)*(.80-.22*(skin-${skins}.))*smoothstep(.45,1.,grow);
  else {
    thick = (1.-.11*skin)*smoothstep(.20+.07*skin,.52+.05*skin,ink+.10);
    // The cloud overhead frays into the sky, and the tip reaches down.
    thick *= smoothstep(1.,.86,h+.10*(broad-.5));
    float tip = 1.08-1.16*grow;
    thick *= smoothstep(tip,tip+.10,h);
  }
  thick *= facing*smoothstep(0.,.55,fade)*smoothstep(.4,2.6,length(position));
  if (thick<.004) discard;
  color = vec4(air(c,position,position.y+eyeY),min(1.,thick));
}`

export function makeTwisterView (gl,game) {
  let made
  function draw (vp,{ eyePos },sky,calm = false) {
    const now = game.now ?? 0, f = game.weather && !sky.realm && funnel(game.weather,now)
    if (!f) return
    made ??= createProgram(gl,vertex,fragment)
    const { program,uniforms } = made, t = now*.001
    gl.useProgram(program)
    gl.uniformMatrix4fv(uniforms.vp,false,vp)
    gl.uniform3f(uniforms.foot,f.p[0]-eyePos[0],f.p[1]-eyePos[1],f.p[2]-eyePos[2])
    gl.uniform3fv(uniforms.tint,sky.tint)
    gl.uniform1f(uniforms.eyeY,eyePos[1])
    // Keeps the numbers small on phones. Each step back is one jump an hour.
    gl.uniform1f(uniforms.time,t%3600)
    gl.uniform1f(uniforms.grow,f.grow)
    gl.uniform1f(uniforms.fade,f.fade)
    gl.uniform1f(uniforms.flash,calm ? 0 : game.weather.flash(now))
    // Slow swells of light, never a flicker.
    gl.uniform1f(uniforms.pulse,calm ? .12 : .12+.75*Math.max(0,Math.sin(t*.9)*Math.sin(t*.37+1))**2)
    // The haze never hides it, however far off: a green sky has a funnel in it.
    const off = Math.hypot(f.p[0]-eyePos[0],f.p[2]-eyePos[2])
    setAir(gl,uniforms,{ ...sky,damp:0,thick:0 },Math.max(140,game.horizon ?? 46,off*2.6))
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ZERO,gl.ONE)
    gl.depthMask(false)
    // The far side from the outside in, then the near side back out.
    for (const inward of [1,0]) {
      gl.cullFace(inward ? gl.FRONT : gl.BACK)
      gl.uniform1i(uniforms.inward,inward)
      gl.drawArraysInstanced(gl.TRIANGLES,0,rows*around*6,skins+2)
    }
    gl.cullFace(gl.BACK)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
  }
  return { draw,dispose () { if (made) gl.deleteProgram(made.program) } }
}
