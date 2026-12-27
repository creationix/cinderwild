// How much the picture may cost. Players choose in the Pause menu, apart from
// their world or character. `?graphics=` picks a level for one visit.
// Otherwise a small device or a headset starts on Classic and the rest on
// Beautiful, and a device that can't keep up steps down for the visit.
export const levels = {
  classic: { glow:false, clouds:false, fires:false, shadows:0, far:0, plants:.3, embers:1, shafts:false, mirror:false },
  beautiful: { glow:true, clouds:true, fires:true, shadows:1, far:448, plants:.75, embers:2, shafts:false, mirror:false },
  cinematic: { glow:true, clouds:true, fires:true, shadows:2, far:896, plants:1, embers:4, shafts:true, mirror:true }
}
const order = ['classic','beautiful','cinematic'], key = 'craft.graphics'

export function chosen (requested, saved, { tv, xr, cores, memory }) {
  if (levels[requested]) return requested
  if (levels[saved]) return saved
  return tv || xr || cores<=4 || memory<=4 ? 'classic' : 'beautiful'
}

let current
export function graphics () {
  if (current) return current
  let saved
  try { saved = localStorage.getItem(key) } catch {}
  const requested = new URLSearchParams(location.search).get('graphics')
  const level = chosen(requested,saved,{
    tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'), cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory })
  return current = { level, automatic:!levels[requested] && !levels[saved], ...levels[level] }
}

// The menu goes round Automatic and each level. Everything that draws reads
// the same object, so a change shows on the next frame.
export function nextGraphics () {
  const { level,automatic } = graphics()
  const next = automatic ? order[0] : order[order.indexOf(level)+1]
  try { next ? localStorage.setItem(key,next) : localStorage.removeItem(key) } catch {}
  if (next) return Object.assign(current,{ level:next,automatic:false },levels[next])
  const start = chosen(null,null,{ tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'),
    cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory })
  return Object.assign(current,{ level:start,automatic:true },levels[start])
}

// Two slow stretches in a row, about five seconds each, call for less. A
// pause, a hidden tab or a single hitch doesn't count.
export function makePace (slow = 24) {
  let last, elapsed = 0, frames = 0, strikes = 0
  return now => {
    const dt = now-last
    last = now
    if (!(dt>0 && dt<250)) return false
    elapsed += dt
    frames++
    if (elapsed<5000) return false
    strikes = elapsed/frames>slow ? strikes+1 : 0
    elapsed = frames = 0
    if (strikes<2) return false
    strikes = 0
    return true
  }
}
export function stepDown () {
  const { level,automatic } = graphics(), next = order[order.indexOf(level)-1]
  if (automatic && next) Object.assign(current,{ level:next },levels[next])
}
