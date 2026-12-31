import { simplex2, smooth, grid, compass } from './noise.js'
import { waters } from './waters.js'
import { makeLands, lands as every } from './lands.js'
import { makeRelief, seaLevel } from './relief.js'

// The lie of the land that rivers, lakes and the sea are cut into, whatever
// `lands` stand on it. The spirit world has its own lands on the same country.
export function country (random,dx,dz,landmarks,lands) {
  const relief = makeRelief(random,dx,dz,lands), river = waters(dx,dz,landmarks,lands,relief)
  const ridge = (x,z) => relief.coast(slope(relief.raise(lands.land(x,z).h,x,z),x,z),x,z)
  function slope (h,x,z) {
    const r = river(x,z)
    if (!r) return h
    const t = smooth((r.s-1.5)/r.wide)
    return h+(Math.max(r.bank,h*t+r.bank*(1-t))-h)*r.pull+(r.isle>1.5 ? Math.min(3,(r.isle-1.5)*.7) : 0)
  }
  // Whether a site this wide would stand in a river or on its banks.
  function banks (x,z,r) {
    if (lands.volcano(x,z)<75+r || relief.at(x,z).shore<14+r) return true
    // Look closely enough that no brook slips between. Castles
    // only need to look for rivers, as brooks go round them.
    const n = Math.ceil(r/(r>20 ? 8 : 3))
    for (const [a,b] of grid(n)) if (river(x+Math.round(a*r/n),z+Math.round(b*r/n))?.s<2.5) return true
    return false
  }
  // How far below the sea ground this high lies here, or 0 on land.
  const sunk = (h,x,z) => h<seaLevel && relief.at(x,z).shore<12 ? seaLevel-h : 0
  // Whatever stands right beside water holds it in, on the tightest bends too.
  function hold (h,x,z,ponds) {
    for (const [p,q] of compass) {
      const next = river(x+p,z+q)
      if (next?.s<0) h = Math.max(h,next.bank)
      for (const pond of ponds) if (pond.away(x+p,z+q)<pond.size) h = Math.max(h,pond.y)
    }
    return h
  }
  return { relief,river,ridge,banks,sunk,hold }
}

export function landscape (random, dx, dz, landmarks, start) {
  const lands = makeLands(random,dx,dz,hills,start), ground = country(random,dx,dz,landmarks,lands)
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
    return Math.max(4, Math.min(60, rolling + (peak*1.12-rolling)*massif*foothills))
  }

  function woodland (x,z) {
    const blend = smooth((Math.hypot(x-12,z-15)-48)/72)
    const moisture = (1-blend)*simplex2((x+dx)/72,(z+dz)/72+27) +
      blend*simplex2((x+dx)/240,(z+dz)/240+27)
    const [least,share] = every[lands.land(x,z).n].woods
    if (least || share<1) return Math.min(.9,least+share*moisture)
    const grove = 1-Math.hypot(x+24,z-22)/16
    const meadow = 1-Math.hypot(x-9,z-48)/19
    return Math.min(Math.max(moisture,grove),.8-meadow*1.55)
  }

  function flower (x,z) {
    const garden = Math.hypot(x-4,z-19) < 4.6 || Math.hypot(x-21,z-10) < 4.5
    const patch = simplex2((x+dx)/12,(z+dz)/12)
    const density = garden ? .49 : woodland(x,z) < -.19 ? .36 + .28*patch : .015
    const more = every[lands.land(x,z).n].bloom
    if (random(x,z,201) >= (more ? more*(.7+.6*patch) : density)) return -1
    return Math.floor(random(x,z,202)*4 + patch*2 + 4) % 5
  }

  function bank (h,x,z,cave) {
    if (!cave) return h
    const d = entranceDistance(cave,x,z)
    return d<9 ? Math.round(8+(h-8)*smooth((d-4)/5)) : h
  }
  return { ...ground, lands, woodland, flower, bank }
}

export function entranceDistance (cave,x,z) {
  const d = Math.hypot(x-cave.x,z-cave.z)
  return cave.exit ? Math.min(d,Math.hypot(x-cave.exit.x,z-cave.exit.z)) : d
}
