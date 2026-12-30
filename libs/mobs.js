import { tactics, sense, crash, ranged } from './tactics.js'
import { blastHarm, blastRadius } from './crater.js'
import { aim } from './ray.js'
import { dying } from './defeat.js'
import { defuse, pursue, strike, provoke, foeOf, knock } from './combat.js'
import { seededRandom } from './noise.js'
import { findTrail } from './fox.js'
import { ceiling, index, surface as groundHeight, slotY } from './height.js'
import { makeGear, harm, slack } from './gear.js'
import { blocks, turf, ofKind } from './blocks.js'
import { makeSweep } from './player.js'
import { makeTread } from './tread.js'
import { households } from './council.js'
import { inRealm } from './realm-place.js'
import { native, watched, gust } from './realm-mobs.js'
import { launchers } from './launchers.js'
import { kins, wildlife } from './land-mobs.js'
import { companion, friendId } from './friend.js'

export const enemyHealth = { archer:5, shaman:7, ember:6, streak:6, hopper:6, snapper:6, bandit:8, ram:10 }
// How much a villager takes once their village has turned on someone.
export const furious = 30
// Allow both groups during the change of light.
export const mobLimit = 14
export const hostileLimit = 5
// How long from one wave of hunters to the next, and how long each one lasts.
const hunts = [70000,42000]
// Fewer come for a player who is new, and none for a while after waking up.
const fewer = 2, rest = 12000
const tau = Math.PI * 2
const ground = ofKind(turf+' moonGrass dirt redSand ash')
const meadow = [[6, 17, 'sheep'], [11, 16, 'pig'], [8, 18, 'chicken'], [13, 15, 'villager'], [16, 27, 'villager'], [21, 10, 'villager']]
const wilds = ofKind('sand snow stone redRock basalt limestone sandstone')
const species = ['pig', 'sheep', 'chicken']
const predators = ['hopper','ram','bandit','archer','shaman','bandit','ember','streak']
const enemies = [[14, 13, 'hopper'], [3, 18, 'ram'], [7, 27, 'bandit'], [23,16,'archer'], [0,24,'shaman']]
export const maxHearts = 5

// Hearts lost by falling this many blocks, for people and thrown creatures.
export const fallDamage = blocks => blocks >= 25 ? 3 : blocks >= 13 ? 2 : blocks >= 5 ? 1 : .5

export function makeMobs (world, liquids, solid = world.solid, reward = () => {}, sound = () => {}, fire, explode) {
  const animals = []
  let caller, friend
  const visitors=new Map()
  let last, night = false, nextSpawn = 0, fresh = false, restUntil = 0
  // Who is out of hearts: guests by id, and this player as null.
  const down = new Set()
  const healReady = new Map()
  const defeated = new Map()
  const stats = { hearts: maxHearts, gems: 0, immune: 0, respawn: 0, hit: 0, pickup: 0, swing: 0 }

  const gear = makeGear(stats, sound)

  function collect (now) {
    gear.gem(now, Math.min(1,maxHearts-stats.hearts))
    stats.hearts = Math.min(maxHearts, stats.hearts + 1)
    stats.pickup = now + 650
    sound('gem')
  }

  function damage (m, amount, now, melee = false) {
    if (m.dead || m.friend) return
    // Small hits glance off crystal unless it is folded away.
    if (m.kin==='shardback' && amount<3 && !(m.exposed>now)) amount *= .5
    m.hp -= amount
    m.hurt = now + 180
    // Hazards can interrupt an attack. Melee hits never pin a monster.
    if (!melee && !m.fuse && now >= m.staggerReady) {
      m.staggerReady = now + 2400
      m.stunned = now + 250
      m.warning = m.charge = 0
      m.ready = now + 600
      m.vy = 3
      m.speed = 0
    }
    if (m.hp <= 0) {
      m.dead = now + 320
      defeated.set(m.home, now + 30000)
      const game=api.game
      if (m.hostile && !m.grudge) game?.town?.victory(m.p,melee ? caller?.look?.name || game.look?.name || 'Explorer' : null)
      if (m.role!=null) game?.town?.fallen(m)
      if (m.loot && caller) game.coop.reward(caller.id,m.loot)
      else if (m.loot) reward(m.p,now,m.loot)
      if (m.kin==='sporeling' && !m.small) split(m,now)
      sound('pop')
    } else sound('smack')
  }

  // The cause is kept for the play log: what kills players, and how often.
  function hurtPlayer (now, damage = 1, cause = 'mob', by) {
    if (stats.respawn || now < stats.immune || gear.block(now)) return
    stats.cause = cause
    stats.by = by
    // The monster level scales what monsters and guardians do, not falls, fire, water or blasts.
    const wild = !['fall','blast','burn','drown','crush'].includes(cause)
    stats.hearts = Math.max(0, stats.hearts - damage * (wild ? harm[gear.level] ?? 1 : 1) * (gear.survival ? gear.tier>=2 ? .75 : 1 : cause==='villager' ? 1 : .25))
    stats.hit = now + 450
    stats.immune = now + 1450
    if (!stats.hearts) {
      stats.respawn = now + dying
      stats.burning = 0
    }
    sound(stats.hearts ? 'ouch' : 'defeat')
  }

  // Sample the short path between mouths and player to prevent hits through walls.
  function clear (p, feet) {
    const steps=Math.max(8,Math.ceil(Math.hypot(p[0]-feet[0],p[2]-feet[2])*2))
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      if (solid(Math.floor(p[0] + (feet[0]-p[0])*t), Math.floor(p[1]+.55+(feet[1]-p[1])*t),
        Math.floor(p[2] + (feet[2]-p[2])*t))) return false
    }
    return true
  }

  // Harm from one monster to another, and the grudge that follows.
  const infight = (m,now,feet) => (victim,n) => {
    if (!victim.hostile || m.grudge && victim.grudge) return
    damage(victim,n,now)
    if (!provoke(victim,m,now)) return
    if (feet && Math.hypot(feet[0]-m.p[0],feet[2]-m.p[2])<16) gear.notice('They turned on each other!',now)
  }

  function reset () {
    visitors.clear()
    animals.length = 0
    stats.trail = null
    defeated.clear()
    gear.reset()
    stats.burning = 0
    stats.current = null
    stats.air = 1
    stats.airUntil = null
    stats.swimming = false
    stats.hearts = maxHearts
    stats.gems = stats.immune = stats.respawn = stats.hit = stats.pickup = stats.swing = 0
    last = undefined
    nextSpawn = restUntil = 0
    down.clear()
    healReady.clear()
  }

  // Two little ones hop out of a beaten sporeling.
  function split (m,now) {
    for (const side of [-1,1]) {
      const p = [m.p[0]+side*.3,m.p[1]+.05,m.p[2]]
      if (solid(...p.map(Math.floor))) continue
      const small = add(p,'hopper',m.home+(side<0 ? '/a' : '/b'),m.yaw,now,'sporeling')
      Object.assign(small,{small:true,hp:2,loot:0,r:.25,height:.65,vy:5,grounded:false,push:[side*4,-2],stunned:now+500})
      small.sweep = makeSweep(solid,p,[-.25,0,-.25],[.25,.65,.25])
      small.tread = makeTread(solid,p,small.sweep)
    }
  }
  function spawn (x, z, type, home, eye, now, surface, highGround = false, kin) {
    const aquatic = type === 'snapper'
    const hostile = !!enemyHealth[type]
    if (defeated.has(home) || animals.some(m => m.home === home)) return
    const own = api.game?.home
    if (hostile && own && Math.hypot(x-own.x,z-own.z)<30) return
    const col = world.columns.get((x >> 4) + ',' + (z >> 4))
    if (!col?.kinds) return
    const slot = (x & 15) + (z & 15) * 16
    const y = surface ?? groundHeight(col.occupancy,slot)
    if (!y || y > ceiling-2 || solid(x, y, z) || solid(x, y+1, z)) return
    if (!aquatic) {
      const kind = col.kinds[index(x,y-1,z)] - 1
      if (liquids.get(x,y,z)) return
      // Avoid stranding guides high above the player. A valley floor
      // beside a cliff is fine if the fox has two ways out.
      if (type==='fox') {
        if (!highGround && Math.abs(y-eye[1])>6) return
        const exits = [[1,0],[0,1],[-1,0],[0,-1]].filter(([a,b])=>
          !solid(x+a,y+1,z+b) && solid(x+a,y-2,z+b))
        if (exits.length<(highGround ? 4 : 2)) return
      }
      if ((!kin || kins[kin].land) && type!=='villager' && surface===undefined && !ground.has(kind) && !(kin && wilds.has(kind)) &&
          !(type==='fox' && (kind===blocks.snow.index || kind===blocks.stone.index))) return
    }
    x += 0.5
    z += 0.5
    const range = Math.hypot(eye[0] - x, eye[2] - z)
    if (range < (hostile ? 6 : 3) || range > 36) return
    const p = [x, aquatic ? y+.55 : y, z]
    const m = add(p,type,home,Math.atan2(eye[0] - x, eye[2] - z),now,kin)
    m.surface = surface
  }
  function add (p, type, home, yaw, now, kin) {
    const own = kins[kin], [x,,z] = p, hostile = !!enemyHealth[type], aquatic = type==='snapper'
    const r = own ? own.r : type === 'chicken' ? 0.26 : 0.43
    const human = type === 'villager' || type === 'bandit' || ranged(type)
    const height = own ? own.height : human ? 1.89 : aquatic ? .78 : type === 'chicken' ? 0.91 : type === 'sheep' || type === 'ram' ? 1.34 : 1.05
    const roll = hostile ? Math.random() : 1
    const loot = type==='ram' && roll<.12 ? 2 : roll<.35 ? 1 : 0
    const hp = own?.hp ?? enemyHealth[type] ?? 2
    const m = { kin, loot, maxHP:hp,tactical:!!api.game?.town, staggerReady:0, stunned:0, type, aquatic, p, home, x, z, r, height, yaw, goal: yaw, speed: 0, moving: false,
      sweep: makeSweep(solid, p, [-r, 0, -r], [r, height, r]),
      hostile, angry: false, hp, warning: 0, charge: 0, ready: now + 700, recover:0, exposed:0,
      hurt: 0, dead: 0, recoil: 0, hop: now + 1000, stride: 0, vy: 0, grounded: !aquatic, petUntil: 0, scared: 0,
      think: now + 1600 + Math.random() * 2000 }
    m.tread = makeTread(solid,p,m.sweep)
    animals.push(m)
    return m
  }

  // People whose village was wrecked take up swords and bows against whoever
  // did it, and put them down again once enough homes are built back.
  function rouse (m,grudge) {
    if (m.grudge===grudge) return
    if (!grudge!==!m.grudge) Object.assign(m,{ type:!grudge ? 'villager' : m.resident%3===1 ? 'archer' : 'bandit',
      hostile:!!grudge,angry:!!grudge,departing:false,hp:grudge ? furious : 2,maxHP:grudge ? furious : 2,warning:0,charge:0,petUntil:0,prey:undefined })
    m.grudge = grudge
  }

  function summon (m,eye,now) {
    if (animals.filter(a=>a.hostile).length>=(fresh ? fewer : hostileLimit)) return false
    const count=animals.length
    spawn(Math.floor(m.p[0])+2,Math.floor(m.p[2]),'hopper',m.home+'/spawn',eye,now)
    return animals.length>count
  }

  // Storm wraiths are archers in another shape, so they fight, take hits
  // and cross a shared game the same way.
  function haunt (x,y,z,eye,now) {
    let count = 0
    for (const [a,b] of [[1,0],[-1,1]]) {
      if (animals.length>=mobLimit+hostileLimit || animals.filter(m=>m.hostile).length>=hostileLimit+1) break
      const home = 'wraith'+(x+a)+','+(z+b), before = animals.length
      spawn(x+a,z+b,'archer',home,eye,now,solid(x+a,y-1,z+b) ? y : undefined)
      if (animals.length===before) continue
      Object.assign(animals[before],{ghost:true,loot:1})
      count++
    }
    return count
  }

  function water (x,y,z) {
    return liquids.get(Math.floor(x),Math.floor(y),Math.floor(z))?.type === 'water'
  }

  // Only inspect nearby generated pond slots on spawn ticks. Prefer deep water.
  function pondSpawn (cx,cz,eye,now) {
    const id = cx+','+cz
    const slots = world.columns.get(id)?.pond
    if (!slots?.length || defeated.has('pond'+id) || animals.some(m=>m.home==='pond'+id)) return
    for (const slot of slots) {
      const x = cx*16+(slot&15), z = cz*16+((slot>>4)&15), y = slotY(slot)
      if (!water(x,y,z) || water(x,y+1,z) || !water(x,y-2,z)) continue
      if (animals.some(m=>m.aquatic && Math.hypot(m.x-x,m.z-z)<12)) return
      if (Math.hypot(eye[0]-x-.5,eye[2]-z-.5)<6) continue
      spawn(x,z,'snapper','pond'+id,eye,now,y)
      return
    }
  }

  const random = seededRandom(world.seed || '')
  function guides (eye,now) {
    if (!world.seed || animals.some(m=>m.type==='fox')) return
    // One small search area per 96-block region, away from the starter village.
    const cx = Math.floor(eye[0]/96), cz = Math.floor(eye[2]/96)
    for (let i=cx-1;i<=cx+1;i++) for (let j=cz-1;j<=cz+1;j++) {
      const x = i*96+16+Math.floor(random(i,j,452)*64)
      const z = j*96+16+Math.floor(random(i,j,453)*64)
      if (Math.hypot(x-eye[0],z-eye[2])>32 || Math.hypot(x-14,z-23)<55) continue
      for (const high of [false,true]) for (let n=0;n<13;n++) {
        const before = animals.length
        spawn(x+(n*5)%13-6,z+(n*7)%13-6,'fox','fox'+i+','+j,eye,now,undefined,high)
        if (before<animals.length) return
      }
    }
  }

  function populate (eye, now, peaceful) {
    for (const [id, until] of defeated) if (now >= until) defeated.delete(id)
    for (const [id,until] of healReady) if (now>=until) healReady.delete(id)
    // The departing group must not use up the incoming group's slots.
    let limit = (!night ? mobLimit : now<restUntil ? 0 : fresh ? fewer : hostileLimit) + animals.filter(m=>m.hostile!==night || m.friend && !night).length
    const calm = api.game?.weather?.calmAt?.(eye)
    if (!night && !calm && animals.length<limit) guides(eye,now)
    if (peaceful) return
    const life=api.game?.town
    // People stand on whatever ground is left, even the floor of a crater.
    const footing=(x,z,y0)=>{
      for (let y=y0+3;y>y0-10;y--) if (solid(x,y-1,z) && !solid(x,y,z) && !solid(x,y+1,z)) return y
    }
    const loaded=(x,z)=>!!world.columns.get((x>>4)+','+(z>>4))?.kinds
    function house (home,spots,traits) {
      if (animals.some(m=>m.home===home) || defeated.has(home)) return
      if (animals.length>=limit) {
        const spare=animals.findIndex(m=>!m.hostile && m.type!=='fox' && m.role==null &&
          Math.hypot(m.p[0]-eye[0],m.p[2]-eye[2])>12)
        if (spare<0) return
        animals.splice(spare,1)
      }
      const count=animals.length
      let ground=!spots.every(([x,z])=>loaded(x,z))
      for (const [x,z,y0] of spots) {
        const y=footing(x,z,y0)
        if (y===undefined || liquids.get(x,y,z)) continue
        ground=true
        if (animals.some(m=>Math.floor(m.p[0])===x && Math.floor(m.p[2])===z)) continue
        spawn(x,z,'villager',home,eye,now,y)
        if (animals.length>count) break
      }
      if (animals.length>count) Object.assign(animals[count],traits)
      else limit--
      // A doorstep that no longer exists can't be visited. Give it up so
      // the journal looks further out.
      if (!ground && traits.place) life.fallen(traits)
    }
    // Nobody lingers at a home that was given up.
    if (life) for (let i=animals.length;i--;) {
      const m=animals[i]
      if (!m.dead && ((m.place && life.gone(m.place.key)) || m.town?.lost)) animals.splice(i,1)
    }
    if (life) for (const m of animals) if (m.town && !m.dead) rouse(m,life.grudge(m.town))
    const town=life?.near(eye)
    // It's always the same hour in a city underground.
    if (town && (!night || town.y<0 || life.grudge(town))) {
      // In older worlds the smith stays at the market.
      const fixed=life.market && town===life.towns[0]
      for (let i=0;i<6;i++) {
        if (town.gone.includes(i) || (fixed && !i)) continue
        const route=life.route?.(town,i)
        const spots=route ? [] : [0,1,2,3].map(k=>{
          const angle=i*1.05+Math.floor(now/500)*.52+k*.6, r=5+k*2
          return [Math.floor(town.x+Math.sin(angle)*r),Math.floor(town.z+Math.cos(angle)*r),town.y]
        })
        // On the outskirts the square can be out of spawn range. Meet a
        // resident on the walk from their own house, never through a wall.
        if (route) {
          for (let k=6;k<route.length;k+=5) {
            const [a,b]=route[k]
            if (Math.hypot(a-eye[0],b-eye[2])<35) spots.push([Math.floor(a),Math.floor(b),town.y])
          }
        }
        if (spots.length) house(town.name+'/'+i,spots,{resident:i,town,commuting:!!route,role:households[i],name:life.name(town,i)})
      }
    }
    // Hermits keep to their own door. Only the delver is in at night.
    if (life) for (const {place,role,name} of life.folk(eye)) {
      const [x,y,z]=place.stand
      if ((night && place.kind!=='cave') || Math.abs(y-eye[1])>24) continue
      // The outer ring is for a visitor already standing on the doorstep.
      const steps=[[0,0],[1,0],[0,1],[-1,0],[0,-1],[4,0],[0,4],[-4,0],[0,-4]]
      house('@'+place.key,steps.map(([a,b])=>[x+a,z+b,y]),{role,name,place})
    }
    // The weather at home doesn't reach the realm.
    if (inRealm(eye[0])) return settle(eye,now)
    if (calm) return
    const cx = Math.floor(eye[0] / 16), cz = Math.floor(eye[2] / 16)
    // Leave space for land threats when multiple ponds border the player.
    if (night && animals.length<limit) {
      const before=animals.length
      for (let i=-1; i<=1 && before===animals.length; i++) for (let j=-1; j<=1 && before===animals.length; j++) pondSpawn(cx+i,cz+j,eye,now)
    }
    if (animals.length>=limit) return
    for (const [x, z, type] of (night ? enemies : meadow)) {
      if (life && type==='villager') continue
      spawn(x, z, type, type+':'+x+','+z, eye, now)
      if (animals.length>=limit) return
    }
    // Visit nearer columns first. Stable home IDs survive remeshing and border crossings.
    for (let ring = 0; ring <= 2 && animals.length < limit; ring++) {
      for (let i = -ring; i <= ring; i++) {
        for (let j = -ring; j <= ring && animals.length < limit; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue
          const x = cx + i, z = cz + j
          if (x === 0 && (z === 0 || z === 1)) continue
          let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263)
          h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0
          const a = x * 16 + 3 + h % 10, b = z * 16 + 3 + (h >>> 8) % 10
          // Each land has animals of its own, and some have hunters too.
          const own = wildlife[api.game?.land?.(a,b)?.id]?.[night ? 1 : 0]
          const group = own && !(night && (h >>> 4) % 5 > 2) ? own : night ? predators : species
          const name = group[(h >>> 16) % group.length], kin = kins[name] && name
          spawn(a, b, kin ? kins[kin].base : name, (night ? 'night' : 'day') + x + ',' + z, eye, now, undefined, false, kin)
        }
      }
    }
  }

  // The realm keeps creatures of its own, by the land around them. Below
  // ground they come out in the tunnels near the player.
  function settle (eye,now) {
    const realm = api.game?.realm, deep = eye[1]<3
    if (!realm) return
    const cx = Math.floor(eye[0]/16), cz = Math.floor(eye[2]/16)
    const room = kin => {
      const wild = !!enemyHealth[kins[kin].base], same = animals.filter(m=>m.hostile===wild).length
      return same<(wild ? hostileLimit : 6)
    }
    if (deep) {
      for (let n=0;n<10;n++) {
        const a = Math.random()*tau, r = 8+Math.random()*18, x = Math.floor(eye[0]+Math.sin(a)*r), z = Math.floor(eye[2]+Math.cos(a)*r)
        if (!world.columns.get((x>>4)+','+(z>>4))?.kinds) continue
        for (let y=Math.floor(eye[1])+4;y>eye[1]-9;y--) {
          if (!solid(x,y-1,z) || solid(x,y,z) || solid(x,y+1,z)) continue
          const kin = native('',true,Math.floor(Math.random()*5)), home = 'deep'+(x>>3)+','+(z>>3)
          if (y<1 && room(kin)) spawn(x,z,kins[kin].base,home,eye,now,y,false,kin)
          break
        }
      }
      return
    }
    for (let ring=0;ring<=2;ring++) for (let i=-ring;i<=ring;i++) for (let j=-ring;j<=ring;j++) {
      if (Math.max(Math.abs(i),Math.abs(j))!==ring) continue
      const x = cx+i, z = cz+j
      let h = Math.imul(x,374761393)^Math.imul(z,668265263)
      h = Math.imul(h^(h>>>13),1274126177)>>>0
      const a = x*16+3+h%10, b = z*16+3+(h>>>8)%10, kin = native(realm.biome(a,b).id,false,h>>>16)
      if (room(kin)) spawn(a,b,kins[kin].base,'realm'+x+','+z,eye,now,undefined,false,kin)
    }
  }

  function frighten ([x, y, z], now, radius = blastRadius) {
    for (const m of animals) {
      const dx = m.p[0] - x - 0.5, dz = m.p[2] - z - 0.5
      const d = Math.hypot(dx, m.p[1] - y, dz)*blastRadius/radius
      if (d >= 10 || m.dead) continue
      // Villagers only run.
      const harm = m.type==='villager' ? 0 : Math.round(blastHarm(d*radius/blastRadius,radius,14,6.5))
      if (harm) damage(m,harm,now)
      if (m.dead) continue
      // The blast throws them outward, a bigger one farther. Villagers only hop.
      const near = 1-d/10, size = Math.min(2,Math.sqrt(radius/blastRadius)), flat = Math.hypot(dx,dz) || 1
      if (m.type!=='villager') {
        m.push = [dx/flat*16*near*size,dz/flat*16*near*size]
        m.vy = 4+9*near*size
        m.grounded = false
      } else if (m.grounded) m.vy = 4+5*near
      if (harm && m.hostile) {
        m.stunned = Math.max(m.stunned || 0,now+600)
        continue
      }
      m.goal = Math.atan2(dx, dz)
      m.scared = now + 2200
      m.think = m.scared
      m.moving = true
    }
  }

  // Trace toward the same sun used by the renderer, even with shadows off.
  // Unloaded terrain blocks movement but must not cast an imaginary shadow.
  function sunlit (m, sun, now) {
    if (now < m.checkSun) return m.lit
    const [x,y,z] = m.p
    const head = y + m.height*.85
    const range = Math.min(64,(ceiling-head-.001)/Math.max(.001,sun[1]))
    const hit = aim([x,head,z],sun,world.solid,range)
    m.lit = !hit || !world.loaded(hit.p[0],hit.p[2])
    m.checkSun = now+120
    return m.lit
  }

  let shared = false
  function track (now,eye) {
    let trail = stats.trail
    if (trail && (now>=trail.until || world.kindAt(...trail.chest)!==blocks.treasure.index)) trail = stats.trail = null
    if (trail && !trail.arrived && Math.hypot(eye[0]-trail.chest[0]-.5,eye[2]-trail.chest[2]-.5)<3) {
      trail.arrived = true
      gear.notice('Gold X · Dig '+trail.depth+' blocks to the chest',now)
    }
    return trail
  }
  // New is a player with nothing to fight with who hasn't slept under a roof.
  // Someone who just woke up doesn't find the same monsters around the bed.
  function settleIn (now,eye) {
    const story = api.game?.quest?.state
    fresh = !!story && !(story.tasks&32) && !gear.durability.sword && !launchers.some(r=>gear.durability[r.id])
    const all = [[null,eye,stats.respawn],...Array.from(api.game?.coop?.players ?? [],([id,o])=>[id,o.feet,o.respawning])]
    for (const [id,at,out] of all) {
      if (out) down.add(id)
      else if (down.delete(id)) {
        if (id===null) restUntil = now+rest
        for (let i=animals.length;i--;) {
          const {hostile,p} = animals[i], near = at => Math.hypot(at[0]-p[0],at[2]-p[2])<24
          if (hostile && near(at) && !all.some(([other,spot,out])=>other!==id && !out && near(spot))) animals.splice(i,1)
        }
      }
    }
  }
  function update (now, eye, lure, feet, isNight = false, peaceful = false, sun = [0,1,0]) {
    let trail=track(now,eye)
    settleIn(now,eye)
    if (isNight !== night || peaceful !== shared) {
      if (peaceful !== shared) animals.length = 0
      shared = peaceful
      night = isNight
      if (night) trail = stats.trail = null
      if (night && fresh && api.game.night) {
        restUntil = now+rest
        gear.notice('Night is here · Get under a roof',now)
      }
      for (const m of animals) {
        m.departing = night && !m.hostile && !m.friend && m.place?.kind!=='cave'
        if (m.departing) {
          m.lastSeen = now
          m.think = now
        }
      }
      nextSpawn = 0
    }
    const dt = Math.min(0.1, (now - (last ?? now)) / 1000)
    last = now
    if (now >= nextSpawn) {
      populate(eye, now, peaceful)
      nextSpawn = now + 500
    }
    const own = api.game?.home
    if (own && !peaceful) (friend ??= companion(api.game,world,liquids,add)).tick(now,feet,animals)
    for (let i = animals.length - 1; i >= 0; i--) {
      const m = animals[i], p = m.p
      if (m.dead) {
        if (now >= m.dead) animals.splice(i, 1)
        continue
      }
      const dx = eye[0] - p[0], dz = eye[2] - p[2]
      const distance = Math.hypot(dx, dz)
      const x = Math.floor(p[0]), y = Math.floor(p[1]), z = Math.floor(p[2])
      // Give them time to start walking and ignore momentary camera turns.
      const gone = m.departing ? now-m.lastSeen>1200 : distance>(m.commuting ? 84 : 44)
      if (gone || !world.loaded(x, z) || world.solid(x, y, z)) {
        animals.splice(i, 1)
        continue
      }
      if (m.aquatic && !water(x,y,z)) {
        animals.splice(i,1)
        continue
      }
      const sunlight = !night && !api.game?.weather?.underAt?.(m.p[0],m.p[2]) && m.hostile && !m.grudge && sunlit(m,sun,now)
      const kin = kins[m.kin]
      if (liquids.contact(m, p, m.r, m.height, now, fire, sunlight) && !kin?.fireproof) {
        damage(m, 1, now)
        if (m.dead) continue
      }
      if (kin?.fireproof || m.friend) m.burning = 0
      // Nothing that hunts comes near the home by the crater.
      if (m.hostile && own?.safe(p)) {
        m.scared = m.think = now+1500
        m.goal = Math.atan2(p[0]-own.middle[0],p[2]-own.middle[2])
        m.moving = true
      }
      const fleeing = now < m.scared || m.burning > now
      if (m.burning > now) {
        m.moving = true
        m.think = now + 500
      }
      const game=api.game
      const tactical=game?.town && m.hostile
      const foe=tactical && !fleeing && foeOf(m,now)
      let prey=foe ? foe.p : tactical && !fleeing ? sense(m,game,feet,now,clear) : feet
      if (!foe && prey && own?.safe(prey)) prey=null
      const aggressive = m.grudge || m.angry && (m.prey!=null ? game.coop.players.get(m.prey)?.survival : gear.survival)
      // Warnings and openings last as long as the player it is after has chosen.
      m.slack = slack[(m.prey!=null ? game.coop.players.get(m.prey)?.level : gear.level) ?? 1] ?? 1
      const chasing = tactical ? !!prey && !fleeing : m.hostile && (gear.survival || m.angry) && feet && !fleeing && !stats.respawn &&
        distance < (aggressive ? 20 : 13) && (m.aquatic ? liquids.underwater(feet,.1) : Math.abs(feet[1] - p[1]) < 2.1)
      // At night they come looking for the player, in waves with a rest between.
      const prowling = tactical && !chasing && !fleeing && !m.aquatic && night && !fresh && now%hunts[0]<hunts[1] && gear.survival && !stats.respawn && distance>4
      if (!chasing) m.warning = m.charge = m.exposed = m.recover = 0
      const following = !m.hostile && m.type !== 'villager' && lure && distance < 13 && !fleeing
      const guiding = trail?.home===m.home && m.type==='fox' && !fleeing && now>=m.petUntil
      if (m.fuse) {
        // A lit fuse survives a lost target. Water and a rear strike disarm it.
        m.moving = false
        if (water(x,y,z)) defuse(m,now,sound)
        else if (now>=m.fuse) {
          m.loot = 0
          damage(m,m.hp,now)
          explode([x,y,z],now)
          // Beyond the lakes only its sparks sting.
          if (inRealm(x) && feet && Math.hypot(feet[0]-x,feet[1]-y,feet[2]-z)<3.4) hurtPlayer(now,1,'burn')
          continue
        }
      } else if (m.departing) {
        m.moving = true
        if (now>=m.think) {
          m.goal = Math.atan2(-dx,-dz) + (Math.random()-.5)*.85
          m.think = now+1200
        }
      } else if (guiding) {
        // Stop beside the marked block so the player can mine it.
        const next = trail.path[trail.step]
        const ax = next[0]+.5-p[0], az = next[2]+.5-p[2]
        m.goal = Math.atan2(ax,az)
        m.moving = distance<8 && trail.step<trail.path.length-1
        if (m.moving && Math.hypot(ax,az)<.37) trail.step++
        m.think = now+400
      } else if (m.friend) friend.steer(m,now,feet)
      else if (chasing) {
        if (tactical) {
          const ax=prey[0]-p[0],az=prey[2]-p[2],apart=Math.hypot(ax,az)
          // Two bodies don't share a spot: after a leap it backs off a step.
          if (apart<1 && !m.push && m.grounded && !m.charge && !m.aquatic && Math.abs(prey[1]-p[1])<1.2) {
            const way=apart>.05 ? [-ax/apart,-az/apart] : [Math.sin(m.x),Math.cos(m.x)]
            m.push=way.map(n=>n*3.2)
          }
          const harm=infight(m,now,feet)
          const hit=(time,n)=>{
            if (foe) return harm(foe,2*n)
            // They mean it, even in Creative.
            const who=m.grudge ? 'villager' : m.type
            if (m.grudge) n*=2
            const pull=m.aquatic ? [p[0],p[1]-1,p[2],.26] : m.kin==='howler' ? gust(m,prey) : null
            if (m.prey!=null) game.coop.hurt(m.prey,n,pull,who,m.kin)
            else {
              hurtPlayer(time,n,who,m.kin)
              if (pull) gear.pull=pull
            }
          }
          m.moving=tactics(m,game,now,prey,Math.hypot(ax,az),Math.atan2(ax,az),aggressive,clear,hit,harm,a=>m.kin ? true : summon(a,eye,now),sound)
          if (m.kin==='stalker') {
            const all = [[feet,game.gear.survival && game.viewYaw],...(game.coop ? Array.from(game.coop.players.values(),p=>[p.feet,p.survival && p.viewYaw]) : [])]
            m.still = !m.warning && !m.charge && !(m.exposed>now) && all.some(([f,way])=>watched(m,f,way,clear))
            if (m.still) { m.moving = false; m.ready = Math.max(m.ready,now+350) }
          }
        } else m.moving = pursue(m, now, feet, distance, Math.atan2(dx, dz), aggressive, clear, hurtPlayer, sound)
        m.think = now + 300
      } else if (tactical && m.listen>now && !fleeing && (gear.survival || m.angry)) {
        m.goal=Math.atan2(m.heard[0]-p[0],m.heard[2]-p[2])
        m.moving=Math.hypot(m.heard[0]-p[0],m.heard[2]-p[2])>1
      } else if (prowling) {
        if (now>=m.think) {
          m.goal = Math.atan2(dx,dz)+(Math.random()-.5)*.9
          m.moving = true
          m.think = now+700+700*Math.random()
        }
      } else if ((m.town || m.place) && !fleeing && now>=m.petUntil) {
        if (now>=m.think) {
          const dest=game.town.work(m)
          const a=dest[0]-p[0],b=dest[1]-p[2]
          m.goal=Math.atan2(a,b)
          m.moving=Math.hypot(a,b)>(m.commuting ? .8 : 1.2)
          m.think=now+(m.commuting?500:950)
        }
      } else if (following || (!fleeing && now < m.petUntil)) {
        m.goal = Math.atan2(dx, dz)
        m.moving = following && distance > Math.max(2.1, Math.abs(eye[1] - p[1]) * 1.65)
        m.think = now + 350
      } else if (now >= m.think) {
        m.moving = !m.moving
        if (m.moving) {
          m.goal = Math.hypot(m.x - p[0], m.z - p[2]) > 5
            ? Math.atan2(m.x - p[0], m.z - p[2]) : Math.random() * tau
        }
        m.think = now + 1300 + Math.random() * 2300
      }
      const turn = Math.atan2(Math.sin(m.goal - m.yaw), Math.cos(m.goal - m.yaw))
      const rate = (fleeing || chasing || guiding || m.friend ? 7 : 3.2) * dt
      m.yaw += Math.max(-rate, Math.min(rate, turn))
      const sx = Math.sin(m.yaw), sz = Math.cos(m.yaw)
      let walk = m.moving && Math.abs(turn) < 0.9 && !(m.frozen>now)
      if (walk && m.aquatic && !water(p[0]+sx*.7,y,p[2]+sz*.7)) {
        if (!m.charge) m.goal = Math.atan2(m.x-p[0],m.z-p[2])
        walk = false
      }
      if (kin?.bouncy && walk && m.grounded && now>=m.hop) {
        m.vy = 6.4
        m.hop = now+500+Math.random()*500
      }
      if (walk && m.grounded) {
        const a = Math.floor(p[0] + sx * (m.r + 0.38))
        const b = Math.floor(p[2] + sz * (m.r + 0.38))
        const step = solid(a, y, b)
        const unsafe = !world.loaded(a, b) || liquids.hot(a, y, b) ||
          (!step && !world.solid(a, y - 1, b) && !world.solid(a, y - 2, b) && !(guiding && world.solid(a,y-3,b))) ||
          (step && (solid(a, y + 1, b) || solid(a, y + 2, b)))
        if (unsafe) {
          if (step && m.tactical) crash(m,world,a,y,b,now,sound)
          if (!m.charge) m.goal = m.yaw + Math.PI * 0.75
          walk = false
        } else if (step && !solid.slope?.(a,y,b)) m.vy = 7.7
        // A charging one runs its friends down.
        if (!m.charge) for (const other of animals) {
          if (other === m || other.dead || Math.abs(other.p[1] - p[1]) > 1.4) continue
          const ox = other.p[0] - p[0], oz = other.p[2] - p[2]
          if (ox*sx + oz*sz <= 0 || Math.hypot(ox, oz) >= m.r + other.r + 0.25) continue
          // On merging lanes two residents can be walking shoulder to
          // shoulder towards the same waypoint. Leave room to pass.
          if (m.commuting && other.commuting && m.resident<other.resident && Math.abs(ox*sz-oz*sx)>.65) continue
          // The fox slips round whoever is in its way, or it would be left behind.
          if (m.friend) m.yaw += ox*sz > oz*sx ? -rate*1.5 : rate*1.5
          else walk = false
        }
      }
      const speed = !walk || m.still ? 0 : m.friend && !guiding ? m.pace : m.kin==='stalker' && chasing ? 5.6 : chasing ? (aggressive ? 4.6 : 3.4) : fleeing ? 3.9 : m.departing ? 1.75 : prowling ? 2.4 : following || guiding ? 2.6 : m.commuting ? 1.24 : 0.85
      if (m.charge) m.speed = walk ? m.rush : 0
      else m.speed += (speed - m.speed) * Math.min(1, dt * 9)
      const travelSpeed = now < m.recoil ? -3 : m.speed
      m.tread.settle(dt,m.grounded)
      const steady = m.grounded && m.vy<=0, go = steady ? m.tread.walk : m.sweep
      let mx = go(0, (sx * travelSpeed + m.current[0] + (m.push?.[0] || 0)) * dt)
      if (m.aquatic && !water(p[0]+mx,y,z)) mx = 0
      p[0] += mx
      let mz = go(2, (sz * travelSpeed + m.current[2] + (m.push?.[1] || 0)) * dt)
      if (m.aquatic && !water(p[0],y,p[2]+mz)) mz = 0
      p[2] += mz
      if (steady) m.tread.down()
      m.stride += Math.hypot(mx, mz) * (m.type === 'chicken' ? 12 : 7)
      if (m.aquatic) {
        const target = Math.min(m.surface+.55, chasing ? prey[1]+.2 : m.surface+.55)
        const dive = m.sweep(1,Math.max(-2,Math.min(2,(target-p[1])*4))*dt)
        if (water(p[0],p[1]+dive,p[2])) p[1] += dive
        continue
      }
      if (m.floating>now) {
        m.vy = Math.max(-1,Math.min(5,(m.lift+.25*Math.sin(now*.003+m.x)-p[1])*2.5))
        p[1] += m.sweep(1,m.vy*dt)
        m.grounded = false
        continue
      }
      if (kin?.hover && !(m.stunned>now)) {
        // Hold a height over whatever is below, and rise over what's ahead.
        let floor = Math.floor(p[1])
        for (let k=0;k<7 && !world.solid(x,floor-1,z);k++) floor--
        const blocked = walk && Math.hypot(mx,mz)<Math.abs(travelSpeed)*dt*.5
        const want = blocked ? 2.6 : Math.max(-2,Math.min(2.4,(floor+kin.hover+.3*Math.sin(now*.0017+m.x)-p[1])*2.2))
        m.vy = want
        p[1] += m.sweep(1,want*dt)
        m.grounded = false
        m.push = null
        continue
      }
      const dy = (m.vy - 11 * dt + m.current[1]) * dt
      m.vy = Math.max(-25, m.vy - 22 * dt)
      const travel = m.sweep(1, dy)
      p[1] += travel
      m.grounded = dy < 0 && travel !== dy
      if (m.grounded) m.push = null
      // A thrown one bowls over the next, and they fall out over it.
      if (m.push && m.hostile && Math.hypot(...m.push)>6) for (const other of animals) {
        if (other===m || !other.hostile || other.dead || other.grazed>now || Math.abs(other.p[1]-p[1])>1.3 ||
          Math.hypot(other.p[0]-p[0],other.p[2]-p[2])>m.r+other.r+.35) continue
        other.grazed = now+700
        infight(m,now,feet)(other,1)
        knock(other,p,Math.hypot(...m.push)*.6)
        m.push = m.push.map(n=>n*.5)
      }
      if (travel !== dy) m.vy = 0
      // Only a creature the wind threw has a peak to fall from.
      if (m.peak!==undefined) {
        m.peak = Math.max(m.peak,p[1])
        // A pond breaks a fall. A trickle of rain doesn't.
        const wet = m.vy<0 && water(...p) && !api.game?.liquids.get(...p.map(Math.floor))?.rain, fall = Math.round(m.peak-p[1])
        if (m.grounded || wet) m.peak = undefined
        if (m.grounded && !wet && fall>3) {
          caller = null
          damage(m,fallDamage(fall),now)
        }
      }
    }
  }

  // Clip the aim ray against each body, stopping at the first terrain hit.
  const merchant={type:'villager',p:[13.5,9,15.5],r:.43,height:1.89,petUntil:0,resident:0,role:0}
  function target (origin, direction, hit, limit = 24, slack = 0, only) {
    let nearest
    for (let index=api.game?.town?.market?-1:0;index<animals.length;index++) {
      const m=index<0?merchant:animals[index]
      if (index<0) m.home??=api.game.town.towns[0].name+'/0'
      if (m.dead || (only && !only(m))) continue
      let enter = 0, exit = limit
      for (let axis = 0; axis < 3; axis++) {
        const d = direction[axis], o = origin[axis]
        // A fingertip covers more than a cursor, and enemies keep moving.
        const pad = m.hostile ? slack : 0
        const low = m.p[axis] - (axis === 1 ? 0 : m.r + 0.1) - pad
        const high = m.p[axis] + (axis === 1 ? m.height : m.r + 0.1) + pad
        if (Math.abs(d) < 1e-7) {
          if (o < low || o > high) exit = -1
          continue
        }
        if (hit && hit.p[axis] !== hit.near[axis]) {
          exit = Math.min(exit, (Math.max(hit.p[axis], hit.near[axis]) - o) / d)
        }
        const a = (low - o) / d, b = (high - o) / d
        enter = Math.max(enter, Math.min(a, b))
        exit = Math.min(exit, Math.max(a, b))
      }
      if (enter <= exit) {
        limit = enter
        nearest = m
      }
    }
    return nearest && { nearest, limit }
  }

  // A swing also reaches whatever is right up against the player, which may be
  // too low for the crosshair or hidden behind their own body.
  function close (origin, direction) {
    const at = [origin[0],origin[1]-1.6,origin[2]], flat = Math.hypot(direction[0],direction[2]) || 1
    let nearest, best = 1.7
    for (const m of animals) {
      const x = m.p[0]-at[0], z = m.p[2]-at[2], d = Math.hypot(x,z)
      if (!m.hostile || m.dead || d>=best || Math.abs(m.p[1]-at[1])>1.6 ||
        (d>.7 && (x*direction[0]+z*direction[2])/(d*flat)<.2) || !clear(m.p,at)) continue
      nearest = m
      best = d
    }
    return nearest && { nearest,limit:best }
  }
  function interact (origin, direction, hit, now, held = false, limit = 24, only, slack = 0) {
    const body = target(origin, direction, hit, limit, slack) || (only===null && close(origin,direction))
    const nearest = body?.nearest
    if (!nearest || (only && !only(nearest))) return false
    if (nearest.type==='villager' && body.limit>4.5) {
      gear.notice('Come closer to talk',now)
      return true
    }
    if (nearest.hostile) {
      const net=api.game?.coop
      if (net && !net.hosting) {
        if (now>=stats.swing) {
          stats.swing=now+340
          net.attack(nearest.home,gear.held)
        }
      } else strike(nearest,now,gear,stats,damage,sound,origin,animals,clear)
      return true
    }
    if (!held && (nearest.type==='villager' || nearest.petUntil <= now)) {
      nearest.petUntil = now + 1300
      const hungry = nearest.home===friendId && !nearest.fed
      if (hungry && treat(now)) {
        nearest.fed = true
        nearest.heartUntil = nearest.petUntil
        const net = api.game?.coop
        if (net && !net.hosting) net.attack(friendId)
        else friend.feed(now)
        gear.notice('Your fox is fed · It fights beside you for 10 minutes',now)
        sound('gem')
        return true
      }
      if (nearest.type==='fox' && !nearest.departing) {
        const trail = findTrail(world,liquids,nearest.p)
        if (trail) {
          trail.until = now+60000
          trail.home = nearest.home
        }
        stats.trail = trail
        gear.notice(trail ? 'Follow the sparks · Dig under the X!' : hungry ? 'Your fox is hungry · Bring it a pumpkin or a gem' : 'No treasure in reach',now)
      }
      const villager = nearest.type === 'villager'
      if (!villager && nearest.grounded) nearest.vy = 3.9
      if (villager) {
        gear.quest?.event('villager')
        api.game?.town?.chat.meet(nearest)
      }
      const healer = villager ? 'village' : nearest.home
      const ready = healReady.get(healer) || 0
      if (stats.hearts >= maxHearts) {
        if (villager && !nearest.place) gear.notice('Village market · Open Quests to trade',now)
      } else if (now < ready) {
        if (nearest.type!=='fox') gear.notice('Healing ready in '+Math.ceil((ready-now)/1000)+'s',now)
      } else {
        healReady.set(healer,now+60000)
        nearest.heartUntil = nearest.petUntil
        const healed = Math.min(.5,maxHearts-stats.hearts)
        stats.hearts += healed
        stats.pickup = now+650
        if (nearest.type!=='fox') gear.notice('+'+healed+' ♥',now)
        sound('gem')
      }
    }
    return true
  }
  // It likes pumpkin best, and starlight will do.
  function treat (now) {
    if (!gear.survival) return true
    if (gear.count('Pumpkin')) return gear.take('Pumpkin',now)
    if (!gear.spend({ gems:1 })) return false
    gear.save()
    return true
  }
  function remoteHit (id,player,home,held,now) {
    if (home===friendId) return friend?.feed(now)
    const m=animals.find(a=>a.home===home && a.hostile && !a.dead)
    if (!m || player.respawning || Math.hypot(...m.p.map((n,i)=>n-player.feet[i]))>(player.survival?5.5:25) || !clear(m.p,player.feet)) return
    const net=api.game.coop
    const remote={held,tier:gear.tier,wear:()=>held && net.wear(id,held),notice:text=>net.feedback(id,text)}
    const visitor=visitors.get(id)||{swing:0}
    visitors.set(id,visitor)
    caller={id,look:player.look}
    try { strike(m,now,remote,visitor,damage,sound,player.eye,animals,clear) }
    finally { caller=null }
  }
  // A shot counts for whoever fired it, near or far.
  function wound (m,amount,now,owner) {
    const player = owner!==undefined && api.game.coop?.players.get(owner)
    m.angry = true
    caller = player ? {id:owner,look:player.look} : null
    try { damage(m,amount,now) }
    finally { caller = null }
  }
  function near ([x,y,z],r,visit) {
    for (const m of animals) {
      const dx=m.p[0]-x-.5, dy=m.p[1]+m.height*.5-y-.5, dz=m.p[2]-z-.5, d=Math.hypot(dx,dy,dz)
      if (!m.dead && d<=r+m.r) visit(m,dx,dz,d)
    }
  }
  function freeze (p,r,now) {
    near(p,r,m=>{
      if (!m.hostile) return
      if (m.fuse) defuse(m,now,sound)
      m.frozen = m.stunned = now+3500
      m.warning = m.charge = m.burning = 0
      m.speed = 0
    })
  }
  // Dream magic: it drifts up in a daze for a few seconds, unhurt.
  function charm (p,r,now) {
    near(p,r,m=>{
      if (m.fuse) defuse(m,now,sound)
      if (!(m.floating>now)) m.lift = m.p[1]+2.3
      m.floating = m.stunned = now+3200
      m.warning = m.charge = m.burning = 0
      m.grounded = false
      m.push = undefined
    })
  }
  function shove (p,r,now) {
    near(p,r,(m,dx,dz,d)=>{
      const flat = Math.hypot(dx,dz) || 1, force = 14*(1-d/(r*1.6))
      m.push = [dx/flat*force,dz/flat*force]
      m.vy = 8
      m.grounded = false
      m.warning = m.charge = 0
      m.stunned = now+900
    })
  }
  const api={ haunt, wound, freeze, charm, shove, merchant, animals, hurtPlayer, reset, update, frighten, target, interact, stats, gear, collect, remoteHit,track,
    guard (m,now) {m.ward=now+350;damage(m,1,now)},
    leave:id=>visitors.delete(id) }
  return api
}
