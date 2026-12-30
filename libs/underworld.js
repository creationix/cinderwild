import { simplex2 } from './noise.js'
import { index } from './height.js'
import { smooth } from './relief.js'

// Everything under the old caves: passages, rivers of lava, and cities in
// caverns up to fifty blocks high, each with a lake, docks and a stair to the
// surface. The street of a city lies at `street`, and its lake is level with it.
export const street = -86
const cell = 448, size = 62, block = 15
// Great pillars hold up the roof, clear of the streets and the lake.
const pillars = [[-37,-30],[37,-30],[-46,6],[46,6]]

export function underworld ({ random,dx,dz,t,relief,height,clear,cottage }) {
  const cities = new Map()
  const kits = [
    { ...t,oakPlanks:t.stoneBrick,strippedOak:t.limestone,oakLog:t.slateBrick,cobblestone:t.slateBrick,roof:t.patina,wall:t.stoneBrick,trim:t.slateBrick },
    { ...t,oakPlanks:t.sandstone,strippedOak:t.redBrick,oakLog:t.copper,cobblestone:t.stoneBrick,roof:t.slateTile,wall:t.sandstone,trim:t.copper },
    { ...t,oakPlanks:t.mossBrick,strippedOak:t.stoneBrick,oakLog:t.spruce,cobblestone:t.cobblestone,roof:t.jadeTile,wall:t.mossBrick,trim:t.spruce },
    { ...t,oakPlanks:t.quartz,strippedOak:t.marble,oakLog:t.slateBrick,cobblestone:t.stoneBrick,roof:t.roseTile,wall:t.marble,trim:t.patina }
  ]
  function found (x,z,id) {
    if (relief.at(x,z).shore<-60) return
    // The stair needs dry, open, level ground above it.
    for (let k=0;k<24;k++) {
      const a = (random(x,z,841)+k/24)*2*Math.PI, X = Math.round(x+52*Math.sin(a)), Z = Math.round(z+52*Math.cos(a))
      // Not in the lake.
      if (Z>z+6 || pillars.some(([p,q]) => Math.hypot(X-x-p,Z-z-q)<13) || !clear(X,Z,9)) continue
      const y = height(X,Z)
      if ([[7,0],[-7,0],[0,7],[0,-7]].some(([p,q]) => Math.abs(height(X+p,Z+q)-y)>3)) continue
      return { x,z,y:street,id,kit:Math.floor(random(x,z,842)*kits.length),stair:{ x:X,y,z:Z } }
    }
  }
  function first () {
    // There is always one within a few minutes of the start.
    for (let k=0;k<60;k++) {
      const a = random(k,0,843)*2*Math.PI, r = 150+k*2, c = found(Math.round(12+r*Math.sin(a)),Math.round(15+r*Math.cos(a)),'first')
      if (c) return c
    }
  }
  function city (i,j) {
    const id = i+','+j
    if (!cities.has(id)) {
      if (cities.size>200) cities.clear()
      cities.set(id,undefined)
      if (random(i,j,844)<.75) {
        const x = i*cell+Math.floor((random(i,j,845)-.5)*250), z = j*cell+Math.floor((random(i,j,846)-.5)*250)
        if (Math.hypot(x-12,z-15)>420) cities.set(id,found(x,z,id))
      }
    }
    return cities.get(id)
  }
  let start
  // The city whose cavern or stair could reach this place.
  function near (x,z,reach = 80) {
    start ??= first() || null
    if (start && Math.hypot(x-start.x,z-start.z)<reach) return start
    const c = city(Math.round(x/cell),Math.round(z/cell))
    if (c && Math.hypot(x-c.x,z-c.z)<reach) return c
  }
  // Which lot of a city a place is on: its middle, what stands there and which way it faces.
  function lot (c,u,v) {
    const a = Math.round(u/block), b = Math.round((v+8)/block), x = a*block, z = b*block-8
    if (b>0 || Math.hypot(x,z)>47 || !a && !b || pillars.some(([p,q]) => Math.hypot(x-p,z-q)<12) ||
      Math.hypot(c.x+x-c.stair.x,c.z+z-c.stair.z)<15) return
    const pick = random(c.x+x,c.z+z,847)
    return { x,z,tall:pick<.55 ? 2+Math.floor(random(c.x+x,c.z+z,848)*4) : 0,turn:Math.floor(random(c.x+x,c.z+z,849)*4),
      variant:Math.floor(pick*97)%4,kit:kits[(c.kit+Math.floor(pick*31)%2)%kits.length] }
  }
  // The cottages and houses of a city, for its people.
  function lots (c) {
    const list = []
    for (let a=-3;a<=3;a++) for (let b=-3;b<=0;b++) {
      const s = lot(c,a*block,b*block-8)
      if (s) list.push({ x:c.x+s.x,y:street,z:c.z+s.z,turn:s.turn,type:0,village:true })
    }
    return list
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
    const y = Math.round(-82+(relief.at(x,z).base+92)*up)
    // Round the start there are lairs and caves already.
    if (y>h+1 || y>-36 && Math.hypot(x-12,z-15)<240 || y+7>h && !clear(x,z,4)) return
    const top = y+(d<1.3 ? 5 : 4)
    for (let b=y+1;b<=top;b++) put(x,b,z,0)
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

  function cavern (c,x,z,put,water,still) {
    const u = x-c.x, v = z-c.z, d = Math.hypot(u,v)+4*simplex2(x/19,z/19), stair = Math.hypot(x-c.stair.x,z-c.stair.z)
    if (d>=size) return
    const roof = Math.min(-36,street+7+Math.round(42*Math.sqrt(1-(d/size)**2)+3*simplex2(x/9,z/9)))
    const wet = Math.min((v-16-3*simplex2(u/17,c.x))/2.4,(54-d)/1.5)
    const lake = wet>0, bed = lake ? street-Math.min(7,1+Math.floor(wet)) : street+(stair<9 ? 0 : Math.round(7*smooth((d-49)/12)))
    for (let y=bed+1;y<=roof;y++) put(x,y,z,0)
    const pillar = Math.min(...pillars.map(([p,q]) => Math.hypot(u-p,v-q)))
    if (pillar<8) for (let y=bed;y<=roof;y++) {
      const flare = Math.max(0,3-(y-street)*.6,4-(roof-y)*.5)
      if (pillar<3.2+flare) put(x,y,z,random(x,z,y)<.06 ? t.crystal : (y+c.x)%11<2 ? t.limestone : t.granite)
    }
    // Lights hang from the roof like stars, some at the end of a long stone.
    const drip = random(x,z,854)
    if (drip<.03 && roof>street+22 && pillar>8) {
      const long = 1+Math.floor(drip*230)
      for (let y=roof;y>roof-long;y--) put(x,y,z,t.limestone)
      put(x,roof-long,z,drip<.013 ? t.aquaLamp : t.crystal)
    }
    if (lake) {
      put(x,bed,z,random(x,z,855)<.05 ? t.crystal : t.sand)
      for (let y=bed+1;y<=street;y++) still?.push(index(x,y,z))
      if (u===30 && v===27 && roof<-36) { put(x,roof+1,z,0); water?.push(index(x,roof+1,z)) }
    } else put(x,bed,z,d>50 ? t.shale : t.cobblestone)
    docks(u,v,bed,(y,value) => put(x,y,z,value))
    if (lake || d>50 || pillar<8 || stair<9) return
    town(c,u,v,(y,value) => put(x,street+y,z,value))
  }
  function docks (u,v,bed,place) {
    if (Math.abs(u)<=38 && v>=12 && v<=14) return place(street,t.oakPlanks)
    const p = Math.round(u/24)*24, a = Math.abs(u-p)
    if (Math.abs(p)>24 || v<15) return
    const pier = a<=1 && v<=34 || a<=4 && v>=33 && v<=35
    if (pier) return place(street,t.oakPlanks)
    if (a===2 && v<=32 && v%6===2) {
      for (let y=bed+1;y<=street+1;y++) place(y,t.oakLog)
      return place(street+2,t.lantern)
    }
    // A boat lies beside every pier, with its bow to the open water.
    const b = u-p-6, l = v-25, beam = l>3 ? 1 : 2
    if (Math.abs(b)>beam || Math.abs(l)>5 || l===5 && b) return
    const side = Math.abs(b)===beam || l===-5 || l>=4
    place(street,t.spruce)
    if (side) place(street+1,p ? t.redBrick : t.oakPlanks)
    if (!b && !l) for (let y=1;y<=7;y++) place(street+y,t.oakLog)
    if (!b && (l===1 || l===-1)) for (let y=4;y<=6;y++) place(street+y,p ? t.sandstone : t.quartz)
    if (!b && l===-4) place(street+2,t.lantern)
  }
  function town (c,u,v,place) {
    // The square, with a pool and a crystal.
    if (Math.abs(u)<=7 && v>=-15 && v<=-1) {
      const r = Math.hypot(u,v+8)
      place(0,r<3.6 ? t.aquaLamp : (Math.abs(u)+Math.abs(v+8))%4 ? t.stoneBrick : t.starTile)
      if (r>=2.6 && r<3.6) place(1,t.quartz)
      if (r<1.5) for (let y=1;y<=(r<1 ? 8 : 4);y++) place(y,y>5 ? t.crystal : t.slateBrick)
      if (Math.abs(u)===6 && (v===-14 || v===-2)) { for (let y=1;y<=3;y++) place(y,t.slateBrick); place(4,t.lantern) }
      return
    }
    const s = lot(c,u,v)
    if (!s) return
    const a = u-s.x, b = v-s.z
    if (a===7 && b===7) { for (let y=1;y<=3;y++) place(y,t.slateBrick); return place(4,t.lantern) }
    const p = s.turn===1 ? -b : s.turn===2 ? -a : s.turn===3 ? b : a, q = s.turn===1 ? a : s.turn===2 ? -b : s.turn===3 ? -a : b
    if (s.tall) return house(p,q,s,place)
    cottage(p,q,place,s.kit,s.variant)
  }
  // A town house: a room on every floor, with steps along the back wall.
  function house (u,v,{ tall,kit },place) {
    const a = Math.abs(u), b = Math.abs(v), top = tall*5
    if (a>5 || b>5) return
    const wall = a===5 || b===5
    for (let y=0;y<=top;y++) {
      const floor = y%5===0, up = y%5
      if (wall) {
        const door = v===5 && !u && (y===1 || y===2), pane = (up===2 || up===3) && (a===5 ? b===2 : a===2)
        if (!door) place(y,a===5 && b===5 || floor ? kit.trim : pane ? t.glass : kit.wall)
      } else if (floor) {
        // Leave the way up open.
        if (!y || y===top || v!==-4 || u<-2) place(y,y===top ? kit.roof : t.oakPlanks)
        if (y && !u && !v) place(y-1,t.lantern)
      }
    }
    if (!wall && v===-4) for (let n=0;n<tall-1;n++) if (u>=-3 && u<=1) for (let y=1;y<=u+4;y++) if (n*5+y<=n*5+5) place(n*5+y,t.stoneBrick)
    if (wall) place(top+1,(a+b)%2 ? kit.trim : 0)
    else if (a===4 && v===3) place(1,u>0 ? t.barrel : t.bookshelf)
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
    const c = near(x,z), far = c ? Math.hypot(x-c.x,z-c.z) : Infinity
    if (far>72) {
      passage(x,z,h,put,0)
      passage(x,z,h,put,1)
      lavaRiver(x,z,put,lava)
    }
    if (!c) return
    cavern(c,x,z,put,water,still)
    stairs(c,x,z,h,put)
  }
  // Whether a stair comes up within `r` of here, for trees to keep away from.
  const mouth = (x,z,r) => { const s = near(x,z)?.stair; return !!s && Math.hypot(x-s.x,z-s.z)<r }
  return { carve,mouth,near,lots }
}
