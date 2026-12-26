// Initial click captures. An explicit release keeps the cursor free until M
// or the button requests capture again. Menus only suspend that choice.
export function mouseLook (canvas, { change, lost, clear, blocked } = {}) {
  const button = document.getElementById('mouse-mode')
  // Some browsers offer capture but don't have it: Chrome on Android before 144
  // answers UnknownError. There the cursor hides and its movement steers.
  let steering = false, unsupported = false
  const edge = {x:0,y:0}
  const held = () => document.pointerLockElement === canvas
  const locked = () => steering || held()
  function steer (on) {
    // The Android app can capture the mouse itself. It answers through nativeMouse.
    if (on!==steering) window.CraftMouse?.capture(on)
    steering = on
    edge.x = edge.y = 0
    document.body.classList.toggle('steering',on)
  }
  function release () {
    steer(false)
    if (held()) document.exitPointerLock()
  }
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
      : pending ? 'Capturing mouse…' : steering ? 'Mouse look · M for the cursor' : locked() ? 'Mouse captured · M to release'
      : refused ? 'Mouse capture refused · '+reason+' · M to retry'
      : free ? 'Free cursor · M to capture' : 'Capture mouse · M'
    button.title = locked() ? 'Press M to use the cursor' : 'Click or press M to capture the mouse'
    change?.()
  }
  function failed (error) {
    if (locked() || !pending) return
    pending = false
    clearTimeout(timer)
    reason = error?.name || 'no answer'
    if (!error || reason==='UnknownError') {
      unsupported = true
      if (!suspended && desktop) steer(true)
      return display()
    }
    free = true
    // Goes with the play log, when that's shared.
    if (++refused===1) window.reportError?.(new Error('Mouse capture: '+reason+' '+(error?.message || '')))
    display()
  }
  function capture () {
    if (locked() || pending || !canvas.requestPointerLock || blocked?.()) return
    clear?.()
    free = false
    if (unsupported) {
      steer(true)
      return display()
    }
    pending = true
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
      release()
      display()
    } else capture()
  }
  function suspend () {
    clear?.()
    if (!suspended) restore = locked() || pending
    suspended = true
    release()
    display()
  }
  function resume (allow = true) {
    suspended = false
    if (restore && allow && desktop) capture()
    restore = false
    display()
  }
  // The promise, where there is one, also says why. Let it answer first.
  document.addEventListener('pointerlockerror', () => setTimeout(() => failed({name:'pointerlockerror'}),50))
  document.addEventListener('pointerlockchange', () => {
    pending = false
    const previous = active
    active = held()
    clearTimeout(timer)
    if (active) {
      refused = 0
      free = false
      unsupported = false
      steer(false)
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
      if (!desktop) steer(false)
      display()
    }
  },true)
  // A mouse connected during play shows itself by moving.
  window.addEventListener('pointermove',e=>{
    if (steering) {
      // A cursor stopped by the edge of the screen still pushes the view round.
      const push = at => Math.sign(at)*Math.max(0,Math.abs(at)-.94)/.06
      edge.x = push(e.clientX*2/(innerWidth-1)-1)
      edge.y = push(e.clientY*2/(innerHeight-1)-1)
    }
    if (e.pointerType!=='mouse' || desktop) return
    desktop = true
    display()
  })
  if (window.CraftMouse) window.nativeMouse = (type,a,b) => {
    if (!steering) return
    if (type==='move') document.dispatchEvent(new MouseEvent('mousemove',{movementX:a,movementY:b}))
    else if (type==='wheel') canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:a,bubbles:true,cancelable:true}))
    else canvas.dispatchEvent(new PointerEvent(type,{pointerType:'mouse',button:a,bubbles:true,cancelable:true}))
  }
  document.documentElement.addEventListener('mouseleave',() => { edge.x = edge.y = 0 })
  button.hidden = !desktop
  return { locked, edge, capture, suspend, resume, display, get free () { return free } }
}
