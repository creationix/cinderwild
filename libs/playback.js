// Movement arrives over the network about ten times a second, never evenly.
// Each message says when it was sent, so a screen can play it back at an even
// speed a moment late, with the next place already known.
const lost = 1000

// Works out how late to play what one sender says. Times are in milliseconds,
// each on its own machine's clock.
export function makeClock () {
  let last, first, gap, late, lag, goal, since
  // The lag creeps to its goal, so playback only ever runs a little slow or fast.
  const lagAt = now => lag+Math.max(-.05*(now-since),Math.min(.15*(now-since),goal-lag))
  return {
    // False for something already heard.
    hear (t, now) {
      if (t<=last && t>last-5000) return false
      if (last===undefined || t<last || t-last>lost) {
        first = now-t
        gap = 100
        late = 0
        lag = first+150
      } else {
        // If it ran out and stood still, go on from there and never leap.
        lag = Math.max(lagAt(now),now-last)
        first = Math.min(first+.5,now-t)
        gap = Math.max(gap*.995,Math.min(400,t-last))
        late = Math.max(late*.995,Math.min(500,now-t-first))
      }
      goal = first+gap+late+15
      if (Math.abs(goal-lag)>lost) lag = goal
      since = now
      last = t
      return true
    },
    time:now => Math.min(now-lagAt(now),last)
  }
}

const around = angle => Math.atan2(Math.sin(angle),Math.cos(angle))
function between (a, b, k, name) {
  if (Array.isArray(b)) return Array.isArray(a) ? b.map((v,i) => between(a[i],v,k)) : b
  if (typeof a!=='number' || typeof b!=='number') return b
  return a+k*(name==='yaw' || name==='viewYaw' ? around(b-a) : b-a)
}

// Where something was at each time, and so where to draw it in between.
export function makeTrack () {
  const kept = []
  return {
    add (t, place) {
      if (kept.length && t<kept.at(-1).t) kept.length = 0
      kept.push({ t,place })
      if (kept.length>30) kept.shift()
    },
    at (t) {
      while (kept.length>2 && kept[1].t<=t) kept.shift()
      const [a,b] = kept
      if (!b || t<=a.t) return a.place
      const p = a.place.p || a.place.feet, q = b.place.p || b.place.feet
      // Waking somewhere else is a jump, not a journey.
      if (t>=b.t || Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])>24) return b.place
      const k = (t-a.t)/(b.t-a.t), place = {}
      for (const name in b.place) place[name] = between(a.place[name],b.place[name],k,name)
      return place
    }
  }
}
