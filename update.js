const updates = window.appUpdate
const keep = () => navigator.serviceWorker?.register('/_revision/sw.js?skip=tests/,schematics/weights/,landing/clips/', { scope: '/' }).catch(() => {})
// Keeping the game for offline play fetches hundreds of files. In Safari the
// main page's first clip would wait behind them all, so it goes first.
const clip = document.querySelector('.first video')
if (clip) {
  clip.addEventListener('canplaythrough', keep, { once: true })
  setTimeout(keep, 8000)
} else keep()

/** Whether someone is in the middle of something a reload would interrupt. The app says. */
let busy = () => false
/** @param {() => boolean} check */
export function setBusy (check) { busy = check }

/** Reloads to the new version now, if there is one. For a "new version" control. Safe to call again: it's one reload. */
let reloading = false
export function updateNow () {
  if (!updates?.waiting || reloading) return
  reloading = true
  void updates.reload()
}

/** Reloads to the new version if there is one, and nobody's in the middle of anything. */
export function updateWhenIdle () {
  if (!busy()) updateNow()
}
updates?.addEventListener('updatefound', updateWhenIdle)
