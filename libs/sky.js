import { graphics } from './graphics.js'
import { styled } from './style.js'
import { createCubeMap, createProgram, cubeCorner, loadImage, mist } from './gl.js'

const vert = `#version 300 es
  precision highp float;
  uniform mat4 viewProjection;
  out vec3 texCoord;
  ${cubeCorner}
  void main() {
    vec2 uv;
    // Mirrored through its center, the cube faces inward.
    texCoord = -1000. * cubeCorner(gl_VertexID / 6, gl_VertexID % 6, uv);
    gl_Position = viewProjection * vec4(texCoord, 1);
  }
`

const frag = `#version 300 es
  precision highp float;

  in vec3 texCoord;
  out vec4 fragColor;
  uniform samplerCube cubemap;
  uniform float aurora;
  uniform float blaze;
  uniform vec3 moon;
  uniform float gloom;
  uniform vec4 front;
  uniform vec3 wall;
  uniform vec4 meteor;
  uniform vec3 wake;
  uniform float gleam;
  uniform float drift;
  uniform float shafts;
  ${mist}

  float spot (vec2 p) {
    vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  // Smooth noise read once per block of cloud, so banks have square edges.
  float bank (vec2 p) {
#ifdef SOFT
    p = (p+vec2(drift,drift*.4))*.115;
#else
    p = floor(p+vec2(drift,drift*.4))*.115;
#endif
    vec2 i = floor(p), f = p-i;
    f *= f*(3.-2.*f);
    float a = mix(mix(spot(i),spot(i+vec2(1,0)),f.x),mix(spot(i+vec2(0,1)),spot(i+vec2(1,1)),f.x),f.y);
    p = p*2.7+7.;
    i = floor(p); f = p-i;
    float b = mix(mix(spot(i),spot(i+vec2(1,0)),f.x),mix(spot(i+vec2(0,1)),spot(i+vec2(1,1)),f.x),f.y);
    return a*.68+b*.32;
  }
  // A hanging curtain: sharp along its hem, fading upward in rays.
  float curtain (float a, float y, float hem, float tall) {
    float up = y-hem;
    float rays = .62+.24*sin(a*47.+aurora*1.3+3.*sin(a*5.))+.14*sin(a*113.-aurora*2.1);
    return smoothstep(-.012,.012,up)*exp(-max(0.,up)*tall)*rays;
  }

  void main (void) {
    vec3 d = normalize(texCoord);
    float horizon = smoothstep(0., .48-.2*min(1.,ember.r*1.8), d.y);
    float daylight = smoothstep(-.26,.26,sun.y);
#ifdef CLOUDS
    vec3 clouds = mix(vec3(.66,.83,.98),vec3(.26,.47,.86),smoothstep(.0,.75,d.y));
#else
    vec3 clouds = texture(cubemap, d).rgb;
#endif
    // Indigo overhead, violet lower down.
    float high = smoothstep(.02,.85,d.y);
    vec3 night = mix(vec3(.085,.045,.19),vec3(.018,.012,.085),high) + clouds * vec3(.06,.045,.12);
    vec3 sky = mix(night, clouds*mix(vec3(1.),vec3(.74,.76,1.02),high), daylight);
    vec3 fog = mist(d);
    if (ember.r > 0.) {
      // Pink over the low sun, deepening to indigo, with lit banks of cloud.
      vec3 dusk = mix(vec3(.70,.34,.58),vec3(.15,.10,.42),smoothstep(.02,.60,d.y));
      dusk += (fog-haze)*(1.-smoothstep(.0,.55,d.y));
      sky = mix(sky,dusk,min(1.,ember.r*1.8));
    }
#ifndef LEAN
    // A television's sky keeps the sun and the weather, and leaves out the
    // stars, the moon, shooting stars and the aurora, which cost a pixel plenty.
    // Stable points on the celestial sphere, with no star geometry.
    if (daylight < 1. && d.y > .04) {
      vec3 p = d*95.;
      vec3 cell = fract(floor(p)*vec3(.1031,.11369,.13787));
      cell += dot(cell,cell.yzx+19.19);
      float star = fract((cell.x+cell.y)*cell.z);
      // Most are faint. A few are bright, and those twinkle.
      float big = smoothstep(.985,1.,star);
      float twinkle = 1.-.35*big*(.5+.5*sin(drift*9.+star*4000.));
      sky += step(.955,star)*(.38+.9*big)*twinkle*mix(vec3(.80,.86,1.),vec3(1.,.90,.78),fract(star*917.))*
        (1.-smoothstep(.06,.20+.14*big,length(fract(p)-.5)))*(1.-daylight);
    }
#endif
    sky = mix(fog,sky,horizon);
    float shine = 0.;
    float rim = smoothstep(-.04,.03,d.y);
#ifndef LEAN
    // The moon trails the sun by its age, lit on the side that faces the
    // sun. By day it is pale and its dark side is lost in the sky.
    float facing = dot(sun,moon);
    float moonward = max(0., dot(moon,d));
    sky += vec3(.32,.53,.95)*.33*pow(moonward,55.)*(.5-.5*facing)*(1.-daylight);
    vec3 toSun = sun-facing*moon;
    vec3 side = length(toSun) > .001 ? normalize(toSun) : vec3(.6,0.,-.8);
    vec2 at = vec2(dot(d,side),dot(d,cross(moon,side)))/.0678;
    float lit = smoothstep(-.06,.06,at.x-facing*sqrt(max(0.,1.-at.y*at.y)));
    sky = mix(sky, mix(mix(vec3(.09,.12,.2),sky,daylight),mix(vec3(.85,.95,1.),vec3(.95,.97,1.),daylight),lit),
      smoothstep(.9977,.9981,moonward)*rim*(1.-.25*daylight));
#endif
    if (sun.y >= 0.) {
      float alignment = max(0., dot(sun,d));
      sky += vec3(1.,.72,.25)*.33*pow(alignment,55.);
      float disc = smoothstep(.9977,.9981,alignment)*rim;
      sky = mix(sky, vec3(1.,.99,.78), disc);
      // Light shafts start from a wider patch of bright sky.
      shine = max(disc*.42,shafts*.24*pow(alignment,120.))*(1.-gloom);
    }
#ifndef LEAN
    // Now and then a shooting star, bright at the head.
    if (meteor.w > 0.) {
      vec3 line = meteor.xyz-wake;
      float along = clamp(dot(d-wake,line)/dot(line,line),0.,1.);
      sky += vec3(.85,.88,1.)*meteor.w*along*(1.-daylight)*(1.-smoothstep(.0005,.0034*along+.0006,length(d-wake-line*along)));
    }
    // The glow thins out toward the horizon and ends a little below it,
    // so there is no edge to see, even from high in the air.
    if (blaze>0. && d.y>-.1) {
      float a = atan(d.z,d.x), y = d.y;
      float one = curtain(a,y,.30+.10*sin(2.*a+aurora*.6)+.05*sin(5.*a-aurora),5.5);
      float two = curtain(a+1.7,y,.50+.12*sin(3.*a-aurora*.5)+.04*sin(7.*a+aurora),7.);
      float hue = .5+.5*sin(3.*a+aurora*.3);
      vec3 light = mix(vec3(.03,.95,.56),vec3(.06,.72,.80),hue*.8)*(one+.7*two);
      // Violet along the tops, where the rays thin out.
      light += vec3(.40,.12,.75)*(one*smoothstep(.02,.34,y-.30)+two*smoothstep(.02,.3,y-.5)*.8)*.8;
      light *= blaze*smoothstep(-.1,.25,y)*(1.-smoothstep(.90,1.,y));
      sky += light;
      shine = max(shine,.30*min(1.,light.g));
    }
#endif
#ifdef CLOUDS
    // Square banks of cloud on a flat ceiling. A second look a little higher
    // finds their sides, which face the light.
    if (d.y>.035) {
      vec2 at = d.xz/d.y*19.;
      float veil = smoothstep(.035,.16,d.y)*(1.-smoothstep(.0,.9,gloom));
#ifdef SOFT
      float under = smoothstep(.55,.72,bank(at)), side = smoothstep(.55,.72,bank(at*1.05));
#else
      float under = step(.635,bank(at)), side = step(.635,bank(at*1.07));
#endif
      float body = max(under,side)*veil;
      if (body > 0.) {
        float ahead = .5+.5*dot(normalize(d.xz),normalize(sun.xz+.0001));
        float thick = smoothstep(.635,.80,bank(at));
        vec3 day = mix(vec3(.95,.97,1.),vec3(.78,.84,.96),under*(.35+.65*thick));
        vec3 warm = mix(vec3(.98,.60,.56),vec3(.47,.27,.55),under*(.3+.7*thick))+vec3(.30,.14,-.06)*pow(ahead,5.);
        vec3 dark = mix(vec3(.17,.14,.31),vec3(.075,.06,.17),under);
        vec3 cloud = mix(dark,day,daylight);
        cloud = mix(cloud,warm*mix(.42,1.,smoothstep(-.30,.12,sun.y)),min(1.,ember.r*1.9));
        sky = mix(sky,mix(fog,cloud,smoothstep(.02,.26,d.y)),body*mix(.62,.90,daylight));
        shine *= 1.-body;
      }
    }
#endif
    // A storm seen from outside: a dark bank low over that side of the land,
    // trailing rain.
    if (front.w > 0.) {
      float across = dot(normalize(d.xz+.0001),front.xy), wide = sqrt(1.-front.z*front.z);
      float inside = smoothstep(wide-.10,wide+.05,across);
      float ragged = .10*sin(d.x*23.+front.x*9.)+.06*sin(d.z*41.);
      float body = inside*(1.-smoothstep(.16,.40+ragged,d.y*(1.6-front.z*.6)));
      float side = d.x*front.y-d.z*front.x;
      float trail = .82+.18*sin(side*130.+d.y*26.);
      vec3 deep = fog*wall*mix(.58,.36,smoothstep(.02,.2,d.y));
      sky = mix(sky,mix(deep*trail,deep,smoothstep(.10,.2,d.y)),body*front.w*.85);
      shine *= 1.-body*front.w;
    }
    // Clouds close over everything, a little lighter toward the horizon.
    if (gloom > 0.) {
      #ifdef CLOUDS
      float lump = d.y>.03 ? (bank(d.xz/d.y*11.)-.5)*.75 : 0.;
#else
      float lump = dot(clouds,vec3(.33))-.6;
#endif
      sky = mix(sky, fog*(1.-.42*horizon+lump*.5*horizon), min(1.,gloom*1.05));
    }
    fragColor = vec4(sky,1.-gleam*shine);
  }
`

/**
 * @param {WebGL2RenderingContext} gl
 */
export default async function makeSky (gl, url) {
  // Built when first needed, since most players only ever see one of them.
  const kinds = {}
  const sky = clouds => kinds[clouds] ??= createProgram(gl, vert,
    styled(clouds ? frag.replace('#version 300 es','#version 300 es\n#define CLOUDS') : frag))
  const cubemap = createCubeMap(gl, await loadImage(url))
  // One shooting star every nine seconds, somewhere new each time.
  function shoot (uniforms, time) {
    const n = Math.floor(time/9), age = time%9/.8
    if (age>=1) return gl.uniform4f(uniforms.meteor,0,0,0,0)
    const around = n*2.4, high = .45+.3*Math.sin(n*5.1), way = n%2 ? 1 : -1
    const at = t => {
      const a = around+way*.45*t, y = high-.22*t, r = Math.sqrt(1-y*y)
      return [r*Math.cos(a),y,r*Math.sin(a)]
    }
    gl.uniform4f(uniforms.meteor,...at(age),Math.sin(Math.PI*age))
    gl.uniform3f(uniforms.wake,...at(age-.32))
  }
  function draw (viewProjection, { sun, fog, ember, restored, moonAt, ahead, realm, gloom = 0, gleam = 0, shafts = 0 }, still) {
    const { program, uniforms } = sky(graphics().clouds)
    gl.useProgram(program)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubemap)
    gl.uniform1i(uniforms.cubemap, 0)
    gl.uniformMatrix4fv(uniforms.viewProjection, false, viewProjection)
    gl.uniform3fv(uniforms.sun, sun)
    gl.uniform3fv(uniforms.moon, moonAt)
    gl.uniform3fv(uniforms.haze, fog)
    gl.uniform3fv(uniforms.ember, ember)
    gl.uniform1f(uniforms.gloom, gloom)
    gl.uniform4fv(uniforms.front, (!realm && ahead) || [0,0,0,0])
    gl.uniform3fv(uniforms.wall, ahead?.wall || [1,1,1])
    gl.uniform1f(uniforms.gleam, gleam)
    gl.uniform1f(uniforms.drift, still ? 0 : performance.now()*.00035 % 4096)
    // Faint most nights. Restoring the sky sets it ablaze, even by day.
    const light = Math.min(1,Math.max(0,(sun[1]+.26)/.52))
    gl.uniform1f(uniforms.blaze, restored ? 1-.54*light : .62*Math.max(0,1-1.6*light))
    gl.uniform1f(uniforms.aurora, performance.now()*.0004)
    gl.uniform1f(uniforms.shafts,shafts)
    shoot(uniforms,still ? 8 : performance.now()*.001)
    gl.drawArrays(gl.TRIANGLES, 0, 36)
  }
  function dispose () {
    for (const { program } of Object.values(kinds)) gl.deleteProgram(program)
    gl.deleteTexture(cubemap)
  }
  return { draw, dispose }
}
