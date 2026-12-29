import { crater } from './lands.js'

// The volcano wakes about every eleven minutes. The clock and its place decide
// when, so everyone sharing a world feels it together, and only the host
// throws the bombs and pours the lava. TNT in the crater wakes it too. The
// ground rumbles for a minute, more and more, and a little longer while the land around is
// still being made. Then it opens with one enormous blast, whose ring runs out
// over the land.
const hourMs = 30000, cycle = 22, rumbles = 60000, patience = 6000, lasts = 27000
const warning = rumbles/hourMs, opening = 2500, seen = 440, near = 370
const news = { rumble:'🌋 The ground shakes · The volcano is waking',burst:'🌋 Eruption! · Watch for falling lava' }
const none = { ended:-Infinity }

export function makeVolcano (game,world,find,sound=()=>{}) {
  let next = 0, nextBoom = 0, nextFlow = 0, said = '', due = -Infinity, vent, ready = 0, wave, plume = none, first = 0
  // Hours into its cycle, for the volcano at a place.
  const phase = (hour,{x,z}) => {
    const n = Math.sin(x*12.9898+z*78.233)*43758.5453
    return (((hour+(n-Math.floor(n))*cycle)%cycle)+cycle)%cycle
  }
  function tell (stage,close,now) {
    if (stage===said) return
    said = stage
    if (close && news[stage]) game.gear.notice(news[stage],now)
  }
  // Where lava breaks out of the side: just below the rim, on one side only.
  function open (at) {
    const a = Math.random()*Math.PI*2, r = crater+6
    vent = [Math.round(at.x+Math.sin(a)*r),Math.round(at.z+Math.cos(a)*r)]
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
    if (!at || at.far>seen) { said = ''; vent = undefined; plume = none; return }
    // A guest hears of one that TNT woke by what flies out of it.
    if (game.guest && said!=='burst' && game.volley.shots.some(s => s.spell.id==='bomb' && s.gone<20)) due = now
    // How long ago it was due, or how long until then.
    const late = now-due<lasts ? now-due : (phase(hour,at)-warning)*hourMs
    const waking = late<0 || late<patience && said==='rumble' && !world.settled
    const erupts = !waking && late<lasts, stage = waking ? 'rumble' : erupts ? 'burst' : ''
    const y = game.ground(at.x,at.z)+1
    // Whoever comes by later has missed the start.
    if (erupts && said!=='burst' && late<patience+500) erupt([at.x,y,at.z],at.far,now)
    tell(stage,at.far<near,now)
    if (!stage) {
      plume = { ...plume,ended:Math.min(plume.ended,now) }
      vent = undefined
      return
    }
    if (plume.ended<now) plume = { p:[at.x+.5,y,at.z+.5],seed:Math.random()*100,n:1,born:now,ended:Infinity }
    // It builds from 0 to 1 while the ground rumbles.
    const build = Math.min(1,1+late/rumbles)
    plume.size = erupts ? 30 : 4+20*build
    if (now>=ready) {
      // One long low drone with the ground trembling, then a rumble now and then.
      ready = now+(waking ? 900-650*build : 3000)
      if (at.far<near) sound(waking ? 'quake' : 'rumble')
      game.impact?.([at.x,y,at.z],true,(Math.hypot(at.far,y-feet[1])+1)/(.95-.35*build))
    }
    if (waking) return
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
    if (vent && now>=nextFlow && world.loaded(...vent)) {
      nextFlow = now+300
      game.liquids.lava.add(vent[0],world.roof(...vent),vent[1],2)
    }
  }
  function struck (x,z,now) {
    const at = find?.(x,z)
    if (at && at.far<crater+2 && !said) due = now+rumbles
  }
  return { update,struck,get plume () { return plume },reset () { next = nextBoom = nextFlow = ready = first = 0; due = -Infinity; said = ''; vent = wave = undefined; plume = none } }
}
