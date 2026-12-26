// Initial click captures. An explicit release keeps the cursor free until M
// or the button requests capture again. Menus only suspend that choice.
export function mouseLook (canvas, { change, lost, clear, blocked } = {}) {
  const button = document.getElementById('mouse-mode')
  const locked = () => document.pointerLockElement === canvas
  let desktop = matchMedia('(any-pointer:fine)').matches
  let free = !canvas.requestPointerLock
  // Refusals in a row. The browser may refuse one click, such as just after
  // Escape, and take the next, so a few more clicks ask again.
  let refused = 0, reason = '', timer
  let pending = false, active = false, suspended = false, restore = false
  function display () {
    button.hidden = !desktop || suspended
    button.setAttribute('aria-pressed',String(locked()))
    button.textContent = !canvas.requestPointerLock ? 'Free cursor · Drag to look'
      : pending ? 'Capturing mouse…' : locked() ? 'Mouse captured · M to release'
      : refused ? 'Mouse capture refused · '+reason+' · M to retry'
      : free ? 'Free cursor · M to capture' : 'Capture mouse · M'
    button.title = locked() ? 'Press M to use the cursor' : 'Click or press M to capture the mouse'
    change?.()
  }
  function failed (error) {
    if (locked() || !pending) return
    pending = false
    clearTimeout(timer)
    free = true
    reason = error?.name || 'no answer'
    // Goes with the play log, when that's shared.
    if (++refused===1) window.reportError?.(new Error('Mouse capture: '+reason+' '+(error?.message || '')))
    display()
  }
  function capture () {
    if (locked() || pending || !canvas.requestPointerLock || blocked?.()) return
    clear?.()
    pending = true
    free = false
    display()
    clearTimeout(timer)
    timer = setTimeout(failed,2000)
    try { canvas.requestPointerLock()?.catch(failed) } catch (error) { failed(error) }
  }
  function toggle () {
    if (blocked?.() || pending) return
    desktop = true
    refused = 0
    clear?.()
    if (locked()) {
      free = true
      document.exitPointerLock()
    } else capture()
  }
  function suspend () {
    clear?.()
    if (!suspended) restore = locked() || pending
    suspended = true
    if (locked()) document.exitPointerLock()
    display()
  }
  function resume (allow = true) {
    suspended = false
    if (restore && allow && desktop) capture()
    restore = false
    display()
  }
  // The promise, where there is one, also says why. Let it answer first.
  document.addEventListener('pointerlockerror', () => setTimeout(failed))
  document.addEventListener('pointerlockchange', () => {
    pending = false
    const previous = active
    active = locked()
    clearTimeout(timer)
    if (active) {
      refused = 0
      free = false
    }
    if (active && suspended) document.exitPointerLock()
    if (!active && previous) {
      clear?.()
      if (!suspended && !free && lost) {
        lost()
        restore = true
      }
    }
    display()
  })
  window.addEventListener('keydown', e => {
    if (e.code !== 'KeyM' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || blocked?.()) return
    e.preventDefault()
    toggle()
  })
  button.onclick = () => { button.blur(); toggle() }
  window.addEventListener('pointerdown',e=>{
    if (e.pointerType==='mouse' && refused && refused<4) free = !canvas.requestPointerLock
    if (e.pointerType && desktop !== (e.pointerType==='mouse')) {
      desktop = e.pointerType==='mouse'
      display()
    }
  },true)
  // A mouse connected during play shows itself by moving.
  window.addEventListener('pointermove',e=>{
    if (e.pointerType!=='mouse' || desktop) return
    desktop = true
    display()
  })
  button.hidden = !desktop
  return { locked, capture, suspend, resume, display, get free () { return free } }
}
