// Sweep a padded boom from the player's eyes to a centered chase view.
// Move in immediately on collision and ease back out after clearing a wall.
// A watcher's `calm` camera eases in too, and waits before it goes back out.
export function followCamera (solid, calm) {
  let distance = 0, wait = 0
  const position = new Float64Array(3)
  const target = new Float64Array(3)
  let tracking = false
  return function follow (eye, basis, dt, aspect) {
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
    const back = 5.4 + dx*basis[8] + dy*basis[9] + dz*basis[10]
    const up = .5 + dx*basis[4] + dy*basis[5] + dz*basis[6]
    const x = basis[8]*back + basis[4]*up
    const y = basis[9]*back + basis[5]*up
    const z = basis[10]*back + basis[6]*up
    let clear = 0
    const r = Math.max(.17, aspect*.065)
    sweep: for (let i = 1; i <= 40; i++) {
      const t = i/40
      const a = eye[0]+x*t, b = eye[1]+y*t, c = eye[2]+z*t
      for (let u = Math.floor(a-r); u <= a+r; u++) {
        for (let v = Math.floor(b-r); v <= b+r; v++) {
          for (let w = Math.floor(c-r); w <= c+r; w++) {
            if (solid(u,v,w)) break sweep
          }
        }
      }
      clear = t
    }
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

// A watcher's view turns after the player's, gently. Quick looks around that
// feel fine with a hand on the mouse are hard to watch.
export function spectatorRotation () {
  const view = { yaw:0,pitch:0 }, turn = makeSpring(7), nod = makeSpring(7)
  let started = false
  return ({ viewYaw,viewPitch }, dt) => {
    if (!started) Object.assign(view,{ yaw:viewYaw,pitch:viewPitch })
    started = true
    view.yaw = viewYaw+turn(Math.atan2(Math.sin(view.yaw-viewYaw),Math.cos(view.yaw-viewYaw)),dt)
    view.pitch = viewPitch+nod(view.pitch-viewPitch,dt)
    return view
  }
}
