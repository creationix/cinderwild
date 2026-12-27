import { blocks, foliage as leafy } from './blocks.js'
import { ceiling, floorY } from './height.js'
import { inRealm } from './realm-place.js'

const set = names => new Set(names.split(' ').map(n => blocks[n].index))
const foliage = set(leafy+' glowLeaves')
const wood = set('oakLog spruce birch cactus')
const near = [[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]]
// Anything bigger than this counts as ground.
const most = 1500
const limb = 4, twig = 6

// Whatever loses its last connection to the ground comes down. Only a place
// where something was just removed is looked at, so nothing falls unprovoked.
export function makeTopple (game, world) {
  const checks = []
  let seen = 0
  const id = (x,y,z) => ((x&4095)*4096+(z&4095))*128+y-floorY
  const kind = (x,y,z) => world.solid(x,y,z) ? world.kindAt(x,y,z) : -1

  // Call this before the world sends its edits off and empties the list.
  function watch (now) {
    if (seen>world.edits.length) seen = 0
    if (!game.guest) for (;seen<world.edits.length;seen++) {
      const [x,y,z,r,k] = world.edits[seen]
      if (typeof k==='number' || inRealm(x)) continue
      // The worker takes a moment to work out what a blast removed.
      if (r) for (const wait of [350,1200,2600]) checks.push({ x,y,z,r:r+2,due:now+wait })
      else checks.push({ x,y,z,r:1,due:now+60,until:now+4000 })
    }
  }
  const sent = () => { seen = 0 }

  // Everything joined to a cell, lowest first, or nothing if it is held up.
  function cut (start, held, through) {
    const rows = [], cells = [], mine = new Set([id(...start)])
    const push = p => { (rows[p[1]-floorY] ??= []).push(p) }
    push(start)
    let low = start[1]-floorY, up = false
    while (!up && low<rows.length) {
      const p = rows[low]?.pop()
      if (!p) { low++; continue }
      cells.push(p)
      if (p[1]<=floorY+1 || cells.length>most || !world.loaded(p[0],p[2])) up = true
      else for (const [a,b,c] of near) {
        const q = [p[0]+a,p[1]+b,p[2]+c], n = id(...q)
        if (q[1]>=ceiling || mine.has(n)) continue
        if (held.has(n)) { up = true; break }
        const k = kind(...q)
        if (k===-1 || (!through && foliage.has(k))) continue
        mine.add(n)
        push(q)
        low = Math.min(low,q[1]-floorY)
      }
    }
    if (!up) return { cells,mine }
    if (!through) for (const n of mine) held.add(n)
  }
  // Leaves around some cells, each with its distance through other leaves.
  function leaves (from, reach) {
    const found = new Map(), queue = []
    const add = (p,d) => {
      const n = id(...p)
      if (found.has(n) || p[1]>=ceiling || !foliage.has(kind(...p))) return
      found.set(n,{ p,d })
      queue.push(n)
    }
    for (const p of from) for (const [a,b,c] of near) add([p[0]+a,p[1]+b,p[2]+c],1)
    for (let i=0;i<queue.length;i++) {
      const { p,d } = found.get(queue[i])
      if (d<reach) for (const [a,b,c] of near) add([p[0]+a,p[1]+b,p[2]+c],d+1)
    }
    return found
  }
  // How far each of those is from something else that holds it.
  function grip (found, mine, edge) {
    const held = new Map()
    let ring = []
    for (const [n,{ p,d }] of found) {
      const by = !world.loaded(p[0],p[2]) || near.some(([a,b,c])=>{
        const q = [p[0]+a,p[1]+b,p[2]+c], k = kind(...q)
        return k!==-1 && !foliage.has(k) && !mine?.has(id(...q))
      })
      if (by || d>=edge) { held.set(n,1); ring.push(n) }
    }
    for (let d=2;ring.length;d++) {
      const next = []
      for (const m of ring) for (const [a,b,c] of near) {
        const [x,y,z] = found.get(m).p, n = id(x+a,y+b,z+c)
        if (found.has(n) && !held.has(n)) { held.set(n,d); next.push(n) }
      }
      ring = next
    }
    return held
  }
  function fall (cells, now) {
    if (!cells.length || !cells.every(p=>game.volley.safe(...p))) return
    const list = cells.map(p=>[...p,kind(...p)])
    for (const p of cells) game.volley.clear(...p)
    game.wreck?.drop(list,now,list.some(c=>wood.has(c[3])) && list.every(c=>wood.has(c[3]) || foliage.has(c[3])))
  }
  function update (now) {
    if (game.guest) { checks.length = 0; return }
    const ready = []
    for (let i=checks.length;i--;) if (now>=checks[i].due) ready.push(...checks.splice(i,1))
    if (!ready.length) return
    const held = new Set(), looked = new Set(), loose = [], gone = new Set()
    const look = (x,y,z) => {
      const n = id(x,y,z)
      if (y<=floorY || y>=ceiling || looked.has(n)) return
      looked.add(n)
      if (gone.has(n) || held.has(n) || !world.loaded(x,z)) return
      const k = kind(x,y,z)
      if (k===-1) return
      if (foliage.has(k)) { loose.push([x,y,z]); return }
      const found = cut([x,y,z],held)
      if (!found) return
      const { cells,mine } = found
      // A house in a treetop rests on the leaves. A trunk doesn't.
      if (cells.some(p=>!wood.has(kind(...p))) && !cut([x,y,z],new Set(),true)) {
        for (const m of mine) held.add(m)
        return
      }
      const crown = leaves(cells,limb), others = grip(crown,mine,Infinity)
      for (const [m,{ p,d }] of crown) if (d<=(others.get(m) ?? Infinity)) { cells.push(p); mine.add(m) }
      for (const m of mine) gone.add(m)
      fall(cells,now)
    }
    for (const check of ready) {
      const { x,y,z,r } = check
      if (r===1) {
        // Mining shows once the worker replies, so look again until it does.
        if (kind(x,y,z)!==-1) {
          if (now<check.until) checks.push({ ...check,due:now+60 })
          continue
        }
        for (const [a,b,c] of near) look(x+a,y+b,z+c)
      } else for (let b=Math.max(floorY+1,y-r);b<=Math.min(ceiling-1,y+r);b++) for (let a=-r;a<=r;a++) for (let c=-r;c<=r;c++) {
        if (a*a+(b-y)**2+c*c<=r*r) look(x+a,b,z+c)
      }
    }
    // Leaves left behind with no branch to hang on.
    const left = loose.filter(p=>!gone.has(id(...p)) && foliage.has(kind(...p)))
    if (!left.length) return
    const found = leaves(left,twig+2), grips = grip(found,undefined,twig+2)
    const drop = [...found].filter(([n])=>(grips.get(n) ?? Infinity)>twig).map(([,{ p }])=>p)
    if (drop.length) fall(drop,now)
  }
  return { watch,sent,update,reset () { checks.length = seen = 0 } }
}
