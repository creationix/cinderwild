import { crater, craterFloor } from './lands.js'

// The volcano wakes about every eleven minutes. The clock and its place decide
// when, so everyone sharing a world feels it together, and only the host
// throws the bombs and pours the lava. TNT in the crater wakes it at once.
// It opens with one enormous blast, whose ring runs out over the land.
const cycle = 22, warning = .5, lasts = .9
const early = 26000, opening = 2500, seen = 440, near = 370

export function makeVolcano (game,world,find,sound=()=>{}) {
  let next = 0, nextBoom = 0, nextFlow = 0, said = '', forced = 0, vent, ready = 0, wave, plume, first = 0
  // Hours into its cycle, for the volcano at a place.
  const phase = (hour,{x,z}) => {
    const n = Math.sin(x*12.9898+z*78.233)*43758.5453
    return (((hour+(n-Math.floor(n))*cycle)%cycle)+cycle)%cycle
  }
  function tell (stage,close,now) {
    if (stage===said) return
    said = stage
    if (!stage || !close) return
    game.gear.notice(stage==='rumble' ? '🌋 The ground shakes · The volcano is waking' : '🌋 Eruption! · Watch for falling lava',now)
    sound('rumble')
  }
  // Where lava breaks out of the side: just below the rim, on one side only.
  function open (at) {
    const a = Math.random()*Math.PI*2, r = crater+6
    const x = Math.round(at.x+Math.sin(a)*r), z = Math.round(at.z+Math.cos(a)*r)
    if (world.loaded(x,z)) vent = [x,world.roof(x,z),z]
  }
  function erupt ([x,y,z],far,now) {
    first = now+opening
    game.booms.add([x,y+11,z],34,now,'fire',.3)
    // The bang gets there with the ring.
    wave = { at:now+far*18,p:[x,y,z] }
  }
  function update (now,hour,feet) {
    const at = feet && find?.(feet[0],feet[2])
    if (wave && now>=wave.at) {
      game.impact?.(wave.p,true,seen)
      sound('eruption')
      wave = undefined
    }
    if (!at || at.far>seen) { said = ''; vent = plume = undefined; return }
    // A guest hears of one that TNT woke by what flies out of it.
    if (game.guest && game.volley.shots.some(s => s.spell.id==='bomb' && !s.done)) forced = now+3000
    const p = phase(hour,at), erupts = now<forced || p>=warning && p<warning+lasts, stage = erupts ? 'burst' : p<warning ? 'rumble' : ''
    const y = world.loaded(at.x,at.z) ? world.roof(at.x,at.z) : (game.ground?.(at.x,at.z) ?? craterFloor)+1, top = [at.x+.5,y,at.z+.5]
    // Whoever comes by later has missed the start.
    if (erupts && said!=='burst' && (now<forced || p<warning+.1)) erupt([at.x,y,at.z],at.far,now)
    tell(stage,at.far<near,now)
    if (stage) {
      if (!plume || plume.ended<now) plume = { seed:Math.random()*100,n:1,born:now }
      Object.assign(plume,{ p:top,size:erupts ? 30 : 8,ended:Infinity })
    } else if (plume?.ended>now) plume.ended = now
    if (!erupts) { vent = undefined; return }
    if (now>=ready) { ready = now+3000; if (at.far<near) sound('rumble') }
    if (now>=nextBoom) {
      nextBoom = now+900+Math.random()*700
      game.booms.add([at.x,y+2,at.z],7,now,'fire')
    }
    // About forty a second, and far more in the first moments.
    next = Math.max(next,now-150)
    for (;now>=next;next += now<first ? 10 : 12+Math.random()*24) game.volley.toss([at.x+.5,y+2,at.z+.5],Math.random()<.06 && !game.guest ? 'bomb' : 'clot')
    if (game.guest) return
    // Lava flies even when the crater is too far off to be live ground.
    if (!vent && world.loaded(at.x,at.z)) { open(at); game.liquids.lava.stoke() }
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
  return { update,struck,get plume () { return plume },reset () { next = nextBoom = nextFlow = forced = ready = first = 0; said = ''; vent = wave = plume = undefined } }
}
