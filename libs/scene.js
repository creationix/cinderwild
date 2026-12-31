import { settlementLife } from './town.js'
import { adventure } from './quest.js'
import terrain from './chunk-data.js'
import { villageTour } from './village-tour.js'
import { worldSeed, openLayout, markOpen } from './world-seed.js'
import { identity } from './profile.js'
import { showJoinError } from './room-code.js'
import { resumeCharacter } from './character-save.js'
import { checkpoint } from './checkpoint.js'
import { saveStore } from './save-store.js'
import { buildPrefix, buildSave } from './build-save.js'
import { makeDay, makeEyes, airAt, depths, haunts } from './day.js'
import { makeFeedback } from './feedback.js'
import { playLog } from './play-log.js'
import { maxHearts } from './mobs.js'
import { makeMobView } from './mob-view.js'
import { makeLiquidView } from './liquid-view.js'
import { makeBlast } from './blast.js'
import { makeBlastView } from './blast-view.js'
import { effects } from './blast-audio.js'
import makeSky from './sky.js'
import makeWorld from './chunk.js'
import { makeCombatView } from './hud.js'
import { dreams } from './dream.js'
import { makeMorning } from './morning.js'
import { inRealm } from './realm-place.js'
import { makeWeather } from './weather.js'
import { makeVolcano } from './volcano.js'
import { makeRegrow } from './regrow.js'
import { makeTopple } from './topple.js'
import { kinds as forecasts } from './forecast.js'
import { graphics, makePace, stepDown, rate } from './graphics.js'
import { makeGlow } from './glow.js'
import { makeTwisterView } from './twister-view.js'
import { makeBoomView } from './boom-view.js'
import { gatherFires, fireFloats, makeLampField } from './firelight.js'

// Ctrl is sprint. Keep modified wheel input in the game on both pages.
window.addEventListener('wheel', event => {
  if (event.ctrlKey || event.metaKey) event.preventDefault()
}, { passive: false, capture: true })

export default async function makeScene (gl, observer) {
  gl.clearColor(0,0,0,1)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  gl.cullFace(gl.BACK)
  const params = new URLSearchParams(location.search)
  const tour = !observer && location.pathname.startsWith('/fly/') && villageTour(params)
  const account = observer ? null : tour ? Promise.resolve({offline:true}) : identity()
  rate(gl)
  const sky = await makeSky(gl, '../imgs/blue-sky.webp')
  const hour = Number(params.get('hour') ?? (tour ? 10 : 8))
  let day = makeDay(hour >= 0 && hour < 24 ? hour : 8)
  let seed = observer?.seed ?? tour?.seed ?? worldSeed(params)
  let coop = observer
  let open = tour?.open ?? (!observer && openLayout(seed,params.has('coop')))
  if (!observer && params.has('coop')) {
    try {
      const { connect } = await import('./coop.js')
      coop = await connect(params.get('coop'), seed, undefined, true, open)
    } catch (error) {
      showJoinError(error,params.get('coop'))
      return null
    }
  }
  seed = coop?.seed ?? seed
  if (coop && !coop.hosting) open = coop.open
  const world = await makeWorld(gl, seed, open)
  const audio = !observer ? effects() : null
  const blast = makeBlast(world, audio?.play)
  const gen=terrain(seed,open)
  const town=blast.town=blast.gear.town=settlementLife(blast,world,gen)
  const quest=blast.quest=adventure(blast,world,{...gen.sky,site:gen.site,cave:gen.cave,portal:open ? [11,gen.height(11,18)+1,18] : null},audio?.play || (()=>{}))
  blast.home=gen.home
  const morning=blast.morning=gen.home && !tour ? makeMorning(blast,world,gen.home) : null
  if (morning) blast.gear.keepsake=morning.open
  blast.realm=gen.realm
  blast.land=gen.land
  blast.city=gen.city
  blast.ground=gen.height
  blast.snowAt=gen.snow
  blast.dream=dreams(blast,gen)
  // ?weather=clear, rain, storm or tornado keeps it that way, for trying it out.
  const weather=blast.weather=makeWeather(blast,world,seed,{land:gen.land,sound:audio?.play,ambience:audio?.ambience,
    forced:forecasts.find(k=>k===(params.get('weather') || (tour && 'clear')) && (!coop || coop.hosting))})
  const volcano=blast.volcano=makeVolcano(blast,world,gen.volcano,audio?.play)
  const regrow=blast.regrow=makeRegrow(blast,world), topple=makeTopple(blast,world)
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let state, warned = false
  function banner (place) {
    const el=document.createElement('div')
    el.style.cssText='position:fixed;z-index:150;background:#712;color:white;padding:8px;'+place
    return el
  }
  let notice
  function syncNotice (message) {
    if (!message) return notice?.remove()
    notice ??= banner('bottom:20%;left:50%;transform:translateX(-50%)')
    notice.setAttribute('role','status')
    notice.textContent=message
    document.body.append(notice)
  }
  function saveFailed () {
    if (warned) return
    warned = true
    const warning = banner('top:0;left:0')
    warning.textContent = 'Some changes cannot be saved. Check browser storage before leaving.'
    document.body.append(warning)
  }
  function updateWorld (eye) {
    try { world.save?.flush() } catch { world.save = world.sourceChanged = null; saveFailed() }
    topple.watch(blast.now)
    world.update(eye,blast.scatter,blast.columnReady,blast.liquids.columnGone)
    if (!world.edits.length) topple.sent()
  }
  if (tour) {
    tour.arrive(gen)
    blast.gear.survival=false
  } else if (!observer) {
    const {owner,localOwner,slot,look} = await account
    const saveOwner = owner || localOwner
    blast.account = account
    blast.look = look
    const role = owner && coop && !coop.hosting ? 'guest' : coop?.role || 'solo'
    const identityKey = saveOwner ? [saveOwner,slot] : slot>1 ? ['guest',slot] : []
    const suffix = JSON.stringify([seed,role,...identityKey])
    const key = 'craft.pack.1.' + suffix
    let remote
    if (owner && coop && !coop.hosting) {
      try {
        const { info, code } = coop.room
        remote = await resumeCharacter(slot,info.world || 'session:'+code+':'+info.host,syncNotice)
      } catch {
        coop.close()
        world.dispose()
        sky.dispose()
        audio?.dispose()
        showJoinError({reason:'checkpoint'},params.get('coop'))
        return null
      }
    }
    const playerKey = 'craft.player.1.'+suffix
    let storage
    const campaign='craft.sky.'+JSON.stringify([seed,!!coop])
    const valley='craft.valley.'+JSON.stringify([seed,!!coop])
    const medals='craft.medals.'+JSON.stringify(identityKey)
    if (!remote) {
      const prefix = !coop || coop.hosting ? buildPrefix(seed,!!coop) : null
      try {
        storage = await saveStore(prefix,[key,playerKey,medals,campaign,valley],syncNotice)
        if (prefix) {
          world.save = buildSave(storage,seed,!!coop,world,blast.liquids)
          regrow.restore(world.save.impacts)
          town.bind(JSON.parse(storage.getItem(valley)),data=>{
            try { storage.setItem(valley,JSON.stringify(data)) } catch { saveFailed() }
          })
          quest.bind(JSON.parse(storage.getItem(campaign)),data=>storage.setItem(campaign,JSON.stringify(data)))
        }
      } catch (error) {
        console.error('Could not open Craft save',error)
        saveFailed()
      }
    }
    try {
      state = checkpoint(storage,playerKey,blast,saveFailed,remote)
      if (!params.has('hour') && Number.isFinite(state.resume?.hour)) day = makeDay(state.resume.hour)
    } catch { saveFailed() }
    try {
      if (remote) blast.gear.bind(remote.saved?.pack)
      else {
        blast.gear.bind(JSON.parse(storage.getItem(key)),data=>{
          storage.setItem(key,JSON.stringify(data))
          storage.setItem(medals,JSON.stringify(data.record.badges))
        })
        const badges = JSON.parse(storage.getItem(medals))
        if (badges) blast.gear.record.badges=badges
      }
    } catch { saveFailed() }
  }
  coop?.attach(world, blast)
  // A solo game can start hosting after the worker has consumed world.saved.
  // Replay its current build in the same way as an explicitly hosted world.
  let disposed = false
  async function host () {
    if (tour) return
    if (coop) return coop
    const { connect } = await import('./coop.js')
    const session = await connect('new',seed,null,false,open)
    if (disposed) { session.close(); return }
    try {
      session.attach(world,blast,world.saved ?? world.save?.snapshot())
      coop = session
      return session
    } catch (error) {
      session.close()
      throw error
    }
  }
  const view = makeBlastView(gl, blast, world.blocks)
  const fires = new Float32Array(fireFloats)
  const slow = makePace()
  let glow, lampField
  const combat = !observer ? makeCombatView(gl, blast, seed) : null
  const mobs = makeMobView(gl, blast)
  const liquids = makeLiquidView(gl, blast, world)
  const twister = makeTwisterView(gl, blast), booms = makeBoomView(gl, blast)
  const feedback = !observer && makeFeedback(gl, blast)
  const log = observer || tour ? null : playLog({quest,gear:blast.gear,town,mobs:blast.mobs,seed,open,
    page:location.protocol==='file:' ? 'package' : location.pathname.split('/')[1],get coop () { return coop },picture:graphics()})
  // Where a player starts and wakes: at home, or out in the open in a world
  // older than homes.
  const wake=tour ? ()=>tour.feet : gen.home && (seat => {
    const [x,y,z]=gen.home.wake
    return [x+.5+[0,1,-1][seat%3],y,z+.5-Math.floor(seat/3)]
  })
  const eyes = makeEyes()
  // Whether the ground closes over the eye. It changes over a second, so
  // stepping in and out of an open shaft doesn't blink.
  let roof = 1, roofAt = 0
  function overhead ([x,y,z]) {
    const now = performance.now(), goal = y<2 && !weather.exposed(x,y,z) ? 1 : 0
    const step = Math.min(1,(now-roofAt)/1000)
    roofAt = now
    return roof += Math.max(-step,Math.min(step,goal-roof))
  }

  return {
    wake, tour, blast, account, seed, log, get hour () { return day.hour }, host, get coop () { return coop }, feedback, state, unlockAudio: audio?.unlock,
    update (eye, feet, action, now = performance.now(), yaw = 0, hands, landing, framebuffer = null, viewYaw, viewPitch) {
      weather.sense(coop?.hostHour ?? day.time ?? 0,now,eye)
      day.update(now, coop?.hostHour, inRealm(eye[0]) && gen.realm.biome(eye[0],eye[2]), weather.gloom, still.matches ? 0 : weather.flash(now), weather.green, weather.cast)
      day.thick = day.realm ? 0 : weather.thick
      day.ahead = weather.ahead
      if (observer) {
        quest.observe(now)
        day.restored=quest.chapter()===5
        blast.night = day.night
        blast.now = now
        blast.volley.update(now)
        weather.update(now)
        while (blast.fragments.length && now-blast.fragments[0].born>1400) blast.fragments.shift()
        while (blast.debris.length && now-blast.debris[0].born>1100) blast.debris.shift()
        blast.booms.update(now)
        world.update(eye,blast.scatter,blast.columnReady,blast.liquids.columnGone)
        world.cast?.(now,day,{feet,observer:true},framebuffer,mobs)
        return
      }
      coop?.update(eye, feet, yaw, hands, !!(action?.mine || action?.build), day.time, viewYaw, viewPitch)
      blast.night = day.night
      blast.sun = day.sun
      blast.viewYaw = viewYaw ?? yaw-Math.PI
      if (coop && action?.reset) {
        if (params.has('coop') || coop.players.size) action = null
        else coop.clearLog()
      }
      if (action?.reset) {
        try { world.save?.reset() } catch { saveFailed() }
        state?.reset()
        day = makeDay(hour>=0 && hour<24 ? hour : 8)
        town.reset()
        town.save()
        morning?.reset()
        weather.reset()
        volcano.reset()
        regrow.reset()
        topple.reset()
        blast.rebuild()
        if (!open) {
          // An older world moves to the open layout. Let the erased save
          // commit, then load the new ground.
          markOpen(seed,params.has('coop'))
          syncNotice('Building a new world…')
          setTimeout(()=>location.reload(),700)
        }
        return true
      }
      const landed = world.loaded(feet[0],feet[2]), ready = state && landed
      if (ready) state.start(now)
      if (landed && log) log.tick(now,feet)
      if (landed && !blast.coop?.waiting) {
        town.tick(now,feet,day.hour)
        morning?.tick(now,feet)
        quest.tick(now,feet,viewYaw??yaw-Math.PI)
      }
      blast.update(now, action, feet, eye, landing)
      if (landed && !blast.coop?.waiting) {
        weather.update(now,feet)
        volcano.update(now,coop?.hostHour ?? day.time ?? 0,feet)
        regrow.update(now)
        topple.update(now,feet)
      }
      town.save()
      if (ready) state.tick(now,day.time)
      updateWorld(eye)
      const stats = blast.mobs.stats
      if (stats.respawn && now >= stats.respawn) {
        stats.hearts = maxHearts
        stats.immune = now + 5000
        stats.respawn = 0
        // Hearthvale has its own place to start from.
        const town = blast.town?.refuge(feet)
        return { feet:town && town!==blast.town.towns[0] && [town.x+1.5,town.y+1,town.z+3.5] }
      }
      world.cast?.(now,day,{feet,eye,yaw,hands,seat:blast.coop?.seat || 0,
        using:action?.mine || action?.build},framebuffer,mobs)
      return false
    },
    serviceRoom (eye) {
      if (!coop?.hosting || !coop.players.size) return
      // The local menu pauses the host's character, not other players' edits.
      updateWorld(eye)
    },
    // A guardian's roots stand in the way too.
    solid: Object.assign((x,y,z) => world.solid(x,y,z) || quest.fight.blocks(x,y,z),world.solid),
    draw (viewProjection, positions) {
      day.restored=quest.chapter()===5 || day.realm
      day.lamp=blast.gear.tier>=3
      blast.horizon=world.horizon
      // Only a view that fills the canvas gets the glow, never one eye of two.
      const level = graphics(), glowing = level.glow && positions.screen
      const ms = positions.screen && slow(performance.now())
      if (ms) stepDown(ms)
      if (glowing) glow ??= makeGlow(gl)
      day.gleam = glowing ? 1 : 0
      day.shafts = glowing && level.shafts ? 1 : 0
      const dark = positions.eyePos[1]<depths.rock[1] ? 1 : Math.max(0,Math.min(1,1.25-1.25*day.tint[1]))
      day.lamps = (lampField ??= makeLampField(gl)).update(blast,positions.avatar,Array.from(positions.eyePos),performance.now(),{ columns:world.columns,dark,burning:level.lean })
      day.fires = level.lean ? fires.fill(0) : gatherFires(blast,positions.avatar,positions.eyePos,performance.now(),fires,{ dark,count:level.fires })
      // Under water, everything fades into it a little way off.
      const sunk = blast.liquids.underwater(positions.eyePos)
      day.haunted = positions.eyePos[1]<0 ? haunts[blast.city?.(positions.eyePos[0],positions.eyePos[2])?.kind] : undefined
      let seen = airAt(day,positions.eyePos[1],overhead(positions.eyePos))
      seen = { ...seen,pupil:eyes.update(performance.now(),seen.deep || 0) }
      // No sky shows through the far side of a deep cavern, only its dusk.
      const hidden = sunk || seen.deep===1
      if (sunk) {
        const fog = [.03,.24,.42].map((n,i) => n*day.tint[i]*(1-.7*(seen.deep || 0)))
        seen = { ...seen,fog,ember:[0,0,0],damp:0,thick:.018 }
      }
      if (hidden) {
        const fog = eyes.see(seen.fog)
        // Each eye clears only its own half.
        gl.enable(gl.SCISSOR_TEST)
        gl.scissor(...gl.getParameter(gl.VIEWPORT))
        gl.clearColor(...fog,1)
        gl.clear(gl.COLOR_BUFFER_BIT)
        gl.clearColor(0,0,0,1)
        gl.disable(gl.SCISSOR_TEST)
      }
      world.draw(viewProjection, positions, seen)
      if (!hidden) sky.draw(viewProjection, seen, still.matches)
      mobs.draw(viewProjection, positions, seen)
      view.draw(viewProjection, positions, seen)
      liquids.draw(viewProjection, positions, seen)
      twister.draw(viewProjection, positions, seen, still.matches)
      booms.draw(viewProjection, positions, seen, still.matches)
      if (glowing) glow.draw(!hidden && day.shafts && viewProjection,day)
      if (positions.dialogue) return
      if (feedback) feedback.draw(positions.projection)
      if (combat && !positions.hideHud) combat.draw(positions)
    },
    dispose () {
      disposed = true
      state?.dispose()
      coop?.close()
      if (feedback) feedback.dispose()
      mobs.dispose()
      combat?.dispose()
      liquids.dispose()
      twister.dispose()
      booms.dispose()
      glow?.dispose()
      lampField?.dispose()
      view.dispose()
      audio?.dispose()
      world.dispose()
      sky.dispose()
    }
  }
}
