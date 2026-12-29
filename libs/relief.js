import { simplex2 } from './noise.js'

const clamp = t => Math.max(0,Math.min(1,t))
export const smooth = t => clamp(t)**2*(3-2*clamp(t))
export const seaLevel = 6
// The start and the three landmarks that always stand in the same place.
const dryland = [[12,15,230],[-376,8,70],[392,8,70],[8,392,70]]
const slots = 2048

// The lie of a tall world: where the sea is, and how high the country stands
// that everything else is built on. High country comes in broad steps, so
// there is level ground for villages and lakes at every height.
export function makeRelief (random,dx,dz,lands) {
  // One sea always lies a walk from the start, between the fixed landmarks.
  const way = (Math.floor(random(0,0,840)*4)+.5)*Math.PI/2, bay = [12+590*Math.sin(way),15+590*Math.cos(way)]
  const upland = (x,z) => {
    const X = x+dx, Z = z+dz
    const u = clamp((.62*simplex2(X/760+40,Z/760)+.2*simplex2(X/250,Z/250+40)+.25)/.8)*4, i = Math.floor(u)
    return 16*(i+smooth((u-i-.3)/.4))
  }
  function find (x,z) {
    const X = x+dx, Z = z+dz, { volcano,fire } = lands.land(x,z)
    let keep = 0
    for (const [a,b,r] of dryland) keep = Math.max(keep,1-smooth((Math.hypot(x-a,z-b)-r)/90))
    // A volcano in the sea makes its own island, and stands level.
    const cone = 1-smooth((volcano-150)/130)
    const c = .75*simplex2(X/900+3,Z/900)+.25*simplex2(X/260,Z/260+9)+.05*simplex2(X/60,Z/60)+.012*simplex2(X/14,Z/14) -
      1.1*(1-smooth((Math.hypot(x-bay[0],z-bay[1])-110)/210))+1.5*Math.max(keep,cone)
    const shore = (c+.3)*400
    let base = upland(x,z)
    if (cone) base += (upland(fire.x,fire.z)-base)*cone
    return { shore,base:base*smooth((shore-30)/170)*(1-keep) }
  }
  const keys = new Float64Array(slots*2).fill(NaN), kept = new Array(slots)
  // `shore` is about how many blocks inland a place is, below zero at sea.
  function at (x,z) {
    const slot = (Math.imul(x,73)^Math.imul(z,1217))&(slots-1)
    if (keys[slot*2]!==x || keys[slot*2+1]!==z) {
      keys[slot*2] = x
      keys[slot*2+1] = z
      kept[slot] = find(x,z)
    }
    return kept[slot]
  }
  // Hills keep their feet and grow at the top.
  function raise (h,x,z) {
    const { base } = at(x,z)
    return base+(h<=20 ? h : 20+(h-20)*(2.2-base/116))
  }
  // Down the beach and out over the shelf to the deep, with an island here and there.
  function coast (h,x,z) {
    const { shore } = at(x,z)
    if (shore>=60) return h
    if (shore>=0) return Math.max(seaLevel+.6,seaLevel+1+(h-seaLevel-1)*smooth(shore/60))
    const X = x+dx, Z = z+dz, far = smooth(-shore/200)
    const bed = seaLevel-.4+shore*.06*(1-far)-far*(33+6*simplex2(X/70,Z/70)+3*simplex2(X/17,Z/17))
    const isle = simplex2(X/84+20,Z/84)-.6
    return Math.max(-41,Math.min(seaLevel+12,bed+(isle>0 ? isle*250*far : 0)))
  }
  // The level of running water: down in steps of three with the country, and
  // out at the level of the sea. `room` is how far the next step is.
  function water (x,z,fall) {
    const { shore,base } = at(x,z), l = seaLevel+.2+base+smooth((shore-20)/120)*(3+4.2*fall), m = l%3
    return { level:l-m,bank:3*Math.floor((l+.35)/3),room:Math.min(m,3-m) }
  }
  return { at,raise,coast,water }
}
