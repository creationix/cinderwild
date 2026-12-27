import { shapes } from './graphics.js'

// Walking on the land. It is drawn as smooth slopes but stands in steps, so
// whoever walks it takes each step without a hop, and `lift` says how far above
// or below the feet the slope is, for the body and the eyes to follow.
export function makeTread (solid, feet, sweep) {
  let lift = 0, drift = 0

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
    // Feet stand on cubes where those show.
    if (shapes.cubes) return 0
    const base = Math.round(feet[1]), i = Math.floor(feet[0]), j = Math.floor(feet[2])
    // The feet stand on the highest step they touch. Measure from the ground
    // under the middle instead, which is lower on the way up.
    const own = solid.slope && Math.abs(feet[1]-base)<.01 ? top(i,j,base,2) : undefined
    // Past the edge of a cliff, a treetop or a wall, the ground below isn't
    // what holds them.
    if (own===undefined || own<-1 || own<0 && (sweep(1,-.001)===-.001 || !solid.slope(...sweep.hit))) return 0
    let sum = own
    for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) {
      const wide = Math.min(feet[0]+1,i+a+1)-Math.max(feet[0]-1,i+a), deep = Math.min(feet[2]+1,j+b+1)-Math.max(feet[2]-1,j+b)
      sum += (top(i+a,j+b,base+own,a && b ? 2 : 1) ?? 0)*wide*deep/4
    }
    // A wide body can stand by one corner, far above the ground under its middle.
    return Math.max(-1.5,sum)
  }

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
    const goal = standing ? slope() : 0, stiff = standing ? 25 : 17
    const pull = (drift+stiff*(lift-goal))*seconds, fade = Math.exp(-stiff*seconds)
    drift = (drift-stiff*pull)*fade
    lift = Math.max(-2.6,goal+(lift-goal+pull)*fade)
    if (lift>0) lift = sweep(1,lift)
    return lift
  }
  return { walk,down,settle,reset () { lift = drift = 0 },get lift () { return lift } }
}
