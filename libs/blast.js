import { blocks } from './blocks.js'
import { makeBooms } from './booms.js'
import { makeWonders } from './wonders.js'
import { inRealm } from './realm-place.js'
import { aim } from './ray.js'
import { blastEdit, blastHarm, blastThrow, blastRadius, maxFragments } from './crater.js'
import { salvage } from './salvage.js'
import { editable, slotY, floorY } from './height.js'
import { powderStores } from './powder.js'
import { miningPlan, materialSound } from './mining.js'
import { fallDamage, makeMobs } from './mobs.js'
import { makeLiquids } from './liquids.js'
import { makeSplash } from './splash.js'
import { orientation } from './orientation.js'
import { materials } from './materials.js'
import { makeFire } from './fire.js'
import { makeSweep, overlapsPlayer } from './player.js'
import { makeVolley } from './volley.js'
import { friendId } from './friend.js'
import { held as launcherOf } from './launchers.js'

// Fall distance comes from actual impact speed. Each doubling of speed
// beyond a 32-block drop adds another 12 blocks of radius, without a cap.
// Sprinting down a cave stair lands six to nine blocks lower and jumping
// down one up to twelve, so only a fall well past those breaks the ground.
export const craterFall = 18
export function craterRadius (blocks) {
  if (blocks < craterFall) return 0
  if (blocks < 32) return 2
  return Math.floor(3 + 6 * Math.log2(blocks / 32))
}

export { aim }

const throwScale = 2
// Scale both launch and fall so the higher arc keeps its flight time and range.
const heightScale = 3.5
export const blastGravity = 18 * heightScale
const same = (p, q) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2]
// A controller ray can start ahead of the eyes. Intersect it with the
// player's reach sphere so extending a hand doesn't extend block reach.
function reach (origin,direction,eye=origin) {
  const x=origin[0]-eye[0], y=origin[1]-eye[1], z=origin[2]-eye[2]
  const remaining = 5*5-x*x-y*y-z*z
  if (remaining<0) return -1
  const along = x*direction[0]+y*direction[1]+z*direction[2]
  const length2 = direction[0]**2+direction[1]**2+direction[2]**2
  return (Math.sqrt(along*along+length2*remaining)-along)/length2
}

const distance = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])

// Positions use the low corner of the block, just like the renderer.
function launch (charge, source, gap, radius, now, solid) {
  const { p } = charge
  const dx = p[0] - source[0], dz = p[2] - source[2]
  // A stacked crate needs a sideways kick even when directly above the blast.
  const angle = dx || dz ? Math.atan2(dz, dx) : p[0] * 2.4 + p[2]
  // Keep the arc and fuse consistent. Give adjacent crates over four
  // times the horizontal speed of crates at the four-block blast edge.
  const speed = throwScale * (2 + (radius - gap) * 2.2)
  charge.velocity = [Math.cos(angle) * speed, 8.5 * heightScale, Math.sin(angle) * speed]
  charge.sweep = makeSweep(solid, p, [0, 0, 0], [1, 1, 1])
  charge.time = now
}

function advance (charge, now) {
  const { p, velocity, sweep } = charge
  if (!velocity) return
  const end = Math.min(now, charge.due)
  // Fixed substeps keep bounces consistent across display refresh rates.
  const tick = 1000 / 120
  while (charge.time + tick <= end) {
    charge.time += tick
    velocity[1] -= blastGravity / 120
    for (let axis = 0; axis < 3; axis++) {
      const delta = velocity[axis] / 120
      const travel = sweep(axis, delta)
      p[axis] += travel
      if (travel === delta) continue
      velocity[axis] *= -0.36
      if (axis === 1 && delta < 0) {
        velocity[0] *= 0.65
        velocity[2] *= 0.65
        if (velocity[1] < 0.4 * heightScale) {
          charge.velocity = null
          // One that only fell is a crate like any other again.
          if (charge.due===Infinity) { charge.p = p.map(Math.round); delete charge.sweep }
          return
        }
      }
    }
  }
}

export { maxFragments }
export const maxCharges = 320

export function makeBlast (world, sound = () => {}) {
  const drops = []
  const charges = []
  const stores = world.seed && powderStores(world,charges,maxCharges)
  const debris = []
  const fragments = []
  const liquids = makeLiquids(world)
  const fire = makeFire(world, charges, sound, liquids)
  occupied.slope = world.solid?.slope
  const mobs = makeMobs(world, liquids, occupied, reward, sound, fire, (p,due) => charges.push({p,due}))
  const gear = mobs.gear
  function columnReady (x,z,now,pond,lava,river) {
    liquids.columnReady(x,z,pond,lava,river)
    fire.columnReady(x,z,game.now ?? now)
  }
  const detonations = [], booms = makeBooms(), wonders = makeWonders()
  // Only the host changes terrain and fuses. Peers replay the local
  // effects, skipping blast damage for the player who already took the fall.
  function detonate (p, now, radius = blastRadius, hurt = true, style) {
    booms.add(p,radius,now,style)
    if (hurt) detonations.push({p,radius})
    if (!game.guest) mobs.frighten(p, now, radius)
    burst(p, now, true)
    if (game.mining && distance(p, game.mining.p) <= radius) game.mining = null
  }
  // Beyond the lakes a blast is a wonder: no crater, no fire and nobody hurt.
  // Creatures close by float off in a daze, and TNT there sets off its neighbors.
  function wonder (p,now,radius,kind = 'grand') {
    show(p,radius,now,kind)
    game.coop?.wonder?.([...p,radius],kind)
    if (!game.guest) mobs.charm(p,radius+1,now)
  }
  function show (p,radius,now,kind) {
    const came = wonders.add([p[0]+.5,p[1],p[2]+.5],radius,now,kind)
    sound(came==='fizzle' ? 'fizzle' : 'wonder')
  }
  // `style` is what a shot blew up with: fire, rock or ice. A fall and TNT burn.
  function explode (p, now, radius, impact = false, guest, style) {
    const center = p.map(Math.round)
    if (inRealm(p[0])) {
      for (const other of charges) if (other.due>now && distance(p,other.p)<=radius+1) {
        stores?.consume(other)
        other.due = Math.min(other.due,now+500+Math.random()*700)
      }
      return wonder(center,now,radius)
    }
    const edit = blastEdit(center,radius,impact), hole = edit.slice()
    if (guest!==undefined) edit.push(guest)
    if (!impact) game.quest?.event('boom')
    world.edits.push(edit)
    if (guest!==undefined) world.publish?.()
    const hit = liquids.blast(hole)
    splash.blast(center,radius,hit,now)
    if (radius>2 && hit.molten>2) spit(center,Math.min(5,hit.molten),now)
    game.town?.disaster(center,radius)
    game.town?.homes.blast(center,radius)
    game.regrow?.blast(center,hole[3],now)
    fire.blast(hole,now,style==='rock' || style==='ice')
    detonate(p,now,radius,!impact || guest!==undefined || !!style,style)
    for (const other of charges) {
      const gap = distance(p,other.p)
      if (other.due<=now || gap>radius+1) continue
      stores?.consume(other)
      other.due = Math.min(other.due,now+1200)
      if (!other.anchored && gap<=radius) launch(other,p,gap,radius,now,world.solid)
    }
  }
  // A blast in lava throws it about, and one in a volcano wakes it.
  function spit ([x,y,z],count,now) {
    while (count--) game.volley.toss([x+.5,y+1.5,z+.5])
    game.volcano?.struck(x,z,now)
  }
  // Steam rises where water meets lava, and lifts whoever stands in it.
  let nextPuff = 0
  function billow (now,feet) {
    const { steam } = liquids.lava
    for (const s of steam) {
      if (s.at) continue
      s.at = now
      if (now<nextPuff) continue
      nextPuff = now+350
      booms.add(s.p,1.3,now,'steam')
      sound('steam')
    }
    while (steam.length && now-steam[0].at>1200) steam.shift()
    if (feet && mobs.stats.current && steam.some(({p:[x,y,z]})=>Math.hypot(feet[0]-x-.5,feet[2]-z-.5)<1.6 && feet[1]>y-1 && feet[1]<y+6)) mobs.stats.current[1] += 13
  }
  // TNT that touches nothing solid, not even through its neighbors, falls.
  function loosen (now) {
    const still = new Map(charges.filter(c=>!c.sweep && c.due===Infinity && !inRealm(c.p[0]) && world.loaded(c.p[0],c.p[2])).map(c=>[c.p.join(),c]))
    for (const [id,first] of still) {
      still.delete(id)
      const group = [first]
      let held = false
      for (const { p } of group) for (const [a,b,c] of [[0,-1,0],[0,1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]) {
        const q = [p[0]+a,p[1]+b,p[2]+c], other = still.get(q.join())
        if (world.solid(...q)) held = true
        if (other) { still.delete(q.join()); group.push(other) }
      }
      if (held) continue
      for (const charge of group) {
        stores?.consume(charge)
        delete charge.burningStore
        charge.anchored = false
        const a = Math.random()*Math.PI*2
        charge.velocity = [Math.cos(a)*1.5,0,Math.sin(a)*1.5]
        charge.sweep = makeSweep(world.solid,charge.p,[0,0,0],[1,1,1])
        charge.time = now
      }
    }
  }
  const pendingMines = new Map()
  const game = { booms, loosen, wonders, wonder, show, stairAt:world.solid.step, piles:[], confirmMine, apply, blame, burst, explode, detonate, columnReady, gear, mobs, liquids, flames: fire.flames, drops, charges, debris, fragments, scatter, loaded: world.loaded, target: null, mining: null, update, rebuild,
    // A guest asks the host to change the world. Everyone else changes it here.
    get guest () { return !!this.coop && !this.coop.hosting },
    // One figure for the fire of a comet fall or of fast flight.
    get heat () { return Math.max(this.comet || 0,this.wake || 0) }
  }
  mobs.game=game
  const volley = game.volley = makeVolley(game,world,{ liquids,fire,mobs,gear,occupied,explode,chargeAt:p=>chargeAt(p),apply,sound })
  const splash = game.splash = makeSplash(game,world,liquids,sound)
  const updatePiles = salvage(world,game)
  let lastMine = null, interacting = false, cast = -Infinity
  function reset () {
    stores?.reset()
    pendingMines.clear()
    detonations.length = 0
    booms.reset()
    wonders.reset()
    interacting = false
    cast = -Infinity
    mobs.reset()
    fire.reset()
    liquids.reset()
    splash.reset()
    volley.reset()
    game.piles.length = drops.length = charges.length = debris.length = fragments.length = 0
    game.mining = game.target = game.preview = null
    lastMine = null
  }
  reset()
  function rebuild () {
    reset()
    world.rebuild()
  }

  // Launch intact blocks, then split them on the way down. These are
  // visual only and never participate in collision checks or light TNT.
  function scatter (cx, cz, removed) {
    for (let i = Math.max(0,removed.length-maxFragments*6); i < removed.length; i += 6) {
      const slot = removed[i]
      const dx = removed[i + 2], dy = removed[i + 3], dz = removed[i + 4]
      const force = 1 - Math.hypot(dx, dy, dz) / removed[i+5]
      const speed = throwScale * (2 + 7 * force + Math.random())
      const angle = dx || dz ? Math.atan2(dz, dx) + (Math.random() - 0.5) * 0.45 : Math.random() * 2 * Math.PI
      fragments.push({
        p: [cx * 16 + (slot & 15), slotY(slot), cz * 16 + ((slot >> 4) & 15)],
        kind: removed[i + 1], born: game.now, split: 0.52 + Math.random() * 0.34,
        vx: speed * Math.cos(angle), vz: speed * Math.sin(angle),
        vy: heightScale * (5 + 4 * force + Math.random() * 2 + Math.max(0, -dy) * 0.8),
        spin: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 5)
      })
    }
    if (fragments.length > maxFragments) fragments.splice(0, fragments.length - maxFragments)
  }

  function burst (p, now, boom, material) {
    game.impact?.(p, boom)
    // The fire, smoke and sparks of an explosion are in boom-view.js.
    const count = boom ? 14 : 10
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * 2 * Math.PI
      const speed = (0.25 + Math.random()) * (boom ? 6 * throwScale : 2)
      debris.push({ p, born: now, vx: Math.cos(angle) * speed,
        vy: (Math.random() * (boom ? 9 : 3) + 1) * (boom ? heightScale : 1),
        gravity: boom ? blastGravity : 18, vz: Math.sin(angle) * speed,
        size: (0.1 + Math.random() * 0.25) * (boom ? 1 : 0.55),
        color: boom ? 4 + i % 3 : 5 + i % 2 })
    }
    if (debris.length > 300) debris.splice(0, debris.length - 300)
    sound(boom ? 'boom' : 'break', material)
  }

  const chargeAt = p => charges.find(c => !c.sweep && same(c.p, p))
  function occupied (x, y, z) {
    return world.solid(x, y, z) || charges.some(c => !c.sweep && c.p[0] === x && c.p[1] === y && c.p[2] === z)
  }
  // Who did it, for the people whose homes these are. `id` is a guest.
  function blame (op,p,a,b,id) {
    if (op==='place') game.town?.homes.built(p,id)
    else if (op==='mine' || op==='impact' || op==='light' || op==='fire' || op==='pour' && a==='lava') game.town?.homes.deed(p,id)
  }
  // Only the host runs chain reactions, fire and fluid simulation.
  function apply (op, p, a, b) {
    const [x,y,z] = p
    if (op === 'impact') {
      explode(p,game.now,a,true,b)
    } else if (op === 'mine') {
      fire.remove(x,y,z)
      world.edits.push([...p,0])
    } else if (op === 'drain') liquids.scoop(x,y,z)
    else if (op === 'recover') {
      const charge = chargeAt(p)
      if (charge?.due===Infinity) {
        stores?.consume(charge)
        charges.splice(charges.indexOf(charge),1)
      }
    } else if (op === 'light') {
      const charge = chargeAt(p)
      if (charge && !Number.isFinite(charge.due)) {
        stores?.consume(charge)
        charge.due = game.now + 850
        sound('fuse')
      }
    } else if (op === 'fire') {
      if (fire.ignite(...p, game.now, a)) sound('fire')
    } else if (!occupied(x,y,z)) {
      if (op === 'plant' && charges.length < maxCharges) charges.push({ p, due: Infinity })
      if (op === 'pour') liquids.pour(x,y,z,a)
      if (op === 'place') {
        liquids.displace(x,y,z)
        world.place(x,y,z,a,b)
      }
    }
  }
  function command (...args) {
    if (!game.guest) blame(...args)
    if (game.coop) game.coop.command(...args)
    else apply(...args)
  }
  function toss (item, origin, direction, now, pickup) {
    const p = Array.from(origin, n => n - 0.5)
    const velocity = Array.from(direction, n => n * 5)
    velocity[1] += 1.5
    const sweep = makeSweep(world.solid, p, [0.36,0.36,0.36], [0.64,0.64,0.64])
    if (drops.length >= 32) drops.shift()
    drops.push({ item, pickup, p, velocity, sweep, time: now, pickupAt: now + (item === 'gem' ? 300 : 700), due: now + 30000 })
  }
  function reward ([x,y,z], now, count) {
    if (count === 2) toss('cache', [x, y+.6, z], [0, 1.85, 0], now)
    for (let i = 0; i < count; i++) {
      toss('gem', [x, y+.6, z], [i ? -.42 : .42, 1.7, .12], now)
    }
  }
  function update (now, input, feet, eye, landing) {
    if (game.coop?.waiting) {
      game.mining = game.target = game.preview = lastMine = null
      return
    }
    for (const [key,job] of pendingMines) if (now-job.sent>4000) {
      pendingMines.delete(key)
      lastMine = null
      gear.notice('Host did not confirm mining · Try again',now)
    }
    game.preview = null
    if (!input?.mine) interacting = false
    game.now = now
    game.eye = eye
    if (!game.guest) stores?.refresh(now,feet,game.coop?.players)
    volley.update(now,feet,eye)
    if (landing && !(now<game.soft) && !mobs.stats.respawn && !liquids.underwater(landing.wetCheck)) {
      const { p } = landing
      const blocks = Math.round(landing.fall), radius = Math.max(landing.crash ? 2 : 0,craterRadius(blocks))
      if (world.loaded(p[0],p[2])) {
        if (radius) game.quest?.event('impact',{x:p[0],y:p[1],z:p[2],radius})
        // The ground beyond the lakes catches whoever falls, and throws them back up.
        const caught = inRealm(p[0])
        if (caught && radius && !landing.crash && feet) {
          gear.pull = [feet[0],feet[1]+5,feet[2],.5]
          game.soft = now+1500
        }
        if (!caught && !gear.has('comet')) mobs.hurtPlayer(now, Math.min(landing.thrown ? 1 : Infinity,fallDamage(blocks)), 'fall')
        // Flying into anything at comet speed does the same as falling on it.
        // Shockwaves start above the protected bottom layer. Even if a
        // shield absorbs the damage, a hard landing still blasts the ground.
        if (radius) command('impact',[p[0],Math.max(floorY+1,p[1]),p[2]],radius)
      }
    }
    if (input?.drop) {
      const name = input.drop==='tnt' ? 'TNT' : input.drop.name
      if (!gear.survival || (name && gear.take(name,now))) {
        toss(input.drop,input.origin,input.direction,now,gear.survival ? name : undefined)
      }
    }
    updatePiles(now,feet)
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]
      if (now < d.due) advance(d, now)
      const loot = d.pickup || d.item === 'cache' || d.item === 'gem'
      const reach = loot && gear.equipped.has('magnet') ? 5 : 1.2
      const collected = feet && !mobs.stats.respawn && now >= d.pickupAt && now < d.due &&
        Math.hypot(d.p[0] + 0.5 - feet[0], d.p[1] + (d.pickup ? .5 : 0) - feet[1], d.p[2] + 0.5 - feet[2]) < reach
      if (collected && d.pickup) gear.collect(d.pickup,now)
      if (collected && d.item === 'gem') mobs.collect(now)
      if (collected && d.item === 'cache') gear.loot(now)
      if (now >= d.due || collected) drops.splice(i, 1)
    }
    while (fragments.length && now - fragments[0].born > 1400) fragments.shift()
    while (debris.length && now - debris[0].born > 1100) debris.shift()
    booms.update(now)
    wonders.update(now)
    if (!game.guest) {
      // Advance all crates before testing blast distances, regardless of list order.
      for (const charge of charges) {
        const fell = charge.sweep
        advance(charge,now)
        if (fell && !charge.sweep) while (charges.some(c=>c!==charge && !c.sweep && same(c.p,charge.p))) charge.p[1]++
      }
      for (let i = charges.length - 1; i >= 0; i--) {
        const { p, due } = charges[i]
        if (due > now) continue
        charges.splice(i, 1)
        explode(p,now,blastRadius)
      }
      liquids.update(now, fire, feet, eye, game.coop?.players)
      fire.update(now)
      if (stores) for (const q of charges) if (q.store && q.due!==Infinity) stores.consume(q)
    }
    splash.update(now,mobs.stats.respawn ? null : feet,game.coop?.players)
    // Resolve live local and co-op blasts together before fire contact.
    // The strongest simultaneous hit wins. Stepping well clear always works.
    if (feet && detonations.length) {
      let worst = 0
      for (const {p:[x,y,z],radius} of detonations) {
        const dy = Math.max(0, feet[1]-y-.5, y+.5-(eye?.[1] ?? feet[1]+1.62))
        worst = Math.max(worst,blastHarm(Math.hypot(feet[0]-x-.5, dy, feet[2]-z-.5),radius,6,5.2))
      }
      const hearts = Math.round(worst*2)/2
      if (hearts) mobs.hurtPlayer(now,hearts,'blast')
      // Everyone is thrown, in Creative and behind a shield too. Blasts at once,
      // or while still in the air, add up to no more than one big one.
      const pushes = mobs.stats.respawn ? [] : detonations.map(d=>blastThrow(feet,d.p,d.radius)).filter(Boolean)
      if (pushes.length) {
        const sum = [0,1,2].map(k=>pushes.reduce((n,push)=>n+push[k],gear.toss?.[k] ?? 0))
        const slow = Math.min(1,25/Math.hypot(sum[0],sum[2]))
        gear.pull = null
        gear.toss = [sum[0]*slow,Math.min(30,sum[1]),sum[2]*slow,true]
      }
    }
    detonations.length = 0
    // Nobody burns beyond the lakes.
    const fireproof = gear.has('fire') || feet && inRealm(feet[0])
    if (feet && eye && !mobs.stats.respawn &&
        liquids.contact(mobs.stats, feet, .28, eye[1]-feet[1]+.16, now, fire) && !fireproof) mobs.hurtPlayer(now, 1, 'burn')
    billow(now,feet)
    gear.mired = !!feet && !mobs.stats.respawn && mobs.stats.mired
    if (fireproof) mobs.stats.burning=0
    if (feet && eye) {
      const stats = mobs.stats
      stats.swimming = !stats.respawn && liquids.underwater(feet, .15)
      if (stats.swimming && stats.current) splash.push(stats.current,feet,now)
      game.dream?.tick(now,feet,world.solid)
      if (!stats.respawn && liquids.underwater(eye)) {
        if (stats.airUntil == null) game.dream?.under(now,feet)
        // Creative holds its breath five times as long.
        const breath = gear.survival ? 10000 : 50000
        stats.airUntil ??= now + breath
        stats.air = Math.max(0, Math.min(1,(stats.airUntil-now)/breath))
        if (!stats.air && !game.dream?.drown(now,feet)) mobs.hurtPlayer(now, 1, 'drown')
      } else {
        stats.airUntil = null
        stats.air = 1
      }
    }
    if (world.columns && eye && !game.guest) {
      mobs.update(now,eye,materials[input?.material]?.name==='Grass',feet,game.night || !!game.weather?.storm,false,game.sun)
    } else if (eye && mobs.stats.trail) mobs.track(now,eye)
    if (mobs.stats.respawn) {
      game.mining = game.target = null
      return
    }
    if (game.mining && (game.mining.survival!==gear.survival || game.mining.held!==gear.held)) game.mining = null
    if (game.mining?.finger && game.mining.finger!==input?.finger) game.mining=null
    if (game.mining && !game.mining.finger && !gear.survival && now-game.mining.start>=game.mining.duration) {
      finishMining(now)
      return
    }
    if (gear.survival && !input?.mine) game.mining = null
    if (!input) {
      game.target = null
      lastMine = null
      return
    }
    const { origin, mine, plant, ignite, camera } = input
    let { direction } = input
    const scooping = input.bucket && !mine && !input.pick
    const direct = !gear.survival && (mine || input.pick) && liquids.cells.size
    const immersed = direct && liquids.underwater(origin)
    const solid = scooping || direct
      ? (x,y,z) => {
          const cell = liquids.get(x,y,z)
          return (cell && !(immersed && cell.type==='water') && liquids.scoopable(x,y,z)) || occupied(x,y,z)
        }
      : occupied
    solid.step = world.solid.step
    const use=input.build || input.ignite || input.plant || input.hook || input.use
    // A touch tap uses the held item, except on an enemy, where it swings.
    // Holding a finger on a moving target is no way to time a counter.
    const finger = input.finger
    const spell = !input.pick && launcherOf(gear.held)
    const slack = finger ? .3 : 0
    const tapped = m => m.type==='villager' ? game.town : finger && m.hostile
    if (camera) {
      // Find the surface under the cursor, then cast again from the player's
      // eyes. A camera peeking around a corner cannot reach through the wall.
      const target = spell ? aim(camera, direction, volley.sight, spell.range+8) : aim(camera, direction, solid)
      const body = (mine || use) && mobs.target(camera, direction, target, 24, slack)
      const creature = body && (mine || spell || tapped(body.nearest)) ? body : null
      let range = spell ? spell.range+8 : 24
      if (creature) range = creature.limit
      else if (target?.distance != null) range = target.distance
      else if (target) {
        const axis = target.p.findIndex((v,i) => v !== target.near[i])
        if (axis >= 0) range = (Math.max(target.p[axis],target.near[axis])-camera[axis])/direction[axis]
      }
      const ray = Array.from(camera, (v,i) => v + direction[i]*(range+.001) - origin[i])
      const length = Math.hypot(...ray)
      if (length > .001) direction = ray.map(v => v/length)
    }
    if (spell) {
      game.looking = Math.asin(Math.max(-1,Math.min(1,direction[1])))
      game.target = game.mining = null
      if (!(mine || use) || interacting) return
      // A press on somebody friendly talks to them or pets them. Fire that is
      // already going keeps on, and so does a shot past the fox in a fight.
      const body = now-cast>400 && mobs.target(origin,direction,aim(origin,direction,solid),24,slack)
      if (body && !body.nearest.hostile && (body.limit<5 || body.nearest.home!==friendId)) {
        interacting = mobs.interact(origin,direction,null,now,false,gear.survival ? reach(origin,direction,eye) : 24)
        if (!interacting) gear.notice('Come closer',now)
        return
      }
      cast = now
      volley.shoot(now,spell,origin,direction,eye)
      return
    }
    const limit = gear.survival ? reach(origin,direction,eye) : 24
    const hit = aim(origin, direction, solid, limit)
    if (use && !mine && mobs.interact(origin,direction,hit,now,interacting,limit,tapped,slack)) {
      game.target=game.mining=null
      interacting=true
      return
    }
    // A swing at a guardian comes before the pack, as it does for a monster.
    if (game.quest?.fight.attack(input,direction,hit)) {
      game.mining=game.target=null
      return
    }
    // A tap opens a chest. Holding still breaks into it, like any block.
    if ((input.build || input.ignite) && gear.survival && hit && world.kindAt?.(...hit.p)===blocks.treasure.index) {
      game.mining=game.target=null
      if (!pendingMines.has(hit.p.join())) sendMine({p:hit.p,kind:blocks.treasure.index,harvest:true,survival:true},now)
      return
    }
    if (input.empty) return input.empty()
    if ((input.build || input.hook) && gear.held==='pick' && gear.has('hook')) {
      const ledge=aim(origin,direction,solid,14)
      if (ledge) {
        const [x,y,z]=ledge.near
        gear.pull=[x+.5,y+1,z+.5,1.4]
        sound('equip')
      }
      return
    }
    // Touch mining tracks a voxel, not a pixel. A slip never starts a second dig.
    if (finger && mine) {
      if (finger.block && (!hit || !same(finger.block,hit.p))) finger.cancelled = true
      if (finger.cancelled) {
        game.mining = game.target = null
        return
      }
      finger.block ??= hit?.p
    }
    if (game.mining && (gear.survival || game.mining.finger)) {
      const job = game.mining
      if (!hit || !same(hit.p,job.p) || !world.loaded(job.p[0],job.p[2]) ||
          (job.charge ? chargeAt(job.p)?.due!==Infinity : world.kindAt?.(...job.p)!==job.kind)) {
        game.mining = null
      } else if (now-job.start>=job.duration) {
        finishMining(now)
        return
      } else if (now>=job.nextTap) {
        sound('tap',materialSound(job.kind))
        job.nextTap = now+350
      }
    }
    // Keep attacking while held, without digging through a moving target.
    if (mine && !game.mining && mobs.interact(origin, direction, hit, now, interacting, limit, null, slack)) interacting = true
    if (interacting) {
      game.target = null
      return
    }
    if (hit && !world.loaded(hit.p[0], hit.p[2])) {
      game.target = null
      return
    }
    game.target = hit?.p
    if (lastMine && !world.solid(...lastMine)) lastMine = null
    if (!hit || game.mining) return
    const { p, near } = hit
    if (scooping) {
      const source = liquids.get(...p)
      if (input.build && source && liquids.scoopable(...p)) {
        const filled = source.type==='water' ? 'Water' : 'Lava'
        if (!gear.exchange('Bucket',filled,now)) return
        command('drain',p)
        input.swap?.(filled)
        sound('pour')
      }
      return
    }
    if (input.pick) {
      if (chargeAt(p)) input.pick('tnt')
      else {
        const liquid = liquids.get(...p)?.type
        const kind = liquid ? undefined : world.kindAt(...p)
        const index = materials.findIndex(m => liquid ? m.liquid === liquid : m.kind === kind)
        if (index >= 0) input.pick(index)
      }
      return
    }
    if (input.material !== undefined && !mine && !plant && !ignite) {
      // Only the face it would go on shows, and nothing where it can't go.
      game.target = null
      const [x, y, z] = near
      if (!editable(y) || !world.loaded(x, z) || occupied(x, y, z)) return
      if (overlapsPlayer(x, y, z, feet, eye)) return
      const { kind, liquid, name } = materials[input.material]
      if (!input.build && gear.survival && !gear.count(name)) return
      if (liquid) {
        if (input.build) {
          if (liquid==='lava' && liquids.get(...near)?.source && liquids.get(...near)?.type===liquid) return
          if (gear.survival || input.filled) {
            if (!gear.exchange(name,'Bucket',now)) return
            input.swap?.('Bucket')
          }
          command('pour', near, liquid)
          sound('pour')
        } else game.preview = { p, near }
        return
      }
      if (input.build) {
        if (!gear.take(name,now)) return
        command('place', near, kind, orientation(p, near, eye, kind))
        game.quest?.event('place',near)
        sound('place',materialSound(kind))
      } else game.preview = { p, near }
      return
    }
    if (!mine && !plant && !ignite) return
    if (plant) {
      if (charges.length < maxCharges && editable(near[1]) && !occupied(...near)) {
        if (!gear.take('TNT',now)) return
        command('plant', near)
        sound('place','wood')
      }
      return
    }
    const charge = chargeAt(p)
    if (ignite) {
      if (charge) command('light', p)
      else command('fire', p, near)
    } else if ((!lastMine || !same(lastMine, p)) && editable(p[1])) {
      if (charge && charge.due!==Infinity) return
      const source = !gear.survival && liquids.scoopable(...p)
      const kind = charge || source ? undefined : world.kindAt?.(...p)
      const airborne = feet && feet[1]%1!==0 && !mobs.stats.swimming
      const plan = miningPlan(kind,gear,eye && liquids.underwater(eye),airborne)
      game.mining = { p,near,finger,hammer:input.sneak && gear.has('hammer') && gear.held==='pick',held:gear.held,start:now,nextTap:now+350,kind,source,charge:!!charge,survival:gear.survival,...plan }
      sound('tap',materialSound(kind))
    }
  }
  function finishMining (now) {
    const job = game.mining
    const {p,charge,source} = job
    game.mining = null
    if (charge && chargeAt(p)?.due!==Infinity) return
    lastMine = p
    if (source) {
      command('drain',p)
      sound('pour')
      return
    }
    if (job.hammer && !charge && job.harvest) {
      let left=job.survival ? gear.durability.pick-1 : 8
      const axis=p.findIndex((v,i)=>v!==job.near[i])
      for(let a=-1;a<=1;a++) for(let b=-1;b<=1;b++) {
        if (!a && !b || !left) continue
        const q=p.slice()
        q[(axis+1)%3]+=a
        q[(axis+2)%3]+=b
        const kind=world.kindAt(...q)
        if (!editable(q[1]) || !world.solid(...q) || materialSound(kind)!=='stone' || pendingMines.has(q.join())) continue
        left--
        sendMine({...job,p:q,kind},now)
      }
    }
    sendMine(job,now)
  }
  function sendMine (job,now) {
    const {p,charge}=job
    if (!charge && game.guest) {
      job.sent = now
      pendingMines.set(p.join(),job)
      command('mine',p)
      return
    }
    command(charge ? 'recover' : 'mine',p)
    rewardMine(job,now)
  }
  function confirmMine ([x,y,z]) {
    const key = [x,y,z].join()
    const job = pendingMines.get(key)
    if (!job) return
    pendingMines.delete(key)
    rewardMine(job,game.now)
  }
  function rewardMine ({p,kind,charge,harvest,held,survival},now) {
    const item = charge ? 'tnt' : materials.find(m=>m.kind!==undefined && m.kind===kind)
    if (survival && item && harvest) {
      toss(item,p.map(n=>n+.5),[0,.35,0],now,charge ? 'TNT' : item.name)
    } else if (harvest && !charge) gear.mine(kind,now,p)
    if (survival && held) gear.wear(now,held)
    burst(p,now,false,materialSound(kind))
  }
  return game
}
