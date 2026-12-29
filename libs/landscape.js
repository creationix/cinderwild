import { simplex2 } from './noise.js'
import { waters } from './waters.js'
import { makeLands, lands as every } from './lands.js'
import { makeRelief } from './relief.js'
import { isTall } from './height.js'

const clamp = t => Math.max(0, Math.min(1,t))
const smooth = t => clamp(t)**2 * (3-2*clamp(t))

// Nothing here ever changes for a world made before rivers. The third layout
// adds them, with higher peaks. They keep away from the start, the guardians
// around it and the three landmarks that always stand in the same place.
const dryland = [[12,15,190],[-376,8,75],[392,8,75],[8,392,75]]

export function landscape (random, dx, dz, rivers, landmarks, start) {
  const lands = rivers>=4 && makeLands(random,dx,dz,hills,start), relief = isTall(rivers) && makeRelief(random,dx,dz,lands)
  const water = lands && waters(dx,dz,landmarks,lands,relief)
  // Large-scale masks are sampled in world space. Smaller noise breaks up
  // their edges without changing the forest or mountain at chunk seams.
  function hills (x,z) {
    const X = x+dx, Z = z+dz
    const rolling = 9 + 5*simplex2(X/57,Z/57) + 2*simplex2(X/21,Z/21)
    // Blend out of the original village terrain into broader regions.
    const blend = smooth((Math.hypot(x-12,z-15)-48)/72)
    const ranges = (1-blend)*simplex2(X/106+8,Z/106) + blend*simplex2(X/330+8,Z/330)
    const foothills = smooth((Math.hypot(x-12,z-15)-22)/17)
    const massif = Math.max(smooth((ranges-.12)/.52), smooth(1-Math.hypot(x+31,z+18)/24))
    const spine = 1-Math.abs(simplex2(X/32,Z/32))
    const rib = 1-Math.abs(simplex2(X/15+7,Z/15))
    const peak = 19 + 10*spine + 2*simplex2(X/12,Z/12) +
      blend*(14*spine*spine + 9*rib + 3*simplex2(X/7,Z/7))
    return Math.max(4, Math.min(rivers ? 60 : 53, rolling + (peak*(rivers ? 1.12 : 1)-rolling)*massif*foothills))
  }

  // Rivers follow the zero line of a slow, bent field. Returns how far the
  // middle is, half the width, the water's own level and the bank's.
  const course = (x,z) => simplex2(x/430+31,z/430)+.10*simplex2(x/74,z/74+53)
  const steps = [6,9,12]
  function river (x,z) {
    if (!rivers) return
    if (water) return water(x,z)
    const X = x+dx, Z = z+dz, c = course(X,Z)
    if (Math.abs(c)>.42) return
    let reach = 1
    for (const [a,b,r] of dryland) reach = Math.min(reach,smooth((Math.hypot(x-a,z-b)-r)/40))
    if (!reach) return
    const slope = Math.hypot(course(X+2,Z)-c,course(X,Z+2)-c)/2
    const d = Math.abs(c)/Math.max(slope,.001)
    if (d>34) return
    // The level drops three blocks at a time, which makes the falls. Banks
    // take the higher level a little early, so none spills over sideways.
    const fall = simplex2(X/230+7,Z/230+91)
    const level = t => steps[t>.3 ? 2 : t>-.3 ? 1 : 0]
    const w = 2.4*reach
    return { d, s:d-w, reach, depth:d<w ? d<w*.45 ? 2 : 1 : 0, level:level(fall), bank:level(fall+.075) }
  }
  const ridge = relief ? (x,z) => relief.coast(slope(relief.raise(lands.land(x,z).h,x,z),x,z),x,z) :
    (x,z) => slope(lands ? lands.land(x,z).h : hills(x,z),x,z)
  function slope (h,x,z) {
    const r = river(x,z)
    if (!r) return h
    if (water) {
      const t = smooth((r.s-1.5)/r.wide)
      return h+(Math.max(r.bank,h*t+r.bank*(1-t))-h)*r.pull+(r.isle>1.5 ? Math.min(3,(r.isle-1.5)*.7) : 0)
    }
    const t = smooth((r.s-1.5)/30)
    return h+(Math.max(r.bank,h*t+r.bank*(1-t))-h)*r.reach*(1-smooth((r.d-26)/8))
  }
  // Whether a site this wide would stand in a river or on its banks.
  function banks (x,z,r) {
    if (!rivers) return false
    if (water) {
      if (lands.volcano(x,z)<75+r || relief && relief.at(x,z).shore<14+r) return true
      // Look closely enough that no brook slips between. Castles
      // only need to look for rivers, as brooks go round them.
      const n = Math.ceil(r/(r>20 ? 8 : 3))
      for (let a=-n;a<=n;a++) for (let b=-n;b<=n;b++) if (water(x+Math.round(a*r/n),z+Math.round(b*r/n))?.s<2.5) return true
      return false
    }
    for (const a of [-r,0,r]) for (const b of [-r,0,r]) if (river(x+a,z+b)?.d<14) return true
    return false
  }

  function woodland (x,z) {
    const blend = smooth((Math.hypot(x-12,z-15)-48)/72)
    const moisture = (1-blend)*simplex2((x+dx)/72,(z+dz)/72+27) +
      blend*simplex2((x+dx)/240,(z+dz)/240+27)
    if (lands) {
      const [least,share] = every[lands.land(x,z).n].woods
      if (least || share<1) return Math.min(.9,least+share*moisture)
    }
    const grove = 1-Math.hypot(x+24,z-22)/16
    const meadow = 1-Math.hypot(x-9,z-48)/19
    return Math.min(Math.max(moisture,grove),.8-meadow*1.55)
  }

  function flower (x,z) {
    const garden = Math.hypot(x-4,z-19) < 4.6 || Math.hypot(x-21,z-10) < 4.5
    const patch = simplex2((x+dx)/12,(z+dz)/12)
    const density = garden ? .49 : woodland(x,z) < -.19 ? .36 + .28*patch : .015
    const more = lands ? every[lands.land(x,z).n].bloom : 0
    if (random(x,z,201) >= (more ? more*(.7+.6*patch) : density)) return -1
    return Math.floor(random(x,z,202)*4 + patch*2 + 4) % 5
  }

  function bank (h,x,z,cave) {
    if (!cave) return h
    const d = entranceDistance(cave,x,z)
    return d<9 ? Math.round(8+(h-8)*smooth((d-4)/5)) : h
  }
  return { lands, relief, ridge, river, banks, woodland, flower, bank }
}

export function entranceDistance (cave,x,z) {
  const d = Math.hypot(x-cave.x,z-cave.z)
  return cave.exit ? Math.min(d,Math.hypot(x-cave.exit.x,z-cave.exit.z)) : d
}
