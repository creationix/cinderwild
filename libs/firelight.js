import { blocks } from './blocks.js'
import { above, layers, slotY } from './height.js'

// What burns or glows lights what is near it. Only the closest few count, so
// no surface ever adds up more than `most` lights however much is burning.
// The first `most` of `fires` are places and how far each reaches, and the
// rest are their colors.
export const most = 8, fireFloats = most*8

export const firelight = `
#ifdef LEAN
// A television has no time to warm each pixel by its nearest fires.
vec3 warmth (highp vec3 at, vec3 normal) { return vec3(0.); }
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
  return sum/(1.+.32*max(sum.r,max(sum.g,sum.b)));
}
#endif`

const flame = [1,.56,.22], molten = [1,.38,.12]
// Blocks that glow: their color and how far one alone reaches.
const lamps = []
for (const [name,hue,reach] of [['lantern',[1,.70,.34],8],['aquaLamp',[.30,.86,.95],8],['furnaceOn',[1,.52,.20],6],['magma',molten,5]]) {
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

// Lamps are found by reading one column each frame, in turn, around the eye.
const found = new Map()
let turn = 0
function lit (columns,eye) {
  const cx = Math.floor(eye[0]/16), cz = Math.floor(eye[2]/16), list = []
  turn = (turn+1)%25
  if (found.size>200) found.clear()
  for (let k=0;k<25;k++) {
    const x = cx+k%5-2, z = cz+Math.floor(k/5)-2, id = x+','+z, kinds = columns.get(id)?.kinds
    if (!kinds) { found.delete(id); continue }
    if (k===turn) {
      const near = cluster()
      for (let i=0;i<layers*256;i++) {
        const kind = kinds[i]
        // Something buried lights nothing.
        if (lamps[kind] && !(kinds[above(i)] && kinds[i+1] && kinds[i-1] && kinds[i+16] && kinds[i-16])) near.add(x*16+(i&15),slotY(i),z*16+(i>>4&15),1,kind)
      }
      found.set(id,near.list())
    }
    if (found.has(id)) list.push(...found.get(id))
  }
  return list
}

// Fills `list` with the lights nearest the eye, at most `count` of them.
// `dark` is 0 in full daylight and 1 at night or underground.
export function gatherFires (game,avatar,eye,now,list,{ columns,dark = 1,count = most } = {}) {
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
    if (heat) add(x,y+1,z,9+9*heat)
    if (torch) add(x+Math.sin(p.yaw)*.45-Math.cos(p.yaw)*.5,y+2.1,z+Math.cos(p.yaw)*.45+Math.sin(p.yaw)*.5,11)
  }
  person(avatar,game.heat,game.gear?.torch)
  if (game.coop) for (const p of game.coop.players.values()) person(p,p.comet,p.torch)
  // An explosion lights up everything around it for a second.
  for (const b of game.booms?.list ?? []) {
    const glow = game.booms.light(b,now)
    if (glow>.02) add(b.p[0],b.p[1]+1.5,b.p[2],(10+b.r*5)*glow)
  }
  const burning = cluster()
  for (const { p } of game.flames.values()) burning.add(...p,1)
  // A fire shows less by day, and a lamp hardly at all.
  const day = .55+.45*dark
  for (const { x,y,z,n } of burning.list()) add(x,y,z,7+Math.min(9,2*Math.sqrt(n)),flame,day*(1+Math.min(.6,n*.05)))
  for (const { p,due } of game.charges) if (due!==Infinity) add(p[0]+.5,p[1]+1.1,p[2]+.5,5)
  for (const { x,y,z,n } of glowing(game.liquids,now)) add(x,y+.5,z,7+Math.min(9,.9*Math.sqrt(n)),molten,1.25*day)
  if (columns && dark>.2) for (const { x,y,z,n,kind } of lit(columns,eye)) add(x,y,z,lamps[kind].reach+Math.min(5,Math.sqrt(n-1)),lamps[kind].hue,dark)
  near.sort((a,b) => a[0]-b[0])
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
