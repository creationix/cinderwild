import { blocks, blockNames } from './blocks.js'
import { floorY } from './height.js'
import { radius, sway, tall } from './twister.js'

// Real pieces of the world on the move, each keeping its shape. What a tornado
// tears loose circles the funnel, then is hurled out and blows apart on landing.
// What topple.js cuts loose falls and breaks up.
export const mostWrecks = 8, mostBlocks = 44
const mostParts = 32, mostTree = 140, mostFalling = 1100
export const mostDrawn = mostWrecks*mostBlocks+mostFalling
const light = new Set([blocks.leaves,blocks.fir,blocks.glowLeaves].map(b=>b.index))
const reach = 6, gravity = 26
const near = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]

export function makeWreck (game, world, random, loose, sound=()=>{}) {
  const wrecks = []
  let next = 0, ids = 0, heard
  // A connected piece of a house or tree, from the top of a column down.
  function piece (x, z) {
    const top = world.roof(x,z)-1
    if (!loose(x,top,z)) return
    const cells = [[0,0,0]], seen = new Set(['0,0,0'])
    for (let i=0;i<cells.length && cells.length<mostBlocks;i++) {
      for (const [a,b,c] of near) {
        const p = [cells[i][0]+a,cells[i][1]+b,cells[i][2]+c], id = p.join()
        if (seen.has(id) || Math.abs(p[0])>2 || Math.abs(p[2])>2 || p[1]<-6 || cells.length>=mostBlocks) continue
        seen.add(id)
        if (loose(x+p[0],top+p[1],z+p[2])) cells.push(p)
      }
    }
    if (cells.length<4) return
    return { x,y:top,z,blocks:cells.map(([a,b,c])=>[a,b,c,world.kindAt(x+a,top+b,z+c)]) }
  }
  function tear (now, twister) {
    if (now<next || wrecks.filter(w=>!w.fell).length>=mostWrecks) return
    next = now+500
    const a = random()*Math.PI*2, r = Math.sqrt(random())*reach
    const x = Math.floor(twister.p[0]+Math.sin(a)*r), z = Math.floor(twister.p[2]+Math.cos(a)*r)
    const found = world.loaded(x,z) && piece(x,z)
    if (!found) return
    for (const [i,j,k] of found.blocks) game.volley.clear(x+i,found.y+j,z+k)
    const p = [x+.5,found.y+.5,z+.5], dx = p[0]-twister.p[0], dz = p[2]-twister.p[2]
    wrecks.push({ id:++ids,p,blocks:found.blocks,born:now,time:now,spin:0,turn:.7+random()*.9,
      from:Math.hypot(dx,dz),angle:Math.atan2(dx,dz),base:p[1],high:12+random()*20,wide:1.5+random()*4,until:now+3500+random()*3500 })
    next = now+900
  }
  function circle (w, now, dt, { p:[x,y,z] }) {
    const age = (now-w.born)/1000, ease = Math.min(1,age/1.6), smooth = ease*ease*(3-2*ease)
    const climb = Math.min(1,age/4), up = (w.base-y)*(1-climb)+w.high*climb*(2-climb), h = Math.max(0,Math.min(1,up/tall))
    const [sx,sz] = sway(h,now*.001)
    w.angle += (.4+1.7*smooth)*dt
    const r = w.from*(1-smooth)+(radius(h)+w.wide)*smooth
    const to = [x+sx*smooth+Math.sin(w.angle)*r,y+up,z+sz*smooth+Math.cos(w.angle)*r]
    w.v = to.map((n,k)=>(n-w.p[k])/Math.max(.001,dt))
    w.p = to
  }
  function hurl (w, twister) {
    const a = twister ? Math.atan2(w.p[0]-twister.p[0],w.p[2]-twister.p[2])+.7 : w.angle, speed = 20+random()*12
    w.v = [Math.sin(a)*speed,7+random()*7,Math.cos(a)*speed]
    w.loose = true
  }
  // Where each block is now, turned the way blast-view's shader turns a cube.
  function placed ({ p,spin,blocks }) {
    const c = Math.cos(spin), s = Math.sin(spin), d = Math.cos(spin*.71), e = Math.sin(spin*.71)
    return blocks.map(([x,y,z,kind]) => {
      const v = c*z+s*y
      return [p[0]+d*x-e*v,p[1]+c*y-s*z,p[2]+e*x+d*v,kind]
    })
  }
  // About a third of what the wind throws can be picked up, and most of what
  // simply falls.
  function shatter (w, now) {
    const at = placed(w)
    show(at,now)
    if (!w.fell) {
      const [x,y,z] = w.p.map(Math.floor)
      game.explode([x,Math.max(floorY+1,y),z],now,w.blocks.length<12 ? 1 : 2,true,undefined,'rock')
    }
    const stacks = new Map()
    for (const [x,y,z,kind] of at) if (random()<(w.fell ? .65 : .34)) {
      if (!stacks.has(kind)) {
        const p = [x,y,z].map(Math.floor)
        p[1] = Math.max(floorY+1,p[1])
        for (let i=0;i<12 && world.solid(...p);i++) p[1]++
        stacks.set(kind,{ kind,p,count:0 })
      }
      stacks.get(kind).count++
    }
    world.salvage?.([...stacks.values()])
  }
  // Its own blocks fly apart.
  function show (at, now) {
    const skip = Math.ceil(at.length/24)
    at.forEach(([x,y,z,kind],i)=>{
      if (i%skip) return
      game.fragments.push({ p:[x-.5,y-.5,z-.5],kind,born:now,split:.4+random()*.4,
        vx:random()*9-4.5,vz:random()*9-4.5,vy:6+random()*13,spin:3+random()*5 })
    })
    if (game.fragments.length>600) game.fragments.splice(0,game.fragments.length-600)
    if (now-(heard ?? -1e9)>120) sound('break')
    heard = now
  }
  // What was cut loose from the ground comes down: a tree tips over whole,
  // and a building drops in pieces.
  function drop (cells, now, tree) {
    const low = Math.min(...cells.map(c=>c[1])), parts = new Map()
    const whole = tree && cells.length<=mostTree
    for (const c of cells) {
      const n = whole ? '' : [Math.floor(c[0]/4),Math.floor((c[1]-low)/4),Math.floor(c[2]/4)].join()
      if (!parts.has(n)) parts.set(n,[])
      parts.get(n).push(c)
    }
    let room = mostFalling-wrecks.reduce((n,w)=>n+(w.fell ? w.blocks.length : 0),0)
    for (const part of parts.values()) {
      // It turns about its foot.
      const y = Math.min(...part.map(c=>c[1])), feet = part.filter(c=>c[1]===y)
      const [x,,z] = feet.find(c=>!light.has(c[3])) ?? feet[0]
      const w = { id:++ids,p:[x+.5,y+.5,z+.5],blocks:part.map(c=>[c[0]-x,c[1]-y,c[2]-z,c[3]]),born:now,time:now,spin:0,
        fell:true,v:[0,0,0],tips:whole && part.some(c=>c[1]>y+2) ? (random()<.5 ? -1 : 1) : 0,tip:.35 }
      w.under = w.tips ? [[0,0,0]] : w.blocks.filter(([a,b,c])=>!w.blocks.some(o=>o[0]===a && o[2]===c && o[1]===b-1))
      if ((room -= part.length)<0 || wrecks.length>=mostWrecks+mostParts) shatter(w,now)
      else wrecks.push(w)
    }
  }
  function sink (w, now) {
    const dt = .016
    while (w.time+16<=now) {
      w.time += 16
      const [x,y,z] = w.p
      if (!world.loaded(Math.floor(x),Math.floor(z)) || y<floorY) return true
      const next = y+(w.v[1]-gravity*dt)*dt
      const rests = w.under.some(([a,b,c])=>world.solid(Math.floor(x+a),Math.floor(next+b-.5),Math.floor(z+c)))
      if (rests) w.v[1] = 0
      else {
        w.v[1] -= gravity*dt
        w.p = [x,next,z]
      }
      if (w.tips) {
        w.tip += Math.sin(Math.min(1.5,Math.abs(w.spin)+.12))*7*dt
        w.spin += w.tips*w.tip*dt
      }
      if (w.tips ? Math.abs(w.spin)>1.4 && (rests || Math.abs(w.spin)>2.6) : rests) {
        shatter(w,now)
        return true
      }
    }
  }
  function fall (w, now) {
    while (w.time+16<=now) {
      w.time += 16
      w.v[1] -= gravity*.016
      const to = w.p.map((n,k)=>n+w.v[k]*.016), [x,y,z] = to.map(Math.floor)
      if (!world.loaded(x,z) || y<floorY) return true
      if (world.solid(x,y,z)) {
        shatter(w,now)
        return true
      }
      w.p = to
    }
  }
  // The host's. Everyone else hears where each one is, and eases toward it.
  function update (now, dt, twister) {
    if (twister) tear(now,twister)
    for (let i=wrecks.length;i--;) {
      const w = wrecks[i]
      if (w.fell) {
        if (sink(w,now)) wrecks.splice(i,1)
        continue
      }
      w.spin += w.turn*dt*(w.loose ? 2.2 : Math.min(1,(now-w.born)/1500))
      if (!w.loose && (!twister || now>=w.until)) hurl(w,twister)
      if (!w.loose) {
        circle(w,now,dt,twister)
        w.time = now
      } else if (fall(w,now)) wrecks.splice(i,1)
    }
  }
  function follow (dt) {
    const part = Math.min(1,dt*10)
    for (const w of wrecks) {
      w.p = w.p.map((n,k)=>n+(w.to[k]-n)*part)
      w.spin += (w.toSpin-w.spin)*part
    }
  }
  // A few at a time bring their blocks along, the newest first, then each
  // again in turn for anyone who just came.
  function shared (now) {
    const turn = Math.floor(now/100), fresh = wrecks.filter(w=>(w.sent ?? 0)<3).slice(0,4)
    for (const w of fresh) w.sent = (w.sent ?? 0)+1
    return wrecks.map((w,i)=>[w.id,...[...w.p,w.spin].map(n=>Math.round(n*100)/100),
      fresh.includes(w) || turn%wrecks.length===i ? w.blocks.flat() : 0])
  }
  function receive (list, now) {
    if (!Array.isArray(list)) list = []
    const here = new Set()
    for (const item of list.slice(0,mostWrecks+mostParts)) {
      if (!Array.isArray(item) || !item.slice(0,5).every(Number.isFinite)) continue
      const [id,x,y,z,spin,flat] = item
      let w = wrecks.find(w=>w.id===id)
      if (!w) {
        if (!Array.isArray(flat) || !flat.length || flat.length%4 || flat.length>mostTree*4 ||
          !flat.every((n,i)=>Number.isInteger(n) && (i%4===3 ? n>=0 && n<blockNames.length : Math.abs(n)<=48))) continue
        w = { id,p:[x,y,z],spin,blocks:Array.from({length:flat.length/4},(_,i)=>flat.slice(i*4,i*4+4)) }
        wrecks.push(w)
      }
      w.to = [x,y,z]
      w.toSpin = spin
      here.add(id)
    }
    for (let i=wrecks.length;i--;) if (!here.has(wrecks[i].id)) {
      const [w] = wrecks.splice(i,1)
      show(placed(w),now)
    }
  }
  function draw (cube) {
    let left = mostDrawn
    for (const w of wrecks) for (const [x,y,z,kind] of placed(w)) {
      if (left--<=0) return
      cube([x-.5,y-.5,z-.5],1,8+kind,w.spin)
    }
  }
  return { wrecks,drop,update,follow,shared,receive,draw,reset () { wrecks.length = 0 } }
}
