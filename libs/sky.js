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
  uniform vec4 meteor;
  uniform vec3 wake;
  ${mist}

  void main (void) {
    vec3 d = normalize(texCoord);
    float horizon = smoothstep(0., .48-.2*min(1.,ember.r*1.8), d.y);
    float daylight = smoothstep(-.26,.26,sun.y);
    vec3 clouds = texture(cubemap, d).rgb;
    // Indigo overhead, violet lower down.
    float high = smoothstep(.02,.85,d.y);
    vec3 night = mix(vec3(.085,.045,.19),vec3(.018,.012,.085),high) + clouds * vec3(.06,.045,.12);
    vec3 sky = mix(night, clouds*mix(vec3(1.),vec3(.74,.76,1.02),high), daylight);
    vec3 fog = mist(d);
    if (ember.r > 0.) {
      // Pink over the low sun, deepening to indigo, with lit banks of cloud.
      vec3 dusk = mix(vec3(.66,.31,.58),vec3(.13,.09,.38),smoothstep(.04,.72,d.y));
      dusk += (fog-haze)*(1.-smoothstep(.0,.55,d.y));
      dusk += vec3(.42,.17,.20)*smoothstep(.66,.95,dot(clouds,vec3(.333)))*(1.-.6*high);
      sky = mix(sky,dusk,min(1.,ember.r*1.8));
    }
    // Stable points on the celestial sphere, with no star geometry.
    if (daylight < 1. && d.y > .04) {
      vec3 p = d*95.;
      vec3 cell = fract(floor(p)*vec3(.1031,.11369,.13787));
      cell += dot(cell,cell.yzx+19.19);
      float star = fract((cell.x+cell.y)*cell.z);
      sky += step(.965,star)*(1.-smoothstep(.08,.26,length(fract(p)-.5)))*(1.-daylight);
    }
    sky = mix(fog,sky,horizon);
    // The moon trails the sun by its age, lit on the side that faces the
    // sun. By day it is pale and its dark side is lost in the sky.
    float facing = dot(sun,moon);
    float moonward = max(0., dot(moon,d));
    float rim = smoothstep(-.04,.03,d.y);
    sky += vec3(.32,.53,.95)*.33*pow(moonward,55.)*(.5-.5*facing)*(1.-daylight);
    vec3 toSun = sun-facing*moon;
    vec3 side = length(toSun) > .001 ? normalize(toSun) : vec3(.6,0.,-.8);
    vec2 at = vec2(dot(d,side),dot(d,cross(moon,side)))/.0678;
    float lit = smoothstep(-.06,.06,at.x-facing*sqrt(max(0.,1.-at.y*at.y)));
    sky = mix(sky, mix(mix(vec3(.09,.12,.2),sky,daylight),mix(vec3(.85,.95,1.),vec3(.95,.97,1.),daylight),lit),
      smoothstep(.9977,.9981,moonward)*rim*(1.-.25*daylight));
    if (sun.y >= 0.) {
      float alignment = max(0., dot(sun,d));
      sky += vec3(1.,.72,.25)*.33*pow(alignment,55.);
      sky = mix(sky, vec3(1.,.99,.78), smoothstep(.9977,.9981,alignment)*rim);
    }
    // Now and then a shooting star, bright at the head.
    if (meteor.w > 0.) {
      vec3 line = meteor.xyz-wake;
      float along = clamp(dot(d-wake,line)/dot(line,line),0.,1.);
      sky += vec3(.85,.88,1.)*meteor.w*along*(1.-daylight)*(1.-smoothstep(.0005,.0034*along+.0006,length(d-wake-line*along)));
    }
    // The glow thins out toward the horizon and ends a little below it,
    // so there is no edge to see, even from high in the air.
    if (blaze>0. && d.y>-.1) {
      float a=atan(d.z,d.x);
      float band=d.y-.42-.12*sin(4.*a+aurora)-.06*sin(9.*a-aurora);
      sky+=mix(vec3(.04,.72,.55),vec3(.50,.18,.9),.5+.5*sin(3.*a))*
        exp(-abs(band)*9.)*(.75+.22*sin(90.*a+aurora))*blaze*smoothstep(-.1,.25,d.y);
    }
    // Clouds close over everything, a little lighter toward the horizon.
    if (gloom > 0.) {
      float lump = dot(clouds,vec3(.33))-.6;
      sky = mix(sky, fog*(1.-.42*horizon+lump*.5*horizon), min(1.,gloom*1.05));
    }
    fragColor = vec4(sky,1.);
  }
`

/**
 * @param {WebGL2RenderingContext} gl
 */
export default async function makeSky (gl, url) {
  const { program, uniforms } = createProgram(gl, vert, frag)
  const cubemap = createCubeMap(gl, await loadImage(url))
  // One shooting star every nine seconds, somewhere new each time.
  function shoot (time) {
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
  function draw (viewProjection, { sun, fog, ember, restored, moonAt, gloom = 0 }, still) {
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
    // Faint most nights. Restoring the sky sets it ablaze, even by day.
    const light = Math.min(1,Math.max(0,(sun[1]+.26)/.52))
    gl.uniform1f(uniforms.blaze, restored ? 1-.54*light : .42*Math.max(0,1-1.6*light))
    gl.uniform1f(uniforms.aurora, performance.now()*.0004)
    shoot(still ? 8 : performance.now()*.001)
    gl.drawArrays(gl.TRIANGLES, 0, 36)
  }
  function dispose () {
    gl.deleteProgram(program)
    gl.deleteTexture(cubemap)
  }
  return { draw, dispose }
}
