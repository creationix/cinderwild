import { above, bit, ceiling, floorY, index, slotY, word } from './height.js'
import { createProgram, cubeCorner, instances, air, setAir } from './gl.js'
import { liquidLimit } from './liquids.js'
import { soft, styled } from './style.js'
import { mostRings } from './splash.js'
import { mostPuddles } from './puddles.js'

const mostSpray = 600
// No sky shines on water far below ground.
const buried = `
vec3 buried (highp float height) { return mix(vec3(.26,.36,.44),vec3(1.),smoothstep(-14.,-1.,height)); }`

// Each instance describes one exposed quad. Neighbors share the height of the
// corner between them, so a surface is one smooth sheet and never needs walls
// inside it. `rim` holds those heights at -X-Z, +X-Z, -X+Z and +X+Z.
const vertex = `#version 300 es
in vec4 cell;
in vec3 shape;
in vec4 rim;
uniform mat4 vp;
uniform vec3 eye;
uniform bool molten;
uniform vec2 origin;
uniform float time;
flat out int shore;
out float dry;
out vec2 uv;
out vec3 way;
flat out float kind;
flat out float shade;
out float swell;
out float deep;
#ifdef LEAN
// A television's water is the sky's color by angle with the sun laid across
// it, worked out at each block's corners instead of every pixel. Its lava
// glows without a crust.
uniform vec3 tint;
uniform float glow;
${air}${buried}
out vec4 surface;
out float foam;
void paint () {
  float far = length(way);
  if (kind > 8.) { surface = vec4(air(vec3(.80,.93,1.)*tint+ember*.4,way,0.),.75); return; }
  bool stream = kind > 3.5, lit = kind > 2.5 && !stream, rain = kind > 1.2 && kind < 1.8;
  vec3 c;
  float clear = 1.;
  if (kind < 0.) c = mix(vec3(.93,.17,.02),vec3(1.,.66,.14),clamp((-kind-1.)/.75,0.,1.));
  else {
    // The corners tilt in turn, so the light moves.
    vec2 slope = rain || kind < 1. ? vec2(0.) : vec2(sin(uv.x*5.+time*1.3),sin(uv.y*6.+time*1.1))*.055;
    vec3 look = way/far, r = reflect(look,normalize(vec3(slope.x,1.,slope.y)));
    float mirror = .10+.72*pow(1.-abs(look.y),3.);
    c = mix(vec3(.04,.45,.85)*tint,mist(r),mirror);
    // A sheet of sea is too large for so small a glint.
    if (kind < 1.) c += gold()*.6*pow(max(0.,dot(r,sun)),24.);
    else if (!rain) c += gold()*1.1*smoothstep(.975,.999,dot(r,sun));
    c *= buried(way.y+eye.y);
    if (lit) c = mix(c,vec3(.35,.66,.90),glow);
    c = mix(c,vec3(.80,.93,1.)*tint,clamp(swell*1.5,0.,.55))*shade;
    clear = lit ? mix(.68,.86,glow) : mix(.68+.24*mirror,1.,kind < 1. ? smoothstep(10.,45.,far) : 0.);
    foam = lit || rain ? 0. : .62*(1.-smoothstep(horizon*.3,horizon*.8,far));
  }
  surface = vec4(air(c,way,0.),clear);
}
#endif
// Rings from splashes: middle, how far the crest has come, and its height.
uniform int ripples;
uniform vec4 rings[${mostRings}];
uniform float levels[${mostRings}];
${cubeCorner}
float lift(vec3 at) {
  float sum = 0.;
  for (int i=0;i<ripples;i++) {
    if (abs(cell.y-levels[i]) > 2.) continue;
    float d = distance(at.xz,rings[i].xy)-rings[i].z;
    sum += rings[i].w*cos(d*1.5)*exp(-d*d*.12);
  }
  return sum;
}
void main() {
  int face = int(cell.w) & 7;
  swell = 0.;
  deep = 1.;
  dry = 0.;
#ifdef LEAN
  foam = 0.;
#endif
  shore = int(cell.w) >> 3;
  if (face == 6) {
    // A drop of spray hops up from the foot of a fall and sinks again.
    float seed = fract(sin(dot(cell.xz+origin,vec2(12.99,78.23))+shape.x*37.7)*43758.5);
    float t = fract(time*(.7+.5*seed)+seed*7.), a = seed*40.;
    vec3 at = cell.xyz - eye + vec3(.5+cos(a)*(.25+t*.6), .35+1.5*t*(1.-t)*(1.+seed), .5+sin(a)*(.25+t*.6));
    vec2 c = vec2(int[6](0,1,2,2,1,3)[gl_VertexID] & 1, int[6](0,1,2,2,1,3)[gl_VertexID] >> 1) - .5;
    at += (normalize(vec3(-at.z,0.,at.x)+vec3(.0001,0.,0.))*c.x + vec3(0.,c.y,0.))*(.07+.13*seed)*(1.-t*.5);
    way = at;
    uv = vec2(0.);
    kind = 9.;
    shade = 1.;
#ifdef LEAN
    paint();
#endif
    gl_Position = molten ? vec4(2.,2.,2.,1.) : vp * vec4(at,1.);
    return;
  }
  vec3 p = cubeCorner(face, gl_VertexID, uv) + .5;
  uv = face >= 4 ? p.xz : vec2(face >= 2 ? p.z : p.x, p.y);
  float lip = p.z < .5 ? (p.x < .5 ? rim.x : rim.y) : (p.x < .5 ? rim.z : rim.w);
  bool upper = p.y > .5;
  p.y = upper ? lip : shape.x;
  // Open sea is drawn in larger sheets.
  if (face == 4) uv = p.xz *= max(1.,shape.x);
  deep = p.y;
  // How much land meets at this corner. Water runs on under a worn shore.
  dry = float((shore>>(5+3*((p.x<.5 ? 0 : 1)+(p.z<.5 ? 0 : 2))))&7)*.25;
#ifdef SOFT
  if (face == 4 && lip < .999) {
    if (p.x>.5 ? (shore&4)!=0 : (shore&8)!=0) p.x += p.x>.5 ? .3 : -.3;
    if (p.z>.5 ? (shore&1)!=0 : (shore&2)!=0) p.z += p.z>.5 ? .3 : -.3;
    uv = p.xz;
  }
#endif
  if (upper && ripples > 0 && shape.z > 0. && lip < .999) {
    swell = lift(cell.xyz+p);
    p.y = max(.03,lip+swell);
  }
  // Lava heaves slowly.
  if (upper && shape.z < 0. && lip < .97) p.y += .045*sin((cell.x+origin.x+p.x)*.9+time*.7)*sin((cell.z+origin.y+p.z)*.8-time*.5);
  vec3 rel = cell.xyz - eye + p;
  way = rel;
  gl_Position = (shape.z<0.)==molten ? vp * vec4(rel, 1.0) : vec4(2.,2.,2.,1.);
  kind = shape.z;
  shade = face == 4 ? 1.0 : face >= 2 ? .77 : .86;
  uv += (face >= 4 ? cell.xz+origin : vec2(face >= 2 ? cell.z+origin.y : cell.x+origin.x, cell.y));
#ifdef LEAN
  paint();
#endif
}`

const fragment = `#version 300 es
precision highp float;
#ifdef LEAN
in vec2 uv;
flat in float kind;
flat in int shore;
in float deep;
in vec4 surface;
in float foam;
uniform vec3 tint;
uniform vec3 ember;
out vec4 color;
void main() {
  color = surface;
  if (kind > 1.2 && kind < 1.8) {
    // Standing rain is thin, and its edge fades.
    color.a = kind < 1.5 ? .45*smoothstep(-.1,.1,deep) : .61*smoothstep(.02,.13,deep);
    if (color.a < .01) discard;
    return;
  }
  if (foam <= 0. || (shore&15)==0) return;
  // A pale line where water meets land.
  vec2 at = fract(uv)+.03125;
  float near = (shore&1)!=0 && at.y>.5 ? 1.-at.y : 1.;
  if ((shore&2)!=0) near = min(near,at.y);
  if ((shore&4)!=0 && at.x>.5) near = min(near,1.-at.x);
  if ((shore&8)!=0) near = min(near,at.x);
  if (near<.10) color.rgb = mix(color.rgb,vec3(.86,.95,1.)*tint+ember*.25,foam);
}
#else
in vec2 uv;
in vec3 way;
flat in float kind;
flat in float shade;
flat in int shore;
in float dry;
in float swell;
in float deep;
uniform float time;
uniform vec3 tint;
uniform vec3 eye;
${air}${buried}
uniform float glow;
uniform float gleam;
out vec4 color;
float grain (vec2 p) {
  vec2 i = floor(p), f = p-i;
  f = f*f*(3.-2.*f);
  vec4 n = fract(sin(vec4(0.,1.,57.,58.)+dot(i,vec2(1.,57.)))*43758.5453);
  return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
}
// Plates of dark crust drift apart over what still glows, like the skin on a
// lake of lava. Hot lava is nearly all glow. Fresh rock is nearly all crust.
vec4 melt (vec2 p, float heat, bool side) {
  float t = time*.10;
  p = side ? vec2(p.x*1.5,p.y*.55+time*.22) : p*.85+vec2(t*.5,t*.32);
  p += .35*vec2(grain(p*1.7+t),grain(p*1.7+9.-t));
  vec2 i = floor(p), f = p-i;
  float one = 9., two = 9., tone = 0.;
  for (int a=-1;a<=1;a++) for (int b=-1;b<=1;b++) {
    vec2 n = vec2(a,b), h = fract(sin(vec2(dot(i+n,vec2(127.1,311.7)),dot(i+n,vec2(269.5,183.3))))*43758.5453);
    vec2 at = n+.5+.38*sin(t*3.+6.28*h)-f;
    float d = dot(at,at);
    if (d < one) { two = one; one = d; tone = h.x; } else two = min(two,d);
  }
  float gap = sqrt(two)-sqrt(one), rough = grain(p*9.)*.6+grain(p*23.)*.4;
  float wide = mix(.04,.42,heat*heat);
  float crust = smoothstep(wide,wide+.16,gap+.10*(rough-.5))*(1.-smoothstep(.62,1.,heat)*.8);
  float pulse = .5+.5*sin(time*.8+tone*6.28+p.x);
  vec3 hot = mix(vec3(.93,.17,.02),vec3(1.,.66,.14),clamp(.30+.55*rough+.25*pulse+.3*heat-gap*1.2,0.,1.));
  hot += vec3(.0,.22,.16)*smoothstep(.72,1.,rough+heat*.25);
  vec3 cold = mix(vec3(.085,.055,.065),vec3(.23,.13,.12),rough*.7+tone*.3)+vec3(.34,.05,.0)*(1.-smoothstep(wide,wide+.45,gap));
  return vec4(mix(hot,cold,crust),1.-crust);
}
void main() {
  if (kind > 8.) {
    color = vec4(air(vec3(.80,.93,1.)*tint+ember*.4,way,way.y+eye.y),.75);
    return;
  }
  bool lava = kind < 0.;
  // 4 to 7 is a stream running along +X, -X, +Z or -Z.
  bool stream = kind > 3.5;
#ifdef SOFT
  vec2 pixel = uv;
#else
  vec2 pixel = floor(uv * 16.) / 16.;
#endif
  float t = time * (lava ? .65 : 1.6);
  float wave = shade < .9
    ? sin(pixel.x*14. + sin(pixel.y*4. + t*4.)) + sin(pixel.y*7. + t*5.)
    : sin(pixel.x*8. + t + sin(pixel.y*12. - t)) + sin(pixel.y*17. - t*1.6);
  if (stream && shade > .9) {
    vec2 way = kind < 4.5 ? vec2(1.,0.) : kind < 5.5 ? vec2(-1.,0.) : kind < 6.5 ? vec2(0.,1.) : vec2(0.,-1.);
    float along = dot(pixel,way), across = dot(pixel,abs(way.yx));
    wave = sin(across*9. + sin(along*2. - t*2.5)) + sin(along*3.5 - t*7. + 1.6*sin(across*7.));
  }
#ifdef SOFT
  if (!lava) {
    if (shade < .9) {
      // Long threads of water, breaking up as they drop.
      float thread = grain(vec2(pixel.x*7.,pixel.y*.9+t*2.2)), fine = grain(vec2(pixel.x*17.+3.,pixel.y*2.2+t*3.6));
      wave = (thread*.6+fine*.4)*4.2-1.75;
    } else {
      // Slow broad ripples with a few bright crests, never in rows.
      vec2 run = !stream ? vec2(t*.10,t*.07) : kind < 4.5 ? vec2(-t*.8,0.) : kind < 5.5 ? vec2(t*.8,0.) : kind < 6.5 ? vec2(0.,-t*.8) : vec2(0.,t*.8);
      float a = grain(pixel*1.3+run), b = grain(pixel*2.9+run*1.6+a*2.);
      wave = 1.62-abs(a*.45+b*.55-.5)*(22.+14.*a);
      wave = max(wave,(a+b-1.)*1.5);
    }
  }
#endif
  vec3 c = mix(vec3(.015, .33, .81), vec3(.06, .79, 1.), wave*.2+.5);
  float shine = 1.;
  if (lava) {
    vec4 m = melt(pixel,clamp((-kind-1.)/.75,0.,1.),shade < .9);
    c = m.rgb;
    shine = m.a;
  } else if (wave > 1.55) c = vec3(.55, .96, 1.);
  vec2 d = abs(fract(pixel) - .5);
  bool lit = kind > 2.5 && !stream;
  bool rain = kind > 1.2 && kind < 1.8;
  if (kind > 1. && !rain && !lit && !stream && max(d.x, d.y) == .3125) c = mix(c, vec3(1.), .58);
  float depth = length(way.xz);
  vec3 far = mist(way);
  if (!lava) c *= tint;
  float clear = .68;
  if (!lava && shade > .9) {
    // The surface mirrors the sky, more so from low down, and its ripples
    // break a low sun into squares of light.
    vec3 look = normalize(way);
    vec2 slope = vec2(sin(pixel.x*5.+t*1.3+sin(pixel.y*3.1)),sin(pixel.y*6.+t*1.1+sin(pixel.x*2.7)))*.055*exp(-depth*.02);
    vec3 r = reflect(look,normalize(vec3(slope.x,1.,slope.y)));
    float mirror = .10+.72*pow(1.-abs(look.y),3.);
    c = mix(c, mix(mist(r),haze*vec3(.46,.58,.98),smoothstep(.05,.8,r.y)), mirror);
    c += gold()*1.1*smoothstep(.975,.999,dot(r,sun));
    clear += .24*mirror;
    // The bed of a sea isn't there to see from far away.
    if (kind < 1.) clear = mix(clear,1.,smoothstep(10.,45.,depth));
    // Foam where water meets land, and a churning patch below a fall.
    vec2 at = fract(pixel)+.03125;
    float near = 1.;
    if ((shore&1)!=0) near = min(near,at.y > .5 ? 1.-at.y : 1.);
    if ((shore&2)!=0) near = min(near,at.y);
    if ((shore&4)!=0) near = min(near,at.x > .5 ? 1.-at.x : 1.);
    if ((shore&8)!=0) near = min(near,at.x);
    float lap = .10+.07*sin(t*1.1+pixel.x*2.3+pixel.y*1.9);
    if ((shore&16)!=0 && fract(sin(dot(pixel+floor(t*5.)*.37,vec2(12.99,78.23)))*43758.5)>.45) near = 0.;
#ifdef SOFT
    // The land's own line, not the edges of blocks.
    near = (shore&16)!=0 && grain(pixel*7.+t*1.7)>.52 ? 0. : (.5-dry)*1.1+.10*(grain(pixel*3.+t*.3)-.5);
#endif
    if (near<lap && !lit) { c = mix(c,vec3(.86,.95,1.)*tint+ember*.25,.62); clear = .84; }
    c = mix(c,vec3(.80,.93,1.)*tint,clamp(swell*1.5,0.,.55));
  } else if (!lava && wave > .9) c = mix(c,vec3(.86,.95,1.)*tint,.4);
  if (!lava) c *= buried(way.y+eye.y);
  if (!lava) c += vec3(.55,.62,.60)*warmth(way,vec3(0.,1.,0.));
  if (lit) {
    // Slow bands of teal and violet, bright enough to see from the hills.
    float band = .5+.5*sin(pixel.x*.7 + pixel.y*.5 + time*.7 + wave*.4);
    vec3 lamp = mix(vec3(.10,.95,.80), vec3(.60,.38,1.), band)*(.82+.09*wave);
    c = mix(c, lamp, glow);
  }
  if (rain) {
    // Standing rain is thin: the ground shows through it, and its edge fades.
    float edge = deep;
#ifdef SOFT
    edge += .09*(grain(pixel*2.3)-.5);
#endif
    clear = kind < 1.5 ? .45*smoothstep(-.1,.1,edge) : (.30+clear*.45)*smoothstep(.02,.13,edge);
    if (clear < .01) discard;
  }
  color = vec4(air(c*(lava ? mix(shade,1.,shine) : shade),way,way.y+eye.y), lava ? 1.-.5*gleam*shine : lit ? mix(.68,.86,glow) : clear);
}
#endif`

// The first four bits of `shore` follow this order: +Z, -Z, +X, -X.
const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]]
// The top of the sea in a column, as x, y, z, size and shore. Whole squares
// of open water go in one piece, larger where they are farther off.
export function seaTop (c, kindAt, far) {
  const list = [], bits = c.still, open = new Uint8Array(256)
  for (let y=floorY;y<ceiling;y++) {
    // A layer's blocks share one bit, in words that follow each other.
    const row = index(0,y,0), at = word(row), here = bit(row)
    const over = y+1<ceiling ? index(0,y+1,0) : -1, up = over<0 ? 0 : word(over), next = over<0 ? 0 : bit(over)
    let any = 0
    for (let i=0;i<256;i++) {
      if (!(bits[at+i]&here) || bits[up+i]&next && !c.kinds[over+i] || c.kinds[row+i]) continue
      const x = c.x*16+(i&15), z = c.z*16+(i>>4)
      let shore = 0
      for (let k=0;k<4;k++) if (kindAt(x+sides[k][0],y,z+sides[k][1])>=0) shore |= 1<<k
      open[i] = 1+shore
      any++
    }
    // Every square found is taken again below, which leaves `open` clear.
    for (const size of any ? any===256 && far ? [16,4,1] : [4,1] : []) for (let z=0;z<16;z+=size) for (let x=0;x<16;x+=size) {
      const first = open[x+z*16]
      if (!first) continue
      let whole = size===1 || first===1
      for (let i=0;whole && i<size*size;i++) whole = open[x+i%size+(z+Math.floor(i/size))*16]===first
      if (!whole) continue
      for (let i=0;i<size*size;i++) open[x+i%size+(z+Math.floor(i/size))*16] = 0
      list.push(c.x*16+x,y,c.z*16+z,size,first-1)
    }
  }
  return list
}

export function makeLiquidView (gl, game, world) {
  const { program, attributes, uniforms } = createProgram(gl, styled(vertex), styled(fragment))
  const batch = instances(gl,attributes,[['cell',4],['shape',3],['rim',4]],liquidLimit*6+mostSpray+20000)
  const { data } = batch
  // What the rain leaves standing, apart from the real water. See puddles.js.
  const rainy = instances(gl,attributes,[['cell',4],['shape',3],['rim',4]],mostPuddles)
  let rained = -1, rainFloats = 0
  const flow = game.liquids
  let version = -1, waterVersion = -1, shown = 0, molten = false, due = 0, building, spent = 0
  const origin = [0, 0, 0], built = [0, 0]
  const height = flow.height
  const falling = cell => cell?.type==='water' && (cell.flow===4 || cell.spring)
  // A pond's slots never change, so find the ones with no water above once.
  const surfaces = new WeakMap()
  function surface (pond) {
    if (!surfaces.has(pond)) {
      const slots = new Set(pond)
      surfaces.set(pond,pond.filter(slot => !slots.has(above(slot))))
    }
    return surfaces.get(pond)
  }
  const sheets = new WeakMap()
  function sheet (c, far) {
    let list = sheets.get(c.occupancy)
    if (list?.far!==far) sheets.set(c.occupancy,list = Object.assign(seaTop(c,world.kindAt,far),{ far }))
    return list
  }
  // For each corner of a surface, how many of the four columns there are land.
  function land (x,y,z) {
    if (!soft) return 0
    let solid = 0, bits = 0
    for (let i=0;i<9;i++) if (i!==4 && world.solid(x-1+i%3,y,z-1+Math.floor(i/3))) solid |= 1<<i
    if (solid) for (let i=0;i<4;i++) {
      const at = (i&1)+(i>>1)*3
      bits |= ((solid>>at&1)+(solid>>at+1&1)+(solid>>at+3&1)+(solid>>at+4&1))<<5+3*i
    }
    return bits
  }
  // Work it out a few milliseconds at a time. The old surface is drawn until
  // the new one is whole.
  function* rebuild (eye) {
    let n = 0, spray = 0, lava = false, seen = 0
    const from = [flow.version,world.waterVersion]
    built[0] = eye[0]
    built[1] = eye[2]
    // Everything is placed from here, so it moves only when it must.
    if (Math.max(Math.abs(eye[0]-origin[0]),Math.abs(eye[2]-origin[2]))>64) {
      origin[0] = Math.floor(eye[0])
      origin[2] = Math.floor(eye[2])
    }
    // Looking a cell up is what costs, so each cell's height and neighbors are
    // found once. Neighbors run -X-Z, -Z, +X-Z, -X and on, with the cell itself
    // at 4.
    const tops = new Map(), around = []
    let falls = false
    for (const cell of flow.cells.values()) {
      if (++seen%256===0) yield
      tops.set(cell,height(cell))
      falls ||= falling(cell)
    }
    // The average over the water that meets at a corner, or all the way up
    // where some of it goes on above.
    function corner (cell, dx, dz) {
      let sum = 0, count = 0
      for (let i=0;i<4;i++) {
        const n = around[4+(i&1 ? dx : 0)+(i&2 ? dz*3 : 0)]
        if (n?.type !== cell.type || (n.rain && !cell.rain)) continue
        const h = tops.get(n) ?? height(n)
        if (h >= 1) return 1
        sum += h
        count++
      }
      return count ? sum/count : .9
    }
    const rim = [.9,.9,.9,.9]
    function quad (cell, face, bottom, top, shore = 0) {
      data[n++] = cell.x - origin[0]
      data[n++] = cell.y
      data[n++] = cell.z - origin[2]
      data[n++] = face+shore*8
      data[n++] = bottom
      data[n++] = top
      data[n++] = (cell.type === 'water' ? 1 : -1) * (cell.flow>=0 && cell.flow<4 ? 4+cell.flow : cell.type==='lava' ? 1+(cell.heat ?? 2)*.125 : cell.type==='water' && game.dream?.glows(cell.x,cell.z) ? 3 : cell.still ? .9 : 1)
      for (const h of rim) data[n++] = h
    }
    // Water that came or went meanwhile waits for the next time.
    for (const [cell,top] of tops) {
      if (++seen%128===0) yield
      if (cell.type!=='water') lava = true
      const { x, y, z } = cell
      if (!game.loaded(x, z)) continue
      for (let i=0;i<9;i++) if (i&1 || top<1) around[i] = i===4 ? cell : flow.get(x-1+i%3,y,z-1+Math.floor(i/3))
      if (top >= 1) rim.fill(1)
      else for (let i=0; i<4; i++) rim[i] = corner(cell, i&1 ? 1 : -1, i&2 ? 1 : -1)
      let shore = 0
      if (cell.type==='water') {
        for (let i=0;i<4;i++) if (world.solid(x+sides[i][0],y,z+sides[i][1])) shore |= 1<<i
        // Falling water lands here, on the ground or on a pool.
        if (falls && !cell.rain) for (const [dx,dz] of sides) {
          if (falling(flow.get(x+dx,y+1,z+dz)) && !world.solid(x+dx,y,z+dz)) shore |= 16
        }
        if (falls && !falling(cell) && falling(flow.get(x,y+1,z))) {
          for (let i=0;i<5 && spray<mostSpray;i++,spray++) quad(cell,6,i,0)
        }
      }
      if (top < 1) quad(cell, 4, 0, top, shore+land(x,y,z))
      if (!flow.get(x, y - 1, z)) quad(cell, 5, 0, top)
      for (let i = 0; i < sides.length; i++) {
        const [dx, dz] = sides[i]
        const next = around[4+dx+3*dz]
        // Only the edge shows, or the part of a fall above the next surface.
        if (next?.type === cell.type && (top < 1 || !(tops.get(next) < 1))) continue
        const bottom = next ? tops.get(next) ?? height(next) : 0
        if (bottom < top) quad(cell, i, bottom, top)
      }
    }
    rim.fill(.9)
    for (const c of world.columns.values()) {
      if (!c.still) continue
      yield
      const list = sheet(c,Math.hypot(c.x*16+8-eye[0],c.z*16+8-eye[2])>56)
      for (let i=0;i<list.length && n+11<=data.length;i+=5) quad({x:list[i],y:list[i+1],z:list[i+2],type:'water',still:true},4,list[i+3],.9,list[i+4])
    }
    // Beyond the active area only the top of each pond is visible.
    for (const c of world.columns.values()) {
      if (c.active || !c.pond?.length) continue
      yield
      for (const slot of surface(c.pond)) {
        if (n+11>data.length) break
        const x=c.x*16+(slot&15), y=slotY(slot), z=c.z*16+((slot>>4)&15)
        if (c.kinds[slot] || flow.missing(x,y,z)) continue
        let shore = 0
        for (let i=0;i<4;i++) if (world.solid(x+sides[i][0],y,z+sides[i][1])) shore |= 1<<i
        quad({x,y,z,type:'water'},4,0,.9,shore+land(x,y,z))
      }
    }
    batch.upload(n)
    shown = n
    molten = lava
    ;[version,waterVersion] = from
  }
  // Puddles are placed a few hundred each frame, and shown once all are ready.
  let placing, placed = 0
  function puddles () {
    if (!placing) {
      if (rained===game.puddles.version) return
      placed = 0
      placing = game.puddles.walk(place)
      if (rained<0) for (const _ of placing);
      rained = game.puddles.version
    }
    if (!placing.next().done) return
    placing = null
    rainFloats = placed
    rainy.upload(rainFloats)
  }
  function place ({x,y,z,pond},rim) {
    if (!game.loaded(x,z)) return
    let shore = 0
    for (let i=0;i<4;i++) if (world.solid(x+sides[i][0],y,z+sides[i][1])) shore |= 1<<i
    rainy.data.set([x-origin[0],y,z-origin[2],4+(shore+land(x,y,z))*8,0,1,pond ? game.dream?.glows(x,z) ? 3 : 1.4 : 1.6,...rim],placed)
    placed += 11
  }
  function draw (vp, { eyePos }, sky) {
    const now = performance.now(), [x,,z] = origin, far = Math.hypot(eyePos[0]-built[0],eyePos[2]-built[1])>48
    // New ground brings new water many times a second in fast flight. Where a
    // rebuild is slow, a few changes share one. A jump elsewhere can't wait.
    if ((waterVersion !== world.waterVersion || version !== flow.version) &&
        (building || now>=due || far)) {
      if (!building || far) { building = rebuild(eyePos); spent = 0 }
      let done
      // Whatever is drawn from a new origin has to be new as well.
      do { done = building.next().done }
      while (!done && (far || x!==origin[0] || z!==origin[2] || performance.now()-now<3))
      spent += performance.now()-now
      if (done) {
        building = null
        due = performance.now()+Math.min(250,spent*3)
      }
      if (x!==origin[0] || z!==origin[2]) { rained = -1; placing = null }
    }
    if (game.puddles) puddles()
    if (!shown && !rainFloats) return
    gl.useProgram(program)
    gl.uniformMatrix4fv(uniforms.vp, false, vp)
    gl.uniform3f(uniforms.eye, eyePos[0]-origin[0], eyePos[1], eyePos[2]-origin[2])
    gl.uniform2f(uniforms.origin,origin[0]&1023,origin[2]&1023)
    gl.uniform3fv(uniforms.tint, sky.tint)
    setAir(gl,uniforms,sky,world.horizon)
    gl.uniform1f(uniforms.gleam,sky.gleam || 0)
    gl.uniform1f(uniforms.glow,Math.min(1,Math.max(0,(.12-sky.sun[1])*5)))
    gl.uniform1f(uniforms.time, (game.now % 60000) / 1000)
    ripple()
    // Lava is solid and marks its own glow. Water blends over that mark.
    if (molten) {
      gl.uniform1i(uniforms.molten,1)
      batch.draw(shown, 6)
    }
    gl.uniform1i(uniforms.molten,0)
    gl.enable(gl.BLEND)
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
    if (shown) batch.draw(shown, 6)
    if (rainFloats) rainy.draw(rainFloats,6)
    gl.disable(gl.BLEND)
  }
  const crests = new Float32Array(mostRings*4), levels = new Float32Array(mostRings)
  function ripple () {
    const { rings, shape } = game.splash
    rings.forEach((r,i) => {
      const { front, height } = shape(r,game.now)
      crests.set([r.x-origin[0],r.z-origin[2],front,height],i*4)
      levels[i] = r.y
    })
    gl.uniform1i(uniforms.ripples,rings.length)
    if (!rings.length) return
    gl.uniform4fv(uniforms['rings[0]'],crests)
    gl.uniform1fv(uniforms['levels[0]'],levels)
  }
  function dispose () {
    batch.dispose()
    rainy.dispose()
    gl.deleteProgram(program)
  }
  return { draw, dispose }
}
