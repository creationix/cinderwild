import { simplex2 } from './noise.js'
import { underground, makeCities, middle, span, street } from './cities.js'

// Everything under the old caves: passages, rivers of lava, and where the
// cities lie. `start` puts one of them under the start, for people who live there.
const cell = 640

export function underworld ({ random,dx,dz,t,relief,height,clear,start,trail }) {
  const known = new Map(), { cavern,lots,soil } = makeCities({ random,t })
  // The stair needs dry, open, level ground above it. `slack` lets it go.
  function found (x,z,n,slack = 0) {
    // The lake hall runs under the coast, but not under the deep sea.
    if (!slack && [[0,-50],[0,middle],[70,90],[-70,90],[0,165]].some(([a,b]) => relief.at(x+a,z+b).shore<-80)) return
    for (let k=0;k<24;k++) {
      const a = (random(x,z,841)+k/24)*2*Math.PI, X = Math.round(x+52*Math.sin(a)), Z = Math.round(z+52*Math.cos(a))
      // Not in the lake, nor in a pillar or the lava.
      if (Z>z+6 || Z<z-44 || [[-37,-30],[37,-30],[-46,6],[46,6]].some(([p,q]) => Math.hypot(X-x-p,Z-z-q)<13) || slack<9 && !clear(X,Z,9)) continue
      const y = height(X,Z)
      if ([[7,0],[-7,0],[0,7],[0,-7]].some(([p,q]) => Math.abs(height(X+p,Z+q)-y)>3+slack)) continue
      return { x,z,y:street,kind:underground[n].id,stair:{ x:X,y,z:Z } }
    }
  }
  function first () {
    if (start) for (const slack of [0,3,9,99]) {
      const c = found(start.x,start.z,start.n,slack)
      if (c) return { ...c,home:true }
    }
    // There is always one within a few minutes of the start.
    const n = Math.floor(random(0,0,857)*4)
    for (let k=0;k<60;k++) {
      const a = random(k,0,843)*2*Math.PI, r = 150+k*2, c = found(Math.round(12+r*Math.sin(a)),Math.round(15+r*Math.cos(a)),n)
      if (c) return c
    }
  }
  function city (i,j) {
    const id = i+','+j
    if (!known.has(id)) {
      if (known.size>200) known.clear()
      known.set(id,undefined)
      for (let k=0;k<6 && !known.get(id);k++) {
        const x = i*cell+Math.floor((random(i,j,845+k*20)-.5)*300), z = j*cell-middle+Math.floor((random(i,j,846+k*20)-.5)*300)
        // Neighbors are never of the same kind.
        if (Math.hypot(x-12,z-15)>530) known.set(id,found(x,z,i+2*j&3))
      }
    }
    return known.get(id)
  }
  let nearest
  // The city whose cave or stair could reach this place.
  function near (x,z,reach = span+4) {
    nearest ??= first() || null
    const by = c => c && Math.hypot(x-c.x,z-c.z-middle)<reach
    if (by(nearest)) return nearest
    const c = city(Math.round(x/cell),Math.round(z/cell))
    if (by(c)) return c
  }

  // Roughly how far away a field's zero line is.
  function line (X,Z,wide,seed,most) {
    const f = (x,z) => simplex2(x/wide+seed,z/wide)+.16*simplex2(x/47,z/47+seed)
    const c = f(X,Z)
    return Math.abs(c)>most ? Infinity : Math.abs(c)/Math.max(Math.hypot(f(X+2,Z)-c,f(X,Z+2)-c)/2,.001)
  }
  function passage (x,z,h,put,k) {
    const X = x+dx, Z = z+dz, d = line(X,Z,150,k*70+11,.2)
    if (d>2.4) return
    const up = Math.max(0,Math.min(1,.5+.62*simplex2(X/430+k*50,Z/430)))
    const y = Math.round(street+(relief.at(x,z).base+92)*up)
    // Round the start there are lairs and caves already.
    if (y>h+1 || y>-36 && Math.hypot(x-12,z-15)<240 || y+12>h && !clear(x,z,4)) return
    const top = y+(d<1.3 ? 5 : 4)
    // A path through the caves above crosses on a bridge.
    const path = trail(x,z)
    for (let b=y+1;b<=top;b++) if (b!==path && b!==path-1) put(x,b,z,0)
    // What grows in a city spreads down the tunnels around it.
    const c = near(x,z,span+110)
    if (c && y<h && y<0 && random(x,z,858)<.6) put(x,y,z,soil(c.kind)[random(x,z,859)<.7 ? 0 : 1])
    if (y<h && random(x,z,850)<.012) put(x,y,z,random(x,z,851)<.5 ? t.crystal : t.copper)
  }
  function lavaRiver (x,z,put,pool) {
    const X = x+dx, Z = z+dz, d = line(X,Z,230,5,.2)
    if (d>12) return
    const wide = 9+2.5*simplex2(X/31,Z/31)
    if (d>=wide) return
    // It falls three blocks at a time, as rivers above do.
    const l = -64+14*simplex2(X/340+9,Z/340), level = 3*Math.floor(l/3), bank = 3*Math.floor((l+.35)/3)
    const roof = bank+3+Math.round(8*Math.sqrt(1-(d/wide)**2)+simplex2(X/6,Z/6)), half = 2.8+simplex2(X/23,Z/23)
    for (let y=bank+1;y<=roof;y++) put(x,y,z,0)
    if (d>=half) {
      put(x,bank,z,random(x,z,852)<.12 ? t.magma : t.basalt)
      if (d>wide-1.5 && random(x,z,853)<.004) put(x,bank+1,z,t.treasure)
      return
    }
    put(x,level-1,z,t.magma)
    for (let y=level;y<=bank;y++) { put(x,y,z,0); pool?.(x,y,z) }
  }

  // A stair winds round a lit pillar, from the street up to daylight.
  function stairs (c,x,z,h,put) {
    const { stair } = c, a = x-stair.x, b = z-stair.z, r = Math.hypot(a,b)
    if (r>=6.5) return
    const turn = Math.floor((Math.atan2(b,a)/(2*Math.PI)+.5)*16)%16
    if (r>=5.6) {
      for (let y=Math.min(h,stair.y);y<=stair.y;y++) put(x,y,z,t.cobblestone)
      for (let y=stair.y+1;y<=Math.max(h,stair.y+6);y++) put(x,y,z,0)
      return
    }
    // The surface is not necessarily at a quarter turn. Continue the top
    // tread level until it passes the next cardinal doorway, or a stair
    // ending on the diagonal can lead straight into the wall.
    const landing=(turn+16-(stair.y-street-1)%16)%16<=4
    const door = Math.min(Math.abs(a),Math.abs(b))<=1
    for (let y=street;y<=Math.max(h,stair.y+7);y++) {
      if (r>=4.5) put(x,y,z,y>stair.y+4 || door && (y>street && y<street+4 || y>stair.y) ? 0 : y===stair.y+4 ? t.slateBrick : t.stoneBrick)
      else if (r<1.3) put(x,y,z,y>stair.y+5 ? 0 : (y-street)%8===4 || y===stair.y+5 ? t.aquaLamp : t.slateBrick)
      else put(x,y,z,y===street || landing && y===stair.y || y<=stair.y && y>street && (y-street-1)%16===turn ? t.cobblestone : 0)
    }
  }

  // Dig out one column of the world, whose ground is at `h`.
  function carve (x,z,h,put,water,lava,still) {
    const c = near(x,z)
    if (!c || Math.min(Math.hypot(x-c.x,z-c.z)-62,(Math.hypot((x-c.x)/78,(z-c.z-92)/80)-1)*78)>4) {
      passage(x,z,h,put,0)
      passage(x,z,h,put,1)
      if (!c) lavaRiver(x,z,put,lava)
    }
    if (!c) return
    cavern(c,x,z,h,put,water,lava,still)
    stairs(c,x,z,h,put)
  }
  // Whether a stair comes up within `r` of here, for trees to keep away from.
  const mouth = (x,z,r) => { const s = near(x,z)?.stair; return !!s && Math.hypot(x-s.x,z-s.z)<r }
  return { carve,mouth,near,lots }
}
