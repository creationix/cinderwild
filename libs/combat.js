import { blastRadius } from './crater.js'

// `again` is how often a miss is followed at once by a second, quicker go.
// The warning locks in both direction and range. The renderer draws the
// same attack the simulation will resolve, even if the player moves.
export const attacks = {
  archer:  { range:12, windup:1100 },
  shaman:  { range:10, windup:1450 },
  ember:   { range:2.8, fuse:2100, reach:blastRadius },
  streak:  { range:7, windup:800, speed:10, fuse:1650, reach:blastRadius },
  hopper:  { range:4.5, windup:620, duration:480, reach:1.55, again:.45 },
  ram:     { range:6, windup:800, duration:640, reach:1.1, speed:11, again:.35 },
  bandit:  { range:3.3, windup:700, duration:0, reach:3.5, again:.5 },
  snapper: { range:3.5, windup:440, duration:420, reach:1.15, speed:9 }
}

// Openings run 15 to 50 percent past their base time and the next windup
// waits a little longer, so a counter has room and the rhythm isn't fixed.
// `m.slack` stretches every warning and opening on Easy and trims them on Hard.
export function open (m,now,base,rest=250) {
  m.quick = false
  m.exposed = m.recover = now+base*(m.slack || 1)*(1.15+.35*Math.random())
  m.ready = m.recover+rest+250*Math.random()
}

function arm (m,now,sound) {
  m.charge = m.speed = 0
  m.fuse = now+attacks[m.type].fuse
  sound('fuse')
  return false
}

export function defuse (m,now,sound) {
  m.fuse = 0
  open(m,now,1800,350)
  sound('opening')
}

export function pursue (m,now,feet,distance,angle,aggressive,clear,hurtPlayer,sound) {
  if (m.stunned>now || m.recover>now || m.recoil>now) return false
  const attack = attacks[m.type]
  const leap = m.type==='hopper', slash = m.type==='bandit'
  if (m.warning) {
    if (now<m.warning) return false
    m.warning = 0
    m.charge = now+(attack.fuse ? 1000*m.aim/attack.speed : attack.duration)
    if (leap) m.vy = 5.3
  }
  if (m.charge) {
    if (attack.fuse) {
      if (now<m.charge && distance>1) return true
      return arm(m,now,sound)
    }
    // A leap only hurts on landing. Rushes can connect anywhere along
    // their path, while a sword swing covers the front half-circle.
    if (leap && now<m.charge) return true
    m.swung = now
    const contact = distance<=attack.reach && (!slash || Math.cos(angle-m.goal)>=0) &&
      Math.abs(feet[1]-m.p[1])<1.25 && clear(m.p,feet)
    if (!contact && now<m.charge) return true
    m.charge = m.speed = 0
    if (contact) {
      hurtPlayer(now,m.type==='ram' ? 1.5 : 1,m.type)
      m.recoil = now+280
      m.ready = now+((aggressive ? 900 : 1300)+400*Math.random())*(m.slack || 1)
      m.quick = false
    } else if (!m.quick && Math.random()<attack.again) {
      m.quick = true
      m.ready = now+120
    } else {
      open(m,now,1400)
      sound('opening')
    }
    return false
  }
  m.goal = angle
  if (now>=m.ready && distance<=attack.range && (m.grounded || m.aquatic) && clear(m.p,feet)) {
    if (attack.fuse && !attack.speed) return arm(m,now,sound)
    m.warning = now+attack.windup*(m.quick ? .62 : 1)*(m.slack || 1)
    m.aim = distance
    m.speed = 0
    m.rush = leap ? distance*1000/attack.duration : attack.speed
    sound('windup')
    return false
  }
  if (leap && m.grounded && distance>attack.range && now>=m.hop) {
    m.vy = 4.8
    m.hop = now+760
  }
  return distance>1.95
}

// Throw a body away from a point. Heavy ones move half as far, and the push
// lasts until it lands. A thrown one bowls over whatever it meets.
export function knock (m,from,force) {
  if (m.aquatic || !m.p) return
  const x = m.p[0]-from[0], z = m.p[2]-from[2], d = Math.hypot(x,z) || 1
  force *= m.type==='ram' ? .5 : 1
  m.push = [x/d*force,z/d*force]
  m.vy = 1.6+force*.3
  m.grounded = false
}

const reach = 3.4
// Every swing hurts, whatever the monster is doing. The third in a quick row
// is a heavy one. Good timing is a bonus: a parry just before the blow, a hit
// while it is open, or a blow to a bandit's back is a counter.
// `all` is everything a sword could also catch in front of the player.
export function strike (m,now,gear,stats,damage,sound,origin,all = [],clear) {
  if (now<stats.swing) return
  const since = stats.swing ? now-stats.swing : Infinity, sword = gear.held==='sword'
  stats.swing = now+340
  stats.combo = since<450 ? ((stats.combo || 0)+1)%3 : 0
  m.angry = true
  m.foe = m.fumed = 0
  gear.wear(now)
  const dx = origin[0]-m.p[0], dz = origin[2]-m.p[2], far = Math.hypot(dx,dz) || 1
  const behind = yaw => (dx*Math.sin(yaw)+dz*Math.cos(yaw))/far < -.35
  if (m.fuse && behind(m.yaw)) {
    defuse(m,now,sound)
    gear.notice('Disarmed!',now)
    return
  }
  const parry = sword && since>=310 && m.warning>now && m.warning-now<=260
  const counter = parry || now<m.exposed || (m.type==='bandit' && m.warning>now && behind(m.goal))
  const heavy = counter || stats.combo===2, power = sword ? gear.tier===5 ? 4 : 2 : 1
  if (counter) {
    gear.notice(parry ? 'Parry!' : 'Counter!',now)
    m.exposed = 0
  }
  // A heavy hit breaks an attack. Any hit spoils an aim or a spell.
  if ((m.warning && (heavy || m.type==='shaman' || m.type==='archer')) || (m.charge && heavy)) {
    m.warning = m.charge = m.speed = 0
    m.patient = null
    open(m,now,parry ? 1150 : 500,300)
  }
  sound(heavy ? 'counter' : 'hit')
  damage(m,power*(counter ? 2 : heavy ? 1.5 : 1),now,true)
  knock(m,origin,heavy ? 9 : 3.5)
  if (sword) for (const other of all) {
    if (other===m || !other.hostile || other.dead) continue
    const x = other.p[0]-origin[0], z = other.p[2]-origin[2], d = Math.hypot(x,z)
    if (d>reach || Math.abs(other.p[1]-m.p[1])>1.5 || (-x*dx-z*dz)/((d || 1)*far)<.4 || !clear(other.p,m.p)) continue
    other.angry = true
    other.foe = other.fumed = 0
    damage(other,power*(heavy ? 1 : .5),now,true)
    knock(other,origin,heavy ? 8 : 3)
  }
}

// A monster hit by another one turns on it for a while.
export function provoke (m,by,now) {
  if (m===by || m.dead || by.dead || m.aquatic || by.aquatic) return false
  const news = m.foe!==by && !(m.fumed>now)
  m.foe = by
  m.fumed = now+9000
  return news
}
export function foeOf (m,now) {
  const f = m.foe
  if (f && !f.dead && m.fumed>now && Math.hypot(f.p[0]-m.p[0],f.p[2]-m.p[2])<15 && Math.abs(f.p[1]-m.p[1])<3) return f
  m.foe = m.fumed = 0
}

// Whoever else stands where a blow lands is hit by it too.
export function stray (m,now,all,clear,damage) {
  const { reach:far = 0 } = attacks[m.type]
  for (const other of all) {
    if (other===m || !other.hostile || other.dead || other.grazed>now) continue
    const x = other.p[0]-m.p[0], z = other.p[2]-m.p[2], d = Math.hypot(x,z)
    if (d>far+(m.type==='bandit' ? 0 : .3) || Math.abs(other.p[1]-m.p[1])>1.25 ||
      (m.type==='bandit' && (x*Math.sin(m.goal)+z*Math.cos(m.goal))/(d || 1)<.35) || !clear(m.p,other.p)) continue
    other.grazed = now+700
    damage(other,m.type==='ram' ? 3 : 2,now)
    knock(other,m.p,m.type==='ram' ? 8 : 5)
  }
}
