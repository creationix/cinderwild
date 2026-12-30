import { blocks } from './blocks.js'
import { editable } from './height.js'
import { overlapsPlayer } from './player.js'

// Lava is a real amount, like water, but it is thick. It creeps downhill in
// slow tongues, stands in a mound on level ground, and turns to glowing magma
// and then basalt once it stops, so every flow leaves new land. A pool that is
// deep and walled in on every side keeps its heat and stays molten for good.
export const full = 8
const beat = 300, chill = 1000
// How long a tongue stays soft after it last moved, and how long the rock
// it leaves goes on glowing.
const soft = 15000, softer = 9000, glowing = 40000
// Units a deep lake can well up before it needs an eruption.
const pressure = 600
export const lake = 40
export const sides = [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]
export const around = [...sides,[0,1,0],[0,-1,0]]
const part = (x,y,z) => { const n = Math.sin(x*12.9898+y*37.7+z*78.233)*43758.5453; return n-Math.floor(n) }

export function makeLava (world,{ cells,get,key,name,drained,unsaved,limit,bump,boil }) {
  const queue = new Map(), warm = new Map(), glow = [], vents = new Map()
  // Where lava met water, for the sound, the cloud and the lift.
  const steam = []
  let next = 0, nextChill = 0, nextVent = 0, ticks = 0, time = 0, left = pressure
  const molten = c => c?.type==='lava'
  const free = (x,y,z) => {
    const c = get(x,y,z)
    return editable(y) && world.loaded(x,z) && !world.solid(x,y,z) && (!c || c.rain || molten(c))
  }
  function schedule (x,y,z) {
    if (editable(y)) queue.set(key(x,y,z),[x,y,z])
  }
  function wake ({x,y,z}) {
    schedule(x,y,z)
    for (const [a,b,c] of around) if (molten(get(x+a,y+b,z+c))) schedule(x+a,y+b,z+c)
  }
  // Set how much a cell holds. Zero takes it away.
  function set (x,y,z,level) {
    const id = key(x,y,z)
    let cell = cells.get(id)
    if (!molten(cell)) {
      if (level<=0 || !cell && cells.size>=limit) return
      cells.set(id,cell = { x,y,z,type:'lava' })
    } else if (cell.natural) {
      drained.add(name(x,y,z))
      if (cell.deep) vents.set(id,[x,y,z])
      cell.natural = false
    }
    unsaved.set(id,[x,y,z])
    bump()
    if (level<=0) { cells.delete(id); warm.delete(id) }
    else {
      cell.level = level
      cell.source = level>=full
      cell.stirred = time
      cell.heat = 6
      warm.set(id,cell)
    }
    wake({x,y,z})
    return cell
  }
  // Add some on top of what is there.
  function add (x,y,z,units) {
    while (units>0 && free(x,y,z)) {
      const old = get(x,y,z), have = molten(old) ? old.level : 0, more = Math.min(units,full-have)
      if (more && !set(x,y,z,have+more)) return
      units -= more
      y++
    }
  }
  const hiss = (x,y,z) => { if (steam.length<24) steam.push({ p:[x,y,z] }) }
  // Fill up from the lava beside it, enough for a block of rock if there is.
  function draw (cell) {
    const { x,y,z } = cell, from = sides.map(([a,,c])=>get(x+a,y,z+c)).filter(n=>molten(n) && !n.natural && !kept(n)).sort((a,b)=>a.level-b.level)
    if (from.reduce((n,c)=>n+c.level,cell.level)<4) return 0
    let have = cell.level
    for (const n of from) {
      const take = Math.min(n.level,full-have), { stirred,heat } = n
      if (!take) break
      have += take
      // What is left behind is no hotter for it.
      if (set(n.x,n.y,n.z,n.level-take)) Object.assign(n,{ stirred,heat })
    }
    return have
  }
  const wet = (x,y,z) => around.some(([a,b,c])=>get(x+a,y+b,z+c)?.type==='water')
  function harden (cell,kind,feet,eye) {
    const { x,y,z } = cell
    if (feet && overlapsPlayer(x,y,z,feet,eye)) return false
    set(x,y,z,0)
    world.place(x,y,z,kind.index)
    return true
  }
  function quench (cell,feet,eye) {
    const { x,y,z } = cell
    if (draw(cell)<4) set(x,y,z,0)
    else if (!harden(cell,blocks.basalt,feet,eye)) return schedule(x,y,z)
    boil(x,y,z)
    hiss(x,y,z)
  }
  function step (x,y,z,fire,feet,eye) {
    const cell = get(x,y,z)
    if (!molten(cell) || !world.loaded(x,z)) return
    if (world.solid(x,y,z)) return void set(x,y,z,0)
    if (wet(x,y,z)) return quench(cell,feet,eye)
    for (const [a,b,c] of around) fire.ignite(x+a,y+b,z+c,time)
    if (free(x,y-1,z)) {
      const under = get(x,y-1,z), have = molten(under) ? under.level : 0, move = Math.min(cell.level,full-have)
      if (move) {
        if (set(x,y-1,z,have+move)) set(x,y,z,cell.level-move)
        return
      }
    }
    // Sideways only where it stands well above the place beside it, and at
    // half the pace unless that is a step down.
    if (cell.level<3) return
    for (let n=0;n<2;n++) {
      let best, low = cell.level-2
      const turn = Math.floor(Math.random()*4)
      for (let i=0;i<4;i++) {
        const [a,,c] = sides[(i+turn)&3]
        if (!free(x+a,y,z+c)) continue
        const old = get(x+a,y,z+c), below = get(x+a,y-1,z+c)
        const h = molten(old) ? old.level : free(x+a,y-1,z+c) && !(below?.level>=full) ? -4 : 0
        if (h<low) { low = h; best = [x+a,z+c] }
      }
      if (!best) return
      if (low>=0 && (ticks+x+z)&1) return schedule(x,y,z)
      const move = low<0 ? Math.min(5,cell.level-1) : cell.level-low>=6 ? 2 : 1
      if (!set(best[0],y,best[1],Math.max(0,low)+move)) return
      set(x,y,z,cell.level-move)
      if (cell.level<3) return
    }
  }
  // Deep, and held in by rock or more lava on every side and below.
  const kept = ({x,y,z,level}) => level>=6 && [...sides,[0,-1,0]].every(([a,b,c])=>world.solid(x+a,y+b,z+c) || molten(get(x+a,y+b,z+c)))
  function cool (feet,eye) {
    let budget = 10
    for (const [id,cell] of warm) {
      const { x,y,z,level } = cell
      if (cells.get(id)!==cell) { warm.delete(id); continue }
      const span = soft+part(x,y,z)*softer, age = time-cell.stirred, safe = kept(cell) || vents.has(id)
      const heat = safe ? Math.max(2,6-Math.floor(age/3000)) : Math.max(0,6-Math.floor(age/span*6.5))
      if (heat!==cell.heat) { cell.heat = heat; bump() }
      if (safe || age<span || budget<=0 || !world.loaded(x,z) || molten(get(x,y+1,z))) continue
      budget--
      // The thickest hardens first, and draws in the thinner lava around it.
      const late = age>span*1.4
      if (!late && sides.some(([a,,c])=>get(x+a,y,z+c)?.level>level && molten(get(x+a,y,z+c)))) continue
      if (draw(cell)>=4) harden(cell,blocks.magma,feet,eye) && glow.push([x,y,z,time+glowing+part(z,y,x)*glowing])
      else if (late) set(x,y,z,0)
    }
    for (let i=0;i<glow.length && budget>-4;) {
      const [x,y,z,due] = glow[i]
      if (due>time) { i++; continue }
      glow[i] = glow[glow.length-1]
      glow.pop()
      if (world.loaded(x,z) && world.kindAt?.(x,y,z)===blocks.magma.index) {
        budget--
        world.place(x,y,z,blocks.basalt.index)
      }
    }
  }
  // A deep lake wells up again where it was drained, for a while.
  function well () {
    const list = [...vents]
    for (let i=0;i<3 && list.length && left>0;i++) {
      const [id,[x,y,z]] = list[Math.floor(Math.random()*list.length)], old = get(x,y,z)
      if (!free(x,y,z) || !world.solid(x,y-1,z)) continue
      if (old?.level>=full) { vents.delete(id); continue }
      if (!sides.some(([a,,c])=>molten(get(x+a,y,z+c)))) continue
      left--
      set(x,y,z,(molten(old) ? old.level : 0)+1)
    }
  }
  function update (now,fire,feet,eye) {
    time = now
    if (vents.size && now>=nextVent) { nextVent = now+1500; well() }
    if (queue.size && now>=next) {
      next = now+beat
      ticks++
      let count = Math.min(queue.size,192)
      for (const [id,[x,y,z]] of queue) {
        if (!count--) break
        queue.delete(id)
        step(x,y,z,fire,feet,eye)
      }
    }
    if ((warm.size || glow.length) && now>=nextChill) { nextChill = now+chill; cool(feet,eye) }
  }
  // Whichever cells hold a bucketful together, or nothing.
  function bucket (x,y,z) {
    const body = [get(x,y,z)], seen = new Set(body)
    let units = body[0].level
    for (let i=0;i<body.length && units<full && i<60;i++) for (const [a,b,c] of around) {
      const n = get(body[i].x+a,body[i].y+b,body[i].z+c)
      if (!molten(n) || seen.has(n)) continue
      seen.add(n)
      body.push(n)
      units += n.level
    }
    return units>=full && body
  }
  function scoop (x,y,z) {
    let need = full
    for (const c of bucket(x,y,z) || []) {
      const take = Math.min(need,c.level)
      need -= take
      if (take) set(c.x,c.y,c.z,c.level-take)
    }
  }
  return { update,set,add,wake,schedule,bucket,scoop,hiss,steam,vents,warm,
    // It was saved in the middle of a flow. Time starts again for it.
    rekindle (cell) { cell.stirred = time; cell.heat = 5; warm.set(key(cell.x,cell.y,cell.z),cell); wake(cell) },
    stoke () { left = pressure },
    still () { queue.clear(); warm.clear() },
    reset () { queue.clear(); warm.clear(); vents.clear(); glow.length = steam.length = 0; next = nextChill = nextVent = 0; left = pressure } }
}
