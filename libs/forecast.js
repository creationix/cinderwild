import { seededRandom } from './noise.js'
import { month } from './day.js'

// The weather follows from the seed and the clock alone, so a shared world
// needs no messages about it. It repeats with the moon, every 28 days.
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n))
const cycle = month*24
const ramp = .5

export function makeForecast (seed,forced) {
  const random = seededRandom(String(seed))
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
  const event = (kind,day,i,salt,lo,hi) => ({kind,day,hours:lo+random(i,3,salt)*(hi-lo)})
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
  const events = [...storms,...rains]

  // `hours` is the world clock. A storm hides any rain it overlaps.
  function at (hours) {
    if (forced==='clear') return {kind:'clear',power:0,twister:0}
    if (forced) return {kind:forced==='rain' ? 'rain' : 'storm',power:1,
      twister:forced==='tornado' ? 1+Math.floor(hours/3) : 0}
    for (const e of events) {
      const gone = (((hours-e.day*24)%cycle)+cycle)%cycle
      if (gone>=e.hours) continue
      return {kind:e.kind,power:clamp(Math.min(gone,e.hours-gone)/ramp,0,1),
        twister:e.twister && gone>e.hours*.3 && gone<e.hours*.3+2.6 ? 1+Math.round(e.day*24) : 0}
    }
    return {kind:'clear',power:0,twister:0}
  }
  // What is about to start: a minute's warning, or half that for a tornado.
  // An hour on the world clock is 30 seconds of play.
  function alert (hours) {
    if (forced) return
    const until = start => (((start-hours)%cycle)+cycle)%cycle
    let next
    for (const e of events) {
      const left = until(e.day*24), twist = e.twister ? until(e.day*24+e.hours*.3) : Infinity
      if (twist<1) return {kind:'tornado',seconds:Math.ceil(twist*30)}
      // Rain that a storm already covers never shows.
      if (left<2 && (!next || left*30<next.seconds) && at(hours+left+.01).kind===e.kind) next = {kind:e.kind,seconds:Math.ceil(left*30)}
    }
    return next
  }
  return {at,alert,events}
}
export const kinds = ['clear','rain','storm','tornado']
