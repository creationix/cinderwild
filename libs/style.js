// The look: soft, worn shapes and painted surfaces, over the same cubes.
// `?shape=cubes` shows the blocks and pixels underneath, for comparison.
export const soft = typeof document!=='undefined' && new URLSearchParams(location.search).get('shape')!=='cubes'
export const styled = source => soft ? source.replace('#version 300 es','#version 300 es\n#define SOFT') : source

// Painted surfaces, from the place in the world and not from pixels, so the
// brushwork runs on across blocks. `tile` is the block's own texture, and
// anything with a picture on it keeps that.
export const paint = `
float dab (highp vec3 p) {
  highp vec3 i = floor(p), f = p-i;
  f = f*f*(3.-2.*f);
  highp vec4 n = fract(sin(vec4(0.,57.,113.,170.)+dot(i,vec3(1.,57.,113.)))*43758.5453);
  highp vec4 m = fract(sin(vec4(1.,58.,114.,171.)+dot(i,vec3(1.,57.,113.)))*43758.5453);
  vec4 x = mix(n,m,f.x);
  vec2 y = mix(x.xz,x.yw,f.y);
  return mix(y.x,y.y,f.z);
}
// Broad washes with short strokes over them.
float wash (highp vec3 w) { return dab(w*.23)*.45+dab(w*.9+7.)*.33+smoothstep(.35,.65,dab(w*3.7+19.))*.22; }
float line (float at, float wide) { return smoothstep(wide,wide*.35,abs(at)); }
vec3 painted (vec3 tile, highp vec3 uv, highp vec3 w, vec3 n) {
  int layer = int(uv.z+.5);
  float a = wash(w);
  vec3 grass = mix(vec3(.21,.44,.24),vec3(.49,.63,.24),smoothstep(.15,.85,a*.75+.25*dab(w*.045)));
  vec3 earth = mix(vec3(.34,.20,.22),vec3(.60,.38,.29),a);
  if (layer==11) return grass;
  if (layer==12) {
    // Turf hangs over the earth in uneven tongues.
    // Where a step has melted into a slope, the turf runs on down it.
    float slope = smoothstep(.22,.42,n.y+.16*(dab(w*2.1)-.5));
    float drop = fract(uv.y), hang = .20+.34*dab(vec3(w.x*4.3,2.,w.z*4.3));
    return mix(grass*mix(mix(1.,.72,min(1.,drop/hang)),1.,slope),earth*(.72+.28*smoothstep(hang,hang+.25,drop)),smoothstep(hang-.03,hang+.03,drop)*(1.-slope));
  }
  if (layer==13) return earth;
  if (layer==10 || layer==33) {
    float bed = dab(vec3(w.x*.35,w.y*2.1+2.*dab(w*.4),w.z*.35));
    vec3 rock = mix(vec3(.36,.35,.49),vec3(.66,.62,.68),a*.6+bed*.4);
    if (layer==10) return rock;
    // Snow slides off what is steep and leaves the rock bare.
    float lies = smoothstep(.18,.42,n.y+.22*(dab(w*.7)-.5));
    return mix(rock,mix(vec3(.72,.82,.98),vec3(1.,.985,.95),smoothstep(.15,.7,a)),lies);
  }
  if (layer==35) return mix(vec3(.82,.63,.45),vec3(.98,.86,.62),a*.7+.3*dab(vec3(w.x*2.,w.y*7.,w.z*2.)));
  if (layer==32 || layer==36) {
    float tuft = smoothstep(.15,.85,dab(w*5.1)*.55+dab(w*2.3)*.45);
    vec3 low = layer==32 ? vec3(.15,.37,.24) : vec3(.07,.25,.28), high = layer==32 ? vec3(.42,.60,.25) : vec3(.16,.43,.37);
    return mix(low,high,tuft*.65+a*.35)*(.85+.25*max(0.,n.y));
  }
  if (layer==6 || layer==44 || layer==8) {
    float bark = dab(vec3(w.x*11.,w.y*.9,w.z*11.));
    vec3 c = layer==8 ? vec3(.80,.58,.38) : layer==44 ? vec3(.44,.30,.27) : vec3(.46,.29,.26);
    return c*(.74+.34*bark+.12*a);
  }
  if (layer==7 || layer==9) {
    float r = length(fract(uv.xy)-.5);
    return mix(vec3(.86,.64,.42),vec3(.62,.40,.27),.5+.5*sin(r*52.+3.*a))*(1.-.45*smoothstep(.40,.47,r));
  }
  if (layer==5 || layer==45) {
    float row = uv.y*3., board = floor(row), end = uv.x+.37*board;
    float tone = fract(sin(board*12.9+floor(end)*78.2+floor(dot(w,abs(n)))*3.1)*437.5);
    float grain = dab(vec3(uv.x*2.+board*9.,uv.y*22.,board));
    vec3 c = layer==5 ? mix(vec3(.60,.37,.24),vec3(.86,.61,.37),tone*.55+grain*.45) : mix(vec3(.62,.28,.30),vec3(.88,.54,.48),tone*.5+grain*.5);
    return c*(1.-.5*max(line(fract(row+.5)-.5,.055),line(fract(end+.5)-.5,.02)));
  }
  if (layer==26 || (layer>=40 && layer<=43)) {
    float rows = layer==26 ? 2.5 : 4., row = uv.y*rows, k = floor(row), across = uv.x*rows*.5+.5*mod(k,2.);
    vec3 mean = textureLod(blocks,uv,4.).rgb;
    float tone = fract(sin(k*41.3+floor(across)*17.7)*437.5);
    float joint = max(line(fract(row+.5)-.5,.09),line(fract(across+.5)-.5,.05));
    return mix(mean*(.86+.32*tone+.25*(a-.5)),mean*.55,joint);
  }
  if (layer==34 || layer==71 || layer==72 || layer==73 || (layer>=64 && layer<=70)) {
    vec3 mean = textureLod(blocks,uv,4.).rgb;
    if (layer>70) return tile;
    return mean*(.76+.48*a);
  }
  return tile;
}`
