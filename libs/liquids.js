import { editable, slotY } from './height.js'
import { blocks } from './blocks.js'
import { inCrater } from './crater.js'
import { lake, makeLava } from './lava.js'

export const liquidLimit = 9216
const horizontal = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]]
const neighbors = [...horizontal, [0, 1, 0], [0, -1, 0]]
// Water is looked up thousands of times a second, so cells use one exact
// integer. X and Z wrap after four million blocks, far past any loaded area.
const key = (x, y, z) => ((x & 0x3fffff) * 0x400000 + (z & 0x3fffff)) * 512 + (y & 511)
// Drained sources are sent to guests by name.
const name = (x, y, z) => x + ',' + y + ',' + z

// Water is a real amount. A block holds eight units, and connected blocks are
// one pool. A pool at rest costs nothing. Once something opens a way out, each
// tick takes units from its highest water and gives them to the lowest place
// it reaches. So a pond sinks evenly, falls fill from the bottom, and both
// sides of a gap end up level. Only rain and springs make more of it.
export const full = 8
// A river keeps its level because springs in its bed refill it and whatever
// rises above that level is carried off. An untouched river costs nothing.
// Units a spring gives in a second, and what a river with none left loses.
const springRate = 24, ebb = 120
// Ticks a pool takes to empty through a good gap, more or less.
const drainTicks = 100
export function makeLiquids (world) {
  const cells = new Map()
  // Keep only player-placed sources outside the streamed area.
  const sleeping = new Map()
  const drained = new Set()
  // A blast can hit a pond outside the host's loaded area. Index the
  // original spheres by column, so even unseen natural sources stay gone.
  const craters = new Map()
  function missing (x,y,z) {
    return (drained.size && drained.has(name(x,y,z))) || craters.get((x>>4)+','+(z>>4))?.some(within=>within(x,y,z))
  }
  // Answers what water it took out, and how high any left beside it stands.
  function blast (edit) {
    const [x,y,z,r] = edit, within = inCrater(edit)
    const lost = []
    let near, molten = 0
    for (let i=(x-r)>>4;i<=(x+r)>>4;i++) {
      for (let j=(z-r)>>4;j<=(z+r)>>4;j++) {
        const id=i+','+j
        if (!craters.has(id)) craters.set(id,[])
        craters.get(id).push(within)
        const sources=sleeping.get(id)
        if (!sources) continue
        const keep=sources.filter(c=>{
          if (!within(c.x,c.y,c.z)) return true
          world.sourceChanged?.(c.x,c.y,c.z,'dry')
          return false
        })
        if (keep.length) sleeping.set(id,keep)
        else sleeping.delete(id)
      }
    }
    // Recheck surviving edges, not every empty voxel of the crater.
    for (const [id,c] of cells) {
      const d=(x-c.x)**2+(y-c.y)**2+(z-c.z)**2
      if (d<=r*r && within(c.x,c.y,c.z)) {
        if (!c.natural && (c.type === 'lava' || pooled(c))) world.sourceChanged?.(c.x,c.y,c.z,'dry')
        if (c.natural && c.type==='water') basins.set(id,[c.x,c.y,c.z])
        unsaved.delete(id)
        cells.delete(id)
        if (pooled(c)) lost.push(c)
        else if (c.type === 'lava') {
          molten++
          if (c.deep) lava.vents.set(id,[c.x,c.y,c.z])
        }
      } else {
        if (!world.remote && d<=(r+1)**2) wake(c)
        if (d<=(r+4)**2 && pooled(c)) near = Math.max(near ?? -Infinity,c.y)
      }
    }
    version++
    // Wherever the hole meets the sea, it comes in. See flood.
    if (world.still && !world.remote) holes.push({ x, y, z, r, within, looks: 0 })
    return { lost, near, molten }
  }
  // Pools to look at again, by any of their cells.
  let active = new Set(), nextWater = 0, nextSave = 0, nextDry = 0
  // Cells whose amount changed since the save last heard.
  const unsaved = new Map()
  // Where natural water is missing, for the rain to fill.
  const basins = new Map()
  // River columns by x and z, with the height their water stands at. Falls and
  // springs belong to a column of the world, and leave with it.
  const beds = new Map(), springs = new Map(), falls = new Map()
  const bed = (x, z) => beds.get(key(x, 0, z))
  let nextFlood = 0, nextSpring = 0, nextFall = 0, nextEbb = 0
  let version = 0
  // The sea isn't kept block by block. It stands where the world says, never
  // moves or runs out, and floods any hole that opens into it.
  const get = (x, y, z) => cells.get(key(x, y, z)) ||
    (world.still?.(x, y, z) ? { x, y, z, type: 'water', level: full, source: true, natural: true, still: true } : undefined)
  const breaches = new Map()
  let holes = []
  // Beside the sea or under it, so that it runs in here.
  const shore = (x, y, z) => !!world.still && (world.still(x, y + 1, z) || horizontal.some(([a, , c]) => world.still(x + a, y, z + c)))
  const roomy = () => cells.size < liquidLimit * .85
  function breach (x, y, z, now) {
    if (world.remote || !world.still) return
    // It may uncover the sea, or be what kept it from an empty place behind.
    for (const [a, b, c] of [[0, 0, 0], ...horizontal, [0, -1, 0]]) {
      if (breaches.size >= 2000) breaches.delete(breaches.keys().next().value)
      breaches.set(key(x + a, y + b, z + c), { x: x + a, y: y + b, z: z + c, until: now + 5000 })
    }
  }
  let clock = 0
  world.dug = (x, y, z) => breach(x, y, z, clock)
  function flood (now) {
    clock = now
    if (!breaches.size && !holes.length || now < nextFlood) return
    nextFlood = now + 250
    // Look round a new crater a few times, as its ground goes and the sea sinks
    // into its bed a moment later. Water that has come in is topped up by `run`.
    holes = holes.filter(hole => {
      const { x, y, z, r, within } = hole
      hole.due ??= now
      if (now < hole.due) return true
      hole.due = now + 250 * 2 ** hole.looks
      for (let a = x - r; a <= x + r; a++) for (let c = z - r; c <= z + r; c++) {
        if (!world.loaded(a, c)) continue
        for (let b = y - r; b <= y + r && roomy(); b++) {
          if (!world.solid(a, b, c) && shore(a, b, c) && within(a, b, c) && editable(b) && !get(a, b, c)) wake(fill(a, b, c, full))
        }
      }
      return ++hole.looks < 6
    })
    for (const [id, b] of breaches) {
      const { x, y, z } = b, cell = get(x, y, z)
      // The ground is still there until the edit has gone round.
      if (cell?.still || pooled(cell) || !world.loaded(x, z) || now > b.until) breaches.delete(id)
      else if (!world.solid(x, y, z) && editable(y) && roomy() && shore(x, y, z)) wake(fill(x, y, z, full))
    }
  }
  const lava = makeLava(world,{ cells,get,key,name,drained,unsaved,limit:liquidLimit,bump:()=>version++,
    // Water beside it boils away a little.
    boil (x,y,z) {
      for (const [a,b,c] of neighbors) {
        const n = get(x+a,y+b,z+c)
        if (pooled(n) && !n.natural && !inBed(n.x,n.y,n.z)) return fill(n.x,n.y,n.z,n.level-1)
      }
    } })
  const source = (x, y, z) => !!get(x, y, z)?.source
  function height (cell) {
    if (!cell) return 0
    if (get(cell.x, cell.y + 1, cell.z)) return 1
    return (cell.type === 'water' ? .08 : .1) + .82 * Math.min(1, cell.level / full)
  }
  // Sample the actual filled part of each cell touched by the body. Water
  // wins at a mixed boundary. Currents run down the local level gradient.
  function contact (actor, p, radius, size, now, fire, sunlight = false) {
    let wet = false, hot = false, dx = 0, dz = 0, down = 0, speed = 0
    if (cells.size || world.still) {
      for (let x = Math.floor(p[0]-radius); x < p[0]+radius; x++) {
        for (let z = Math.floor(p[2]-radius); z < p[2]+radius; z++) {
          for (let y = Math.floor(p[1]); y < p[1]+size; y++) {
            const cell = get(x,y,z)
            if (!cell || y + height(cell) <= p[1]) continue
            const water = cell.type === 'water'
            if (water) wet = true
            else hot = true
            if (water ? cell.flow === undefined && !cell.rain : cell.source) continue
            const rate = water ? 2.3 : 1.05
            speed = Math.max(speed, rate)
            if (cell.flow === 4 || ((!water || cell.rain) && get(x,y+1,z) && !world.solid(x,y-1,z))) down = -rate
            // Water knows which way it runs.
            if (water) {
              const way = horizontal[cell.flow]
              if (way) { dx += way[0]; dz += way[2] }
              continue
            }
            for (const [a,,b] of horizontal) {
              const n = get(x+a,y,z+b)
              if (n?.type !== cell.type) continue
              const slope = cell.level - n.level
              dx += a*slope
              dz += b*slope
            }
          }
        }
      }
    }
    const scale = speed / Math.max(1, Math.hypot(dx,dz))
    actor.current ??= [0,0,0]
    actor.current[0] = dx * scale
    actor.current[1] = down
    actor.current[2] = dz * scale
    // Lava is so thick that nobody falls through it or runs across it.
    actor.mired = hot && !wet
    if (wet) actor.burning = 0
    else if (sunlight || hot || (fire?.flames.size && fire.touches(p,radius,size,now))) {
      if (!(actor.burning > now)) actor.nextBurn = now + 650
      actor.burning = now + 3400
    }
    if (actor.burning > now && now >= actor.nextBurn) {
      actor.nextBurn = now + 1500
      return true
    }
    return false
  }
  function underwater (p, offset = 0) {
    const y = Math.floor(p[1]+offset)
    const cell = get(Math.floor(p[0]), y, Math.floor(p[2]))
    return cell?.type === 'water' && p[1]+offset < y+height(cell)
  }
  function touches (x, y, z, type) {
    for (const [a, b, c] of neighbors) {
      if (get(x + a, y + b, z + c)?.type === type) return true
    }
    return false
  }
  function wake (cell) {
    if (cell.type === 'lava') lava.wake(cell)
    else if (pooled(cell)) active.add(key(cell.x, cell.y, cell.z))
  }
  // Rain streams and springs only look like water that flows.
  const pooled = cell => cell?.type === 'water' && !cell.rain && !cell.spring && !cell.still
  // Above a river's own level, where its current carries water away.
  const swept = (x, y, z) => beds.size > 0 && y >= bed(x, z)
  const inBed = (x, y, z) => beds.size > 0 && y < bed(x, z)
  // Where water may go. Lava hardens beside it instead.
  function open (x, y, z) {
    if (swept(x, y, z) || !editable(y) || !world.loaded(x, z) || world.solid(x, y, z)) return false
    const cell = get(x, y, z)
    return !cell || !!cell.rain
  }
  function saved (cell) {
    if (cell?.type === 'lava') return cell.level === full ? 'lava' : 'lava' + cell.level
    if (!pooled(cell)) return 'dry'
    return cell.level === full ? 'water' : 'water' + cell.level
  }
  function save () {
    for (const [id, [x, y, z]] of unsaved) world.sourceChanged?.(x, y, z, saved(cells.get(id)))
    unsaved.clear()
  }
  // Set how much water a cell holds. Zero takes it away.
  function fill (x, y, z, level) {
    const id = key(x, y, z)
    let cell = cells.get(id)
    if (cell?.natural) {
      drained.add(name(x, y, z))
      basins.set(id, [x, y, z])
      cell.natural = false
    }
    unsaved.set(id, [x, y, z])
    version++
    if (level <= 0) {
      cells.delete(id)
      return
    }
    if (!pooled(cell)) {
      cell = { x, y, z, type: 'water', level, source: false }
      cells.set(id, cell)
      for (const [a, b, c] of neighbors) {
        if (get(x + a, y + b, z + c)?.type === 'lava') lava.schedule(x + a, y + b, z + c)
      }
    }
    cell.level = level
    cell.source = level >= full
    return cell
  }
  function gather (first, seen = new Set(), enough = Infinity) {
    const body = [first]
    let units = first.level
    seen.add(first)
    for (let i = 0; i < body.length && units < enough; i++) {
      const { x, y, z } = body[i]
      for (const [a, b, c] of neighbors) {
        const n = get(x + a, y + b, z + c)
        if (!pooled(n) || seen.has(n)) continue
        seen.add(n)
        body.push(n)
        units += n.level
      }
    }
    return { body, units }
  }
  // Heights in units. The surface of a cell, over the whole world.
  const top = (y, level) => y * full + level
  const file = (map, h, value) => {
    if (map.has(h)) map.get(h).push(value)
    else map.set(h, [value])
  }
  // The highest water of a body first.
  function surface (body) {
    const high = new Map()
    let h = -Infinity
    for (const c of body) {
      if (pooled(get(c.x, c.y + 1, c.z))) continue
      const at = top(c.y, c.level)
      file(high, at, c)
      h = Math.max(h, at)
    }
    return {
      get height () {
        // What a drained cell uncovers can stand higher than the cell did.
        while (high.size && !high.get(h)?.length) {
          high.delete(h)
          h = Math.max(...high.keys())
        }
        return h
      },
      take () {
        const { x, y, z, level } = high.get(this.height).pop()
        if (fill(x, y, z, level - 1)) file(high, top(y, level - 1), get(x, y, z))
        else {
          const under = get(x, y - 1, z)
          if (pooled(under)) {
            const at = top(y - 1, under.level)
            file(high, at, under)
            h = Math.max(h, at)
          }
          for (const [a, b, c] of neighbors) {
            const n = get(x + a, y + b, z + c)
            if (n) wake(n)
          }
        }
      }
    }
  }
  function level (body, units, fed) {
    const low = new Map()
    let h = Infinity
    const seen = new Set()
    function offer (x, y, z, at, most) {
      const id = key(x, y, z)
      if (seen.has(id)) return
      seen.add(id)
      file(low, at, { x, y, z, most, at })
      h = Math.min(h, at)
    }
    for (const { x, y, z, level } of body) {
      const drop = open(x, y - 1, z)
      if (drop) offer(x, y - 1, z, top(y - 1, 0), 4)
      // Falling water stays thin until what is below it fills up.
      if (level < (drop ? 3 : full)) offer(x, y, z, top(y, level), Math.min(4, (drop ? 3 : full) - level))
      for (const [a, , c] of horizontal) {
        // A river falls to its next reach only for show, or it would drain.
        if (swept(x + a, y, z + c) && level > 1 && !inBed(x, y, z) && !world.solid(x + a, y, z + c)) {
          file(low, top(y, -2), { x: x + a, y, z: z + c, most: 4, at: top(y, -2), river: true })
          h = Math.min(h, top(y, -2))
        }
        if (!open(x + a, y, z + c)) continue
        if (open(x + a, y - 1, z + c)) offer(x + a, y, z + c, top(y, -2), 2)
        else if (level > 1) offer(x + a, y, z + c, top(y, 1), 4)
      }
      if (level >= full && open(x, y + 1, z)) offer(x, y + 1, z, top(y + 1, 0), 4)
    }
    const from = surface(body), reached = new Map()
    let moved = false
    // The sea has any amount to give, so it pours in.
    let left = fed ? Math.min(400, 40 + fed * full) : Math.max(4, Math.min(48, Math.ceil(units / drainTicks)))
    while (left && low.size) {
      const list = low.get(h)
      if (!list?.length) {
        low.delete(h)
        h = Math.min(...low.keys())
        continue
      }
      if (from.height - h < 2) break
      // Any of the equally low places, so a puddle comes out round.
      const pick = Math.floor(Math.random() * list.length), to = list[pick], { x, y, z } = to
      list[pick] = list[list.length - 1]
      list.pop()
      if (to.river) {
        from.take()
        left--
        moved = true
        add(x, y, z, 1)
        if (--to.most > 0) file(low, ++to.at, to)
        continue
      }
      const old = get(x, y, z)
      if (!pooled(old)) {
        if (cells.size >= liquidLimit) continue
      }
      from.take()
      left--
      reached.set(key(x, y, z), fill(x, y, z, (pooled(old) ? old.level : 0) + 1))
      if (--to.most > 0) file(low, ++to.at, to)
    }
    if (moved) for (const c of body) if (get(c.x, c.y, c.z) === c) {
      wake(c)
      break
    }
    if (!reached.size) return moved
    // Point the water near each way out toward it, for swimmers and the view.
    const ways = [...reached.values()], went = new Set(ways)
    for (let i = 0; i < ways.length && i < 400; i++) {
      const { x, y, z } = ways[i]
      wake(ways[i])
      for (let k = 0; k < 5; k++) {
        const [a, b, c] = k < 4 ? horizontal[k] : [0, -1, 0]
        const n = get(x - a, y - b, z - c)
        if (!pooled(n) || went.has(n)) continue
        went.add(n)
        n.flow = k
        ways.push(n)
      }
    }
    for (const c of body) if (!went.has(c)) delete c.flow
    return true
  }
  function run (now) {
    if (now >= nextSave) {
      nextSave = now + 2000
      save()
    }
    if (now >= nextDry) {
      nextDry = now + 1000
      if (api.raining!==true) dry()
    }
    if (!active.size || now < nextWater) return
    const ids = active, seen = new Set()
    active = new Set()
    let work = 0
    for (const id of ids) {
      const first = cells.get(id)
      if (!pooled(first) || seen.has(first)) continue
      // Leave the rest of a great flood for the next tick.
      if (work > 1200) {
        active.add(id)
        continue
      }
      const { body, units } = gather(first, seen)
      work += body.length
      // Whatever has run off from beside the sea comes back from it.
      const mouths = []
      let more = 0
      if (world.still && roomy()) for (const c of body) {
        const { x, y, z } = c, over = c.level >= full - 1 && open(x, y + 1, z) && shore(x, y + 1, z)
        if (over || shore(x, y, z)) {
          mouths.push(c)
          if (c.level < full) { more += full - c.level; fill(x, y, z, full) }
        }
        // As it rises, it meets the sea again a block higher.
        if (over) {
          const next = fill(x, y + 1, z, full)
          seen.add(next)
          body.push(next)
          more += full
        }
      }
      if (!level(body, units + more, mouths.length)) rest(body, mouths.length)
      else for (const { x, y, z } of mouths) if (!(get(x, y, z)?.level >= full)) wake(fill(x, y, z, full))
    }
    nextWater = now + 100 * Math.max(1, work / 500)
  }
  function rest (body, fed) {
    const near = springs.size && body.every(c => c.level >= full - 1 || !inBed(c.x, c.y, c.z)) &&
      body.some(c => springs.get(key(c.x, c.y, c.z))?.alive)
    for (const c of body) {
      if (c.flow !== undefined) {
        delete c.flow
        version++
      }
      // Beside the sea it ends up level with it.
      if (fed && c.level === full - 1) fill(c.x, c.y, c.z, full)
      if (!inBed(c.x, c.y, c.z)) continue
      // The current carries off what is over the brim. Once a fed river is
      // all but full, it makes up the last ripple.
      if (c.level > full || (near && c.level === full - 1)) fill(c.x, c.y, c.z, full)
    }
  }
  // Springs top up their own column whenever it is low, and the pool spreads it.
  function feed (now) {
    if (!springs.size || now < nextSpring) return
    nextSpring = now + 250
    const lost = []
    for (const s of springs.values()) {
      const { x, y, z } = s, top = bed(x, z) - 1
      // It rises from the ground right under it, so digging that out ends it.
      s.alive = world.solid(x, y - 1, z) && !world.solid(x, y, z)
      if (!s.alive) lost.push(s)
      else if (!(get(x, top, z)?.level >= full)) add(x, y, z, springRate / 4)
    }
    if (!lost.length || now < nextEbb) return
    nextEbb = now + 2000
    // A river whose springs are all gone runs dry.
    const seen = new Set()
    for (const { x, z, y } of lost) {
      for (const [a, , c] of [[0, 0, 0], ...horizontal]) for (let h = y; h < bed(x, z); h++) {
        const first = get(x + a, h, z + c)
        if (!pooled(first) || seen.has(first)) continue
        const { body } = gather(first, seen)
        if (body.some(b => springs.get(key(b.x, b.y, b.z))?.alive)) continue
        const from = surface(body.filter(b => inBed(b.x, b.y, b.z)))
        for (let i = 0; i < ebb * 2 && from.height > -Infinity; i++) from.take()
      }
    }
  }
  // Water over the edge of a reach, for show. It stops when the edge is dry.
  function cascade (now) {
    if (!falls.size || now < nextFall) return
    nextFall = now + 500
    for (const { x, z, y, from, to } of falls.values()) {
      const lip = get(from[0], y, from[1]), runs = pooled(lip) && lip.level > 1 && !world.solid(x, y, z)
      let blocked = !runs
      for (let h = y; h >= to; h--) {
        const old = get(x, h, z)
        blocked ||= world.solid(x, h, z)
        if (blocked ? old?.fall : !old && cells.size < liquidLimit) {
          if (blocked) cells.delete(key(x, h, z))
          else cells.set(key(x, h, z), { x, y: h, z, type: 'water', level: full, source: false, rain: true, fall: true, flow: 4 })
          version++
        }
      }
    }
  }
  // Learn the river in a column, and find its springs and falls.
  function addRiver (cx, cz, slots) {
    if (!slots?.length) return
    const floor = new Map()
    for (const slot of slots) {
      const x = cx*16+(slot&15), z = cz*16+((slot>>4)&15), y = slotY(slot), id = key(x, 0, z)
      beds.set(id, Math.max(beds.get(id) ?? -Infinity, y + 1))
      if (!(floor.get(id)?.y <= y)) floor.set(id, { x, y, z })
    }
    // One column in three has a spring, in the deep part near its middle.
    if ((((cx + cz * 2) % 3) + 3) % 3 === 0) {
      let best, score = -Infinity
      for (const { x, y, z } of floor.values()) {
        const s = 100 * (bed(x, z) - y) - Math.hypot(x - cx*16 - 7.5, z - cz*16 - 7.5)
        if (s > score) { score = s; best = { x, y, z, alive: true } }
      }
      springs.set(key(best.x, best.y, best.z), best)
    }
    // A step can lie across the seam to a column that came earlier.
    for (const { x, z } of floor.values()) for (const [a, , c] of horizontal) {
      const here = bed(x, z), next = bed(x + a, z + c)
      if (here > next) fall(x, z, x + a, z + c)
      else if (here < next) fall(x + a, z + c, x, z)
    }
  }
  function fall (x, z, a, c) {
    const id = key(a, 0, c), y = bed(x, z) - 1
    if (!(falls.get(id)?.y >= y)) falls.set(id, { x: a, z: c, y, from: [x, z], to: bed(a, c) })
  }
  // Puddles dry up. Anything deeper than a quarter of a block stays.
  function dry () {
    for (const c of cells.values()) {
      if (!pooled(c) || c.natural || c.level > 2 || (api.raining && api.raining(c.x, c.z)) || inBed(c.x, c.y, c.z) || !world.solid(c.x, c.y - 1, c.z) || Math.random() > .06) continue
      fill(c.x, c.y, c.z, c.level - 1)
    }
  }
  // A cell that would move if somebody looked.
  function uneasy ({ x, y, z, level }) {
    const under = get(x, y - 1, z)
    if (open(x, y - 1, z) || (pooled(under) && under.level < full) || level > full || level < full && shore(x, y, z)) return true
    return horizontal.some(([a, , c]) => {
      const n = get(x + a, y, z + c)
      if (pooled(n)) return Math.abs(n.level - level) > 1
      if (swept(x + a, y, z + c)) return level > 1 && !inBed(x, y, z) && !world.solid(x + a, y, z + c)
      return open(x + a, y, z + c) && (level > 2 || open(x + a, y - 1, z + c))
    })
  }
  function remove (x, y, z) {
    const old = get(x, y, z)
    if (!old || old.still) return
    if (pooled(old)) {
      fill(x, y, z, 0)
      world.sourceChanged?.(x, y, z, 'dry')
      unsaved.delete(key(x, y, z))
    } else {
      if (old.type === 'lava') world.sourceChanged?.(x,y,z,'dry')
      if (old.natural) drained.add(name(x,y,z))
      cells.delete(key(x, y, z))
      version++
      wake(old)
    }
    for (const [a, b, c] of neighbors) {
      const n = get(x + a, y + b, z + c)
      if (n) wake(n)
    }
  }
  function add (x, y, z, units) {
    // Over a river it falls in, and a full river carries it off.
    if (swept(x, y, z)) {
      y = bed(x, z)
      while (y > 0 && !world.solid(x, y - 1, z) && !(get(x, y - 1, z)?.level >= full && pooled(get(x, y - 1, z)))) y--
      if (swept(x, y, z)) return
    }
    // It rests on top of whatever water is there.
    while (pooled(get(x, y, z)) && pooled(get(x, y + 1, z))) y++
    const old = get(x, y, z)
    if (!pooled(old) && cells.size >= liquidLimit) {
      for (const c of cells.values()) {
        if (c.source) continue
        remove(c.x, c.y, c.z)
        break
      }
      if (cells.size >= liquidLimit) return
    }
    const cell = fill(x, y, z, Math.min(999, (pooled(old) ? old.level : 0) + units))
    wake(cell)
    return cell
  }
  // A block going into water pushes it aside.
  function displace (x, y, z) {
    const old = get(x, y, z)
    remove(x, y, z)
    if (!pooled(old)) return
    for (const [a, b, c] of [[0, 1, 0], ...horizontal, [0, -1, 0]]) {
      if (!pooled(get(x + a, y + b, z + c))) continue
      add(x + a, y + b, z + c, old.level)
      return
    }
  }
  // A bucket takes one block from the top of a pool, wherever it dips in.
  const scoopable = (x, y, z) => {
    const cell = get(x, y, z)
    return cell?.still || (pooled(cell) ? gather(cell, undefined, full).units >= full : cell?.type === 'lava' && !!lava.bucket(x, y, z))
  }
  function scoop (x, y, z) {
    const cell = get(x, y, z)
    if (cell?.type === 'lava') return lava.scoop(x, y, z)
    if (!pooled(cell)) return remove(x, y, z)
    const { body } = gather(cell), from = surface(body)
    for (let i = 0; i < full && from.height > -Infinity; i++) from.take()
    for (const c of body) if (get(c.x, c.y, c.z) === c && uneasy(c)) wake(c)
  }
  // Rain falls into the basins it finds empty, one unit at a time.
  function rain (exposed) {
    const list = [...basins.values()]
    for (let i = Math.ceil(list.length / 30); i--;) {
      const [x, y, z] = list[Math.floor(Math.random() * list.length)]
      const cell = get(x, y, z)
      if (cell ? !pooled(cell) || cell.level >= full : !open(x, y, z)) continue
      if (y < 24 && exposed(x, y, z)) add(x, y, z, 1)
    }
  }
  // A rain stream follows a path of its own. It never spreads, can't be
  // scooped up and isn't saved. It still carries a swimmer and hardens lava.
  function trickle (x,y,z,level,flow) {
    if (!editable(y) || get(x,y,z) || world.solid(x,y,z) || cells.size>liquidLimit*.8) return
    cells.set(key(x,y,z),{x,y,z,type:'water',level:level+1,source:false,rain:true,flow})
    version++
    for (const [a,b,c] of neighbors) if (get(x+a,y+b,z+c)?.type==='lava') lava.schedule(x+a,y+b,z+c)
  }
  function pour (x, y, z, type) {
    const old = get(x, y, z)
    if (old && !old.rain && old.type !== type) {
      remove(x, y, z)
      world.place(x, y, z, blocks.basalt.index)
      lava.hiss(x, y, z)
    } else if (type === 'water') {
      const cell = add(x, y, z, full)
      if (cell) world.sourceChanged?.(cell.x, cell.y, cell.z, saved(cell))
    } else {
      lava.add(x, y, z, full)
      save()
    }
  }
  function restore (x,y,z,type) {
    drained.add(name(x,y,z))
    const amount = /^(water|lava)(\d*)$/.exec(type)
    if (!amount) return
    const id = (x>>4) + ',' + (z>>4)
    if (!sleeping.has(id)) sleeping.set(id, [])
    sleeping.get(id).push({ x,y,z,type:amount[1],level:Number(amount[2] || full) })
  }
  function columnGone (cx, cz) {
    const sources = []
    save()
    for (const cell of cells.values()) {
      if ((cell.x >> 4) !== cx || (cell.z >> 4) !== cz) continue
      if (!cell.natural && (cell.type === 'lava' || pooled(cell))) sources.push(cell)
      cells.delete(key(cell.x, cell.y, cell.z))
      version++
    }
    for (const map of [springs, falls]) for (const [id, { x, z }] of map) if ((x >> 4) === cx && (z >> 4) === cz) map.delete(id)
    if (beds.size) for (let i = 0; i < 256; i++) beds.delete(key(cx*16 + (i & 15), 0, cz*16 + (i >> 4)))
    for (const [id, [x, , z]] of basins) if ((x >> 4) === cx && (z >> 4) === cz) basins.delete(id)
    if (sources.length) sleeping.set(cx + ',' + cz, sources)
  }
  function addSources (cx,cz,slots,type,level) {
    if (!slots) return
    for (const slot of slots) {
      const x = cx*16+(slot&15), z = cz*16+((slot>>4)&15), y = slotY(slot)
      if (missing(x,y,z)) {
        if (type==='water') basins.set(key(x,y,z),[x,y,z])
        else if (slots.length>=lake) lava.vents.set(key(x,y,z),[x,y,z])
      }
      if (!world.solid(x,y,z) && !missing(x,y,z) && !get(x,y,z) && cells.size < liquidLimit) {
        cells.set(key(x,y,z), {x,y,z,type,level,source:true,natural:true,...(type==='lava' && slots.length>=lake && { deep:true })})
        version++
      }
    }
    // A lone block of water hung over a cave is a spring. It falls forever,
    // for show, and never fills anything.
    if (type==='water') for (const slot of slots) {
      const x = cx*16+(slot&15), z = cz*16+((slot>>4)&15), y = slotY(slot), cell = get(x,y,z)
      if (y>=0 || !cell?.natural || neighbors.some(([a,b,c])=>get(x+a,y+b,z+c)?.natural)) continue
      cell.spring = true
      for (let b=y-1;open(x,b,z);b--) trickle(x,b,z,3)
    }
  }
  function columnReady (cx, cz, pond, pool, river) {
    addRiver(cx,cz,river)
    addSources(cx,cz,pond,'water',full)
    addSources(cx,cz,pool,'lava',full)
    const id = cx + ',' + cz
    const sources = sleeping.get(id)
    if (sources) {
      sleeping.delete(id)
      for (const { x, y, z, type, level } of sources) {
        if (world.solid(x, y, z)) continue
        const cell = { x, y, z, type, level, source: level >= full }
        cells.set(key(x, y, z), cell)
        version++
        if (type === 'lava' && !world.remote) lava.rekindle(cell)
      }
    }
    // Guests receive flow changes from the host. Don't enqueue thousands
    // of local flow checks for each column of a freshly opened crater.
    if (world.remote || !cells.size) return
    for (const cell of cells.values()) {
      const { x, y, z } = cell
      if (x < cx*16-1 || x > cx*16+16 || z < cz*16-1 || z > cz*16+16) continue
      if (world.loaded(x, z) && world.solid(x, y, z)) remove(x, y, z)
      else if (cell.type === 'lava' ? !cell.natural : !pooled(cell) || uneasy(cell)) wake(cell)
    }
  }
  function update (now, fire, feet, eye) {
    flood(now)
    feed(now)
    cascade(now)
    run(now)
    lava.update(now, fire, feet, eye)
  }
  // What a guest can't work out: every cell but untouched natural ones, four
  // whole numbers each. The last holds the level in quarters, the flow (the heat,
  // for lava) and the kind.
  function pack () {
    const list = []
    for (const c of cells.values()) {
      if (c.natural || c.spring) continue
      const kind = c.type === 'lava' ? c.source ? 3 : 2 : c.rain ? 1 : 0
      list.push(c.x, c.y, c.z, Math.min(63, Math.round(c.level * 4)) | (c.type === 'lava' ? c.heat ?? 2 : (c.flow ?? -1) + 1) << 6 | kind << 9)
    }
    return list
  }
  function unpack (list) {
    const poured = []
    for (let i = 0; i + 3 < list.length && poured.length < liquidLimit; i += 4) {
      const [x, y, z, code] = list.slice(i, i + 4)
      if (![x, y, z, code].every(Number.isSafeInteger) || !editable(y) || code < 0 || code > 2047) continue
      const kind = code >> 9, level = (code & 63) / 4, flow = (code >> 6 & 7) - 1
      const cell = { x, y, z, type: kind > 1 ? 'lava' : 'water', level, source: level >= full && kind !== 1 }
      if (kind === 1) cell.rain = true
      if (kind > 1) cell.heat = flow + 1
      else if (flow >= 0) cell.flow = flow
      poured.push(cell)
    }
    return poured
  }
  // Guests reconstruct unmodified ponds from the seed, just like terrain.
  function replace (removed, poured) {
    // Where a guest sees lava go beside water, there was steam.
    const gone = [...cells.values()].filter(c => c.type === 'lava' && !c.natural && touches(c.x, c.y, c.z, 'water'))
    drained.clear()
    for (const id of removed) if (typeof id === 'string') drained.add(id)
    for (const [id,c] of cells) if (!c.natural || drained.has(name(c.x,c.y,c.z))) cells.delete(id)
    for (const c of poured) {
      if (cells.size >= liquidLimit) break
      cells.set(key(c.x,c.y,c.z),c)
    }
    for (const { x, y, z } of gone) if (!get(x, y, z)) lava.hiss(x, y, z)
    active.clear()
    lava.still()
    sleeping.clear()
    version++
  }
  function reset () {
    craters.clear()
    drained.clear()
    cells.clear()
    sleeping.clear()
    active.clear()
    lava.reset()
    unsaved.clear()
    basins.clear()
    breaches.clear()
    holes = []
    beds.clear()
    springs.clear()
    falls.clear()
    nextFlood = nextSpring = nextFall = nextEbb = 0
    nextWater = nextSave = nextDry = 0
    version++
  }
  const api = { lava, raining: false, springs, rain, pack, unpack, save, add, displace, scoopable, scoop, breach, trickle, restore, cells, blast, missing, underwater, drained, replace, get, height, contact, source, pour, remove, columnReady, columnGone, update, reset,
    get version () { return version },
    wet: (x, y, z) => touches(x, y, z, 'water'),
    hot: (x, y, z) => touches(x, y, z, 'lava') || get(x, y, z)?.type === 'lava' }
  return api
}
