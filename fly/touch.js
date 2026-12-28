// Starwright's floating stick geometry. Move the origin along on long
// drags and use a wider release threshold so sprint doesn't flicker.
export function pushStick (stick, x, y, radius, aim) {
  const dx = x-stick.cx, dy = y-stick.cy
  const length = Math.hypot(dx,dy)
  const reach = length/radius
  if (reach>1.85) {
    stick.cx += dx*(1-1.85/reach)
    stick.cy += dy*(1-1.85/reach)
  }
  const dead = aim ? .25 : .14
  const size = Math.max(0,Math.min(1,(reach-dead)/(1-dead)))
  stick.slow = !aim && size>0 && reach < (stick.slow ? .66 : .54)
  const scale = (stick.slow ? Math.min(1,size*2.2) : size)/(length || 1)
  stick.x = dx*scale
  stick.y = dy*scale
  stick.fast = !aim && reach >= (stick.fast ? 1.25 : 1.5)
}

// Rise and Lower have no stick to push past its ring. Sliding the finger
// off the pressed spot boosts instead, and sliding back ends it.
export function slideBoost (press, x, y) {
  const reach = Math.hypot(x-press.x,y-press.y)/press.size
  press.fast = reach >= (press.fast ? .45 : .6)
}

// In flight the Rise slider is analog: the finger's travel from where it
// landed, as lift from -1 to 1. A small dead zone keeps a tap at level, and
// the very ends boost.
export function liftOf (press, y) {
  const lift = Math.max(-1,Math.min(1,(press.y-y)/press.travel))
  press.lift = Math.abs(lift)<.08 ? 0 : lift
  press.fast = Math.abs(press.lift)>.95
  return press.lift
}

// Include the dashed sprint ring. Claim this pointer before tap/hold detection.
export function onMoveStick ({left,top,width,height},{clientX,clientY}) {
  return Math.hypot(clientX-left-width/2, clientY-top-height/2) <= width*.76
}

// Browsers only make a click from a touch that's alone on the screen. With a
// thumb on a stick, a tap on a button has to be clicked for it.
export function tapButtons () {
  const down = new Set()
  let press, clicked, until
  return event => {
    const { type,pointerId:id,timeStamp:now } = event
    if (type==='click') {
      // Should the browser click it after all, once is enough.
      if (event.isTrusted && now<until && clicked.contains(event.target)) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      return
    }
    if (type==='blur') return down.clear()
    if (event.pointerType!=='touch') return
    if (type==='pointerdown') {
      down.add(id)
      const button = event.target.closest('button')
      press = button && down.size>1 ? { id,button,x:event.clientX,y:event.clientY } : null
      return
    }
    down.delete(id)
    if (press?.id!==id) return
    const { button,x,y } = press
    press = null
    if (type!=='pointerup' || button.disabled || Math.hypot(event.clientX-x,event.clientY-y)>=14) return
    clicked = button
    until = now+500
    button.click()
  }
}

export function touchControls (canvas, playground, scene) {
  const get = id => document.getElementById(id)
  const body = document.body
  const held = new Map()
  const move = {el:get('move-stick')}, aim = {el:get('look-stick')}
  const jump = get('touch-jump'), sneak = get('touch-sneak')
  const touches = new Map()
  const holdTime = 260
  let locked = false
  let lastJump = -Infinity, jumped = false, toggle = false, flying, tap
  let active = matchMedia('(pointer:coarse)').matches && !body.classList.contains('tv')
  body.classList.toggle('touch',active)
  function stop (stick) {
    stick.id = null
    stick.x = stick.y = 0
    stick.fast = stick.slow = false
    stick.el.classList.remove('held','fast','slow')
    stick.el.style.removeProperty('left')
    stick.el.style.removeProperty('top')
    stick.el.firstElementChild.style.transform = ''
  }
  function lock (value) {
    locked=value
    if (flying) sneak.removeAttribute('aria-pressed')
    else sneak.setAttribute('aria-pressed',String(value))
    showSpeed(move)
  }
  function clear () {
    stop(move)
    stop(aim)
    for (const button of held.keys()) button.classList.remove('held','fast')
    jump.style.removeProperty('--lift')
    held.clear()
    lock(false)
    lastJump = -Infinity
    jumped = toggle = false
    touches.clear()
    tap = null
  }
  clear()
  function mode (enabled) {
    if (enabled===active) return
    clear()
    active=enabled
    body.classList.toggle('touch',active)
  }
  function start (stick,e) {
    if (stick.id!==null) return
    stick.id=e.pointerId
    stick.cx=e.clientX
    stick.cy=e.clientY
    stick.radius=stick.el.offsetWidth/2
    stick.el.classList.add('held')
    moveStick(stick,e)
  }
  function moveStick (stick,e) {
    pushStick(stick,e.clientX,e.clientY,stick.radius,stick===aim)
    const el=stick.el
    el.style.left=stick.cx+'px'
    el.style.top=stick.cy+'px'
    el.firstElementChild.style.transform='translate('+stick.x*stick.radius+'px,'+stick.y*stick.radius+'px)'
    if (stick===aim) el.classList.toggle('held',!!(stick.x || stick.y))
    else showSpeed(stick)
  }
  function showSpeed (stick) {
    stick.el.classList.toggle('fast',stick.fast && !locked)
    stick.el.classList.toggle('slow',stick.id!==null && !flying && (locked || stick.slow))
  }
  const tapButton = tapButtons()
  for (const event of ['pointerdown','pointerup','pointercancel','click','blur']) window.addEventListener(event,tapButton,true)
  window.addEventListener('pointerdown', e=>{
    if (e.pointerType==='mouse') return mode(false)
    if (e.pointerType!=='touch') return
    mode(true)
    const el=e.target.closest('#touch-actions button') || e.target
    if (el!==canvas && el!==jump && el!==sneak) return
    if (playground.blocked()) return
    scene.unlockAudio?.()
    e.preventDefault()
    el.setPointerCapture(e.pointerId)
    if (el===canvas) {
      if (onMoveStick(move.el.getBoundingClientRect(),e)) start(move,e)
      else touches.set(e.pointerId, {
        pointerId:e.pointerId, start:e.timeStamp, clientX:e.clientX, clientY:e.clientY,
        x:e.clientX, y:e.clientY
      })
      return
    }
    if (held.has(el)) return
    if (el===sneak && !flying) lock(!locked)
    // In flight the Rise button is a slider: how far the finger has moved from
    // where it landed, up to rise and down to lower. Its travel is the top arrow's height.
    held.set(el,{id:e.pointerId,x:e.clientX,y:e.clientY,size:el.offsetWidth || 64,fast:false,lift:0,travel:el.firstElementChild?.offsetHeight || 0})
    el.classList.add('held')
    if (el===jump) {
      toggle=e.timeStamp-lastJump<=300 && scene.blast.gear.flight
      lastJump=toggle ? -Infinity : e.timeStamp
      jumped=!toggle
    }
  },true)
  // A keyboard or mouse on a tablet puts the touch controls away until the next touch.
  window.addEventListener('keydown',e=>{
    if (/^(Key|Digit|Space|Shift|Control|Arrow)/.test(e.code) && !playground.blocked()) mode(false)
  })
  window.addEventListener('pointermove',e=>{
    if (e.pointerType==='mouse') return mode(false)
    const finger = touches.get(e.pointerId)
    if (finger) {
      finger.x=e.clientX
      finger.y=e.clientY
      if (finger.holding || Math.hypot(finger.x-finger.clientX,finger.y-finger.clientY)<10) return
      // A drag owns its stick until release, even if it returns to the origin.
      touches.delete(e.pointerId)
      start(finger.clientX<innerWidth/2 ? move : aim,finger)
    }
    for (const [button,press] of held) if (press.id===e.pointerId) {
      if (button===jump && flying) button.style.setProperty('--lift',liftOf(press,e.clientY))
      else slideBoost(press,e.clientX,e.clientY)
      button.classList.toggle('fast',press.fast && !!flying)
    }
    if (move.id===e.pointerId) moveStick(move,e)
    if (aim.id===e.pointerId) moveStick(aim,e)
  })
  function end (e) {
    const finger = touches.get(e.pointerId)
    if (finger) {
      touches.delete(e.pointerId)
      if (e.type==='pointerup' && !finger.holding && e.timeStamp-finger.start<holdTime &&
          Math.hypot(e.clientX-finger.clientX,e.clientY-finger.clientY)<10) tap=finger
    }
    for (const stick of [move,aim]) if (stick.id===e.pointerId) stop(stick)
    for (const [button,press] of held) if (press.id===e.pointerId) {
      held.delete(button)
      button.classList.remove('held','fast')
      button.style.removeProperty('--lift')
    }
  }
  for (const event of ['pointerup','pointercancel','lostpointercapture']) window.addEventListener(event,end)
  window.addEventListener('blur',clear)
  window.addEventListener('resize',clear)
  document.addEventListener('visibilitychange',clear)
  get('touch-pause').onclick=()=>{
    playground.pause()
  }
  const input={}
  read.clear=clear
  return read
  function read (pad,now,flight) {
    if (active && (pad.x || pad.z || pad.lookX || pad.lookY || pad.mine || pad.use || pad.jump || pad.inventory || pad.craft || pad.pause || pad.step || pad.navigate || pad.confirm || pad.cancel || pad.camera)) mode(false)
    if (!active) return pad
    if (playground.blocked()) clear()
    if (flight!==flying) {
      flying=flight
      lock(false)
      // In flight one slider on the right rises and lowers; the left thumb stays on the move stick.
      body.classList.toggle('flight',flight)
      jump.innerHTML=flight?'<b>▲</b><b>▼</b>':'Jump'
      jump.setAttribute('aria-label',flight?'Slide up to rise, down to lower':'Jump')
      sneak.textContent=flight?'Lower':'Sneak'
    }
    Object.assign(input,pad)
    input.touch=true
    input.x=move.x
    input.z=-move.y
    input.fast=(move.fast && !locked) || (flight && [...held.values()].some(press=>press.fast))
    input.lookX=aim.x*Math.abs(aim.x)
    input.lookY=aim.y*Math.abs(aim.y)
    input.lift=flying ? held.get(jump)?.lift || 0 : Number(held.has(jump))
    input.sneak=!flight && (locked || move.slow)
    const finger = tap || touches.values().next().value
    if (finger && !tap && now-finger.start>=holdTime) finger.holding=true
    input.finger=finger
    input.mine=!!finger?.holding
    input.use=!!tap
    tap=null
    input.jump=jumped
    input.toggle=toggle
    jumped=toggle=false
    return input
  }
}
