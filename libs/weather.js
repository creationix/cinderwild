import { blocks, turf, foliage as leafy } from './blocks.js'
import { tall } from './twister.js'
import { makeWreck } from './wreck.js'
import { makeForecast, kinds } from './forecast.js'
import { findStreams } from './streams.js'
import { inRealm } from './realm-place.js'

const set = names => new Set(names.split(' ').map(n => blocks[n].index))
const rock = set('stone limestone shale marble granite gabbro basalt sandstone redRock magma')
const soil = set(turf+' dirt sand redSand ash')
const natural = new Set([...rock,...soil,...set('snow ice crystal treasure')])
const foliage = set(leafy)
const tree = set(leafy+' oakLog spruce birch cactus')
const icy = set('snow ice')
// Water freezes from this height up, as flowing water already does.
export const snowLine = 24
export const throwRange = 3.4
const liftTime = 1000
// People are caught from farther off, all the way up the funnel, and flying
// is no way out. The wind drags at them from farther still.
export const grabRange = 10, windRange = 26
const grabTime = 1700
// Blocks a second outward and up. It carries a player about a hundred blocks.
export const throwOut = 46, throwUp = 34
// Cells of rain water at once, over every stream.
const mostWater = 700
const beat = 500
export const choices = {natural:'Natural',clear:'Clear',rain:'Rain',storm:'Thunderstorm',tornado:'Tornado'}
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n))

export function makeWeather (game,world,seed,{forced,sound=()=>{},ambience=()=>{},random=Math.random}={}) {
  const { liquids,mobs,gear } = game
  let forecast = makeForecast(seed,forced)
  let now = 0, next = 0, nextStream = 0, nextBolt = 0, nextTear = 0, nextBlaze = 0, caught = 0, thrown = 0, frozen = 0
  let alert, chimed = '', green = 0, sensed
  let kind = 'clear', power = 0, due = 0, passed = 0, said = '', twister = null, feet
  const streams = [], bolts = [], embers = []
  // Creative sets the weather. `pending` is a choice about to take effect and
  // `by` the player who made it, or 0 for this device.
  let pending, by, easing = false, cold = new Map(), nextFreeze = 0
  const kindAt = (x,y,z) => world.kindAt(x,y,z)
  const home = p => p && !inRealm(p[0])

  // The first open cell above the ground, looking down through any trees.
  // Undefined on a building, which sheds no stream and grows no snow.
  function ground (x,z) {
    if (!world.loaded(x,z)) return
    let y = world.roof(x,z)
    while (y>1 && (!world.solid(x,y-1,z) || foliage.has(kindAt(x,y-1,z)))) y--
    return y>1 && natural.has(kindAt(x,y-1,z)) ? y : undefined
  }
  // Only a roof keeps rain out. It drips through trees, so a burning one
  // goes out all the way down.
  function exposed (x,y,z) {
    x = Math.floor(x); z = Math.floor(z)
    for (let b=world.roof(x,z)-1;b>Math.floor(y);b--) if (world.solid(x,b,z) && !tree.has(kindAt(x,b,z))) return false
    return true
  }
  const players = () => [feet,...(game.coop ? Array.from(game.coop.players.values(),p=>p.feet) : [])].filter(home)
  function spot (reach,least=0) {
    const list = players()
    if (!list.length) return
    const p = list[Math.floor(random()*list.length)]
    const angle = random()*Math.PI*2, r = least+Math.sqrt(random())*(reach-least)
    return [Math.floor(p[0]+Math.sin(angle)*r),Math.floor(p[2]+Math.cos(angle)*r)]
  }

  // Streams stay where they first ran. New ones join them, and one that left
  // the area goes on when somebody follows it.
  const isWater = (x,y,z) => liquids.get(x,y,z)?.type==='water'
  function flow (wet) {
    if (wet && now>=nextStream && afloat()<mostWater) {
      const list = players(), p = list[Math.floor(random()*list.length)]
      nextStream = now+5000
      if (p) for (const s of findStreams({ground:(x,z)=>{ const y = ground(x,z); return y<snowLine ? y : undefined },water:isWater},
        Math.floor(p[0]),Math.floor(p[2]),streams.filter(s=>s.open && s.wet>=s.cells.length).map(s=>s.open))) {
        if (afloat()+s.cells.length>mostWater && streams.length) continue
        const old = s.after && streams.find(o=>o.open===s.after || o.open?.join()===s.after.join())
        if (old) old.open = undefined
        streams.push({cells:s.cells,open:s.open,wet:0,dry:0})
      }
    }
    for (let i=streams.length;i--;) {
      const s = streams[i], c = s.cells
      if (!s.over && !c.some((v,k)=>k%6===0 && world.loaded(v.x,v.z) && players().some(p=>Math.hypot(p[0]-v.x,p[2]-v.z)<72))) s.over = true
      if (wet && !s.over) for (let k=0;k<8 && s.wet<c.length;k++) {
        const {x,y,z,level,way} = c[s.wet++]
        liquids.trickle(x,y,z,level,way)
      } else {
        // It drains from the top once the rain stops.
        for (let k=0;k<5 && s.dry<s.wet;k++) {
          const {x,y,z} = c[s.dry++]
          if (liquids.get(x,y,z)?.rain) liquids.remove(x,y,z)
        }
        if (s.dry>=s.wet) streams.splice(i,1)
      }
    }
  }
  const afloat = () => streams.reduce((n,s)=>n+s.cells.length,0)
  function snow () {
    for (let i=0;i<3 && frozen<500;i++) {
      const at = spot(34)
      if (!at) return
      const [x,z] = at, y = ground(x,z)
      if (y===undefined) continue
      let top = y
      while (liquids.get(x,top,z)?.type==='water') top++
      if (Math.max(y,top)<snowLine) continue
      if (top>y && game.dream?.glows(x,z)) continue
      if (top>y) game.volley.set(x,top-1,z,blocks.ice)
      else if (!liquids.get(x,y,z) && !icy.has(kindAt(x,y-1,z)) && kindAt(x,y-1,z)!==blocks.treasure.index &&
          kindAt(x,y-1,z)!==blocks.crystal.index) game.volley.set(x,y-1,z,blocks.snow)
      else continue
      frozen++
    }
  }

  // Open water this high turns to ice after a while, whatever the weather, so
  // ice that somebody melts comes back. Only springs and ponds count: what
  // runs from them drains once they freeze. A glowing lake stays open.
  function freeze () {
    if (now<nextFreeze) return
    nextFreeze = now+1500
    const still = new Map()
    for (const {x,y,z,type,source} of liquids.cells.values()) {
      if (y<snowLine || !source || type!=='water' || !home([x]) || isWater(x,y+1,z) || !world.loaded(x,z)) continue
      if (liquids.hot(x,y,z) || game.dream?.glows(x,z) || !exposed(x,y,z)) continue
      const id = x+','+y+','+z, since = cold.get(id) ?? now
      if (now-since<15000+(x*7+z*13&15)*1000) still.set(id,since)
      else game.volley.set(x,y,z,blocks.ice)
    }
    cold = still
  }

  // Stone turns to crystal. Anywhere else a strike may leave a chest, wake
  // storm wraiths or do nothing at all.
  function strike (x,z,roll=random()) {
    const y = world.roof(x,z)
    if (y<1 || !world.loaded(x,z)) return
    flashAt([x+.5,y,z+.5])
    if (rock.has(kindAt(x,y-1,z))) {
      game.volley.set(x,y-1,z,blocks.crystal)
      return 'crystal'
    }
    if (ground(x,z)!==y || liquids.get(x,y,z)) return 'nothing'
    // About one chest in a storm.
    if (roll<.05) {
      game.volley.set(x,y,z,blocks.treasure)
      return 'treasure'
    }
    if (roll<.4 && feet && mobs.haunt(x,y,z,feet,now)) return 'wraiths'
    return 'nothing'
  }
  function lightning () {
    if (now<nextBolt) return
    nextBolt = now+6000+random()*8000
    for (let i=0;i<6;i++) {
      const at = spot(34,9)
      if (!at || !world.loaded(...at)) continue
      if (players().some(p=>Math.hypot(p[0]-at[0],p[2]-at[1])<7)) continue
      // Trees soak up a strike, so look a few times for open ground.
      if (i<4 && foliage.has(kindAt(at[0],world.roof(...at)-1,at[1]))) continue
      return strike(...at)
    }
  }
  // Seen here and by everyone sharing the world.
  function flashAt (p) {
    bolt(p)
    game.coop?.bolt?.(p)
  }
  function bolt (p) {
    bolts.push({p,at:now,seed:random()*99})
    if (bolts.length>4) bolts.shift()
    if (!feet || !home(feet)) return
    const d = Math.hypot(p[0]-feet[0],p[2]-feet[2])
    due = now+d*9
  }

  // While a tornado is down, lightning also lands around it. Each strike is a
  // small explosion that sets fire to whatever burns.
  function blaze () {
    if (!twister || now<nextBlaze) return
    nextBlaze = now+2000+random()*2500
    for (let i=0;i<14;i++) {
      const a = random()*Math.PI*2, r = 5+random()*12
      const x = Math.floor(twister.p[0]+Math.sin(a)*r), z = Math.floor(twister.p[2]+Math.cos(a)*r)
      if (!world.loaded(x,z) || players().some(p=>Math.hypot(p[0]-x,p[2]-z)<8)) continue
      const y = world.roof(x,z)-1
      if (y<2 || (i<9 && !world.flammable(x,y,z))) continue
      flashAt([x+.5,y+1,z+.5])
      embers.push({p:[x,y,z],until:now+8000})
      if (embers.length>8) embers.shift()
      game.explode([x,y,z],now,2,true,undefined,'fire')
      return [x,y,z]
    }
  }
  // Fresh lightning burns too hot for the rain, for a while.
  const fierce = p => embers.some(e=>now<e.until && Math.hypot(...p.map((v,i)=>v-e.p[i]))<4.5)

  // Lifted for a second, then thrown out in a high arc.
  function fling (m) {
    const a = random()*Math.PI*2
    m.caught = 0
    m.flung = now+4000
    m.vy = 17
    m.push = [Math.sin(a)*18,Math.cos(a)*18]
    m.stunned = now+3000
  }
  function spin () {
    for (const m of mobs.animals) if (m.caught && (!twister || now>=m.caught)) fling(m)
    if (!twister) return
    const [x,y,z] = twister.p
    for (const m of mobs.animals) {
      const dx = m.p[0]-x, dz = m.p[2]-z, d = Math.hypot(dx,dz) || 1
      if (m.dead || m.aquatic) continue
      if (m.caught) {
        m.vy = 9
        m.push = [-dx*3-dz/d*6,-dz*3+dx/d*6]
        continue
      }
      if (d>11 || Math.abs(m.p[1]-y)>14 || !m.grounded || !exposed(...m.p)) continue
      if (d<throwRange && !(now<m.flung)) {
        m.caught = now+liftTime
        m.peak = m.p[1]
        m.vy = 9
        m.grounded = false
        m.stunned = now+4000
        m.warning = m.charge = 0
      } else m.push = [(-dx*.7-dz)/d*3.4,(-dz*.7+dx)/d*3.4]
    }
  }
  // Whole pieces go up with the funnel. See wreck.js.
  const wreck = game.wreck = makeWreck(game,world,random,(x,y,z) => {
    const k = kindAt(x,y,z)
    return y>0 && k>=0 && !natural.has(k) && game.volley.safe(x,y,z)
  },sound)
  // Rip loose blocks off from the top. Bare ground holds.
  function tear () {
    if (now<nextTear) return
    nextTear = now+150
    const cx = Math.floor(twister.p[0]), cz = Math.floor(twister.p[2])
    let left = 5
    for (let i=0;i<14 && left;i++) {
      const a = random()*Math.PI*2, r = Math.sqrt(random())*3.6
      const x = cx+Math.round(Math.sin(a)*r), z = cz+Math.round(Math.cos(a)*r)
      if (!world.loaded(x,z)) continue
      for (let y=world.roof(x,z)-1,n=0;y>0 && n<4 && left;y--) {
        const k = kindAt(x,y,z)
        if (k<0 || k===undefined) continue
        if (natural.has(k)) break
        game.volley.clear(x,y,z)
        n++
        left--
        if (n<2 && game.fragments.length<200) game.fragments.push({p:[x,y,z],kind:k,born:now,split:.9+random()*.4,
          vx:-(z-cz)*3+random()*4-2,vz:(x-cx)*3+random()*4-2,vy:26+random()*14,spin:3+random()*4})
      }
    }
  }
  function advance (id,dt) {
    if (!id) {
      twister = null
      return
    }
    if (twister?.id!==id) {
      // One twister for each id. It starts out of reach and passes nearby.
      if (passed===id) return
      const list = players()
      if (!list.length) return
      const p = list[Math.floor(random()*list.length)], a = random()*Math.PI*2
      const x = p[0]+Math.sin(a)*36, z = p[2]+Math.cos(a)*36
      if (!world.loaded(Math.floor(x),Math.floor(z))) return
      passed = id
      twister = {id,p:[x,ground(Math.floor(x),Math.floor(z)) ?? p[1],z],turn:a+Math.PI+(random()-.5)*1.3,born:now}
    }
    const p = twister.p
    twister.turn += Math.sin(now*.0007+id)*.25*dt
    p[0] += Math.sin(twister.turn)*3.2*dt
    p[2] += Math.cos(twister.turn)*3.2*dt
    const x = Math.floor(p[0]), z = Math.floor(p[2])
    if (!world.loaded(x,z)) {
      twister = null
      return
    }
    const y = ground(x,z)
    if (y!==undefined) p[1] += (y-p[1])*Math.min(1,dt*3)
    tear()
  }
  // Every device moves its own player, so a throw never waits for the host.
  function sweep () {
    if (!feet || mobs.stats.respawn) {
      caught = 0
      gear.toss = null
      return
    }
    if (caught && (!twister || now>=caught)) {
      const a = random()*Math.PI*2
      caught = 0
      thrown = now+5000
      gear.pull = null
      gear.grounded = true
      gear.toss = [Math.sin(a)*throwOut,throwUp,Math.cos(a)*throwOut]
      gear.notice('The tornado threw you!',now)
      return
    }
    if (!twister || gear.toss) return
    const [x,y,z] = twister.p
    if (caught) {
      // Circle up the funnel. The pull is renewed until the throw.
      const a = now*.007
      gear.grounded = true
      gear.pull = [x+Math.sin(a)*2,feet[1]+(feet[1]<y+tall/2 ? 6 : 0),z+Math.cos(a)*2,.3]
      return
    }
    const dx = feet[0]-x, dz = feet[2]-z, d = Math.hypot(dx,dz) || 1
    if (d>windRange || feet[1]<y-4 || feet[1]>y+tall || !exposed(...feet)) return
    const inside = d<grabRange
    if (inside && now>=thrown) {
      caught = now+grabTime
      gear.notice('The tornado has you!',now)
    }
    // The wind drags at anyone near. Inside the funnel it lifts, even in flight.
    if (mobs.stats.current) {
      const force = inside ? 11 : 6*(1-d/(windRange+2))
      if (inside) mobs.stats.current[1] += 7
      mobs.stats.current[0] += (-dx*.6-dz)/d*force
      mobs.stats.current[2] += (-dz*.6+dx)/d*force
    }
  }
  // Chime as a warning begins and again just before the danger arrives.
  function chime () {
    const id = alert && alert.kind!=='rain' ? alert.kind+(alert.seconds<=10) : ''
    if (id!==chimed && id && home(feet)) sound('alert')
    chimed = id
  }
  function announce () {
    chime()
    const text = twister ? 'Tornado · Get under cover!' : power<.05 || kind==='clear' ? '' : kind==='storm' ? 'Thunderstorm · Watch where lightning strikes' : 'Rain · Fires go out and streams run'
    if (text===said) return
    said = text
    if (text && home(feet)) gear.notice(text,now)
  }

  // What the sky is doing. Drawn even by someone who only watches.
  function sense (time,at) {
    const f = forecast.at(time)
    kind = f.kind
    // A change somebody made comes on over three seconds.
    const most = Math.max(0,at-(sensed ?? at))/3000
    if (easing) power += clamp(f.power-power,-most,most)
    else power = f.power
    if (power===f.power) easing = false
    api.twisterId = f.twister
    alert = forecast.alert(time)
    // The sky turns green through the warning and clears once the tornado goes.
    const goal = f.twister ? 1 : alert?.kind==='tornado' ? 1-alert.seconds/30 : 0
    green += (goal-green)*(1-Math.exp(-Math.max(0,at-(sensed ?? at))/3000))
    sensed = at
    while (bolts.length && at-bolts[0].at>500) bolts.shift()
  }
  function update (time,body) {
    const dt = Math.min(.1,Math.max(0,(time-now)/1000))
    now = time
    feet = body
    if (due && now>=due) {
      due = 0
      sound('thunder')
    }
    if (pending && now>=pending.due) {
      if (!pending.sent && !gear.survival) {
        if (game.guest) game.coop.weather?.(pending.name)
        else set(pending.name,0)
      }
      pending.sent = true
      if (!game.guest || now>pending.due+2500) pending = undefined
    }
    const wet = power>.25
    if (!game.guest) {
      // The forecast returns once whoever set the weather leaves Creative.
      if (by!==undefined && (by===0 ? gear.survival : game.coop?.players.get(by)?.survival!==false)) set('natural')
      freeze()
      advance(power>.5 ? api.twisterId : 0,dt)
      wreck.update(now,dt,twister)
      spin()
      blaze()
      if (kind==='storm' && power>.6) lightning()
      else nextBolt = now+2500
      if (!wet) frozen = 0
      if (now>=next) {
        next = now+beat
        flow(wet)
        liquids.raining = wet
        if (wet) {
          liquids.rain(exposed)
          for (let i=0;i<4;i++) {
            const at = game.regrow?.puddle()
            if (at && home(at) && at[1]<snowLine && liquids.cells.size<mostWater*2 && exposed(...at)) liquids.add(...at,1)
          }
          snow()
          for (const [id,{p}] of game.flames) if (home(p) && !fierce(p) && exposed(...p)) game.flames.delete(id)
        }
      }
      if (wet) for (const m of mobs.animals) if (m.burning>now && dries(m.p)) m.burning = 0
    } else {
      wreck.follow(dt)
      if (twister && now-twister.heard>1500) {
        twister = null
        wreck.receive([],now)
      } else if (twister) for (let i=0;i<3;i++) twister.p[i] += (twister.to[i]-twister.p[i])*Math.min(1,dt*8)
    }
    if (feet && home(feet)) {
      sweep()
      if (wet && mobs.stats.burning>now && dries(feet)) mobs.stats.burning = 0
    }
    announce()
    const here = feet && home(feet), open = here && exposed(...feet)
    const outside = here ? feet[1]<0 ? .12 : open ? 1 : .45 : 0
    ambience(power*outside*(kind==='storm' ? 1 : .7),here ? howl() : 0,open)
  }
  // How loud the howl is: far off through the warning, deafening up close.
  function howl () {
    if (!twister) return alert?.kind==='tornado' ? .12*(1-alert.seconds/30) : 0
    return clamp(1.05-Math.hypot(...feet.map((v,i)=>v-twister.p[i]))/75,.1,1)**2
  }
  // Rain puts out a burning body, but not one still standing in lava.
  const dries = p => home(p) && exposed(...p) && !liquids.hot(...p.map(Math.floor))
  // The host sends the twister, which it steers, and any weather it forced.
  function shared () { return {twister:twister?.p,weather:forced,wrecks:wreck.wrecks.length ? wreck.shared(now) : undefined} }
  function force (name) {
    if (name===forced || !(name===undefined || kinds.includes(name))) return
    forced = name
    forecast = makeForecast(seed,forced)
    easing = true
    passed = 0
  }
  // Only the host calls this, for itself or for a guest in Creative.
  function set (name,id) {
    if (!choices[name]) return
    by = name==='natural' ? undefined : id
    force(name==='natural' ? undefined : name)
  }
  const choice = () => pending?.name ?? forced ?? 'natural'
  // Step to the next choice. It waits a moment, so passing by one is harmless.
  function cycle () {
    if (gear.survival) return
    const names = Object.keys(choices)
    pending = {name:names[(names.indexOf(choice())+1)%names.length],due:now+1200}
  }
  function receive (data) {
    if (pending?.sent && (data.weather ?? 'natural')===pending.name) pending = undefined
    force(data.weather)
    if (data.wrecks || wreck.wrecks.length) wreck.receive(data.wrecks,now)
    const p = data.twister
    if (!Array.isArray(p) || p.length!==3 || !p.every(Number.isFinite)) return
    twister ??= {p:[...p],born:now}
    if (Math.hypot(twister.p[0]-p[0],twister.p[2]-p[2])>20) twister.p = [...p]
    twister.to = p
    twister.heard = now
  }
  function reset () {
    streams.length = bolts.length = embers.length = 0
    caught = 0
    gear.toss = null
    twister = null
    wreck.reset()
    passed = 0
    said = ''
  }
  const api = gear.weather = { sense,update,set,cycle,
    get choice () { return choice() }, get label () { return choices[choice()] },
    strike,bolt,exposed,shared,receive,reset,streams,bolts,
    get kind () { return kind }, get power () { return power }, get twister () { return twister },
    // Rain keeps every creature from appearing. A storm lets monsters out.
    get calm () { return kind==='rain' && power>.25 },
    get storm () { return kind==='storm' && power>.25 },
    get gloom () { return power*(kind==='storm' ? .95 : .7) },
    get green () { return green*power },
    // The line on the display: a countdown, then the tornado itself.
    get alert () {
      if (feet && !home(feet)) return
      if (twister) return {kind:'tornado',text:'🌪 Tornado! Take cover'}
      if (!alert) return
      const time = Math.floor(alert.seconds/60)+':'+String(alert.seconds%60).padStart(2,'0')
      return {kind:alert.kind,text:{rain:'🌧 Rain in ',storm:'⛈ Storm in ',tornado:'🌪 Tornado in '}[alert.kind]+time}
    },
    // One soft pulse for each strike, never a flicker.
    flash (at) {
      const b = bolts[bolts.length-1]
      return b ? Math.max(0,1-(at-b.at)/420)**2 : 0
    },
    roof:(x,z) => world.roof(x,z) }
  return api
}
