// Walking on the land. It stands in steps, so whoever walks it takes each one
// without a hop, and `lift` says how far the body and the eyes still trail the
// feet, up or down.
export function makeTread (solid, feet, sweep) {
  let lift = 0, drift = 0

  // Move along one axis with the feet on the ground, and up a step in the way.
  // `hop` is called for a clear rise of one block that isn't land.
  function walk (axis, delta, hop) {
    const travel = sweep(axis,delta)
    if (travel===delta) return travel
    const stair = solid.step?.(...sweep.hit), land = solid.slope?.(...sweep.hit)
    if (!stair && !land && !hop) return travel
    const rise = sweep.top-feet[1]
    if (rise<=0 || rise>1 || sweep(1,-.001)!==0 || sweep(1,rise)!==rise) return travel
    feet[1] += rise
    const clear = sweep(axis,delta)===delta
    if (clear && (land || stair && rise<=.500001)) {
      lift -= rise
      return delta
    }
    feet[1] -= rise
    // Anything else gets a normal jump, never a teleport up a wall.
    if (clear && hop) hop()
    return travel
  }
  // Onto the next step down, instead of falling off this one.
  function down () {
    if (sweep(1,-.0001)===0) return
    const drop = sweep(1,-1.01)
    if (drop<=-1.01 || !solid.slope?.(...sweep.hit) && !solid.step?.(...sweep.hit)) return
    feet[1] += drop
    lift -= drop
  }
  // In the air the difference fades, so a landing never jolts.
  function settle (seconds, standing) {
    // A spring that never overshoots, so the pace of a climb has no corners.
    const stiff = standing ? 25 : 17, pull = (drift+stiff*lift)*seconds, fade = Math.exp(-stiff*seconds)
    drift = (drift-stiff*pull)*fade
    lift = Math.max(-2.6,(lift+pull)*fade)
    if (lift>0) lift = sweep(1,lift)
    return lift
  }
  return { walk,down,settle,reset () { lift = drift = 0 },get lift () { return lift } }
}
