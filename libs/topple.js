import { blocks, foliage as leafy, turf } from './blocks.js'
import { ceiling, floorY } from './height.js'
import { inRealm } from './realm-place.js'

const set = names => new Set(names.split(' ').map(n => blocks[n].index))
const foliage = set(leafy+' glowLeaves')
const wood = set('oakLog spruce birch cactus')
// Wood on water carries itself and two blocks more, so a boat with a mast and
// brick sides floats, and a tree cut off at the waterline still falls.
const buoyant = set('oakLog spruce birch oakPlanks'), carries = 3
const near = [[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]]
const corners = []
for (let a=-1;a<2;a++) for (let b=-1;b<2;b++) for (let c=-1;c<2;c++) if (Math.abs(a)+Math.abs(b)+Math.abs(c)>1) corners.push([a,b,c])
// Anything bigger than this counts as ground. The target tower has 9,700
// blocks. A big piece with much soil in it is a hill or an island, and stays.
const most = 11000, hill = 1500
const soil = set(turf+' dirt sand redSand snow ash')
const limb = 4, twig = 6
// Bits left hanging in the air are looked for around each player.
const touching = [...near,...corners]
const hung = set('gold crystal')
const bit = 120, columns = 14, beat = 100, reach = 44

// Whatever loses its last connection to the ground comes down. Only a place
// where something was just removed is looked at, so nothing falls unprovoked.
export function makeTopple (game, world, random=Math.random) {
  const checks = [], swept = new Map()
  let seen = 0, next = 0, turn = 0
  const id = (x,y,z) => ((x&4095)*4096+(z&4095))*512+y-floorY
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
  function afloat (cells) {
    let lift = 0
    for (const [x,y,z] of cells) if (buoyant.has(kind(x,y,z)) && game.liquids?.get(x,y-1,z)?.type==='water') lift += carries
    return lift>=cells.length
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
  function fall (cells, now, from) {
    if (!cells.length || !cells.every(p=>world.loaded(p[0],p[2]))) return
    if (cells.length>hill && cells.filter(p=>soil.has(kind(...p))).length>cells.length*.05) return
    const list = cells.map(p=>[...p,kind(...p),world.turnAt?.(...p) ?? 24])
    for (const p of cells) game.volley.clear(...p,true)
    if (cells.length>bit) {
      const [x,X,z,Z] = cells.reduce(([a,b,c,d],p)=>[Math.min(a,p[0]),Math.max(b,p[0]),Math.min(c,p[2]),Math.max(d,p[2])],[Infinity,-Infinity,Infinity,-Infinity])
      for (let a=x;a<=X;a++) for (let c=z;c<=Z;c++) swept.set(a+','+c,[a,c])
    }
    game.wreck?.drop(list,now,from)
  }
  // Everything that touches a cell, if that is only a bit floating by itself.
  // Stairs, palms and branches may hang on by a corner.
  function adrift (x, y, z) {
    const cells = [[x,y,z]], mine = new Set([id(x,y,z)])
    for (const [a,b,c] of cells) {
      if (b<=floorY+1 || cells.length>bit || !world.loaded(a,c)) return
      for (const [i,j,k] of touching) {
        const p = [a+i,b+j,c+k], n = id(...p)
        if (mine.has(n) || p[1]>=ceiling || !world.solid(...p)) continue
        mine.add(n)
        cells.push(p)
      }
    }
    // Under a roof some gold and crystal hang by design.
    if (cells.some(([a,b,c])=>hung.has(kind(a,b,c))) && world.roof(x,z)>Math.max(...cells.map(p=>p[1]))+1) return
    // What somebody put there by hand may float.
    return afloat(cells) || cells.some(p=>world.save?.laid?.(...p)) ? undefined : cells
  }
  // A few columns at a time, closer ones more often, for bits with air below.
  function sweep (x, z, now) {
    if (inRealm(x) || !world.loaded(x,z)) return
    for (let y=world.roof(x,z)-1;y>floorY+1;y--) {
      if (!world.solid(x,y,z) || world.solid(x,y-1,z)) continue
      const cells = adrift(x,y,z)
      if (cells) fall(cells,now)
    }
  }
  function patrol (now, feet) {
    if (now<next) return
    next = now+beat
    if (++turn%5===0) game.loosen?.(now)
    // Where something just fell, what was inside it may still hang there.
    let left = 60
    for (const [id,[x,z]] of swept) {
      if (!left--) break
      swept.delete(id)
      sweep(x,z,now)
    }
    const all = [feet,...Array.from(game.coop?.players?.values() ?? [],p=>p.feet)].filter(Boolean)
    if (!all.length) return
    const p = all[turn%all.length]
    for (let i=0;i<columns;i++) {
      const a = random()*Math.PI*2, r = random()*reach
      const x = Math.floor(p[0]+Math.sin(a)*r), z = Math.floor(p[2]+Math.cos(a)*r)
      sweep(x,z,now)
    }
  }
  function update (now, feet) {
    if (game.guest) { checks.length = 0; return }
    patrol(now,feet)
    const ready = []
    // One blast a frame, the longest due first, so several at once don't add up.
    let blast
    for (const c of checks) if (c.r>1 && now>=c.due && !(blast?.due<=c.due)) blast = c
    for (let i=checks.length;i--;) if (now>=checks[i].due && (checks[i].r===1 || checks[i]===blast)) ready.push(...checks.splice(i,1))
    if (!ready.length) return
    const held = new Set(), looked = new Set(), loose = [], gone = new Set()
    const look = (x,y,z,from) => {
      if (y<=floorY || y>=ceiling || !world.solid(x,y,z)) return
      const n = id(x,y,z)
      if (looked.has(n)) return
      looked.add(n)
      if (gone.has(n) || held.has(n) || !world.loaded(x,z)) return
      const k = kind(x,y,z)
      if (foliage.has(k)) { loose.push([x,y,z]); return }
      // Most cells sit on ground already known to hold.
      if (y===floorY+1 || held.has(n-1) || near.some(([a,b,c]) => held.has(id(x+a,y+b,z+c)))) { held.add(n); return }
      const found = cut([x,y,z],held)
      if (!found) return
      const { cells,mine } = found
      // A house in a treetop rests on the leaves. A trunk doesn't.
      if (afloat(cells) || cells.some(p=>!wood.has(kind(...p))) && !cut([x,y,z],new Set(),true)) {
        for (const m of mine) held.add(m)
        return
      }
      // What hung on it by a corner comes along: a stair, or a bent trunk.
      // Anything too big to join it is measured once, not from every corner.
      const apart = new Set()
      for (const [a,b,c] of cells) for (const [i,j,k] of corners) {
        const p = [a+i,b+j,c+k], n = id(...p)
        if (p[1]>=ceiling || p[1]<=floorY || mine.has(n) || held.has(n) || gone.has(n) || apart.has(n)) continue
        const m = kind(...p)
        if (m===-1 || foliage.has(m)) continue
        const more = cut(p,held)
        if (!more) continue
        if (cells.length+more.cells.length>most) {
          for (const q of more.mine) apart.add(q)
          continue
        }
        for (const q of more.cells) { cells.push(q); mine.add(id(...q)) }
      }
      const crown = leaves(cells,limb), others = grip(crown,mine,Infinity)
      for (const [m,{ p,d }] of crown) if (d<=(others.get(m) ?? Infinity)) { cells.push(p); mine.add(m) }
      for (const m of mine) gone.add(m)
      fall(cells,now,from)
    }
    for (const check of ready) {
      const { x,y,z,r } = check
      if (r===1) {
        // Mining shows once the worker replies, so look again until it does.
        if (kind(x,y,z)!==-1) {
          if (now<check.until) checks.push({ ...check,due:now+60 })
          continue
        }
        for (const [a,b,c] of near) look(x+a,y+b,z+c,[x,y,z])
      } else for (let b=Math.max(floorY+1,y-r);b<=Math.min(ceiling-1,y+r);b++) for (let a=-r;a<=r;a++) for (let c=-r;c<=r;c++) {
        if (a*a+(b-y)**2+c*c<=r*r) look(x+a,b,z+c,[x,y,z,r])
      }
    }
    // Leaves left behind with no branch to hang on.
    const left = loose.filter(p=>!gone.has(id(...p)) && foliage.has(kind(...p)))
    if (!left.length) return
    const found = leaves(left,twig+2), grips = grip(found,undefined,twig+2)
    const drop = [...found].filter(([n])=>(grips.get(n) ?? Infinity)>twig).map(([,{ p }])=>p)
    if (drop.length) fall(drop,now)
  }
  return { watch,sent,update,adrift,reset () { checks.length = seen = 0; swept.clear() } }
}
