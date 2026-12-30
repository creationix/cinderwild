import { blocks, foliage, turf } from './blocks.js'
import { ceiling, floorY } from './height.js'
import { lopsided, rotations } from './orientation.js'
import { grid } from './noise.js'

// Where something big that falls ends up. It always ends in a quarter turn, or
// none, so each of its blocks comes down on one cell of the world.
const set = names => new Set(names.split(' ').map(n => blocks[n].index))
export const light = set(foliage+' glowLeaves')
const logs = set('oakLog strippedOak spruce moonwood birch')
const boards = set('oakPlanks cherry parquet barrel barrelOpen bookshelf craftingTable loom musicBox')
const brittle = set('glass ice lantern aquaLamp roseTile starTile pumpkin')
// What gives way under a heavy landing.
const ground = set(turf+' moonGrass dirt sand redSand snow ash')
const standing = set('oakLog spruce birch cactus')
export const near = [[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]]
export const ways = [[1,0],[-1,0],[0,1],[0,-1]]
export const treasure = blocks.treasure.index
const flat = Math.PI/2, tile = 4

// The turn a block ends up in once it has tipped over one way.
export function tipped (turn, way) {
  const [dx,dz] = ways[way], m = turn<24 ? rotations[turn] : [1,0,0,0,1,0,0,0,1]
  const over = ([x,y,z]) => {
    const along = x*dx+z*dz
    return [x+(y-along)*dx,-along,z+(y-along)*dz]
  }
  const up = over([...m.slice(3,6)]), back = over([...m.slice(6,9)])
  return rotations.findIndex(r=>up.every((n,i)=>Math.abs(n-r[i+3])<.1) && back.every((n,i)=>Math.abs(n-r[i+6])<.1))
}
// Where an offset from the foot is, part of the way over.
export function swing ([x,y,z], way, angle) {
  const [dx,dz] = ways[way], along = x*dx+z*dz, c = Math.cos(angle), s = Math.sin(angle)
  const move = along*c+y*s-along
  return [x+move*dx,y*c-along*s,z+move*dz]
}

export function makeRuins (game, world, random) {
  // A tall piece tips over the front edge of its foot: into the hole a blast
  // left, or away from the last thing that held it, and from whoever is close.
  // A squat one drops as it stands. `from` is the cut, with the blast's size.
  function stance (cells, from, feet) {
    const solid = cells.filter(c=>!light.has(c[3])), low = Math.min(...solid.map(c=>c[1]))
    const foot = solid.filter(c=>c[1]===low), tall = Math.max(...solid.map(c=>c[1]))-low+1
    const span = (list,k) => list.reduce(([a,b],c)=>[Math.min(a,c[k]),Math.max(b,c[k])],[Infinity,-Infinity])
    const x = span(foot,0), z = span(foot,2), wide = [x[1]-x[0]+1,z[1]-z[0]+1], middle = [(x[0]+x[1])/2,(z[0]+z[1])/2]
    const whole = { p:[foot[0][0],low,foot[0][2]],way:-1,tall }
    if (tall<3 || tall<1.15*Math.min(...wide)) return whole
    const mean = k => solid.reduce((n,c)=>n+c[k],0)/solid.length
    const lean = [mean(0)-middle[0],mean(2)-middle[1]], side = from?.[3] ? 1 : -1
    const cut = from ? [side*(from[0]-middle[0]),side*(from[2]-middle[1])] : [0,0]
    const away = feet ? [middle[0]+.5-feet[0],middle[1]+.5-feet[2]] : [0,0], far = Math.hypot(...away) || 1
    const clamp = n => Math.max(-1,Math.min(1,n))
    let best = -Infinity
    ways.forEach((d,way)=>{
      const dot = v => v[0]*d[0]+v[1]*d[1], axis = d[0] ? 0 : 1, half = wide[axis]/2
      let score = 1.2*clamp(dot(cut)/(half+.5))+.8*clamp(dot(lean)/half)+(far<12 ? dot(away)/far : 0)+random()*.3
      if (wide[axis]>wide[1-axis]*1.5) score -= .6
      const long = Math.min(tall,12)
      for (let i=1;i<=long;i++) if (world.solid(Math.round(middle[0]+d[0]*(half+i)),low+2,Math.round(middle[1]+d[1]*(half+i)))) score -= 1.5/long
      if (score<=best) return
      best = score
      const edge = Math.max(...foot.map(c=>c[0]*d[0]+c[2]*d[1])), at = foot.find(c=>c[0]*d[0]+c[2]*d[1]===edge)
      whole.p = [at[0],low,at[2]]
      whole.way = way
    })
    return whole
  }

  // The open cell on top of the ground below a point. Leaves don't count.
  function top (x, y, z) {
    if (!world.loaded(x,z)) return Infinity
    const hard = b => world.solid(x,b,z) && !light.has(world.kindAt(x,b,z))
    y = Math.max(floorY+1,Math.min(ceiling-1,y))
    for (let up=0;hard(y);y++) if (++up>6 || y>=ceiling-1) return Infinity
    while (y>floorY+1 && !hard(y-1)) y--
    return y
  }
  // Its blocks as they will lie, from the foot, in slices along its length. One
  // that drops upright is cut in squares instead.
  function lay (w) {
    const slices = new Map(), [dx,dz] = ways[w.way] ?? [0,0]
    w.chests = []
    for (const [x,y,z,kind,turn] of w.blocks) {
      const p = (w.way<0 ? [x,y,z] : swing([x,y,z],w.way,flat)).map(Math.round)
      if (kind===treasure) { w.chests.push(p); continue }
      const along = p[0]*dx+p[2]*dz, i = Math.floor((w.way<0 ? p[0] : along)/tile), j = w.way<0 ? Math.floor(p[2]/tile) : 0
      const id = i+','+j
      if (!slices.has(id)) slices.set(id,{ i,j,cells:[],under:new Map() })
      const s = slices.get(id), column = p[0]+','+p[2]
      const next = !lopsided.has(kind) ? 24 : w.way<0 ? turn ?? 24 : tipped(turn ?? 24,w.way)
      s.cells.push({ p,kind,turn:next,far:Math.max(0,w.way<0 ? 0 : along) })
      if (!light.has(kind) && !(s.under.get(column)?.[1]<=p[1])) s.under.set(column,p)
    }
    return [...slices.values()]
  }
  // How high the foot is when each slice touches down. A few bumps are
  // crushed or break off what lands on them, so they don't hold it up.
  const share = (list, part) => list.sort((a,b)=>b-a)[Math.floor(part*(list.length-1))]
  function levels (w, slices) {
    // It slides one step clear of the stump as it goes over.
    const [dx,dz] = ways[w.way] ?? [0,0], foot = [w.home[0]+dx,Math.round(w.p[1]-.5),w.home[2]+dz]
    for (const s of slices) s.level = s.under.size ? share([...s.under.values()].map(p=>top(foot[0]+p[0],foot[1]+p[1],foot[2]+p[2])-p[1]),.4) : undefined
    return { foot,level:share(slices.map(s=>s.level).filter(Number.isFinite),.3) }
  }
  const level = w => levels(w,w.laid ??= lay(w)).level

  // Patches break together, so what stays looks like a ruin, not a sieve.
  const noise = (x,y,z) => { const n = Math.sin(x*12.99+y*78.23+z*37.72)*43758.5; return n-Math.floor(n) }
  function breaks ([x,y,z], kind, hit) {
    const base = light.has(kind) ? 1 : brittle.has(kind) ? .7 : logs.has(kind) ? .06 : boards.has(kind) ? .24 : .19
    const chance = light.has(kind) ? .8 : Math.min(1,base*hit)
    const n = (noise(x>>1,y>>1,z>>1)+random())/2
    return n<(chance<.5 ? Math.sqrt(chance/2) : 1-Math.sqrt((1-chance)/2))
  }

  // A chest never breaks. It comes to rest on whatever is below it.
  function stow (x, y, z) {
    for (let r=0;r<5;r++) for (const [a,c] of grid(r)) {
      if (Math.max(Math.abs(a),Math.abs(c))!==r || !world.loaded(x+a,z+c)) continue
      // Against a cliff, up on the cliff.
      const b = Math.min(top(x+a,y,z+c),world.roof(x+a,z+c))
      if (b>=ceiling) continue
      game.volley.set(x+a,b,z+c,blocks.treasure)
      if (world.kindAt(x+a,b,z+c)===treasure) return
    }
  }

  // Put it back into the world. Returns what stayed, and what broke off.
  function land (w, now) {
    const slices = w.laid ??= lay(w), { foot:[x,,z],level } = levels(w,slices)
    const kept = new Map(), broken = [], pressed = [], key = p => p.join()
    if (level===undefined) for (const p of w.chests) stow(x+p[0],Math.round(w.p[1]-.5)+p[1],z+p[2])
    if (level===undefined) return { kept:[],broken:slices.flatMap(s=>s.cells.map(c=>[x+c.p[0],w.p[1]+c.p[1],z+c.p[2],c.kind])) }
    const at = new Map(slices.map(s=>[s.i+','+s.j,s]))
    const rests = s => s && Math.abs(s.level-level)<=1
    // It stays up across a gap, or a little way out past an edge.
    const spans = s => [[1,0],[0,1]].some(([a,b])=>{
      const reach = (k,most) => { for (let n=1;n<=most;n++) if (rests(at.get((s.i+a*n*k)+','+(s.j+b*n*k)))) return true }
      return reach(1,1) || reach(-1,1) || reach(1,3) && reach(-1,3)
    })
    let blasts = 0
    for (const s of slices) {
      const bare = s.level===undefined, gap = bare ? 0 : s.level-level, crushed = gap>1
      const hung = gap<-1 && spans(s), split = gap<-1 && !hung
      s.at = bare || crushed || hung ? level : s.level
      const speed = far => (w.fallen ?? 0)+(w.turn ?? 0)*far+(split ? Math.sqrt(-52*gap) : 0)
      const mean = speed(s.cells[0].far), weight = s.cells.filter(c=>!light.has(c.kind)).length/(s.under.size || 1)*Math.min(1,mean/22)
      const soft = [...s.under.values()].filter(p=>ground.has(world.kindAt(x+p[0],s.at+p[1]-1,z+p[2])))
      if (!hung && !crushed && soft.length>s.under.size*.6) s.at -= s.dent = weight>4 ? 2 : weight>1.4 ? 1 : 0
      if (crushed && Number.isFinite(gap) && mean>12 && blasts++<3) {
        const p = s.cells[s.cells.length>>1].p
        game.explode([x+p[0],Math.max(floorY+1,level+p[1]),z+p[2]],now,1,true,undefined,'rock')
      }
      for (const { p,kind,turn,far } of s.cells) {
        const q = [x+p[0],s.at+p[1],z+p[2]], old = world.solid(...q) ? world.kindAt(...q) : -1
        const gives = old<0 || light.has(old) || ground.has(old) || standing.has(old)
        pressed.push([q,old,light.has(kind)])
        if (crushed || !gives || q[1]<=floorY || q[1]>=ceiling || !game.volley.safe(...q) || kind===blocks.stair.index && w.way>=0 ||
          breaks(p,kind,speed(far)/30*(split ? 1.8 : 1))) broken.push([...q,kind])
        else kept.set(key(q),[...q,kind,turn])
      }
    }
    // Only what the ground still holds up stays.
    const lost = pressed.filter(([q,old,leafy])=>!kept.has(key(q)) && (light.has(old) || !leafy && (ground.has(old) || standing.has(old)))).map(p=>p[0])
    const gone = new Set(lost.map(key)), held = new Set(), queue = []
    const hold = id => { if (kept.has(id) && !held.has(id)) { held.add(id); queue.push(kept.get(id)) } }
    for (const [id,[a,b,c]] of kept) if (!kept.has(key([a,b-1,c])) && !gone.has(key([a,b-1,c])) && world.solid(a,b-1,c) && !light.has(world.kindAt(a,b-1,c))) hold(id)
    for (const [a,b,c] of queue) for (const [i,j,k] of near) hold(key([a+i,b+j,c+k]))
    for (const [id,c] of kept) if (!held.has(id)) { kept.delete(id); broken.push(c.slice(0,4)) }

    for (const q of lost) game.volley.clear(...q)
    for (const s of slices) if (s.dent) scuff(s,x,z,now)
    const stayed = []
    // From the ground up, wood and walls before leaves.
    for (const c of [...kept.values()].sort((a,b)=>light.has(a[3])-light.has(b[3]) || a[1]-b[1])) {
      game.volley.set(c[0],c[1],c[2],{ index:c[3] },c[4])
      if (world.kindAt(c[0],c[1],c[2])===c[3]) stayed.push(c)
      else broken.push(c.slice(0,4))
    }
    for (const p of w.chests) stow(x+p[0],level+p[1],z+p[2])
    // Whoever stood below it was hit, even if they end up in a room of it.
    const struck = new Map()
    for (const [[a,b,c],,leafy] of pressed) if (!leafy) struck.set(a+','+c,Math.max(b,struck.get(a+','+c) ?? -Infinity))
    return { kept:stayed,broken,struck }
  }
  // The turf around a dent is torn up. Craters green over, and so does this.
  function scuff (s, x, z, now) {
    const under = [...s.under.values()], mine = new Set(under.map(p=>p[0]+','+p[2]))
    for (const p of under) for (const [a,,c] of near) {
      const id = (p[0]+a)+','+(p[2]+c)
      if (mine.has(id) || random()>.4) continue
      mine.add(id)
      const i = x+p[0]+a, k = z+p[2]+c, y = top(i,s.at+p[1]+3,k)-1
      if (ground.has(world.kindAt(i,y,k)) && world.kindAt(i,y,k)!==blocks.dirt.index) game.volley.clear(i,y,k)
    }
    const p = under[under.length>>1]
    game.regrow?.blast([x+p[0],s.at+p[1],z+p[2]],tile+1,now)
  }
  return { stance,level,land,stow }
}
