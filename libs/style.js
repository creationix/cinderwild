// The look: painted surfaces over plain cubes.
import { blocks } from './blocks.js'
import { graphics } from './graphics.js'
import { depths } from './day.js'
// What a shader is told about the device it runs on: whether it is a slow
// television that must be spared.
export const styled = source => graphics().lean ? source.replace('#version 300 es','#version 300 es\n#define LEAN') : source

export const noise = `
uniform mediump sampler3D specks;
// Smooth noise. One read of a small texture: working it out here instead takes
// eight sines, several times a pixel, and small tablets can't keep up.
float dab (highp vec3 p) {
  highp vec3 i = floor(p), f = p-i;
  return textureLod(specks,(i+f*f*(3.-2.*f)+.5)/32.,0.).r;
}
`

// Painted surfaces, from the place in the world and not from pixels, so the
// brushwork runs on across blocks. `tile` is the block's own texture, and
// anything with a picture on it keeps that.
// Every texture layer as a name, so a block added to blocks.js cannot silently
// repaint the ones after it, nor clash with anything else in a shader. A block with the same layer all over is named
// outright. Otherwise its sides share a name, as do its top and bottom, and
// the rest are called Right, Left, Top, Bottom, Front or Back.
const roles = ['Right','Left','Top','Bottom','Front','Back']
const named = Object.entries(blocks).flatMap(([name, faces]) => {
  if (faces.every(layer => layer===faces[0])) return [[name, faces[0]]]
  return [...new Set(faces)].map(layer => {
    const at = faces.flatMap((other, i) => other===layer ? [i] : [])
    const part = at.includes(2) && at.includes(3) ? 'End' : at.includes(2) ? 'Top' : at.includes(3) ? 'Bottom' : at.length===4 ? 'Side' : roles[at[0]]
    return [name+part, layer]
  })
}).map(([name, layer]) => `layer_${name}=${layer}`).join()
export const paint = `${noise}
const int ${named};
// Broad washes with short strokes over them. A slow television shows the
// block's own pixels instead; see chunk.js.
float wash (highp vec3 w) { return dab(w*.23)*.45+dab(w*.9+7.)*.33+smoothstep(.35,.65,dab(w*3.7+19.))*.22; }
#define grain dab
float line (float at, float wide) { return smoothstep(wide,wide*.35,abs(at)); }
vec3 painted (vec3 tile, highp vec3 uv, highp vec3 w, vec3 n) {
  int layer = int(uv.z+.5);
  float a = wash(w);
  vec3 grass;
  if (layer==layer_grassTop || layer==layer_grassSide) grass = mix(vec3(.21,.44,.24),vec3(.49,.63,.24),smoothstep(.15,.85,a*.75+.25*dab(w*.045)));
  vec3 earth = mix(vec3(.34,.20,.22),vec3(.60,.38,.29),a);
  if (layer==layer_goldGrassTop || layer==layer_goldGrassSide) grass = mix(vec3(.62,.46,.20),vec3(.93,.76,.36),smoothstep(.15,.85,a*.75+.25*dab(w*.045)));
  if (layer==layer_heatherTop || layer==layer_heatherSide) grass = mix(vec3(.33,.31,.27),vec3(.68,.38,.62),smoothstep(.2,.7,a*.6+.4*dab(w*.31+4.)));
  // Turf thins out to earth where the ground is too steep to hold it.
  if (layer==layer_grassTop || layer==layer_goldGrassTop || layer==layer_heatherTop) return mix(earth,grass,smoothstep(.12,.36,n.y+.3*(dab(w*1.3)-.5)));
  if (layer==layer_redSand || layer==layer_redRock) {
    // Beds of red rock run level through every cliff, with layer_sand on the flats.
    highp float bed = w.y*.62+1.1*dab(w*.11);
    float k = fract(sin(floor(bed)*12.99)*437.5), next = fract(sin(floor(bed+1.)*12.99)*437.5);
    k = mix(k,next,smoothstep(.8,1.,fract(bed)));
    vec3 rock = mix(mix(vec3(.55,.22,.20),vec3(.84,.42,.26),smoothstep(0.,.55,k)),vec3(.96,.78,.56),smoothstep(.72,.95,k))*(.84+.3*a);
    float level = smoothstep(.45,.75,n.y+.2*(dab(w*.9)-.5));
    return mix(rock,mix(vec3(.72,.34,.22),vec3(.93,.55,.34),a),layer==layer_redSand ? level : level*.35);
  }
  if (layer==layer_magma) {
    // Dark crust with fire showing through the cracks.
    float crack = 1.-abs(dab(w*.8)-.5)*2., fine = 1.-abs(dab(w*2.3+5.)-.5)*2.;
    return mix(vec3(.20,.09,.10),mix(vec3(1.,.30,.05),vec3(1.,.80,.30),smoothstep(.82,.98,crack)),smoothstep(.62,.86,crack*.75+fine*.3));
  }
  if (layer==layer_ash) return mix(vec3(.19,.17,.21),vec3(.38,.34,.37),a)*(.72+.28*smoothstep(.2,.5,n.y+.2*(dab(w*.7)-.5)));
  if (layer==layer_cactus) return mix(vec3(.16,.36,.24),vec3(.42,.62,.34),.5+.5*sin((w.x+w.z)*25.))*(.8+.3*a);
  if (layer==layer_birch) {
    float mark = smoothstep(.62,.72,dab(vec3(w.x*2.5,w.y*6.,w.z*2.5)));
    return mix(vec3(.90,.86,.80)*(.84+.22*a),vec3(.22,.18,.20),mark);
  }
  if (layer==layer_grassSide || layer==layer_goldGrassSide || layer==layer_heatherSide) {
    // Turf hangs over the earth in uneven tongues.
    // Where a step has melted into a slope, the turf runs on down it.
    float slope = smoothstep(.22,.42,n.y+.16*(dab(w*2.1)-.5));
    float drop = fract(uv.y), hang = .20+.34*dab(vec3(w.x*4.3,2.,w.z*4.3));
    return mix(grass*mix(mix(1.,.72,min(1.,drop/hang)),1.,slope),earth*(.72+.28*smoothstep(hang,hang+.25,drop)),smoothstep(hang-.03,hang+.03,drop)*(1.-slope));
  }
  if (layer==layer_dirt) return earth;
  if (layer==layer_stone || layer==layer_snow) {
    float bed = dab(vec3(w.x*.35,w.y*2.1+2.*dab(w*.4),w.z*.35));
    vec3 rock = mix(vec3(.36,.35,.49),vec3(.66,.62,.68),a*.6+bed*.4);
    if (layer==layer_stone) return rock;
    // Snow slides off what is steep and layer_leaves the rock bare.
    float lies = smoothstep(.18,.42,n.y+.22*(dab(w*.7)-.5));
    return mix(rock,mix(vec3(.72,.82,.98),vec3(1.,.985,.95),smoothstep(.15,.7,a)),lies);
  }
  if (layer==layer_sand) return mix(vec3(.82,.63,.45),vec3(.98,.86,.62),a*.7+.3*dab(vec3(w.x*2.,w.y*7.,w.z*2.)));
  if (layer==layer_leaves || layer==layer_fir || (layer>=layer_amberLeaves && layer<=layer_blossom)) {
    float tuft = smoothstep(.15,.85,dab(w*5.1)*.55+dab(w*2.3)*.45);
    vec3 low = layer==layer_leaves ? vec3(.15,.37,.24) : vec3(.07,.25,.28), high = layer==layer_leaves ? vec3(.42,.60,.25) : vec3(.16,.43,.37);
    // Every crown takes a slightly different turn of its color.
    if (layer==layer_amberLeaves) { low = vec3(.66,.27,.08); high = mix(vec3(.98,.58,.16),vec3(.98,.80,.27),dab(w*.13)); }
    if (layer==layer_scarletLeaves) { low = vec3(.48,.09,.13); high = mix(vec3(.88,.24,.15),vec3(.95,.46,.18),dab(w*.13)); }
    if (layer==layer_blossom) { low = vec3(.78,.38,.56); high = mix(vec3(1.,.72,.82),vec3(1.,.90,.91),dab(w*.13)); }
    return mix(low,high,tuft*.65+a*.35)*(.85+.25*max(0.,n.y));
  }
  if (layer==layer_oakLogSide || layer==layer_spruce || layer==layer_strippedOakSide) {
    float bark = grain(vec3(w.x*11.,w.y*.9,w.z*11.));
    vec3 c = layer==layer_strippedOakSide ? vec3(.80,.58,.38) : layer==layer_spruce ? vec3(.44,.30,.27) : vec3(.46,.29,.26);
    return c*(.74+.34*bark+.12*a);
  }
  if (layer==layer_oakLogEnd || layer==layer_strippedOakEnd) {
    float r = length(fract(uv.xy)-.5);
    return mix(vec3(.86,.64,.42),vec3(.62,.40,.27),.5+.5*sin(r*52.+3.*a))*(1.-.45*smoothstep(.40,.47,r));
  }
  if (layer==layer_oakPlanks || layer==layer_cherry) {
    float row = uv.y*3., board = floor(row), end = uv.x+.37*board;
    float tone = fract(sin(board*12.9+floor(end)*78.2+floor(dot(w,abs(n)))*3.1)*437.5);
    float vein = grain(vec3(uv.x*2.+board*9.,uv.y*22.,board));
    vec3 c = layer==layer_oakPlanks ? mix(vec3(.60,.37,.24),vec3(.86,.61,.37),tone*.55+vein*.45) : mix(vec3(.62,.28,.30),vec3(.88,.54,.48),tone*.5+vein*.5);
    return c*(1.-.5*max(line(fract(row+.5)-.5,.055),line(fract(end+.5)-.5,.02)));
  }
  if (layer==layer_cobblestone || (layer>=layer_stoneBrick && layer<=layer_redBrick)) {
    float rows = layer==layer_cobblestone ? 2.5 : 4., row = uv.y*rows, k = floor(row), across = uv.x*rows*.5+.5*mod(k,2.);
    vec3 mean = textureLod(blocks,uv,4.).rgb;
    float tone = fract(sin(k*41.3+floor(across)*17.7)*437.5);
    float joint = max(line(fract(row+.5)-.5,.09),line(fract(across+.5)-.5,.05));
    return mix(mean*(.86+.32*tone+.25*(a-.5)),mean*.55,joint);
  }
  if (layer>=layer_thatch && layer<=layer_jadeTile) {
    // Roofs, in courses up the slope: straw, or round tiles one over another. In
    // 16-bit floats some of them come out black.
    highp float side = abs(n.x)>abs(n.z) ? w.z : w.x, up = (abs(n.y)>.9 ? w.x+w.z-side : w.y)*(layer==layer_thatch ? 1.1 : 2.6);
    highp float row = floor(up), at = up-row;
    if (layer==layer_thatch) {
      float straw = grain(vec3(side*17.,up*1.3,row))*.6+dab(vec3(side*6.,up*.7,4.))*.4;
      return mix(vec3(.52,.35,.17),vec3(.95,.76,.39),straw*.8+.2*a)*(.62+.38*smoothstep(0.,.3,at+.25*straw));
    }
    highp float x = side*2.2+.5*mod(row,2.), tone = fract(sin(row*41.3+floor(x)*17.7)*437.5), across = fract(x)-.5;
    vec3 c = layer==layer_clayTile ? vec3(.80,.38,.26) : layer==layer_slateTile ? vec3(.45,.45,.54) : vec3(.20,.60,.52);
    float lip = at-1.1*across*across;
    return c*(.74+.34*tone+.24*(a-.5)+.16*at)*(.55+.45*smoothstep(-.02,.13,lip))*(1.-.25*line(abs(across)-.5,.07));
  }
  if (layer==layer_basalt || layer==layer_moonGrassTop || layer==layer_moonGrassSide || layer==layer_moonwood || (layer>=layer_ice && layer<=layer_gabbro)) {
    vec3 mean = textureLod(blocks,uv,4.).rgb;
    if (layer>layer_gabbro) return tile;
    return mean*(.76+.48*a);
  }
  return tile;
}
`

// The noise `dab` reads stays on a texture unit of its own.
const speckUnit = 3
const ready = new WeakSet()
export function useSpecks (gl, program, uniform) {
  if (!uniform) return
  gl.useProgram(program)
  gl.uniform1i(uniform,speckUnit)
  if (ready.has(gl)) return
  ready.add(gl)
  const data = new Uint8Array(32**3)
  for (let i=0,n=1;i<data.length;i++) data[i] = (n = Math.imul(n,48271)+11 >>> 0)>>>24
  gl.activeTexture(gl.TEXTURE0+speckUnit)
  gl.bindTexture(gl.TEXTURE_3D,gl.createTexture())
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1)
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,32,32,32,0,gl.RED,gl.UNSIGNED_BYTE,data)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.activeTexture(gl.TEXTURE0)
}

// Light on the world's blocks, standing or in flight, so that one doesn't
// change its shade as it breaks loose. Goes after `air`, which it draws on.
export const daylight = `
uniform vec3 tint;
uniform float lamp;
uniform highp vec3 light1Pos;
uniform highp vec3 light2Pos;
// The last number is how much of the sun something else hides.
vec3 daylight (vec3 normal, highp vec3 position, highp float elevation, float shade) {
  float hemi = normal.y * 0.5 + 0.5;
  vec3 ambient = mix(vec3(0.31, 0.26, 0.29), vec3(0.53, 0.57, 0.68), hemi);
#ifdef LEAN
  // Two point lights are more than a television can spare a pixel.
  const float light1 = 0., light2 = 0.;
#else
  float light1 = max(dot(normal, normalize(light1Pos - position)), 0.0) * 0.32;
  float light2 = max(dot(normal, normalize(light2Pos - position)), 0.0) * 0.34;
#endif
  float light = max(0.,dot(normal,sun));
  vec3 illumination = (ambient+light1+light2)*mix(vec3(1.),vec3(.57,.56,.80),shade);
  // Gold from a low sun, and a little of its sky on every wall facing it.
  vec3 key = vec3(.50,.43,.30)*smoothstep(.0,.4,sun.y)+gold()*1.15*smoothstep(-.10,.10,sun.y);
  illumination += key*light*(1.-shade);
  illumination += gold()*.30*(1.-.6*shade)*max(0.,dot(normal.xz,sun.xz));
  float nearby = 1. - smoothstep(1., 7.+lamp*9., length(position));
  illumination *= mix(tint,vec3(1.,.89,.73),nearby * (1.-tint.g)*.67);
  if (elevation < ${depths.rock[0].toFixed(1)}) {
    float depth = 1.-smoothstep(${depths.rock[1].toFixed(1)},${depths.rock[0].toFixed(1)},elevation);
    illumination *= mix(vec3(1.),vec3(.39,.29,.32)+nearby*vec3(.72,.6,.46),depth);
  }
  return illumination;
}
// Tiles that light themselves, and how much each one glows. Goes after paint,
// which names the layers.
float selfLit (highp float layer, vec3 tile, inout vec3 color) {
  int at = int(layer+.5);
  // Nothing before these does, and most ground is one of those.
  if (at < layer_furnaceOnBack) return 0.;
  if (at==layer_furnaceOnBack && tile.r > .7 && tile.b < .5) { color = tile; return .6; }
  if (at==layer_crystal && tile.g > .46) { color = tile; return .55; }
  if ((at==layer_moonGrassTop || at==layer_moonGrassSide || at==layer_moonwood) && tile.b > tile.r + .3 && tile.g > .5) { color = tile; return .5; }
  if (at>=layer_glowLeaves && at<=layer_goldCap) { color = max(color,tile*.86); return .22; }
  if (at==layer_magma && tile.r > .5) { color = tile*1.1; return .5*tile.r; }
  if (at==layer_treasureSide || at==layer_treasureEnd) color = max(color,tile*.96);
  if (at==layer_lantern || at==layer_aquaLamp) { color = max(color,tile*.96); return .28; }
  return 0.;
}`
