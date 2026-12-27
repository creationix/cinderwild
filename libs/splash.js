import { full } from './liquids.js'

// Blasts throw up the water they catch, and it lands as real water. Dives and
// blasts also send rings across the surface, which push whoever swims there.
export const mostRings = 6
const gravity = 40, ringSpeed = 5.5, ringLife = 4500, mostBlobs = 96
const clamp = n => Math.max(0,Math.min(1,n))

export function makeSplash (game, world, liquids, sound) {
  // Water in the air: where it is, how fast it moves and how much it holds.
  const blobs = [], rings = []
  const divers = new Map()
  let last = 0
  function ring (x, y, z, start, force, now) {
    if (rings.length >= mostRings) rings.shift()
    rings.push({ x, y, z, start, force, born:now })
  }
  function spray (p, now, count, speed, spread, size) {
    for (let i=0;i<count;i++) {
      const a = Math.random()*2*Math.PI, out = spread*(.3+Math.random())
      game.debris.push({ p, born:now, color:6, wet:true, gravity:18, size:size*(.5+Math.random()),
        vx:Math.cos(a)*out, vz:Math.sin(a)*out, vy:speed*(.45+Math.random()*.6) })
    }
    if (game.debris.length>300) game.debris.splice(0,game.debris.length-300)
  }
  // `lost` is what the blast took out of the pools, from liquids.blast.
  function blast ([x,y,z], r, { lost, near }, now) {
    const units = lost.reduce((n,c)=>n+c.level,0)
    const top = lost.reduce((n,c)=>Math.max(n,c.y),near ?? -Infinity)
    if (top===-Infinity) return
    ring(x+.5,top,z+.5,r,Math.min(.75,.25+r*.05)*(units ? 1 : .5),now)
    if (!units) return
    const count = Math.min(48,Math.ceil(units/full))
    for (let i=0;i<count;i++) {
      const from = lost[Math.floor(Math.random()*lost.length)]
      const a = Math.atan2(from.z-z,from.x-x)+(Math.random()-.5)*1.6, out = 1.5+Math.random()*(3+r*.7)
      // The whole amount is shared out, so nothing is lost to rounding.
      const share = Math.floor(units*(i+1)/count)-Math.floor(units*i/count)
      if (blobs.length>=mostBlobs) land(blobs.shift())
      blobs.push({ p:[from.x+.5,top+.5,from.z+.5], v:[Math.cos(a)*out,14+Math.random()*(8+r),Math.sin(a)*out], units:share, time:now })
    }
    spray([x,top,z],now,24,10+r*.6,4+r*.5,.2)
    sound('plunge')
  }
  // Only the host's water is real. Everyone else hears where it went.
  function land ({ p, units }) {
    if (game.guest) return
    const [x,y,z] = p.map(Math.floor)
    let h = y
    while (h<y+24 && world.solid(x,h,z)) h++
    if (world.loaded(x,z) && !world.solid(x,h,z)) liquids.add(x,h,z,units)
  }
  function fly (now) {
    for (let i=blobs.length;i--;) {
      const b = blobs[i], { p, v } = b
      let done = false
      while (!done && b.time+16<=now) {
        b.time += 16
        v[1] -= gravity*.016
        for (let k=0;k<3;k++) {
          const from = p[k]
          p[k] += v[k]*.016
          const [x,y,z] = p.map(Math.floor)
          if (!world.solid(x,y,z)) continue
          p[k] = from
          if (k===1 && v[1]<0) done = true
          v[k] = 0
        }
        const [x,y,z] = p.map(Math.floor), under = liquids.get(x,y,z)
        if (v[1]<0 && under && !under.rain) done = true
        if (!world.loaded(x,z) || y<-60) done = true
      }
      if (!done) continue
      blobs.splice(i,1)
      land(b)
      spray(p.map(n=>n-.5),now,3,4,2,.14)
    }
  }
  // Anybody going into the water fast enough makes a splash. Poses arrive ten
  // times a second, so speed is measured over the last real movement.
  function watch (id, feet, now) {
    let d = divers.get(id)
    if (!d) divers.set(id,d = { y:feet[1],at:now,wet:true,speed:0,next:0 })
    if (feet[1]!==d.y) {
      d.speed = (d.y-feet[1])*1000/Math.max(1,now-d.at)
      d.y = feet[1]
      d.at = now
    } else if (now-d.at>250) d.speed = 0
    if (now===d.at) d.fell = Math.max(d.speed,(d.fell || 0)*.9)
    const cell = liquids.get(Math.floor(feet[0]),Math.floor(feet[1]),Math.floor(feet[2]))
    const wet = liquids.underwater(feet) && !cell?.rain
    if (wet && !d.wet && d.fell>3 && now>=d.next) {
      d.next = now+400
      let y = Math.floor(feet[1])
      while (liquids.get(Math.floor(feet[0]),y+1,Math.floor(feet[2]))?.type==='water' && y<feet[1]+8) y++
      const force = clamp((d.fell-3)/27)
      spray([feet[0]-.5,y+.4,feet[2]-.5],now,Math.round(8+force*34),5+force*11,1.6+force*4,.1+force*.14)
      ring(feet[0],y,feet[2],0,.14+force*.42,now)
      sound(force>.45 ? 'plunge' : 'splash')
    }
    if (!wet !== !d.wet) d.fell = 0
    d.wet = wet
  }
  function update (now, feet, players) {
    if (now<last) reset()
    last = now
    fly(now)
    while (rings.length && now-rings[0].born>ringLife) rings.shift()
    if (feet) watch('me',feet,now)
    if (players) for (const [id,p] of players) if (p.feet) watch(id,p.feet,now)
    for (const id of divers.keys()) if (id!=='me' && !players?.has(id)) divers.delete(id)
  }
  // How far a ring has come and how high it stands now.
  function shape (r, now) {
    const age = (now-r.born)/1000, front = r.start+age*ringSpeed
    return { front, height:r.force*Math.exp(-age*.75)*clamp((ringLife/1000-age)*2)/(1+(front-r.start)*.05) }
  }
  // The passing crest carries a swimmer outward.
  function push (current, feet, now) {
    for (const r of rings) {
      const dx = feet[0]-r.x, dz = feet[2]-r.z, d = Math.hypot(dx,dz)
      if (d<.3 || Math.abs(feet[1]-r.y)>2.5) continue
      const { front, height } = shape(r,now), gap = d-front
      if (Math.abs(gap)>1.6) continue
      const speed = height*9*(1-Math.abs(gap)/1.6)
      current[0] += dx/d*speed
      current[2] += dz/d*speed
    }
  }
  function reset () {
    blobs.length = rings.length = 0
    divers.clear()
  }
  return { blobs, rings, blast, update, push, shape, reset }
}
