import { resizeView } from '../libs/gl.js'
import { dying, farewell, topple } from '../libs/defeat.js'
import { followCamera, facing } from './camera.js'
import { controls } from './playground.js'
import { touchControls } from './touch.js'
import { makeGamepad } from './gamepad.js'
import { makePlayer, moveSpeed, cruise, wakeHeat } from '../libs/player.js'
import makeScene from '../libs/scene.js'
import { graphics, nextGraphics, nextPicture, toggleLean } from '../libs/graphics.js'
import * as mat4 from '../vendor/gl-matrix-3.3.0/mat4.js'
import * as vec3 from '../vendor/gl-matrix-3.3.0/vec3.js'
import * as quat from '../vendor/gl-matrix-3.3.0/quat.js'
import { setBusy, updateWhenIdle } from '../update.js'
import { keepAwake, preventBrowserZoom, watchUpdates } from '../phone.js'

preventBrowserZoom()
keepAwake()
watchUpdates()
document.getElementById('top').prepend(document.getElementById('update'))
setBusy(() => document.visibilityState === 'visible' || !!document.querySelector('#players:not([hidden])'))

const canvas = document.createElement('canvas')
document.body.appendChild(canvas)

/** @type {number} Width of viewport in pixels */
let width
/** @type {number} Height of viewport in pixels */
let height
const tv = document.body.classList.contains('tv')
const ctx = canvas.getContext('webgl2', {
  antialias: !tv
})
if (!ctx) throw new Error('Problem getting webgl2 context')
const gl = ctx

const P = mat4.create()
const V = mat4.create()


makeScene(gl).then(scene => {
  if (!scene) return
  // Auto resize canvas to fit in the window and have proper perspective.
  function resize() {
    width = window.innerWidth
    height = window.innerHeight
    resizeView(gl,width,height,tv)
  }
  window.onresize = resize
  resize()

  // Linked players host automatically. Unlinked players can still invite
  // someone by code without listing their world in a family account.
  const invite = document.querySelector('#host-code')
  async function hostByCode () {
    invite.disabled = true
    try {
      await scene.host()
      invite.hidden = true
    } catch {
      invite.textContent = 'Could not host · Retry'
      invite.hidden = false
    } finally { invite.disabled = false }
  }
  scene.account.then(({owner,offline}) => {
    if (scene.coop || offline) return
    if (owner) hostByCode()
    else invite.hidden = false
  })
  invite.onclick = hostByCode
  if (scene.tour) {
    const {visit,visits,land,next,city}=scene.tour
    const nav=document.createElement('nav')
    nav.setAttribute('aria-label',city ? 'City tour' : 'Village tour')
    nav.textContent=(city ? 'City ' : 'Village ')+visit+' of '+visits+' · Edits are temporary'
    function link (name,key,value) {
      const a=document.createElement('a'),url=new URL(location.href)
      url.searchParams.set(key,value)
      if (key==='village' && url.searchParams.get('at')==='roofs') url.searchParams.set('at','air')
      a.textContent=name
      a.href=url.href
      return a
    }
    const views=document.createElement('div')
    const at=new URL(location.href).searchParams.get('at') || 'air'
    if (city) views.className='city-views'
    const cameras=city ? [['street','Docks'],['air','Overlook'],['roofs','Roofs'],['map','Square']] :
      [['street','Market'],['air','Rooftops'],['map','Street plan']]
    for (const [view,label] of cameras) {
      const a=link(label,'at',view)
      if (at===view) a.setAttribute('aria-current','page')
      views.append(a)
    }
    const invent=document.createElement('a')
    invent.textContent='Invent a house in the workshop'
    invent.href='/schematics/?invent=local&land='+land.id
    nav.append(views,link(city ? 'Another underground city →' : 'Another village in this land →','visit',visit%visits+1),
      link('Visit '+next.name.toLowerCase()+' →','village',next.id),invent)
    document.getElementById('resume').after(nav)
  }
  const resume = scene.state?.resume
  const playground = controls(canvas, scene, onDrag)
  const follow = followCamera(scene.solid)
  let face = facing()
  const camera = document.querySelector('#camera')
  let third = resume?.desktop?.third ?? (!scene.tour && !new URLSearchParams(location.search).has('first'))
  function describeCamera () {
    camera.setAttribute('aria-pressed', String(third))
    camera.title = (third ? 'Switch to first person' : 'Switch to third person') + ' · V or F5'
  }
  function switchView () {
    third = !third
    describeCamera()
  }
  describeCamera()
  camera.onclick = e => {
    e.stopPropagation()
    switchView()
    camera.blur()
  }
  const survival = () => !!scene.blast.gear.survival
  const course = cruise()
  const canFly = () => scene.blast.gear.flight
  function toggleFlight () {
    flying = scene.blast.gear.toggleFlight(flying,scene.blast.now)
  }
  let flying = canFly() && (resume?.flying ?? !survival())
  let groundedMode = survival()
  function jump () {
    if (!flying) player.queueJump()
  }
  const move = {
    ShiftLeft: 0,
    ShiftRight: 0,
    Space: 0,
    KeyW: 0,
    KeyA: 0,
    KeyS: 0,
    KeyD: 0,
    get z() { return move.KeyW - move.KeyS },
    get x() { return move.KeyA - move.KeyD },
    get y() { return Number(!!(move.ShiftLeft || move.ShiftRight)) - move.Space },
    // The door of a home is on the +Z side.
    rotateY: resume?.desktop?.yaw ?? scene.tour?.yaw ?? 180,
    rotateX: resume?.desktop?.pitch ?? scene.tour?.pitch ?? -10
  }

  const keys = Object.keys(move).filter(key => /^(Key|Shift|Space)/.test(key))
  // Browser shortcuts can only be captured in app-requested fullscreen.
  // Leave Escape and other browser controls available.
  const fullscreen = document.getElementById('fullscreen')
  function syncFullscreen () {
    const active = !!document.fullscreenElement
    fullscreen.firstChild.data = active ? 'Exit fullscreen' : 'Fullscreen'
    if (!active) navigator.keyboard?.unlock?.()
    else navigator.keyboard?.lock?.(['KeyW']).catch(() => {})
  }
  if (document.fullscreenEnabled) {
    fullscreen.hidden = false
    fullscreen.onclick = () => {
      const change = document.fullscreenElement
        ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      change.catch(() => { fullscreen.textContent = 'Fullscreen unavailable' })
    }
    document.addEventListener('fullscreenchange',syncFullscreen)
    // Android keeps an app as it was installed, so an older one still has its
    // status bar. The first touch puts it away.
    if (!('standalone' in navigator) && matchMedia('(display-mode: standalone) and (pointer: coarse)').matches)
      window.addEventListener('pointerup',() => document.documentElement.requestFullscreen().catch(() => {}),{ once:true })
  }

  const sprintLabel = document.getElementById('sprint')
  let ctrl = false
  let lastSpace = -Infinity
  function releaseKeys () {
    for (const key of keys) move[key] = 0
    lastSpace = -Infinity
    ctrl = false
    if (!sprintLabel.hidden) sprintLabel.hidden = true
  }
  window.onkeydown = evt => {
    if (playground.blocked() || evt.altKey || evt.metaKey) return
    // Control may already be held when focus returns or a menu closes.
    // Refresh the modifier even on repeated movement keys.
    ctrl = evt.ctrlKey || evt.key === 'Control'
    if (evt.code === 'KeyF' && !evt.ctrlKey && !evt.repeat && document.fullscreenEnabled) {
      fullscreen.click()
      return
    }
    if (evt.code === 'F1') {
      evt.preventDefault()
      if (!evt.repeat) setPhoto(!photo)
      return
    }
    if (evt.code === 'F5' || evt.code === 'KeyV') {
      evt.preventDefault()
      if (!evt.repeat) switchView()
      return
    }
    if (scene.blast.morning?.asking && /^(Space|Enter|NumpadEnter)$/.test(evt.code)) {
      evt.preventDefault()
      if (!evt.repeat) confirmed = true
      return
    }
    if (typeof move[evt.code] !== 'number') return
    evt.preventDefault()
    if (evt.repeat) return
    move[evt.code] = 1
    if (evt.code === 'Space') {
      if (canFly() && evt.timeStamp - lastSpace <= 300) {
        toggleFlight()
        lastSpace = -Infinity
      } else {
        lastSpace = evt.timeStamp
        jump()
      }
    }
  }
  window.onkeyup = evt => {
    ctrl = evt.ctrlKey
    if (typeof move[evt.code] !== 'number') return
    move[evt.code] = 0
  }

  /**
   * @param {number} mx
   * @param {number} my
   */
  function onDrag(mx, my) {
    move.rotateY = ((move.rotateY - mx * 0.4) % 360 + 360) % 360
    move.rotateX = Math.max(-90, Math.min(90, move.rotateX - my * 0.5))
  }

  const gamepad = makeGamepad(document.getElementById('gamepad'))

  const touch = touchControls(canvas,playground,scene)
  const jumpSetting = document.getElementById('auto-jump')
  let autoJump = true
  try {
    const saved = localStorage.getItem('craft.autoJump')
    if (saved !== null) autoJump = saved === 'true'
  } catch {}
  function showJumpSetting () {
    jumpSetting.textContent = 'Auto-jump · '+(autoJump ? 'On' : 'Off')
    jumpSetting.setAttribute('aria-pressed',String(autoJump))
  }
  jumpSetting.onclick = () => {
    autoJump = !autoJump
    try { localStorage.setItem('craft.autoJump',String(autoJump)) } catch {}
    showJumpSetting()
  }
  showJumpSetting()
  const look = document.getElementById('graphics'), pause = document.getElementById('pause')
  function showGraphics () {
    const { level,automatic } = graphics(), name = level[0].toUpperCase()+level.slice(1)
    look.textContent = 'Graphics · '+(automatic ? 'Automatic ('+name+')' : name)
  }
  // On a television the picture is its own choice, 1080p or 720p.
  const picture = document.getElementById('picture'), plain = document.getElementById('plain')
  const showPicture = () => {
    const { pixels, sharp } = graphics()
    picture.hidden = !tv
    picture.textContent = 'Picture · ' + (pixels==='auto' ? 'Automatic (' + (sharp>2/3 ? '1080p' : '720p') + ')' : pixels)
    picture.ariaPressed = pixels!=='auto'
  }
  picture.onclick = () => { nextPicture(); showPicture() }
  // The plain picture is built into every shader, so choosing it loads the page again.
  const showPlain = () => {
    plain.textContent = 'Plain picture · ' + (graphics().lean ? 'On' : 'Off')
    plain.title = graphics().lean ? '' : 'Loads the world again'
  }
  plain.onclick = toggleLean
  showPicture()
  showPlain()
  look.onclick = () => { nextGraphics(); showGraphics() }
  pause.addEventListener('toggle',() => { showGraphics(); showPicture() })
  showGraphics()
  // Clear the screen for a picture. F1 or Pause brings the controls back.
  let photo = false
  function setPhoto (on) {
    photo = on
    document.body.classList.toggle('photo',on)
  }
  document.getElementById('photo').onclick = () => { setPhoto(true); document.getElementById('resume').click() }
  pause.addEventListener('toggle',e => { if (e.newState==='open') setPhoto(false) })

  window.addEventListener('blur', releaseKeys)

  let time = performance.now(), playTime = time
  let pace = 0

  const seat = scene.blast.coop?.seat || 0
  const spawn = at => makePlayer(scene.solid,...at || scene.wake(seat),0)
  let player = resume ? makePlayer(scene.solid,...resume.feet,resume.velocity) : spawn()
  if (scene.state) scene.state.capture = () => ({
    feet:player.feet, velocity:player.velocity, flying,
    desktop:{ yaw:move.rotateY, pitch:move.rotateX, third, ...playground.selection() },
    xr:resume?.xr
  })

  // Say what happened over a darkened view, then close it like a blink.
  const curtain = document.getElementById('defeat')
  function defeat (dead) {
    const { stats } = scene.blast.mobs
    if (dead && curtain.hidden) {
      const [what,then] = farewell(stats,scene.blast.town?.refuge(player.feet)?.name)
      curtain.children[0].textContent = what
      curtain.children[1].textContent = then
      curtain.hidden = false
      // Drawn once unseen, so it can fade in.
      curtain.getBoundingClientRect()
    }
    document.body.classList.toggle('defeated',dead)
    curtain.classList.toggle('shown',dead)
    curtain.classList.toggle('closing',dead && stats.respawn-playTime<450)
  }
  curtain.addEventListener('transitionend',e => { if (e.target===curtain && !curtain.classList.contains('shown')) curtain.hidden = true })

  // The lines of a story, over the first of which the eyes are still closed. A
  // guardian's own move is called out in the same place, larger.
  const story = document.getElementById('story'), { morning } = scene.blast
  if (morning) morning.asks = true
  let line, confirmed = false
  const prompt = story.querySelector('small')
  window.addEventListener('pointerdown',e => { if (e.pointerType==='mouse' && e.target===canvas) confirmed = true },true)
  function tell (pad) {
    const how = !morning?.asking ? '' : pad.touch ? 'Tap to continue' :
      'Press '+(pad.pad ? document.querySelector('#gamepad .jump').textContent : tv ? 'OK' : 'Space')+' to continue'
    if (how && prompt.textContent!==how) prompt.textContent = how
    prompt.hidden = !how
    const call = scene.blast.quest.fight.call, next = call || morning?.line
    if (next==line) return
    story.classList.toggle('dark',!!next && !call && morning.dark && !line)
    line = next
    if (line) story.classList.toggle('call',!!call)
    if (line) story.querySelector('span').textContent = line
    story.classList.toggle('shown',!!line)
  }
  const T = vec3.create()
  const Q = quat.create()

  // ?stats shows how the frame is going: the page's frames, the game's own
  // share of one, and what it draws at.
  const stats = new URLSearchParams(location.search).has('stats') && document.createElement('output')
  if (stats) {
    stats.style.cssText = 'position:fixed;z-index:160;left:8px;bottom:8px;background:#142233cc;color:#bfffdc;font:bold 13px system-ui;padding:4px 8px;border-radius:6px;pointer-events:none'
    document.body.append(stats)
  }
  let frames = [], busy = 0, shown = 0
  function note (start) {
    const now = performance.now()
    frames.push(now)
    busy += now-start
    if (now-shown<500 || frames.length<20) return
    const gaps = frames.slice(1).map((t,i) => t-frames[i]).sort((a,b) => a-b), q = p => gaps[Math.min(gaps.length-1,Math.floor(gaps.length*p))].toFixed(1)
    stats.textContent = `${Math.round(1000*(frames.length-1)/(now-frames[0]))} fps · frame ${q(.5)} ms, 9 in 10 under ${q(.9)} · game ${(busy/frames.length).toFixed(1)} ms · ${gl.canvas.width}×${gl.canvas.height}, ${graphics().level}`
    frames = []
    busy = 0
    shown = now
  }
  window.requestAnimationFrame(render)
  // One bad frame must not end the game, or the page only freezes. The error
  // still reaches the console and the play log, and the next frame goes on.
  function render() {
    const start = performance.now()
    try { frame() }
    catch (error) {
      console.error(error)
      dispatchEvent(new ErrorEvent('error',{error,message:error.message}))
    }
    if (stats) note(start)
    window.requestAnimationFrame(render)
  }
  function frame() {
    const now = performance.now()
    const elapsed = now - time
    const delta = Math.min(100, elapsed)
    time = now
    if (playground.blocked()) releaseKeys()
    const pad = touch(gamepad.poll(now,canFly()),now,flying)
    if (playground.menu(pad) || (scene.coop && !scene.coop.hosting && !scene.coop.synced)) {
      scene.serviceRoom(player.eye)
      if (playground.dialogue.open) playground.dialogue.draw(gl,scene,player.eye,width,height)
      gamepad.display(flying)
      touch.clear()
      return
    }
    // The world waits while the player is in another app or tab.
    playTime += Math.min(1000,elapsed)
    // Out of hearts, the player lies still while the view drifts round them.
    const dead = !!scene.blast.mobs.stats.respawn
    defeat(dead)
    if (dead) {
      flying = false
      onDrag(-delta*.03,(move.rotateX+52)*Math.min(1,delta/500)*2)
    }
    if (groundedMode !== survival()) {
      groundedMode = survival()
      flying = !groundedMode
      lastSpace = -Infinity
    }
    if (!canFly()) flying = false
    else if (pad.toggle) toggleFlight()
    if (pad.camera) switchView()
    // In bed until the story is told. Whatever turns the page does nothing else.
    const abed = !!morning?.asking
    if (abed && (confirmed || pad.jump || pad.use)) morning.next(playTime)
    confirmed = false
    if (pad.jump && !dead && !abed) jump()
    gamepad.display(flying)
    if (!dead) onDrag(pad.lookX * delta * 0.36, pad.lookY * delta * 0.24)
    const fast = pad.fast || ctrl
    const sneak = (pad.sneak || move.ShiftLeft || move.ShiftRight) && !flying
    const ry = move.rotateY * Math.PI / 180
    const rx = move.rotateX * Math.PI / 180

    const l = vec3.length(vec3.set(T, move.x - pad.x, flying ? move.y - pad.lift : 0, move.z + pad.z))
    const sprinting = ctrl && !sneak && l > 0
    if (sprinting && sprintLabel.hidden) {
      sprintLabel.textContent = flying ? 'Boost' : 'Sprinting'
      sprintLabel.hidden = false
    } else if (!sprinting && !sprintLabel.hidden) sprintLabel.hidden = true
    if (dead || abed) vec3.set(T,0,0,0)
    if (l > 1) vec3.scale(T, T, 1 / l)
    vec3.rotateY(T, T, [0, 0, 0], ry)
    const seconds = delta / 1000
    // A tornado takes hold of flyers too.
    if (scene.blast.gear.grounded) {
      flying = scene.blast.gear.grounded = false
      course.velocity.fill(0)
    }
    // Flight carries its momentum, and stepping out of it falls onward. T points backward.
    const v = flying ? course(seconds, [-T[0],-T[1],-T[2]], moveSpeed(true,fast,sneak), !survival()) : course(seconds, null, 0)
    const walk = flying ? 0 : -moveSpeed(false,fast,sneak)
    const stats = scene.blast.mobs.stats
    const swimUp = !!stats?.swimming && !!(move.Space || pad.lift > 0)
    const [fromX,fromY,fromZ] = player.feet
    const landing = player.move(seconds, (T[0] * walk + v[0]) * seconds, (T[2] * walk + v[2]) * seconds, swimUp, flying ? v[1] * seconds : null,
      sneak ? 1.32 : 1.62, sneak, stats?.current, stats?.swimming, autoJump, scene.blast.gear, !!(move.Space || pad.lift>0))

    if (!flying && (player.velocity === 0 || stats?.swimming)) v.fill(0)
    // Ground that hasn't loaded yet blocks the way without a crash.
    if (player.hit.includes(1) && scene.blast.loaded(player.hitAt[0],player.hitAt[2])) course.stop(player.hit, landing?.crash)

    quat.identity(Q)
    quat.rotateY(Q, Q, ry)
    quat.rotateX(Q, Q, rx)

    mat4.fromQuat(V, Q)
    // The view sinks a little with the body, but stays above a ledge behind it.
    const sunk = dead ? .4*topple(dying-stats.respawn+playTime) : 0
    let position = third || dead ? follow(sunk ? [player.eye[0],player.eye[1]-sunk,player.eye[2]] : player.eye, V, delta, width / height) : player.eye

    mat4.perspective(P, 60 * Math.PI / 180, width / height, 0.1, 1000)

    mat4.multiply(V, P, mat4.invert(V, V))
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const tool = playground(pad, player.eye, Q, width / height, now), action = dead || abed ? null : tool
    if (action) action.sneak=sneak
    if (action && position !== player.eye) action.camera = position
    const yaw = face(playTime, delta, ry + Math.PI, third || dead, T, action)
    scene.blast.comet = player.comet
    scene.blast.lift = player.stance[1]-player.feet[1]
    // Fast flight trails fire too. It goes by the ground actually covered, so a wall puts it out.
    if (delta > 0) pace += (Math.min(120,Math.hypot(player.feet[0]-fromX,player.feet[1]-fromY,player.feet[2]-fromZ)*1000/delta)-pace)*Math.min(1,delta/150)
    scene.blast.wake = flying ? wakeHeat(pace) : 0
    const woke = scene.update(player.eye, player.feet, action, playTime, yaw, undefined, landing, null, ry, rx)
    if (woke) {
      face = facing()
      player = spawn(woke.feet)
      v.fill(0)
      position = player.eye
      flying = !survival()
      const inside = !woke.feet
      move.rotateY = inside ? 180 : 37
      move.rotateX = inside ? -10 : -21
    }
    tell(pad)
    const avatar = {
      armOnly: position === player.eye,
      feet: player.stance, eye: player.eye, seat, yaw,
      using: action?.mine || action?.build, burning: scene.blast.mobs.stats.burning > playTime
    }
    if (scene.feedback) {
      scene.feedback.update(playTime, player.eye, pad.pad)
      scene.feedback.shake(V)
    }
    scene.draw(V, { avatar, light1Pos: player.eye, light2Pos: [position[0] + 40, 100, position[2] + 30], eyePos: position, screen: true, hideHud: photo, wake: playground.wakes() })
    updateWhenIdle()
  }
})
