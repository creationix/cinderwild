import { crater } from './lands.js'

// The volcano wakes about every eleven minutes. The clock and its place decide
// when, so everyone sharing a world feels it together, and only the host
// throws the bombs and pours the lava. TNT in the crater wakes it at once.
const cycle = 22, warning = .5, lasts = .9
const early = 26000

export function makeVolcano (game,world,find,sound=()=>{}) {
  let next = 0, nextFlow = 0, said = '', forced = 0, vent, ready = 0
  // Hours into its cycle, for the volcano at a place.
  const phase = (hour,{x,z}) => {
    const n = Math.sin(x*12.9898+z*78.233)*43758.5453
    return (((hour+(n-Math.floor(n))*cycle)%cycle)+cycle)%cycle
  }
  function tell (stage,near,now) {
    if (stage===said) return
    said = stage
    if (!stage || !near) return
    game.gear.notice(stage==='rumble' ? '🌋 The ground shakes · The volcano is waking' : '🌋 Eruption! · Watch for falling lava',now)
    sound('rumble')
  }
  // Where lava breaks out of the side: just below the rim, on one side only.
  function open (at) {
    const a = Math.random()*Math.PI*2, r = crater+6
    const x = Math.round(at.x+Math.sin(a)*r), z = Math.round(at.z+Math.cos(a)*r)
    if (world.loaded(x,z)) vent = [x,world.roof(x,z),z]
  }
  function update (now,hour,feet) {
    const at = feet && find?.(feet[0],feet[2])
    if (!at || at.far>220) { said = ''; vent = undefined; return }
    const p = phase(hour,at), erupts = now<forced || p>=warning && p<warning+lasts
    tell(erupts ? 'burst' : p<warning ? 'rumble' : '',at.far<130,now)
    if (!erupts) { vent = undefined; return }
    if (now>=ready) { ready = now+5000; if (at.far<130) sound('rumble') }
    if (game.guest || !world.loaded(at.x,at.z)) return
    if (!vent) { open(at); game.liquids.lava.stoke() }
    if (now>=next) {
      next = now+500+Math.random()*900
      const y = world.roof(at.x,at.z)
      game.booms.add([at.x,y+1,at.z],3,now,'fire')
      game.volley.toss([at.x+.5,y+2,at.z+.5],1)
    }
    if (vent && now>=nextFlow) {
      nextFlow = now+300
      const [x,y,z] = vent
      if (world.loaded(x,z)) game.liquids.lava.add(x,world.solid(x,y,z) ? world.roof(x,z) : y,z,2)
    }
  }
  function struck (x,z,now) {
    const at = find?.(x,z)
    if (at && at.far<crater+2) forced = Math.max(forced,now+early)
  }
  return { update,struck,reset () { next = nextFlow = forced = ready = 0; said = ''; vent = undefined } }
}
