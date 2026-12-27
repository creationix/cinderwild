// How much the picture may cost. Players choose in the Pause menu, apart from
// their world or character. `?graphics=` picks a level for one visit.
// Otherwise a small device or a headset starts on Classic and the rest on
// Beautiful, and a device that can't keep up steps down for the visit.
export const levels = {
  classic: { glow:false, clouds:false, fires:3, shadows:0, round:2, far:0, plants:.3, embers:1, shafts:false },
  beautiful: { glow:true, clouds:true, fires:8, shadows:1, round:4, far:448, plants:.75, embers:2, shafts:false },
  cinematic: { glow:true, clouds:true, fires:8, shadows:2, round:5, far:896, plants:1, embers:4, shafts:true }
}
// Graphics chips that run hot on anything more, however many cores sit beside them.
const small = /Mali-(T|G[35]\d\b|G6[18]\b)|Adreno\D*([345]\d\d|6[01]\d)\b|PowerVR/
const order = ['classic','beautiful','cinematic'], key = 'craft.graphics'

export function chosen (requested, saved, { tv, xr, cores, memory, gpu }) {
  if (levels[requested]) return requested
  if (levels[saved]) return saved
  return tv || xr || cores<=4 || memory<=4 || small.test(gpu) ? 'classic' : 'beautiful'
}

// Plain cubes, or rounded shapes for those who ask for them.
export const shapes = { cubes:true }
try { shapes.cubes = localStorage.getItem('craft.cubes')!=='false' } catch {}
export function toggleShapes () {
  shapes.cubes = !shapes.cubes
  try { localStorage.setItem('craft.cubes',shapes.cubes) } catch {}
}

// `before` is how long a frame took when pixels were last cut.
let current, gpu, before
// Call before the first use of `graphics`, so the first level suits the chip.
export function rate (gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : ''
}
export function graphics () {
  if (current) return current
  let saved
  try { saved = localStorage.getItem(key) } catch {}
  const requested = new URLSearchParams(location.search).get('graphics')
  const level = chosen(requested,saved,{
    tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'), cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory, gpu })
  return current = { level, automatic:!levels[requested] && !levels[saved], ...levels[level] }
}

// The menu goes round Automatic and each level. Everything that draws reads
// the same object, so a change shows on the next frame.
export function nextGraphics () {
  const { level,automatic } = graphics()
  const next = automatic ? order[0] : order[order.indexOf(level)+1]
  before = undefined
  current.sharp = 1
  globalThis.dispatchEvent?.(new Event('resize'))
  try { next ? localStorage.setItem(key,next) : localStorage.removeItem(key) } catch {}
  if (next) return Object.assign(current,{ level:next,automatic:false },levels[next])
  const start = chosen(null,null,{ tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'),
    cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory, gpu })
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
    const mean = elapsed/frames
    strikes = mean>slow ? strikes+1 : 0
    elapsed = frames = 0
    if (strikes<2) return false
    strikes = 0
    return mean
  }
}
// Below Classic there are only fewer pixels to draw, whoever chose it. If that
// doesn't make frames any quicker, pixels weren't the trouble: put them back.
export function stepDown (ms) {
  const { level,automatic } = graphics(), next = order[order.indexOf(level)-1]
  if (next) {
    if (automatic) Object.assign(current,{ level:next },levels[next])
    return
  }
  if (before===0) return
  current.sharp = !before ? .8 : ms<before*.93 ? .6 : 1
  before = before ? 0 : ms
  globalThis.dispatchEvent?.(new Event('resize'))
}
