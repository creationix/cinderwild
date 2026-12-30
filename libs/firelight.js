import { inRealm } from './realm-place.js'
import { blocks } from './blocks.js'
import { above, layers, slotY } from './height.js'

// What burns or glows lights what is near it. Only the closest few count, so
// no surface ever adds up more than `most` lights however much is burning.
// The first `most` of `fires` are places and how far each reaches, and the
// rest are their colors.
export const most = 8, fireFloats = most*8

// The lamplight around the eye: how many cells across, up and deep, and how
// many blocks wide each is. See makeLampField.
const field = [64,40,64], step = 2, lampUnit = 6, mostLamps = 500, fewLamps = 90

export const firelight = `
// Lamps stand still, so what they do to each place is worked out ahead. A
// surface looks a little way in front of itself, where a lamp it faces is nearer.
uniform highp sampler3D lampField;
uniform highp vec3 lampAt;
uniform bool lampOn;
vec3 lamplight (highp vec3 at, vec3 normal) {
  if (!lampOn) return vec3(0.);
  // It fades before the field ends.
  float ends = (1.-smoothstep(46.,59.,length(at.xz)))*(1.-smoothstep(28.,36.,abs(at.y)));
  return textureLod(lampField,(at+normal*1.2+lampAt)/vec3(${field.map(n => (n*step).toFixed(1))}),0.).rgb*2.*ends;
}
#ifdef LEAN
// A television has no time to warm each pixel by its nearest fires, so those
// are in the field too.
vec3 warmth (highp vec3 at, vec3 normal) { return lamplight(at,normal); }
#else
uniform highp vec4 fires[${most*2}];
vec3 warmth (highp vec3 at, vec3 normal) {
  vec3 sum = vec3(0.);
  for (int i=0;i<${most};i++) {
    if (fires[i].w <= 0.) break;
    highp vec3 way = fires[i].xyz-at;
    highp float far = dot(way,way);
    // Most of the ground is out of reach.
    if (far >= fires[i].w*fires[i].w) continue;
    far = sqrt(far);
    float near = 1.-far/fires[i].w;
    near *= near*(.35+.65*max(0.,dot(normal,way)/(far+.001)));
    // Close in, the light is hotter than its color.
    sum += near*(fires[${most}+i].rgb+near*fires[${most}+i].r*vec3(0.,.22,.10));
  }
  sum *= 1.9;
  return lamplight(at,normal)+sum/(1.+.32*max(sum.r,max(sum.g,sum.b)));
}
#endif`

const starlit = [.62,.78,1], flame = [1,.56,.22], molten = [1,.38,.12]
// Blocks that glow: their color and how far one alone reaches.
const lamps = []
for (const [name,hue,reach] of [['lantern',[1,.70,.34],12],['aquaLamp',[.30,.86,.95],12],['furnaceOn',[1,.52,.20],8],['magma',molten,6]]) {
  lamps[blocks[name].index+1] = { hue,reach }
}
// One light stands for whatever glows within a few blocks. `n` of them reach
// further than one, so a burning house lights the street.
export function cluster () {
  const cells = new Map()
  return {
    add (x,y,z,n,kind) {
      const id = (x>>2)+','+(y>>2)+','+(z>>2)+','+kind
      let sum = cells.get(id)
      if (!sum) cells.set(id,sum = { id,x:0,y:0,z:0,n:0,kind })
      sum.x += x*n; sum.y += y*n; sum.z += z*n; sum.n += n
    },
    list:() => [...cells.values()].map(({ id,x,y,z,n,kind }) => ({ id,x:x/n+.5,y:y/n+.6,z:z/n+.5,n,kind }))
  }
}

// Lava is only counted again now and then.
let counted, version, due = 0, pools = []
function glowing (liquids,now) {
  if (!liquids || counted===liquids && (version===liquids.version || now<due && now>due-900)) return pools
  counted = liquids
  version = liquids.version
  due = now+400
  const near = cluster()
  for (const { x,y,z,type,level } of liquids.cells.values()) {
    if (type==='lava' && liquids.get(x,y+1,z)?.type!=='lava') near.add(x,y,z,level)
  }
  return pools = near.list()
}

// Each column keeps a list of the lamps in it, until something in it changes
// (`relight`, set in chunk.js). A few without one are read each frame, nearest first.
const around = Array.from({ length:81 },(_,k) => [k%9-4,Math.floor(k/9)-4]).sort((a,b) => Math.hypot(...a)-Math.hypot(...b))
function findLamps (columns,eye) {
  let left = 3
  for (const [i,k] of around) {
    const x = Math.floor(eye[0]/16)+i, z = Math.floor(eye[2]/16)+k, column = columns.get(x+','+z)
    if (!column?.kinds || column.lamps && !column.relight) continue
    const near = cluster(), { kinds } = column
    for (let i=0;i<layers*256;i++) {
      const kind = kinds[i]
      // Something buried lights nothing.
      if (lamps[kind] && !(kinds[above(i)] && kinds[i+1] && kinds[i-1] && kinds[i+16] && kinds[i-16])) near.add(x*16+(i&15),slotY(i),z*16+(i>>4&15),1,kind)
    }
    column.lamps = near.list()
    column.relight = false
    if (!--left) return
  }
}

// Fills `list` with the lights nearest the eye, at most `count` of them.
// `dark` is 0 in full daylight and 1 at night or underground. Lamps are not
// among them: they have the field below.
export function gatherFires (game,avatar,eye,now,list,{ dark = 1,count = most } = {}) {
  const near = nearest(game,avatar,eye,now,dark)
  list.fill(0)
  // The last few fade as another gets close to taking their place.
  const next = near[count]?.[0] ?? Infinity
  near.slice(0,count).forEach(([score,x,y,z,reach,hue,power],i) => {
    list.set([x,y,z,reach],i*4)
    const k = power*Math.min(1,(next-score)/5)
    list.set(hue.map(c => c*k),(most+i)*4)
  })
  return list
}

// How brightly the gathered lights fall on the eye itself. 1 is plenty.
export function lampAtEye (list) {
  let sum = 0
  for (let i=0;i<most*4 && list[i+3];i+=4) sum += list[i+most*4]*Math.max(0,1-Math.hypot(list[i],list[i+1],list[i+2])/list[i+3])**2
  return sum*1.5
}

// Everything that burns near the eye, nearest first, measured from the eye.
function nearest (game,avatar,eye,now,dark) {
  const near = []
  function add (x,y,z,reach,hue = flame,power = 1) {
    const far = Math.hypot(x-eye[0],y-eye[1],z-eye[2])
    if (far>=reach+60) return
    const phase = x+z*3, flicker = hue===flame ? .94+.05*Math.sin(now*.013+phase)+.03*Math.sin(now*.031+phase*2) : .98+.02*Math.sin(now*.002+phase)
    near.push([far-reach,x-eye[0],y-eye[1],z-eye[2],reach*flicker,hue,power*flicker])
  }
  function person (p,heat,torch) {
    if (!p) return
    const [x,y,z] = p.feet
    if (heat) add(x,y+1,z,9+9*heat,inRealm(x) ? starlit : flame)
    if (torch) add(x+Math.sin(p.yaw)*.45-Math.cos(p.yaw)*.5,y+2.1,z+Math.cos(p.yaw)*.45+Math.sin(p.yaw)*.5,11)
  }
  person(avatar,game.heat,game.gear?.torch)
  if (game.coop) for (const p of game.coop.players.values()) person(p,p.comet,p.torch)
  // An explosion lights up everything around it for a second.
  for (const b of game.booms?.list ?? []) {
    const glow = game.booms.light(b,now)
    if (glow>.02) add(b.p[0],b.p[1]+1.5,b.p[2],(10+Math.min(12,b.r)*5)*glow)
  }
  const burning = cluster()
  for (const { p } of game.flames.values()) burning.add(...p,1)
  // A fire shows less by day.
  const day = .55+.45*dark
  for (const { x,y,z,n } of burning.list()) add(x,y,z,7+Math.min(9,2*Math.sqrt(n)),flame,day*(1+Math.min(.6,n*.05)))
  for (const { p,due } of game.charges) if (due!==Infinity) add(p[0]+.5,p[1]+1.1,p[2]+.5,5)
  for (const { x,y,z,n } of glowing(game.liquids,now)) add(x,y+.5,z,7+Math.min(9,.9*Math.sqrt(n)),molten,1.25*day)
  return near.sort((a,b) => a[0]-b[0])
}

// Adds up lights, given as [x,y,z,reach,hue,power] with places measured from the
// corner of the field, and writes how bright each cell is as RGBA bytes.
const [wide,tall,deep] = field, sums = new Float32Array(wide*tall*deep*3)
export function fillField (lights,bytes) {
  sums.fill(0)
  for (const [x,y,z,reach,hue,power] of lights) {
    // The outermost cells stay dark, so nothing is lit beyond them.
    const span = (at,n) => [Math.max(1,Math.ceil((at-reach)/step-.5)),Math.min(n-2,Math.floor((at+reach)/step-.5))]
    const [x0,x1] = span(x,wide), [y0,y1] = span(y,tall), [z0,z1] = span(z,deep)
    const [r,g,b] = hue, most = reach*reach, share = .75*1.9*power
    for (let k=z0;k<=z1;k++) for (let j=y0;j<=y1;j++) {
      const side = ((j+.5)*step-y)**2+((k+.5)*step-z)**2
      if (side>=most) continue
      for (let i=x0,at=(x0+wide*(j+tall*k))*3;i<=x1;i++,at+=3) {
        const across = (i+.5)*step-x, far = side+across*across
        if (far>=most) continue
        // As in the shader above, for a surface half turned to the light.
        const near = 1-Math.sqrt(far)/reach, n = near*near*share
        sums[at] += n*r
        sums[at+1] += n*(g+near*r*.22)
        sums[at+2] += n*(b+near*r*.10)
      }
    }
  }
  bytes.fill(0)
  for (let i=0,j=0;i<sums.length;i+=3,j+=4) {
    const r = sums[i], g = sums[i+1], b = sums[i+2]
    if (!r && !b) continue
    const k = 127.5/(1+.32*Math.max(r,g,b))
    bytes[j] = Math.min(255,r*k)
    bytes[j+1] = Math.min(255,g*k)
    bytes[j+2] = Math.min(255,b*k)
  }
  return bytes
}

// Lamplight kept in a small block of cells around the eye. It is worked out
// again only when a light has changed or the eye has gone some way, a few times
// a second at most. A television keeps its fires here too (`burning`).
export function makeLampField (gl) {
  const bytes = new Uint8Array(wide*tall*deep*4), texture = gl.createTexture()
  gl.activeTexture(gl.TEXTURE0+lampUnit)
  gl.bindTexture(gl.TEXTURE_3D,texture)
  gl.texStorage3D(gl.TEXTURE_3D,1,gl.RGBA8,wide,tall,deep)
  for (const name of ['TEXTURE_MIN_FILTER','TEXTURE_MAG_FILTER']) gl.texParameteri(gl.TEXTURE_3D,gl[name],gl.LINEAR)
  for (const name of ['TEXTURE_WRAP_S','TEXTURE_WRAP_T','TEXTURE_WRAP_R']) gl.texParameteri(gl.TEXTURE_3D,gl[name],gl.CLAMP_TO_EDGE)
  gl.activeTexture(gl.TEXTURE0)
  const base = [0,0,0]
  let due = 0, was = '', lights = []
  // Places are measured from the corner of the field.
  function gather (game,avatar,{ columns,dark,burning }) {
    const middle = base.map((n,i) => n+field[i]*step/2), list = []
    if (burning) for (const [,x,y,z,...rest] of nearest(game,avatar,middle,0,dark)) list.push([x+middle[0]-base[0],y+middle[1]-base[1],z+middle[2]-base[2],...rest])
    // By day a lamp hardly shows.
    if (dark>.2) for (const [i,k] of around) {
      const column = columns.get(Math.floor(middle[0]/16)+i+','+(Math.floor(middle[2]/16)+k))
      for (const { x,y,z,n,kind } of column?.lamps ?? []) {
        const { reach,hue } = lamps[kind], at = [x-base[0],y-base[1],z-base[2]]
        if (at.every((v,i) => v>-reach && v<field[i]*step+reach)) list.push([...at,reach+Math.min(5,Math.sqrt(n-1)),hue,dark])
      }
    }
    // A street lamp counts before the many small lights on a cavern's roof.
    const rank = ([x,y,z,reach]) => Math.hypot(x-field[0]*step/2,y-field[1]*step/2,z-field[2]*step/2)-5*reach
    return list.map(l => [rank(l),l]).sort((a,b) => a[0]-b[0]).slice(0,burning ? fewLamps : mostLamps).map(([,l]) => l)
  }
  return {
    // What setAir needs: where the eye is in the field, or null if nothing is lit.
    update (game,avatar,eye,now,view) {
      if (view.dark>.2) findLamps(view.columns,eye)
      if (now>=due || now<due-1000) {
        due = now+200
        field.forEach((n,i) => { base[i] = Math.round(eye[i]/8)*8-n*step/2 })
        lights = gather(game,avatar,view)
        // Half a block or a tenth of the light is too little to notice.
        const id = base+';'+lights.map(([x,y,z,reach,hue,power]) => [x,y,z,reach,hue[2]*8].map(n => Math.round(n*2))+','+Math.round(power*10)).sort().join(';')
        if (id!==was) {
          was = id
          if (lights.length) {
            fillField(lights,bytes)
            gl.activeTexture(gl.TEXTURE0+lampUnit)
            gl.bindTexture(gl.TEXTURE_3D,texture)
            gl.texSubImage3D(gl.TEXTURE_3D,0,0,0,0,wide,tall,deep,gl.RGBA,gl.UNSIGNED_BYTE,bytes)
            gl.activeTexture(gl.TEXTURE0)
          }
        }
      }
      return lights.length ? eye.map((n,i) => n-base[i]) : null
    },
    // How brightly the field's lights fall on a place in it, as in lampAtEye.
    at:place => place ? lights.reduce((sum,[x,y,z,reach,hue,power]) => sum+hue[0]*power*Math.max(0,1-Math.hypot(x-place[0],y-place[1],z-place[2])/reach)**2,0)*1.5 : 0,
    dispose () { gl.deleteTexture(texture) }
  }
}
export function setLamps (gl,uniforms,lamps) {
  if (!uniforms.lampField) return
  // Always a unit of its own: two kinds of texture can't share one.
  gl.uniform1i(uniforms.lampField,lampUnit)
  gl.uniform1i(uniforms.lampOn,lamps ? 1 : 0)
  if (lamps) gl.uniform3fv(uniforms.lampAt,lamps)
}
