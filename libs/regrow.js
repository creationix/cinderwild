import { blocks, foliage as leafy } from './blocks.js'
import { floorY } from './height.js'
import { inRealm } from './realm-place.js'
import { snowLine } from './weather.js'

const set = names => new Set(names.split(' ').map(n => blocks[n].index))
// Ground a blast can leave bare. Sand stays a beach.
const bare = set('dirt cobblestone stone limestone shale marble granite gabbro basalt')
const green = set('grass moonGrass goldGrass heather')
const earth = new Set([...bare,...green,...set('sand snow redSand ash')])
const foliage = set(leafy+' glowLeaves')
// A blasted place is left alone this long before anything grows.
export const quiet = 12000
const beat = 600
const idle = 20000

// Craters turn green instead of filling in, so tunnels and digging stay. The
// host grows a few blocks at a time, all in one chunk, because every change
// redraws the chunk it is in. Nothing is saved but the blocks themselves.
export function makeRegrow (game,world,random=Math.random) {
  // Blasts by the chunks they reached: { x, z, balls, ready }.
  const areas = new Map(), bushes = new Map()
  let next = 0

  function blast ([x,y,z],r,now=0,wait=quiet) {
    const reach = r+1
    for (let i=(x-reach)>>4;i<=(x+reach)>>4;i++) for (let j=(z-reach)>>4;j<=(z+reach)>>4;j++) {
      const id = i+','+j
      if (!areas.has(id)) areas.set(id,{x:i,z:j,balls:[]})
      const area = areas.get(id)
      area.ready = now+wait
      const inside = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])+a[3]<=b[3]
      const ball = [x,y,z,reach]
      if (area.balls.some(b=>inside(ball,b))) continue
      area.balls = area.balls.filter(b=>!inside(b,ball))
      area.balls.push(ball)
    }
  }
  const restore = impacts => { for (const [x,y,z,r] of impacts) blast([x,y,z],r,0,0) }

  // The highest block that isn't foliage. A roof is one, so nothing grows
  // indoors or in a cave.
  function top (x,z) {
    let y = world.roof(x,z)-1
    while (y>=floorY && (!world.solid(x,y,z) || foliage.has(world.kindAt(x,y,z)))) y--
    return y
  }
  // Space for a tree at a cell. Ground may slope up around it, as a crater
  // does, but any other block within r, such as a wall or a tree, is too near.
  function room (x,y,z,r) {
    for (let a=-r;a<=r;a++) for (let c=-r;c<=r;c++) for (let b=y-r;b<y+8;b++) {
      if (!a && !c && b<=y || !world.solid(x+a,b,z+c)) continue
      if (b-y>=Math.max(1,Math.abs(a),Math.abs(c)) || !earth.has(world.kindAt(x+a,b,z+c))) return false
    }
    return true
  }
  // The kind of grass next to a cell, if any.
  function beside (x,y,z) {
    for (let a=-1;a<=1;a++) for (let c=-1;c<=1;c++) {
      if (!a && !c || !world.loaded(x+a,z+c)) continue
      const n = top(x+a,z+c)
      if (Math.abs(n-y)<=2 && green.has(world.kindAt(x+a,n,z+c))) return world.kindAt(x+a,n,z+c)
    }
  }
  // What grows around a crater, for the seeds that blow into the middle of it.
  // Nothing in a desert.
  function around (balls) {
    for (const [x,,z,r] of balls) for (let i=0;i<16;i++) {
      const a = Math.round(x+Math.sin(i*2.4)*(r+2)), c = Math.round(z+Math.cos(i*2.4)*(r+2))
      if (!world.loaded(a,c)) continue
      const kind = world.kindAt(a,top(a,c),c)
      if (green.has(kind)) return kind
    }
  }

  // Grass creeps in from the rim, and now and then a seed blows further.
  function grow (area,now,most) {
    let left = most, waiting = false
    const start = Math.floor(random()*256)
    for (let n=0;n<256 && left;n++) {
      // Any odd step visits every cell of the chunk once, well spread.
      const slot = (start+n*149)&255
      const x = area.x*16+(slot&15), z = area.z*16+(slot>>4)
      const y = top(x,z)
      if (!area.balls.some(([a,b,c,r])=>Math.hypot(x-a,y-b,z-c)<=r)) continue
      const kind = world.kindAt(x,y,z)
      // A lone block of leaves on the grass is a sapling, whoever put it there.
      if (green.has(kind) && world.kindAt(x,y+1,z)===blocks.leaves.index && room(x,y+1,z,2)) {
        const id = x+','+y+','+z
        if (!bushes.has(id)) bushes.set(id,now+15000+random()*20000)
        waiting = true
        if (now<bushes.get(id)) continue
        bushes.delete(id)
        game.volley.clear(x,y+1,z)
        game.volley.tree([x,y+1,z],true,random)
        return true
      }
      if (!bare.has(kind) || game.liquids.get(x,y+1,z)) continue
      // What somebody built there is theirs.
      if (world.save?.placed(x,y,z)===kind) continue
      waiting = true
      const realm = inRealm(x)
      // Only the forest's moss spreads. The other lands keep their scars.
      if (realm && game.realm && game.realm.biome(x,z).id!=='forest') continue
      if (!realm && y>=(game.snowAt?.(x,z) ?? snowLine)) game.volley.set(x,y,z,blocks.snow)
      else {
        let turf = beside(x,y,z)
        if (!turf && random()<.03) turf = area.turf ??= around(area.balls)
        if (!turf) continue
        game.volley.set(x,y,z,{index:realm ? blocks.moonGrass.index : turf})
        if (!realm && random()<.1 && room(x,y+1,z,2)) game.volley.set(x,y+1,z,blocks.leaves)
      }
      left--
    }
    return waiting
  }

  function update (now) {
    if (game.guest || now<next) return
    next = now+beat
    const ready = [...areas.values()].filter(a=>now>=a.ready && world.loaded(a.x*16,a.z*16))
    if (!ready.length) return
    const area = ready[Math.floor(random()*ready.length)]
    if (!grow(area,now,Math.min(9,3+ready.length))) area.ready = now+idle
  }
  // A dent in a crater for the rain to fill, or undefined. The lake stops well
  // below the rim, which leaves the banks to the flowers.
  function puddle () {
    const near = [...areas.values()].filter(a=>world.loaded(a.x*16,a.z*16))
    if (!near.length) return
    const {balls} = near[Math.floor(random()*near.length)]
    const [x,y,z,r] = balls[Math.floor(random()*balls.length)]
    if (r<4) return
    const angle = random()*Math.PI*2, far = random()*r*.4
    const a = Math.floor(x+Math.cos(angle)*far), c = Math.floor(z+Math.sin(angle)*far)
    if (!world.loaded(a,c)) return
    let b = top(a,c)+1
    if (b<y-r) return
    while (game.liquids.get(a,b,c)?.type==='water' && game.liquids.get(a,b,c).level>=8) b++
    return b<=y-r*.45 && !world.solid(a,b,c) ? [a,b,c] : undefined
  }
  function reset () {
    areas.clear()
    bushes.clear()
  }
  return { puddle, blast, restore, update, reset, areas }
}
