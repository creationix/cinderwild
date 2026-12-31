// The fox who dug you out. It keeps to whoever is nearest, sleeps at home,
// growls when something hunts nearby, and nothing can hurt it. Once fed, it
// fights whatever hunts the people it is with. The host moves
// it, and guests know it by its name.
import { knock } from './combat.js'
export const friendId = 'friend'
const meal = 600000
const far = 24
export const off = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2])

export function companion (game,world,liquids,add) {
  let warned = -Infinity, since = 0, last, idle = 0, seen, fed = 0, bites = 0, ready = 0
  const { solid } = world
  function people (feet) {
    const list = feet && !game.mobs.stats.respawn ? [{ id:null,p:feet,yaw:game.viewYaw ?? 0 }] : []
    for (const [id,o] of game.coop?.players ?? []) if (o.feet && !o.respawning) list.push({ id,p:o.feet,yaw:o.viewYaw ?? 0 })
    return list
  }
  // Level ground with room to stand, near this height.
  function footing (x,y,z) {
    x = Math.floor(x); z = Math.floor(z)
    if (!world.loaded(x,z)) return
    for (let h=Math.floor(y)+2;h>y-6;h--) if (solid(x,h-1,z) && !solid(x,h,z) && !solid(x,h+1,z) && !liquids.get(x,h,z)) return [x+.5,h,z+.5]
  }
  // Behind them first, then all the way round.
  function near (who,r) {
    for (let k=0;k<8;k++) {
      const a = who.yaw+(k&1 ? 1 : -1)*Math.ceil(k/2)*.8, spot = footing(who.p[0]+Math.sin(a)*r,who.p[1],who.p[2]+Math.cos(a)*r)
      if (spot) return spot
    }
  }
  // Keep one fox about, close enough to matter.
  function tick (now,feet,animals) {
    const home = game.home, m = animals.find(a => a.home===friendId)
    if (!home) return
    const all = people(feet), from = m?.p ?? home.nest
    all.sort((a,b) => off(a.p,from)-off(b.p,from))
    const who = all[0]
    if (!who) return
    if (m && off(m.p,who.p)<far && Math.abs(m.p[1]-who.p[1])<14 && world.loaded(m.p[0],m.p[2]) && !solid(...m.p.map(Math.floor))) return warn(m,who,now,animals)
    // Nobody in the air gets a fox until there's ground below.
    const spot = home.inside(who.p) ? home.nest.map((n,i) => i===1 ? n : n+.5) : near(who,m ? 4 : 3)
    if (m) animals.splice(animals.indexOf(m),1)
    if (spot && world.loaded(spot[0],spot[2])) add(spot.slice(),'fox',friendId,who.yaw,now).friend = true
  }
  function warn (m,who,now,animals) {
    // In a guardian's own move, it faces the way that's safe.
    const safe = who.id===null && game.quest?.fight?.safe
    if (safe) m.alert = { p:safe,until:now+400 }
    if (now-warned<45000 || home(who.p)) return
    const foe = animals.find(a => a.hostile && !a.grudge && !a.dead && off(a.p,who.p)<15 && Math.abs(a.p[1]-who.p[1])<8)
    if (!foe) return
    warned = now
    m.alert = { p:foe.p,until:now+2600 }
    const text = 'Your fox growls · '+(m.fed ? 'Something is close' : 'Pet it with a pumpkin or a gem and it will fight')
    if (who.id===null) game.gear.notice(text,now)
    else game.coop.feedback?.(who.id,text)
  }
  const home = p => !!game.home?.safe(p)
  // The nearest monster that is after somebody. Villagers aren't monsters.
  function quarry (m,who) {
    let best, near = 13
    for (const a of game.mobs.animals) {
      const d = off(a.p,m.p)
      if (!a.hostile || a.dead || a.grudge || a.aquatic || a.prey===undefined || d>=near || off(a.p,who.p)>15 || Math.abs(a.p[1]-m.p[1])>3) continue
      best = a
      near = d
    }
    return best
  }
  // Every third bite is a burst of starlight that throws back all around it.
  function bite (m,prey,who,now) {
    if (now<ready) return
    ready = now+750
    const burst = ++bites%3===0, { animals,wound } = game.mobs
    if (burst) game.burst?.(m.p.map(Math.floor),now)
    for (const a of burst ? animals.filter(a => a.hostile && !a.dead && !a.grudge && off(a.p,m.p)<4 && Math.abs(a.p[1]-m.p[1])<3) : [prey]) {
      wound(a,burst ? 3 : 1.5,now,who.id ?? undefined)
      knock(a,m.p,burst ? 9 : 4)
    }
  }
  // Where to go this moment. Sets the way, the pace and whether it naps.
  function steer (m,now,feet) {
    const all = people(feet).sort((a,b) => off(a.p,m.p)-off(b.p,m.p)), who = all[0], errand = game.morning?.errand
    m.still = m.moving = false
    m.think = now+300
    if (!who) return
    if (m.fed && now>=fed) game.gear.notice('Your fox is hungry again',now)
    m.fed = now<fed
    if (!seen || off(who.p,seen)>1.5) { seen = who.p.slice(); idle = now }
    let to, close = .8, pace = 2.6
    const prey = m.fed && !home(who.p) && quarry(m,who)
    // It stops to point, but not while they walk away from it.
    if (!prey && m.alert?.until>now && off(who.p,m.p)<6) {
      m.goal = Math.atan2(m.alert.p[0]-m.p[0],m.alert.p[2]-m.p[2])
      return
    }
    if (prey) {
      to = prey.p
      close = prey.r+.9
      pace = 6.8
      if (off(to,m.p)<close+.4) bite(m,prey,who,now)
    } else if (errand) { to = errand.p; pace = 5.8 }
    else if (home(who.p) && (game.night || now-idle>9000)) {
      to = game.home.nest.map(n => n+.5)
      close = .5
      if (off(to,m.p)<close) { m.still = true; return }
    } else {
      // A step behind, out of the way of tools.
      to = [who.p[0]+Math.sin(who.yaw+.6)*1.9,who.p[1],who.p[2]+Math.cos(who.yaw+.6)*1.9]
      close = 1.3
      const d = off(who.p,m.p)
      if (d<3.4 && d>1.1) close = 2.6
      pace = d>9 ? 6.4 : d>4.5 ? 4.6 : 2.6
    }
    // Between indoors and out, by way of the door.
    const door = game.home?.door, inside = door && game.home.inside(m.p)
    if (door && inside!==game.home.inside(to) && (inside || off(m.p,door)<9)) {
      to = [door[0]+.5,door[1],door[2]-(inside ? 1 : 3)]
      close = .4
    }
    const d = off(to,m.p)
    if (d<close) {
      last = null
      m.goal = Math.atan2(who.p[0]-m.p[0],who.p[2]-m.p[2])
      return
    }
    m.goal = Math.atan2(to[0]-m.p[0],to[2]-m.p[2])
    m.moving = true
    m.pace = pace
    // Stuck behind something: turn up on the other side of it.
    if (!last || Math.hypot(m.p[0]-last[0],m.p[2]-last[1])>.7) { last = [m.p[0],m.p[2]]; since = now }
    else if (now-since>1600) {
      const spot = errand ? footing(...to) : near(who,2.4)
      if (spot) for (let i=0;i<3;i++) m.p[i] = spot[i]
      m.vy = 0
      last = null
    }
  }
  return { tick,steer,feed (now) { fed = now+meal } }
}

// Its coat, by the land it lives in: body, chest, ears and paws, and how big
// its ears are. A size of its own makes it a fennec.
export const coats = {
  meadow:[0xe96823,0xffedc9,0x342434,1],
  giants:[0x6b4a3c,0xd8b48c,0x241a22,1],
  amber:[0xc7622c,0xffd9a0,0x4a2418,1],
  blossom:[0xf6d9c4,0xfff6ee,0xd98aa0,1],
  moor:[0x8a8fa3,0xe4e6ee,0x3a3d50,1],
  pillars:[0xd98146,0xfff0d8,0xffffff,1],
  steppe:[0xd9a54a,0xfff0c4,0x54381f,1.35],
  mesas:[0xb8462a,0xf4c49a,0x3d1a18,1.1],
  cinder:[0x2c2830,0x57505c,0xff7a2a,1.05],
  snows:[0xf3f7fc,0xffffff,0x66718a,.9],
  dunes:[0xe6bd80,0xfff3da,0x7a5636,1.75],
  lamps:[0xb9aee0,0xf4eeff,0x3b3560,1.3],
  roots:[0x7d8f4e,0xe6e8b8,0x3a3320,1.2],
  kiln:[0x8c4a34,0xffb45e,0x241c20,1.1],
  hollow:[0x0d0b12,0x1c1822,0xf4f0e0,1.3],
  court:[0xf0d3a0,0xfff8e8,0x2e2024,2,.8],
  rime:[0xbfe0f2,0xffffff,0x4a7ba6,1.1]
}
