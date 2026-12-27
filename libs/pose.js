// How a player's body moves, worked out only from where it was a moment ago.
// Friends and spectators see the same dive, scarf and trail with nothing
// extra sent. Positions are in world space, times in milliseconds.
const clamp = (n,a = 0,b = 1) => Math.max(a,Math.min(b,n))
const smooth = (a,b,n) => { const t = clamp((n-a)/(b-a)); return t*t*(3-2*t) }

export const scarfLinks = 7
const linkLength = .2
// Past this much travel in one step the body was moved, not flown.
const jumpLimit = 24

export function makePose (feet,yaw,now) {
  return { at:now, feet:[...feet], yaw, v:[0,0,0], turn:0,
    fly:0, fall:0, pitch:0, roll:0, crouch:0, landed:-Infinity, scarves:null, trail:[] }
}

export function updatePose (p,feet,yaw,now) {
  const dt = (now-p.at)/1000
  if (dt<.006) return
  p.at = now
  const moved = feet.map((n,i) => n-p.feet[i])
  const turned = Math.atan2(Math.sin(yaw-p.yaw),Math.cos(yaw-p.yaw))
  p.feet = [...feet]
  p.yaw = yaw
  if (dt>.5 || Math.hypot(...moved)>jumpLimit) {
    p.v = [0,0,0]
    p.scarves = null
    p.trail.length = 0
    p.turn = p.fly = p.fall = 0
    return
  }
  const before = p.v[1], blend = 1-Math.exp(-dt*9)
  for (let i=0;i<3;i++) p.v[i] += (moved[i]/dt-p.v[i])*blend
  p.turn += (clamp(turned/dt,-6,6)-p.turn)*(1-Math.exp(-dt*5))
  const [vx,vy,vz] = p.v, flat = Math.hypot(vx,vz)
  // Sprinting tops out at 10.5 blocks a second. Faster than that is flight.
  const ahead = vx*Math.sin(yaw)+vz*Math.cos(yaw)
  const fly = smooth(11,19,ahead)
  const ease = 1-Math.exp(-dt*7)
  p.fly += (fly-p.fly)*ease
  p.fall += (smooth(7,16,-vy)*(1-fly)-p.fall)*ease
  // Head first along the flight. Straight up stands, level lies flat.
  const aim = clamp(Math.atan2(flat,vy),.35,2.05)
  p.pitch += (aim*fly-p.pitch)*ease
  p.roll += (clamp(-p.turn*.42,-.85,.85)*fly-p.roll)*ease
  if (before<-6 && Math.abs(moved[1])<.02) {
    p.landed = now
    p.v[1] = 0
  }
  const since = (now-p.landed)/1000
  p.crouch = since<.34 ? Math.sin(Math.PI*since/.34)*.24 : 0
}

// Two tails of cloth. Each link is dragged by the one before it, so a turn
// runs down the scarf a fraction of a second late.
export function updateScarves (p,anchor,now) {
  const back = [-Math.sin(p.yaw),0,-Math.cos(p.yaw)], side = [Math.cos(p.yaw),0,-Math.sin(p.yaw)]
  const hang = () => [-1,1].map(s => Array.from({length:scarfLinks-(s>0 ? 2 : 0)},(_,i) => ({
    p:anchor.map((n,k) => n+back[k]*.24+side[k]*s*.13-(k===1 ? i*linkLength : 0)), v:[0,0,0] })))
  p.scarves ??= hang()
  const dt = Math.min(.05,(now-(p.cloth ?? now))/1000)
  if (p.cloth!==undefined && dt<.006) return p.scarves
  p.cloth = now
  if (!dt) return p.scarves
  const speed = Math.hypot(...p.v)
  p.scarves.forEach((links,t) => {
    const s = t ? 1 : -1
    links[0].p = anchor.map((n,k) => n+back[k]*.2*(1-p.fly)+side[k]*s*.13)
    for (let i=1;i<links.length;i++) {
      const link = links[i], from = links[i-1].p, old = link.p
      // Air drags the cloth to a stop, a breeze and its own flutter stir it.
      const drag = Math.exp(-dt*5.5), flutter = Math.sin(now*.011+i*1.1+t*2.1)*(.9+speed*.32)
      const v = link.v.map((n,k) => n*drag+dt*(side[k]*flutter+(k===1 ? -13+Math.cos(now*.009+i+t)*speed*.28 : back[k]*1.6)))
      const next = old.map((n,k) => n+v[k]*dt)
      // Keep it off the back, outside whatever is worn there.
      const dx = next[0]-p.feet[0], dz = next[2]-p.feet[2], out = Math.hypot(dx,dz)
      if (p.fly<.3 && next[1]<anchor[1] && next[1]>p.feet[1] && out<.43) {
        const behind = Math.max(.001,dx*back[0]+dz*back[2]), w = .43
        next[0] = p.feet[0]+back[0]*w+side[0]*(dx*side[0]+dz*side[2])*(behind>.01 ? 1 : .5)
        next[2] = p.feet[2]+back[2]*w+side[2]*(dx*side[0]+dz*side[2])*(behind>.01 ? 1 : .5)
      }
      const away = next.map((n,k) => n-from[k]), size = Math.hypot(...away) || 1
      link.p = away.map((n,k) => from[k]+n/size*linkLength)
      link.v = link.p.map((n,k) => clamp((n-old[k])/dt,-90,90))
    }
  })
  return p.scarves
}

// Embers stay where the comet passed and burn out there, so a turn leaves
// its curve in the air.
export const emberLife = 1700, embersKept = 70
export function updateTrail (p,heat,now) {
  const { trail } = p
  while (trail.length && now-trail[0].at>emberLife) trail.shift()
  if (!heat) return
  const last = trail.at(-1)
  const gap = 1.3+Math.hypot(...p.v)*.022
  if (last && Math.hypot(...last.p.map((n,i) => n-p.feet[i]))<gap) return
  trail.push({ p:[p.feet[0],p.feet[1]+.9,p.feet[2]], at:now, heat, seed:trail.seed = ((trail.seed || 0)+1)%997 })
  if (trail.length>embersKept) trail.shift()
}
