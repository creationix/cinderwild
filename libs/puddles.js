import { simplex2 } from './noise.js'
import { inRealm } from './realm-place.js'

// Rain stands where it falls. Puddles spread in dips and over level ground,
// ponds and rivers rise a little over their banks, and all of it sinks away
// after the rain. Only for show: nobody swims in it, nothing floats away and
// every device works out the same puddles, so none of it is sent or saved.
export const rise = .42, deepest = .34
// Seconds of rain until the ground is soaked, and of dry weather to drain it.
// How far from the eye they are kept.
const range = 76
const soaking = 45, draining = 75
export const mostPuddles = 3600
const smooth = n => { n = Math.max(0,Math.min(1,n)); return n*n*(3-2*n) }

// The first soak at which a puddle shows on open, level ground, or above 1.
// `walls` is how many of the twelve nearest cells stand higher.
export function thirst (x,z,walls) {
  const n = .6*simplex2(x/11+7,z/11-3)+.25*simplex2(x/4.3,z/4.3+50)
  return 1.32-1.2*n-.08*Math.min(8,walls)
}

// `ground(x,z)` is the first open Y above natural ground. `level(x,y,z)` is
// how full of real water a cell is, from 0 to 1.
export function makePuddles (world,{ ground,level,wetAt,wasWet,snowAt }) {
  const columns = new Map()
  let version = 0, dirty = false, last, mine, nextLook = 0, nextStep = 0, queue = [], from = [0,0]
  // Which cells of a column can hold rain. `t` is when each starts to show,
  // and `pond` marks water that rises, or a bank it laps over.
  function survey (cx,cz) {
    const w = 22, tops = new Int16Array(w*w).fill(-999), wet = new Uint8Array(w*w)
    for (let i=0;i<w*w;i++) {
      const x = cx*16+i%w-3, z = cz*16+Math.floor(i/w)-3
      let y = ground(x,z)
      if (y===undefined) { tops[i] = 999; continue }
      if (level(x,y,z)) {
        while (level(x,y+1,z)) y++
        // Only full water rises. Anything lower keeps the rain itself.
        wet[i] = level(x,y,z)>.8 ? 1 : 2
        y++
      }
      tops[i] = y
    }
    // A hollow closed in on every side fills first, and all of it.
    const hollow = new Uint8Array(w*w), seen = new Uint8Array(w*w)
    for (let i=0;i<w*w;i++) {
      if (seen[i] || wet[i] || tops[i]===999) continue
      const part = [i]
      let closed = true
      seen[i] = 1
      for (const c of part) {
        const a = c%w, b = Math.floor(c/w)
        if (!a || !b || a===w-1 || b===w-1) { closed = false; continue }
        for (const n of [c-1,c+1,c-w,c+w]) {
          if (tops[n]<tops[c] || wet[n]) closed = false
          else if (tops[n]===tops[c] && !seen[n]) { seen[n] = 1; part.push(n) }
        }
      }
      if (closed && part.length<=70) for (const c of part) hollow[c] = 1
    }
    const cells = []
    for (let a=0;a<16;a++) for (let b=0;b<16;b++) {
      const i = a+3+(b+3)*w, y = tops[i], x = cx*16+a, z = cz*16+b
      if (y===999 || y<=0 || y>=snowAt(x,z) || wet[i]===2) continue
      if (wet[i]) { cells.push({x,y,z,pond:1,t:0}); continue }
      let walls = 0, drop = false, bank = 9
      for (let p=-2;p<=2;p++) for (let q=-2;q<=2;q++) {
        const d = Math.hypot(p,q), n = i+p+q*w
        if (!d || d>2.3) continue
        if (wet[n]===1 && tops[n]===y) bank = Math.min(bank,d)
        else if (tops[n]>y) walls++
        else if (d<1.5 && tops[n]<y) drop = true
      }
      if (drop) continue
      if (bank<9) cells.push({x,y,z,bank,t:.2})
      else {
        const t = hollow[i] ? .08 : thirst(x,z,walls)
        if (t<.95) cells.push({x,y,z,t})
      }
    }
    return cells
  }
  // How high the rain stands in a cell, over the block below it.
  function height (cell,soak) {
    if (cell.pond) return rise*soak-.1
    if (cell.bank) return Math.max(0,rise*soak-.1)*(cell.bank<1.2 ? .8 : .45)
    return deepest*smooth((soak-cell.t)*1.9)
  }
  function update (now,eye) {
    const dt = Math.min(1,Math.max(0,(now-(last ?? now))/1000))
    last = now
    if (!eye || inRealm(eye[0])) {
      if (columns.size) { columns.clear(); version++ }
      return
    }
    from = [eye[0],eye[2]]
    const home = wetAt(eye[0],eye[2])
    // Whoever arrives in rain finds the ground already wet.
    mine = Math.max(0,Math.min(1,mine===undefined ? home ? .6 : 0 : mine+(home ? dt/soaking : -dt/draining)))
    for (const [id,c] of columns) {
      const was = c.soak
      c.soak = Math.max(0,Math.min(1,was+(c.wet ? dt/soaking : -dt/draining)))
      if (c.soak!==was) dirty = true
      if ((!c.soak && !c.wet) || !world.columns?.get(id)?.active || Math.hypot(c.x*16+8-eye[0],c.z*16+8-eye[2])>range+24) { columns.delete(id); dirty = true }
    }
    if (now>=nextStep) {
      nextStep = now+500
      if (dirty) version++
      dirty = false
      for (const c of columns.values()) c.wet = wetAt(c.x*16+8,c.z*16+8)
    }
    // Look over one column at a time, nearest first, and again every so often
    // for ground that somebody has changed.
    if (now<nextLook) return
    nextLook = now+(queue.length ? 30 : 2500)
    if (!queue.length) {
      const list = []
      if (world.columns?.keys) for (const [id,c] of world.columns) if (c.active) {
        const x = c.x*16+8, z = c.z*16+8, d = Math.hypot(x-eye[0],z-eye[2])
        if (d<range && (columns.has(id) || wetAt(x,z))) list.push({id,x:c.x,z:c.z,d})
      }
      queue = list.sort((a,b)=>b.d-a.d)
    }
    const next = queue.pop()
    if (!next || !world.columns.get(next.id)?.active) return
    const old = columns.get(next.id), wet = wetAt(next.x*16+8,next.z*16+8)
    const cells = survey(next.x,next.z)
    if (cells.length!==old?.cells.length || cells.some((c,i)=>c.x!==old.cells[i].x || c.y!==old.cells[i].y || c.z!==old.cells[i].z)) dirty = true
    columns.set(next.id,{x:next.x,z:next.z,wet,cells,
      soak:old?.soak ?? (wet || wasWet(next.x*16+8,next.z*16+8) ? mine : 0)})
  }
  // Calls `visit(cell,heights)` for each wet cell, with the height of its four
  // corners at -X-Z, +X-Z, -X+Z and +X+Z. Edges thin out to nothing. It stops
  // now and then, so whoever draws can spread a wide wet land over frames.
  function* walk (visit) {
    const at = new Map(), id = (x,z) => (x&0xffffff)*0x1000000+(z&0xffffff)
    // The nearest first, for when there is more than can be drawn.
    const off = c => (c.x*16+8-from[0])**2+(c.z*16+8-from[1])**2
    for (const c of [...columns.values()].sort((a,b)=>off(a)-off(b))) for (const cell of c.cells) {
      const h = height(cell,c.soak)
      if (h>(cell.pond ? -.09 : .004)) at.set(id(cell.x,cell.z),{cell,h})
    }
    const rim = [0,0,0,0]
    let n = 0, looked = 0
    yield
    for (const {cell,h} of at.values()) {
      const {x,y,z} = cell
      if (++looked%400===0) yield
      // Somebody may have dug or built here since.
      if (world.solid(x,y,z) || !(world.solid(x,y-1,z) || (cell.pond && level(x,y-1,z)))) continue
      for (let i=0;i<4;i++) {
        const dx = i&1 ? 1 : -1, dz = i&2 ? 1 : -1
        let sum = h, count = 1
        for (const [a,b] of [[dx,0],[0,dz],[dx,dz]]) {
          const o = at.get(id(x+a,z+b))
          if (o?.cell.y===y) { sum += o.h; count++ }
          else if (!world.solid(x+a,y,z+b)) { if (!cell.pond) count++ }
        }
        rim[i] = sum/count
      }
      if (Math.max(...rim)<.012 && !cell.pond) continue
      visit(cell,rim)
      if (++n>=mostPuddles) return
    }
  }
  const each = visit => { for (const _ of walk(visit)); }
  return { update,walk,each,columns,survey,height,get version () { return version },
    reset () { columns.clear(); queue = []; mine = undefined; version++ } }
}
