import { simplex2, smooth, remembered } from './noise.js'

// Water: rivers that widen into lakes with bays and
// islands, brooks that rise in the hills and wind down to them, and marshes.
// All of it takes its level from one slow field, so wherever two waters meet
// they already agree. Each place says how far the shore is (`s`, negative in
// the water), how deep it is, its level, the level of its bank and how much
// the land around gives way to it.
const steps = [6,9,12]
const level = t => steps[t>.3 ? 2 : t>-.3 ? 1 : 0]
// The start and the three landmarks that always stand in the same place.
const dryland = [[12,15,46],[-376,8,60],[392,8,60],[8,392,60]]

// Rivers follow the zero line of a slow, bent field.
const river = (x,z) => simplex2(x/430+31,z/430)+.10*simplex2(x/74,z/74+53)
// How near a place is to what must stay dry, from 0 to 1 over `soft` blocks.
const dry = (land,x,z,soft) => land.reduce((reach,[a,b,r]) => Math.min(reach,smooth((Math.hypot(x-a,z-b)-r)/soft)),1)

export function waters (dx,dz,landmarks,lands,relief) {
  const brook = (x,z) => simplex2(x/210+5,z/210+71)+.17*simplex2(x/46+11,z/46)+.035*simplex2(x/15,z/15+3)
  // Roughly how many blocks away a field's zero line is.
  function line (field,X,Z,most) {
    const c = field(X,Z)
    if (Math.abs(c)>most) return Infinity
    return Math.abs(c)/Math.max(Math.hypot(field(X+2,Z)-c,field(X,Z+2)-c)/2,.001)
  }
  function find (x,z) {
    let reach = dry(dryland,x,z,34)
    if (!reach) return
    reach *= smooth((lands.volcano(x,z)-120)/50)
    if (!reach || relief.at(x,z).shore<0) return
    const { wet,bog:boggy,bank:wide } = lands.land(x,z)
    const X = x+dx, Z = z+dz, fall = simplex2(X/230+7,Z/230+91)
    const stand = relief.water(x,z,fall)
    // Lakes and marshes keep clear of the falls between levels, and of castles.
    let clear = reach
    for (const [a,b] of landmarks(x,z)) clear = Math.min(clear,smooth((Math.hypot(x-a,z-b)-34)/20))
    const calm = clear*(stand ? smooth((stand.room-.4)/.35) : smooth((Math.min(Math.abs(fall-.3),Math.abs(fall+.3))-.1)/.08))
    let s = Infinity, pull = 0, deep = 3, soft = false, isle = 0
    const main = line(river,X,Z,.42)
    if (main<62) {
      const lake = calm*smooth((simplex2(X/88,Z/88+17)-.2)/.45)
      const w = 2.4*reach+lake*(10+3*simplex2(X/19,Z/19+9))
      s = main-w
      pull = reach*(1-smooth((s-wide*.8)/8))
      // Islands stand where a lake is wide.
      const rise = (simplex2(X/14+61,Z/14)-.5)*14-20*(1-smooth((lake-.3)/.3))
      if (rise>s) { s = rise; isle = rise }
    }
    // Brooks keep to the lands that suit them, and begin and end in a trickle.
    const low = wet
    if (low) {
      const course = Math.min(low,clear,smooth((simplex2(X/190+3,Z/190+29)+.35)/.35))
      const d = course>0 ? line(brook,X,Z,.3) : Infinity
      if (d<16) {
        const b = d-1.6*smooth((course-.25)/.4)
        if (b<s) { s = b; deep = 1; soft = true; isle = 0 }
        pull = Math.max(pull,smooth(course/.25)*(1-smooth((b-3)/9)))
      }
      const bog = Math.min(low,calm)*boggy*smooth((simplex2(X/90+40,Z/90)-.72+.5*boggy)/.14)
      if (bog>0) {
        const m = (.12-simplex2(X/8,Z/8+33)-.35*simplex2(X/3.7+2,Z/3.7))*4+7*(1-bog)
        if (m<s) { s = m; deep = 1; soft = true; isle = 0 }
        pull = Math.max(pull,smooth(bog*2))
      }
    }
    if (!pull || s>40) return
    return { s, pull, level:stand ? stand.level : level(fall), bank:stand ? stand.bank : level(fall+.075), isle, soft, wide:soft ? Math.min(14,wide) : wide,
      depth:s>=0 ? 0 : Math.min(deep,s<-7 ? 3 : s<-1.6 ? 2 : 1) }
  }
  // Heights, trees, houses and caves all ask about the same places.
  return remembered(find)
}

// How ponds shape the ground around them: its height, and how deep the water
// stands on it. `pond` is the one whose water or beach this is.
export function dip (ponds,x,z,h) {
  let depth = 0, pond
  for (const p of ponds) {
    const distance = p.away(x,z), { size } = p
    if (distance >= size+5.7) continue
    pond = distance < size + .95 ? p : undefined
    const t = Math.max(0,(distance-size-1.2)/4.5)
    depth = Math.min(4,Math.max(0,Math.ceil(size-distance)))
    h = Math.round(p.y + (h-p.y)*t*t*(3-2*t)) - depth
  }
  return { h,depth,pond }
}

// A pond's outline: how far a point is from its middle, stretched so that
// `p.size` is the shore. Some are crescents, some have an arm or two.
export function shapePond (p,random) {
  const turn = random(p.x,p.z,87)*Math.PI, c = Math.cos(turn), n = Math.sin(turn)
  const kind = random(p.x,p.z,88), long = 1+random(p.x,p.z,89)*.7
  p.size = p.r
  p.r = p.size*1.5
  p.stretch = 1
  p.away = (x,z) => {
    const u = (x-p.x)*c+(z-p.z)*n, v = (z-p.z)*c-(x-p.x)*n
    const d = Math.hypot(u/long**.5,v*long**.5)
    const edge = d+1.5*simplex2(x/5.5+turn*9,z/5.5)*Math.min(1,d/3)
    return kind<.3 && p.size>3.4 ? Math.max(edge,p.size*1.55-Math.hypot(u,v-p.size*.62)) : edge
  }
  return p
}
