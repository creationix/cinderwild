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
const order = ['classic','beautiful','cinematic'], key = 'craft.graphics', pixelsKey = 'craft.pixels', leanKey = 'craft.lean', slowKey = 'craft.slow1080'
// A television that needed 720p starts there for a week, then tries 1080p again.
const week = 6048e5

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
  let saved, pixels, plain, slow
  try { saved = localStorage.getItem(key); pixels = localStorage.getItem(pixelsKey); plain = localStorage.getItem(leanKey); slow = Date.now()-localStorage.getItem(slowKey)<week } catch {}
  const params = new URLSearchParams(location.search), requested = params.get('graphics')
  // `?lean` shows what a slow television sees, on any device.
  const shown = params.has('lean')
  const level = shown ? levels[requested] ? requested : 'classic' : chosen(requested,saved,{
    tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'), cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory, gpu })
  // The chips in most televisions draw simpler ground, unless the player chooses otherwise.
  const lean = shown || (plain==='true' ? true : plain==='false' ? false : document.body.classList.contains('tv') && small.test(gpu))
  // Such a television starts at 1080p. If that is still too many pixels for one,
  // it draws 720p, and no fewer, unless the player has chosen.
  const choice = pixels==='1080p' || pixels==='720p' ? pixels : 'auto'
  return current = { level, automatic:!levels[requested] && !levels[saved], lean, pixels:choice, sharp:choice==='720p' || choice==='auto' && lean && slow ? 2/3 : 1, ...levels[level] }
}

// The picture on a television goes round its own choice, 1080p and 720p.
export function nextPicture () {
  const next = { auto:'1080p', '1080p':'720p', '720p':'auto' }[graphics().pixels]
  Object.assign(current,{ pixels:next, sharp:next==='720p' ? 2/3 : 1 })
  try { localStorage.removeItem(slowKey); next==='auto' ? localStorage.removeItem(pixelsKey) : localStorage.setItem(pixelsKey,next) } catch {}
  globalThis.dispatchEvent?.(new Event('resize'))
}
// The plain picture is built into every shader, so choosing it loads the page again.
export function toggleLean () {
  try { localStorage.setItem(leanKey,String(!graphics().lean)) } catch {}
  const url = new URL(location.href)
  url.searchParams.delete('lean')
  location.href = url
}

// Phones pack two or three real pixels into each one a page counts. Above
// Classic a small screen draws more of them, up to `most` in all, until that
// proves too slow. On a large screen it would hardly show.
const most = 1.5e6
export function density (width, height, ratio = 1) {
  const { level,plain } = graphics(), scale = Math.min(ratio,Math.sqrt(most/(width*height)))
  return current.dense = level==='classic' || plain || scale<1.25 ? 1 : scale
}

// The menu goes round Automatic and each level. Everything that draws reads
// the same object, so a change shows on the next frame.
export function nextGraphics () {
  const { level,automatic } = graphics()
  const next = automatic ? order[0] : order[order.indexOf(level)+1]
  before = undefined
  current.sharp = current.pixels==='720p' ? 2/3 : 1
  current.plain = false
  try { next ? localStorage.setItem(key,next) : localStorage.removeItem(key) } catch {}
  const start = chosen(null,null,{ tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'),
    cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory, gpu })
  Object.assign(current,{ level:next || start,automatic:!next },levels[next || start])
  globalThis.dispatchEvent?.(new Event('resize'))
  return current
}

// Two slow stretches in a row, about five seconds each, call for less. A
// pause, a hidden tab or a single hitch doesn't count. Pixels go sooner than
// anything else, since that shows the least. A television keeps 1080p as long
// as it holds about thirty frames a second, which is what its viewers watch.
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
    strikes = mean>(current?.dense>1 ? 19 : current?.lean ? 32 : current?.level==='classic' ? 20 : slow) ? strikes+1 : 0
    elapsed = frames = 0
    if (strikes<2) return false
    strikes = 0
    return mean
  }
}
// Below Classic there are only fewer pixels to draw, whoever chose it. If that
// doesn't make frames any quicker, pixels weren't the trouble: put them back.
export function stepDown (ms) {
  const { level,automatic,dense,lean } = graphics(), next = order[order.indexOf(level)-1]
  // Whoever chose the picture keeps it.
  if (current.pixels!=='auto') return
  if (dense>1) {
    current.plain = true
    globalThis.dispatchEvent?.(new Event('resize'))
    return
  }
  if (next) {
    if (automatic) Object.assign(current,{ level:next },levels[next])
    return
  }
  // A television with a small chip goes no lower than Classic. If 1080p is
  // too many pixels for it, it draws 720p, and no fewer, unless the player has
  // chosen the picture.
  if (lean) {
    if (current.sharp>2/3) {
      current.sharp = 2/3
      try { localStorage.setItem(slowKey,Date.now()) } catch {}
      globalThis.dispatchEvent?.(new Event('resize'))
    }
    return
  }
  // Far fewer are only for a device that is still very slow.
  if (before===0 || before && ms<before*.93 && ms<=24) return
  current.sharp = !before ? .8 : ms<before*.93 ? .6 : 1
  before = before ? 0 : ms
  globalThis.dispatchEvent?.(new Event('resize'))
}
