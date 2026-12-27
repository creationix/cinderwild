import { seededRandom } from './noise.js'
import { month } from './day.js'

// The weather follows from the seed and the clock alone, so a shared world
// needs no messages about it. It repeats with the moon, every 28 days.
// Each spell of weather is a front: a patch that drifts over the land. Fly out
// from under it and the sky clears. Every region of the world has a calendar
// of its own, and the one around the start sends its fronts right over it.
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n))
const cycle = month*24
const ramp = .5
// Blocks across a region, a front's radius and the soft edge around it, and
// how far it drifts in an hour. A tornado stays near the middle of its storm.
const region = 480
export const core = 170, edge = 90
const drift = 24, wild = 200
const smooth = n => n*n*(3-2*n)
const cover = d => smooth(clamp((core+edge-d)/edge,0,1))

// Everything one region sends out in a cycle.
function calendar (seed,rx,rz) {
  const home = !rx && !rz
  const random = seededRandom(String(seed)+(home ? '' : '/'+rx+','+rz))
  // Gaps between `lo` and `hi` days that add up to exactly one cycle.
  function starts (count,lo,hi,salt,first) {
    const gaps = Array.from({length:count},(_,i)=>lo+random(i,1,salt)*(hi-lo))
    for (let k=0;k<60;k++) {
      const off = (month-gaps.reduce((a,b)=>a+b))/count
      for (let i=0;i<count;i++) gaps[i] = clamp(gaps[i]+off,lo,hi)
    }
    let at = first+random(0,2,salt)*2
    return gaps.map(gap => { const day = at; at += gap; return day })
  }
  function event (kind,day,i,salt,lo,hi) {
    const hours = lo+random(i,3,salt)*(hi-lo), way = random(i,5,salt)*Math.PI*2, off = home ? 60 : region/2
    const vx = Math.sin(way)*drift, vz = Math.cos(way)*drift
    return {kind,day,hours,vx,vz,
      x:rx*region+(random(i,6,salt)*2-1)*off-vx*hours/2,z:rz*region+(random(i,7,salt)*2-1)*off-vz*hours/2}
  }
  const rains = starts(7,3,5,910,1.3).map((day,i)=>event('rain',day,i,910,7,11))
  const storms = starts(random(0,4,920)<.5 ? 5 : 6,4,6,920,2.6).map((day,i)=>event('storm',day,i,920,6,9))
  // A tornado needs a storm, so once five days have passed since the last
  // one, the next storm brings it.
  let last = -Infinity
  const first = storms[0].day
  for (const s of storms) if (s.day-last>=5 && first+month-s.day>=(s.day===first ? 0 : 5)) {
    s.twister = true
    last = s.day
  }
  return [...storms,...rains]
}

// The hours of a front's life when its middle is within `reach` of a point.
function passes (e,x,z,reach) {
  const dx = e.x-x, dz = e.z-z, a = drift*drift, b = dx*e.vx+dz*e.vz, c = dx*dx+dz*dz-reach*reach
  const root = b*b-a*c
  if (root<=0) return
  const from = Math.max(0,(-b-Math.sqrt(root))/a), to = Math.min(e.hours,(-b+Math.sqrt(root))/a)
  return from<to ? [from,to] : undefined
}

// `forced` is weather somebody chose, and `middle` where they stood. It covers
// that patch and holds still. With no middle it is everywhere, as `clear` is.
export function makeForecast (seed,forced,middle) {
  const calendars = new Map(), near = new Map()
  let memo = new Map(), at0
  function events (rx,rz) {
    const id = rx+','+rz
    if (!calendars.has(id)) {
      if (calendars.size>400) { calendars.clear(); near.clear() }
      calendars.set(id,calendar(seed,rx,rz))
    }
    return calendars.get(id)
  }
  // Every front that could reach one region.
  function around (x,z) {
    const rx = Math.round(x/region), rz = Math.round(z/region), id = rx+','+rz
    if (!near.has(id)) {
      const list = []
      for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) list.push(...events(rx+i,rz+j))
      if (calendars.size<=400) near.set(id,list)
      return list
    }
    return near.get(id)
  }
  const wrap = n => ((n%cycle)+cycle)%cycle
  // Those under way at one moment. Many places ask about the same moment.
  function live (hours,x,z) {
    if (hours!==at0) { memo = new Map(); at0 = hours }
    const id = Math.round(x/region)*65536+Math.round(z/region)
    if (!memo.has(id)) {
      const list = []
      for (const e of around(x,z)) {
        const gone = wrap(hours-e.day*24)
        if (gone<e.hours) list.push({kind:e.kind,x:e.x+e.vx*gone,z:e.z+e.vz*gone,power:clamp(Math.min(gone,e.hours-gone)/ramp,0,1),
          twister:e.twister && gone>e.hours*.3 && gone<e.hours*.3+2.6 ? 1+Math.round(e.day*24)+(Math.round(e.x)*31+Math.round(e.z)&0xffff)*1000 : 0})
      }
      memo.set(id,list)
    }
    return memo.get(id)
  }
  const chosen = (x,z) => !forced ? 0 : forced==='clear' || !middle ? 1 : cover(Math.hypot(x-middle[0],z-middle[1]))

  // The weather at one place. `hours` is the world clock. A storm hides any
  // rain it overlaps. `gloom` is how far its clouds close the sky.
  function at (hours,x=0,z=0) {
    const mine = chosen(x,z), part = 1-mine
    let rain = 0, storm = 0, twister = 0
    if (part>0) for (const e of live(hours,x,z)) {
      const d = Math.hypot(x-e.x,z-e.z), power = cover(d)*e.power*part
      if (e.kind==='rain') rain = Math.max(rain,power)
      else storm = Math.max(storm,power)
      if (d<wild && e.twister && power) twister = e.twister
    }
    if (mine && forced==='rain') rain = Math.max(rain,mine)
    else if (mine && forced!=='clear') storm = Math.max(storm,mine)
    if (mine>.5) twister = forced==='tornado' ? 1+Math.floor(hours/3) : 0
    return {kind:storm ? 'storm' : rain ? 'rain' : 'clear',power:Math.max(rain,storm),gloom:Math.max(rain*.7,storm*.95),twister}
  }
  // What is about to start here: a minute's warning, or half that for a
  // tornado. An hour on the world clock is 30 seconds of play.
  function alert (hours,x=0,z=0) {
    if (chosen(x,z)) return
    let next, twist = 1
    for (const e of around(x,z)) {
      const gone = wrap(hours-e.day*24+2)-2
      if (gone>=e.hours) continue
      const over = passes(e,x,z,core+edge)
      if (!over) continue
      if (e.twister) {
        const w = passes(e,x,z,wild), from = w && Math.max(w[0],e.hours*.3), left = from-gone
        if (w && from<Math.min(w[1],e.hours*.3+2.6) && left>0 && left<twist) twist = left
      }
      const left = over[0]-gone
      // Rain that a storm already covers never shows.
      if (left>0 && left<2 && (!next || left*30<next.seconds) && at(hours+left+.01,x,z).kind===e.kind) next = {kind:e.kind,seconds:Math.ceil(left*30)}
    }
    return twist<1 ? {kind:'tornado',seconds:Math.ceil(twist*30)} : next
  }
  // The darkest front in sight from under a clear sky: which way it lies, how
  // wide it stands there, how dark it looks and how far off its near side is.
  function distant (hours,x,z) {
    const mine = chosen(x,z)
    let best, most = 0
    const look = (a,b,power) => {
      const d = Math.hypot(a-x,b-z), dark = power*(1-cover(d))*clamp((620-d)/220,0,1)
      if (dark>most) { most = dark; best = [(a-x)/d,(b-z)/d,Math.min(1,core/d),dark,Math.max(60,d-core*.6)] }
    }
    if (forced && forced!=='clear' && middle) look(middle[0],middle[1],1)
    if (mine<1) for (const e of live(hours,x,z)) look(e.x,e.z,e.power*(e.kind==='storm' ? 1 : .7)*(1-mine))
    return best
  }
  return {at,alert,distant,covers:(x,z)=>chosen(x,z)>.1,events:events(0,0)}
}
export const kinds = ['clear','rain','storm','tornado']
