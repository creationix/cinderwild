import { ceiling } from './height.js'
// Feet are centered on X/Z. Sweep the leading face through every crossed
// voxel plane, resolving axes separately so diagonal motion slides along walls.
const radius = 0.28
const headroom = 0.16
const epsilon = 1e-6
const gravity = 33
const ignition = Math.sqrt(2*gravity*100)
export function cometHeat (velocity) {
  const excess = -velocity-ignition
  return excess>0 ? .08+.92*excess/(excess+55) : 0
}
// Flight lights a wake once it outruns a plain boost, as a gathered cruise does.
export function wakeHeat (speed) {
  const excess = speed-26
  return excess>0 ? .08+.92*excess/(excess+60) : 0
}
// Meeting anything faster than a plain boost is a crash, however it happens.
export const crashSpeed = 26
const jumpSpeed = 9.2 // About 1.28 blocks high and 0.56 seconds airborne.

// Blocks per second at full stick deflection. XR physical travel stays 1:1.
export function moveSpeed (flying, fast, sneak, xr = false) {
  if (flying) return xr ? (fast ? 12 : 6) : (fast ? 24 : 12)
  if (sneak) return xr ? 1 : 1.3
  return xr ? (fast ? 7 : 3) : (fast ? 10.5 : 5.5)
}

// Flight has momentum. Creative flight also gathers speed while it holds a
// course, so the high sky isn't a long wait. Nothing for the first second,
// then 6 blocks a second more each second, up to 48 more. A turn bends the
// way the player is going and keeps most of the speed. Letting go coasts.
export const cruiseLimit = 48
// Blocks a second gained or lost each second: coasting while fast, stopping
// from a plain pace, turning, and pushing back against the motion.
const coasting = 18, stopping = 70, turning = 110, braking = 45
export function cruise () {
  let held = 0, extra = 0
  const v = [0,0,0]
  const length = () => Math.hypot(...v)
  // `heading` is the way the stick points, no longer than one, or nothing.
  // `base` is the plain pace, and `gathers` says whether more may build up.
  function step (seconds, heading, base, gathers) {
    const speed = length(), push = heading ? Math.min(1,Math.hypot(...heading)) : 0
    // How far the motion agrees with the stick, from -1 to 1.
    const along = push && speed>.5 ? (v[0]*heading[0]+v[1]*heading[1]+v[2]*heading[2])/(push*speed) : 1
    held = gathers && push>.5 && along>.5 ? held+seconds : 0
    extra = gathers ? Math.min(extra,Math.max(0,speed-base)) : 0
    if (held>1) extra = Math.min(cruiseLimit,extra+6*seconds)
    const goal = push>.05 ? base*push+(push>.5 && along>-.2 ? extra : 0) : 0
    const change = v.map((n,k) => (goal ? heading[k]/push*goal : 0)-n)
    const gap = Math.hypot(...change)
    if (!gap) return v
    // Up to a plain pace the stick answers at once, for careful building.
    const fast = speed>base+.5
    const rate = !fast ? goal ? Infinity : stopping : !goal || (along>.98 && goal<speed) ? coasting : along<-.2 ? braking : turning
    const part = Math.min(1,rate*seconds/gap)
    for (let k=0;k<3;k++) v[k] += change[k]*part
    // Turning bends the motion. It costs some speed, but not the whole cut
    // across the corner.
    const now = length()
    if (fast && goal && along>-.2 && now>0 && now<speed) {
      const keep = now+(Math.min(speed,Math.max(goal,now))-now)*.8
      for (let k=0;k<3;k++) v[k] *= keep/now
    }
    return v
  }
  step.velocity = v
  // Something stood in the way on these axes. A crash takes most of the rest.
  step.stop = (hit, crash) => {
    for (let k=0;k<3;k++) v[k] *= hit[k] ? 0 : crash ? .3 : 1
    if (crash) held = extra = 0
  }
  return step
}

export function overlapsPlayer (x, y, z, feet, eye) {
  return Math.abs(x + 0.5 - feet[0]) < 0.5 + radius &&
    Math.abs(z + 0.5 - feet[2]) < 0.5 + radius &&
    y < eye[1] + headroom && y + 1 > feet[1]
}

export function makeSweep (solid, position, low, high) {
  const cell = [0, 0, 0]
  return function sweep (axis, delta) {
    if (!delta) return 0
    const sign = Math.sign(delta)
    const edge = position[axis] + (sign > 0 ? high : low)[axis]
    const a = (axis + 1) % 3
    const b = (axis + 2) % 3
    const end = edge + delta
    const unit = solid.step ? .5 : 1
    for (let plane = sign * Math.ceil((sign*edge-epsilon)/unit)*unit;
      sign * (end - plane) > epsilon; plane += sign*unit) {
      const mid = !Number.isInteger(plane)
      cell[axis] = Math.floor(plane+sign*epsilon)
      for (cell[a] = Math.floor(position[a] + low[a] + epsilon); cell[a] < position[a] + high[a] - epsilon; cell[a]++) {
        for (cell[b] = Math.floor(position[b] + low[b] + epsilon); cell[b] < position[b] + high[b] - epsilon; cell[b]++) {
          if (solid(cell[0], cell[1], cell[2])) {
            const stair = solid.step?.(...cell)
            if (mid && !stair) continue
            let top = cell[1]+1
            if (stair) {
              const run = stair<10 ? 0 : 2
              const uphill = stair%2 ? -1 : 1
              const far = axis===run ? plane+sign*epsilon :
                position[run]+(uphill>0 ? high : low)[run]-uphill*epsilon
              if ((far-cell[run]-.5)*uphill<0) top -= .5
              if (axis===1 ? plane+sign*epsilon>=top : position[1]+low[1]>=top-epsilon) continue
            }
            sweep.top = top
            sweep.hit = cell
            return plane - edge
          }
        }
      }
    }
    return delta
  }
}

export function makePlayer (solid, x, y, z, initialVelocity = 0) {
  const feet = [x, y, z]
  const eye = new Float64Array([x, y + 1.62, z])
  const low = [-radius, 0, -radius]
  const high = [radius, 1.62 + headroom, radius]
  const sweep = makeSweep(solid, feet, low, high)
  // The axes that something blocked in the last move, and the block it was.
  const hit = [0,0,0]
  let at, flung = false
  let velocity = initialVelocity
  let grace = 0
  let buffered = 0
  let jumpHeld = false
  let spawning = true
  // The land is drawn as smooth slopes but stands in steps. `lift` is how far
  // above or below the feet the slope is, for the eyes and the body to follow.
  let lift = 0, drift = 0
  const stance = [x, y, z]

  // How high the ground is in a column, from the feet, where it slopes there.
  function top (cx, cz, base, reach) {
    let d = 0
    while (d<=reach && solid(cx,base+d,cz)) d++
    if (!d) while (d>=-reach && !solid(cx,base+d-1,cz)) d--
    return Math.abs(d)<=reach && solid.slope(cx,base+d-1,cz) ? d : undefined
  }
  // The mean height of the ground within a block on each side. Along a run of
  // steps that is a straight line.
  function slope () {
    const base = Math.round(feet[1]), i = Math.floor(feet[0]), j = Math.floor(feet[2])
    // The feet stand on the highest step they touch. Measure from the ground
    // under the middle instead, which is lower on the way up.
    const own = solid.slope && Math.abs(feet[1]-base)<.01 ? top(i,j,base,2) : undefined
    if (own===undefined) return 0
    let sum = own
    for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) {
      const wide = Math.min(feet[0]+1,i+a+1)-Math.max(feet[0]-1,i+a), deep = Math.min(feet[2]+1,j+b+1)-Math.max(feet[2]-1,j+b)
      sum += (top(i+a,j+b,base+own,a && b ? 2 : 1) ?? 0)*wide*deep/4
    }
    return sum
  }

  function queueJump () {
    buffered = 0.1
  }

  function walk (axis, delta, canStep, autoJump) {
    const travel = sweep(axis, delta)
    if (travel === delta || !canStep) return travel
    const stair = solid.step?.(...sweep.hit), slope = solid.slope?.(...sweep.hit)
    if (!stair && !slope && !autoJump) return travel
    const rise = sweep.top-feet[1]
    if (rise <= 0 || rise > 1 || sweep(1,-.001) !== 0 || sweep(1,rise) !== rise) return travel
    feet[1] += rise
    const clear = sweep(axis,delta) === delta
    if (clear && (slope || stair && rise<=.5+epsilon)) {
      lift -= rise
      return delta
    }
    feet[1] -= rise
    // A clear one-block rise gets a normal jump, never a teleport up a wall.
    if (clear && autoJump) queueJump()
    return travel
  }

  // dx/dz include physical room movement. A numeric flight delta disables gravity.
  function move (seconds, dx, dz, jump, flight = null, height = 1.62, sneak = false, current, swimming = false, autoJump = false, gear, glide=false) {
    if (gear?.quest?.warp) {
      const dest=gear.quest.warp
      gear.quest.warp=null
      feet[0]=dest[0]+.5
      feet[1]=dest[1]
      feet[2]=dest[2]+.5
      velocity=lift=drift=0
      gear.pull=gear.toss=null
      for (let j=0;j<3;j++) eye[j]=feet[j]+(j===1 ? height : 0)
      stance.splice(0,3,...feet)
      return
    }
    if (gear?.pull) {
      const p=gear.pull
      const a=p[0]-feet[0], b=p[1]-feet[1], c=p[2]-feet[2]
      const gap=Math.hypot(a,b,c)
      p[3]-=seconds
      if (gap<.9 || p[3]<=0 || flight!==null) gear.pull=null
      else {
        const step=Math.min(gap,seconds*12)/gap
        dx+=a*step
        dz+=c*step
        velocity=Math.min(10,12*b/gap)
      }
    }
    // A throw: one push upward, then the same sideways speed until landing.
    if (gear?.toss) {
      const t=gear.toss
      if (flight!==null || swimming) gear.toss=null
      else {
        if (t[1]) velocity=t[1]
        t[1]=0
        flung=true
        dx+=t[0]*seconds
        dz+=t[2]*seconds
      }
    }
    // Wading through lava is slow, and so is sinking into it or climbing out.
    const mired = !!gear?.mired && flight===null && !swimming
    if (mired) { dx *= .45; dz *= .45 }
    const hop = autoJump && !swimming && (dx || dz)
    if (current) {
      dx += current[0] * seconds
      dz += current[2] * seconds
    }
    if (flight !== null) {
      velocity = grace = buffered = 0
    } else if (jump && !jumpHeld) queueJump()
    jumpHeld = jump
    // A saved build can cover the starting point. Wait for the real
    // column (unloaded space is solid), then find headroom above it.
    if (spawning && !solid(Math.floor(x),ceiling,Math.floor(z))) {
      spawning = false
      for (let j=Math.floor(y); j<feet[1]+high[1] && j<ceiling; j++) {
        if (!solid(Math.floor(x),j,Math.floor(z))) continue
        const stair = solid.step?.(Math.floor(x),j,Math.floor(z))
        const pos = stair<10 ? x : z
        const lower = stair && (pos-Math.floor(pos)-.5)*(stair%2 ? -1 : 1)< -radius+epsilon
        feet[1] = j+(lower ? .5 : 1)
      }
    }
    const fx = Math.floor(feet[0]), fy = Math.floor(feet[1]), fz = Math.floor(feet[2])
    if (solid(fx,fy,fz) && !(feet[1]>=fy+.5 && solid.step?.(fx,fy,fz))) {
      buffered = 0
      return
    }
    const growth = Math.max(0.2, height) + headroom - high[1]
    high[1] += growth > 0 ? sweep(1, growth) : growth
    const steps = Math.max(1, Math.ceil(seconds * 90), Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) * 4))
    let landing
    const dt = seconds / steps
    hit.fill(0)
    // Speed straight into the surface is what counts, so a graze is harmless.
    const meet = (axis, speed) => {
      hit[axis] = 1
      at = sweep.hit.slice()
      const fall = speed*speed/(2*gravity)
      if (speed>crashSpeed && !(landing?.fall>=fall)) landing = { fall, crash:true, thrown:flung, p:at, wetCheck:feet.slice() }
      if (speed>crashSpeed && gear?.toss) gear.toss = null
    }
    for (let i = 0; i < steps; i++) {
      // Accept a tap just before landing or within 70 ms of leaving a ledge.
      if (buffered > 0 && (grace > 0 || (velocity <= 0 && sweep(1, -0.0001) === 0))) {
        velocity = gear?.has?.('spring') ? 12 : jumpSpeed
        grace = buffered = 0
      }
      grace = Math.max(0, grace - dt)
      buffered = Math.max(0, buffered - dt)
      // While sneaking, retain support on each axis so we can slide along ledges.
      const guard = sneak && velocity <= 0 && sweep(1, -0.0001) === 0
      const oldX = feet[0], oldZ = feet[2]
      const canStep = flight === null && !sneak && velocity === 0
      const steady = canStep && !swimming && !mired && !gear?.toss && sweep(1,-.0001)===0
      const goX = walk(0, dx / steps, canStep, hop)
      if (Math.abs(goX-dx/steps)>epsilon) meet(0,Math.abs(dx)/seconds)
      feet[0] += goX
      if (guard && sweep(1, -0.0001) !== 0) feet[0] = oldX
      const goZ = walk(2, dz / steps, canStep, hop)
      if (Math.abs(goZ-dz/steps)>epsilon) meet(2,Math.abs(dz)/seconds)
      feet[2] += goZ
      if (guard && sweep(1, -0.0001) !== 0) feet[2] = oldZ
      // Walk down onto the next step of a slope instead of falling off this one.
      if (steady && sweep(1,-.0001)!==0) {
        const drop = sweep(1,-1.01)
        if (drop>-1.01 && (solid.slope?.(...sweep.hit) || solid.step?.(...sweep.hit))) {
          feet[1] += drop
          lift -= drop
        }
      }
      const previous = velocity
      if (flight === null) {
        if (swimming && jump) velocity = Math.max(velocity - gravity*dt, 4.8)
        else if (swimming) velocity = Math.max(-2.4, velocity - gravity * dt)
        else if (mired) velocity = jump ? Math.max(velocity - gravity*dt, 3.6) : Math.max(-1.3, velocity - gravity * dt)
        else velocity -= gravity * dt
        if (glide && gear?.has?.('glider')) velocity=Math.max(-4,velocity)
      }
      const requested = (flight === null ? (previous + velocity) * 0.5 * dt : flight / steps) +
        (current?.[1] || 0) * dt
      const dy = sweep(1, requested)
      feet[1] += dy
      if (flight === null && dy !== requested && requested < 0) {
        grace = 0.07
        if (gear?.toss) gear.toss=null
        // Use speed at contact, not at the end of the time step. Express
        // it as equivalent free-fall distance so thresholds are in blocks.
        const speed2 = Math.min(velocity*velocity, previous*previous - 2*gravity*dy)
        const fall = speed2 / (2*gravity)
        if (!swimming && !mired && fall >= 3.5) {
          landing = { fall, thrown:flung, p: sweep.hit.slice(), wetCheck: feet.slice() }
        }
        flung = false
      }
      if (dy !== requested) {
        if (flight !== null || requested>0) meet(1,Math.abs(requested)/dt)
        velocity = 0
      }
    }
    // In the air the difference fades, so a landing never jolts.
    const standing = flight===null && !swimming && !velocity
    // A spring that never overshoots, so the pace of a climb has no corners.
    const goal = standing ? slope() : 0, stiff = standing ? 25 : 17
    const pull = (drift+stiff*(lift-goal))*seconds, fade = Math.exp(-stiff*seconds)
    drift = (drift-stiff*pull)*fade
    lift = Math.max(-2.6,goal+(lift-goal+pull)*fade)
    if (lift>0) lift = sweep(1,lift)
    for (let i=0;i<3;i++) stance[i] = feet[i]+(i===1 ? lift : 0)
    eye[0] = feet[0]
    eye[1] = stance[1] + high[1] - headroom
    eye[2] = feet[2]
    return landing
  }
  // `stance` is where the body is drawn. The feet are where it collides.
  return { eye, feet, stance, move, queueJump, hit, get hitAt () { return at }, get velocity () { return velocity }, get comet () { return cometHeat(velocity) } }
}
