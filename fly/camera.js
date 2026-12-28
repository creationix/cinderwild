// How much of the way from the eyes a camera with some size can go: 0 to 1.
function sweep (solid, eye, x, y, z, r, steps) {
  for (let i = 1; i <= steps; i++) {
    const t = i/steps
    const a = eye[0]+x*t, b = eye[1]+y*t, c = eye[2]+z*t
    for (let u = Math.floor(a-r); u <= a+r; u++) {
      for (let v = Math.floor(b-r); v <= b+r; v++) {
        for (let w = Math.floor(c-r); w <= c+r; w++) {
          if (solid(u,v,w)) return (i-1)/steps
        }
      }
    }
  }
  return 1
}

// Sweep a padded boom from the player's eyes to a centered chase view.
// Move in immediately on collision and ease back out after clearing a wall.
// A watcher's `calm` camera eases in too, and waits before it goes back out.
export function followCamera (solid, calm) {
  let distance, wait = 0
  const position = new Float64Array(3)
  const target = new Float64Array(3)
  let tracking = false
  return function follow (eye, basis, dt, aspect, reach = 1) {
    // Track translation with a little give, particularly on jumps.
    // Rotate immediately so the reticle never trails the mouse or stick.
    for (let i = 0; i < 3; i++) {
      const lag = tracking ? target[i] - eye[i] : 0
      const limit = i === 1 ? .54 : .34
      target[i] = eye[i] + Math.max(-limit, Math.min(limit, lag*Math.exp(-dt/(i === 1 ? 95 : 58))))
    }
    tracking = true
    // Keep the reticle above the head. Project smoothing onto camera up
    // and back so strafing never pulls the player sideways on screen.
    const dx = target[0]-eye[0], dy = target[1]-eye[1], dz = target[2]-eye[2]
    const back = 5.4*reach + dx*basis[8] + dy*basis[9] + dz*basis[10]
    const up = .5 + dx*basis[4] + dy*basis[5] + dz*basis[6]
    const x = basis[8]*back + basis[4]*up
    const y = basis[9]*back + basis[5]*up
    const z = basis[10]*back + basis[6]*up
    const clear = sweep(solid,eye,x,y,z,Math.max(.17,aspect*.065),40)
    distance ??= calm ? clear : 0
    if (calm && clear < distance) wait = 500
    else wait -= dt
    if (!calm) distance = clear <= distance ? clear : clear - (clear-distance)*Math.exp(-dt/175)
    else if (clear < distance || wait<=0) distance = clear - (clear-distance)*Math.exp(-dt/(clear < distance ? 90 : 600))
    if (distance < .17) return eye
    position[0] = eye[0]+distance*x
    position[1] = eye[1]+distance*y
    position[2] = eye[2]+distance*z
    return position
  }
}


// The avatar follows movement independently of the orbit. Briefly face the
// aim direction after a tool tap, even if the player is still strafing.
export function facing () {
  let yaw, aimUntil = -Infinity, aim
  return (now, dt, look, third, motion, action) => {
    if (!third || yaw === undefined) yaw = look
    if (!third) {
      aimUntil = -Infinity
      return yaw
    }
    if (action?.mine || action?.build || action?.plant || action?.ignite) {
      const d = action.direction
      aim = Math.hypot(d[0], d[2]) > .01 ? Math.atan2(d[0],d[2]) : look
      aimUntil = now + 330
    }
    let target = yaw
    if (now < aimUntil) target = aim
    else if (Math.hypot(motion[0],motion[2]) > .01) target = Math.atan2(-motion[0],-motion[2])
    const angle = Math.atan2(Math.sin(target-yaw), Math.cos(target-yaw))
    yaw += angle*(1-Math.exp(-dt/(now < aimUntil ? 42 : 75)))
    return yaw
  }
}

// Moves toward a goal like a weight on a soft spring, without passing it.
export function makeSpring (stiff) {
  let speed = 0
  return (off, dt) => {
    const s = dt/1000, pull = (speed+stiff*off)*s, left = Math.exp(-stiff*s)
    speed = (speed-stiff*pull)*left
    return (off+pull)*left
  }
}

const sides = 16, heights = [.1,-.14,-.42,-.75], arm = 6.5
const around = angle => Math.atan2(Math.sin(angle),Math.cos(angle))

// A film camera for whoever watches. In the open it drifts round the player in
// slow shots, some high and wide, some low and close. It keeps looking for the
// room it has on every side, and where that is tight it moves to the side with
// the best view and stays there. `place` counts the watchers of one game, so
// that each of them starts from, and prefers, another side.
export function makeDirector (solid, place = 0, random = Math.random) {
  const room = new Float32Array(sides*heights.length), last = [0,0,0]
  const own = place*2.4+(random()-.5)*.4
  let turn, yaw, goal, pitch, held, reach = 1.1, speed = 0, left = 0, rest = 0, next = 0, shot
  function look (eye) {
    const angle = next%sides*2*Math.PI/sides, tilt = heights[Math.floor(next/sides)], flat = Math.cos(tilt)*arm+Math.sin(tilt)*.5
    room[next] = sweep(solid,eye,Math.sin(angle)*flat,.5*Math.cos(tilt)-Math.sin(tilt)*arm,Math.cos(angle)*flat,.2,16)
    next = (next+1)%room.length
  }
  // The room at one spot, less if it is only a gap.
  function open (side, height) {
    const at = n => room[height*sides+(n+sides)%sides]
    return .6*at(side)+.2*(at(side-1)+at(side+1))
  }
  const sideOf = angle => (Math.round(angle*sides/2/Math.PI)%sides+sides)%sides
  const heightOf = tilt => tilt>-.02 ? 0 : tilt>-.28 ? 1 : tilt>-.58 ? 2 : 3
  function worth (side, height, view) {
    const angle = side*2*Math.PI/sides
    return 2*open(side,height)-.5*Math.abs(around(angle-goal))/Math.PI-
      .4*Math.abs(heights[height]-shot.pitch)+.25*Math.cos(angle-view-own)
  }
  function choose (view) {
    const side = sideOf(goal), here = open(side,heightOf(held ?? shot.pitch))
    if (held!==undefined && open(side,heightOf(shot.pitch))>.85) held = undefined
    if (here>.7) {
      // Turn back before drifting into a wall.
      if (open(sideOf(goal+Math.sign(shot.speed)*.6),heightOf(held ?? shot.pitch))<.55) shot.speed *= -1
      return
    }
    // Nowhere is good for long while someone digs or runs: do not chase it.
    if (rest>0 && here>.3) return
    let best = -Infinity, to, high
    for (let h=0;h<heights.length;h++) for (let n=0;n<sides;n++) {
      const value = worth(n,h,view)
      if (value>best) { best = value; to = n; high = h }
    }
    if (best<worth(side,heightOf(held ?? shot.pitch),view)+.25) { held ??= pitch; return }
    goal += around(to*2*Math.PI/sides-goal)
    held = heights[high]
    rest = 2500
  }
  return (eye, view, dt) => {
    left -= dt
    rest -= dt
    if (left<=0) {
      const wide = random(), way = random()<.7 === !(place&1) ? 1 : -1
      shot = { speed:way*(.05+.1*random()),pitch:-.14-.62*wide,reach:.95+.75*wide }
      left = 15000+10000*random()
    }
    // The first view, and one after waking somewhere else, is a clean cut.
    const cut = yaw===undefined || Math.hypot(eye[0]-last[0],eye[1]-last[1],eye[2]-last[2])>12
    for (let i=0;i<3;i++) last[i] = eye[i]
    for (let i=cut ? room.length : 4;i;i--) look(eye)
    if (cut) {
      goal = view+own
      held = undefined
      rest = 0
      turn = makeSpring(1.1)
    }
    if (cut) pitch = shot.pitch
    if (!next) choose(view)
    const ease = 1-Math.exp(-dt/2200), tilt = held ?? shot.pitch
    speed += ((held===undefined ? shot.speed : 0)-speed)*ease
    goal += speed*dt/1000
    yaw = cut ? goal : goal+turn(yaw-goal,dt)
    pitch = cut ? tilt : pitch+(tilt-pitch)*(1-Math.exp(-dt/900))
    reach += (shot.reach-reach)*ease
    return { yaw,pitch,reach }
  }
}
