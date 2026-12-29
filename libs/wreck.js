import { blockNames } from './blocks.js'
import { floorY } from './height.js'
import { light, makeRuins, swing, treasure, ways } from './ruins.js'
import { radius, sway, tall } from './twister.js'

// Real pieces of the world on the move, each keeping its shape. What a tornado
// tears loose circles the funnel, then is hurled out and blows apart on landing.
// What topple.js cuts loose tips over or drops whole, and ruins.js lays what
// survives back into the world.
export const mostWrecks = 8, mostBlocks = 44
const mostParts = 32, mostFalling = 11000, widest = 96
// Runs of blocks in one message, and what is too much to send for a moment.
const runs = 500, brief = 1200
export const mostDrawn = mostWrecks*mostBlocks+mostFalling
const reach = 6, gravity = 26
// How a piece moves: 0 to 3 tip over that way, and the rest are these.
const tumbles = -2, drops = -1, rests = 4
const near = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]

export function makeWreck (game, world, random, loose, sound=()=>{}) {
  const wrecks = [], ruins = makeRuins(game,world,random)
  let next = 0, ids = 0, heard, body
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
    game.town?.homes.deed([x,found.y,z],undefined,true)
    for (const [i,j,k] of found.blocks) game.volley.clear(x+i,found.y+j,z+k)
    const p = [x+.5,found.y+.5,z+.5], dx = p[0]-twister.p[0], dz = p[2]-twister.p[2]
    wrecks.push({ id:++ids,p,way:tumbles,blocks:found.blocks,born:now,time:now,spin:0,turn:.7+random()*.9,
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
  function placed ({ p,spin,way,blocks }, list = blocks) {
    if (way>=0 && way<rests) return list.map(b=>{
      const [x,y,z] = swing(b,way,spin)
      return [p[0]+x,p[1]+y,p[2]+z,b[3]]
    })
    if (way!==tumbles) return list.map(([x,y,z,kind])=>[p[0]+x,p[1]+y,p[2]+z,kind])
    const c = Math.cos(spin), s = Math.sin(spin), d = Math.cos(spin*.71), e = Math.sin(spin*.71)
    return list.map(([x,y,z,kind]) => {
      const v = c*z+s*y
      return [p[0]+d*x-e*v,p[1]+c*y-s*z,p[2]+e*x+d*v,kind]
    })
  }
  // About a third of what the wind throws can be picked up, and most of what
  // simply falls.
  function shatter (w, now) {
    const all = placed(w), at = all.filter(b=>b[3]!==treasure)
    for (const b of all) if (b[3]===treasure) ruins.stow(...b.slice(0,3).map(Math.floor))
    show(at,now)
    if (!w.fell) {
      const [x,y,z] = w.p.map(Math.floor)
      game.explode([x,Math.max(floorY+1,y),z],now,w.blocks.length<12 ? 1 : 2,true,undefined,'rock')
    }
    spill(at,w.fell ? .65 : .34)
  }
  function spill (at, part) {
    const stacks = new Map()
    for (const [x,y,z,kind] of at) if (random()<part) {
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
  // The blocks of a piece that can be seen from outside.
  function skin (list) {
    const id = (x,y,z) => ((x+128)*256+y+128)*256+z+128, all = new Set(list.map(([x,y,z])=>id(x,y,z)))
    return list.filter(([x,y,z])=>near.some(([a,b,c])=>!all.has(id(x+a,y+b,z+c))))
  }
  // What was cut loose from the ground comes down, whole if it can. `from` is
  // where it was cut. Loose leaves and crumbs just break up.
  function drop (cells, now, from, feet = body) {
    const room = mostFalling-wrecks.reduce((n,w)=>n+(w.fell ? w.blocks.length : 0),0)
    const heavy = cells.filter(c=>!light.has(c[3])).length
    if (heavy>2 && cells.length<=room && wrecks.length<mostWrecks+mostParts) {
      const { p:[x,y,z],way,tall } = ruins.stance(cells,from,feet)
      const w = { id:++ids,home:[x,y,z],p:[x+.5,y+.5,z+.5],way,tall,blocks:cells.map(([a,b,c,...rest])=>[a-x,b-y,c-z,...rest]),
        born:now,time:now,spin:0,turn:tall>12 ? .16 : .3,fell:true,v:[0,0,0] }
      w.under = w.blocks.filter(b=>!b[1] && !light.has(b[3]))
      w.skin = skin(w.blocks)
      wrecks.push(w)
      return
    }
    const low = Math.min(...cells.map(c=>c[1])), parts = new Map()
    for (const c of cells) {
      const n = [Math.floor(c[0]/4),Math.floor((c[1]-low)/4),Math.floor(c[2]/4)].join()
      if (!parts.has(n)) parts.set(n,[])
      parts.get(n).push(c)
    }
    let left = room
    for (const part of parts.values()) {
      const y = Math.min(...part.map(c=>c[1])), [x,,z] = part.find(c=>c[1]===y)
      const w = { id:++ids,p:[x+.5,y+.5,z+.5],way:drops,blocks:part.map(c=>[c[0]-x,c[1]-y,c[2]-z,c[3]]),born:now,time:now,spin:0,fell:true,crumbs:true,v:[0,0,0] }
      w.under = w.blocks.filter(([a,b,c])=>!w.blocks.some(o=>o[0]===a && o[2]===c && o[1]===b-1))
      if ((left -= part.length)<0 || wrecks.length>=mostWrecks+mostParts) shatter(w,now)
      else wrecks.push(w)
    }
  }
  function sink (w, now) {
    const dt = .016
    while (w.time+16<=now) {
      w.time += 16
      const [x,y,z] = w.p
      if (!world.loaded(Math.floor(x),Math.floor(z)) || y<floorY) { shatter(w,now); return true }
      const next = y+(w.v[1]-gravity*dt)*dt
      if (w.under.some(([a,b,c])=>world.solid(Math.floor(x+a),Math.floor(next+b-.5),Math.floor(z+c)))) {
        shatter(w,now)
        return true
      }
      w.v[1] -= gravity*dt
      w.p = [x,next,z]
    }
  }
  // Over its front edge, slowly at first, the taller the slower. The stump
  // carries it until it is well on its way, and then it drops to the ground.
  function topples (w, now) {
    const dt = .016, over = Math.PI/2, [dx,dz] = ways[w.way] ?? [0,0]
    while (w.time+16<=now) {
      w.time += 16
      let [,y] = w.p
      if (w.way>=0 && w.spin<over) {
        w.turn += 39/Math.max(5,w.tall)*Math.sin(Math.max(.1,w.spin))*dt
        w.spin = Math.min(over,w.spin+w.turn*dt)
      }
      const part = w.way<0 ? 1 : w.spin/over, [hx,hy,hz] = w.home
      const held = w.way>=0 && w.spin<.6
      if (!held && w.level===undefined) {
        w.level = ruins.level(w)
        w.start = y
        if (w.level===undefined) { shatter(w,now); return true }
      }
      const next = y+(w.v[1]-gravity*dt)*dt, goal = w.level+.5
      // Uphill it rides up with the ground as it goes over.
      const floor = held ? undefined : goal>w.start ? w.start+(goal-w.start)*Math.max(0,(part-.38)/.62) : goal
      const stops = held ? w.under.some(([a,,c])=>world.solid(hx+a,Math.floor(next-.5),hz+c)) : next<=floor
      if (stops) {
        if (!held) y = floor
        w.fallen = Math.max(w.fallen ?? 0,-w.v[1])
        w.v[1] = 0
      } else {
        w.v[1] -= gravity*dt
        y = next
      }
      w.p = [hx+.5+dx*part,y,hz+.5+dz*part]
      if (part>=1 && stops) { settle(w,now); return true }
    }
  }
  function settle (w, now) {
    const { kept,broken,struck } = ruins.land(w,now), [x,y,z] = w.p
    show(broken,now)
    spill(broken,.5)
    if (w.blocks.length>60) sound('thunder')
    if (struck) crush(struck,now)
    // The same blocks stand in until the ground has been redrawn with them.
    if (kept.length) wrecks.push({ id:++ids,p:[x,y,z],way:rests,spin:0,fell:true,until:now+700,
      blocks:kept.map(([a,b,c,kind])=>[...[a+.5-x,b+.5-y,c+.5-z].map(Math.round),kind]) })
  }
  // Two hearts for a player under it. Monsters don't get up again.
  function crush (struck, now) {
    const under = ([x,y,z],r=.3) => [-r,r].some(a=>[-r,r].some(c=>{
      const top = struck.get(Math.floor(x+a)+','+Math.floor(z+c))
      return top>=Math.floor(y) && y>top-12
    }))
    if (body && under(body)) game.mobs?.hurtPlayer(now,2,'crush')
    if (game.coop?.players) for (const [id,player] of game.coop.players) if (under(player.feet)) game.coop.hurt?.(id,2,null,'crush')
    for (const m of [...game.mobs?.animals ?? []]) if (m.hostile && !m.dead && under(m.p,m.r)) game.mobs.wound(m,12,now)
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
  function update (now, dt, twister, feet) {
    body = feet
    if (twister) tear(now,twister)
    for (let i=wrecks.length;i--;) {
      const w = wrecks[i]
      if (w.fell) {
        if (w.way===rests ? now>=w.until : w.crumbs ? sink(w,now) : topples(w,now)) wrecks.splice(wrecks.indexOf(w),1)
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
  // Blocks travel as upright runs of one kind: x, y, z, kind and length. A big
  // piece takes several messages.
  function pack (w) {
    if (w.packed) return w.packed
    const list = [], sorted = [...w.blocks].sort((a,b)=>a[0]-b[0] || a[2]-b[2] || a[1]-b[1])
    let last
    for (const [x,y,z,kind] of sorted) {
      if (last && last[0]===x && last[2]===z && last[3]===kind && last[1]+last[4]===y) last[4]++
      else list.push(last = [x,y,z,kind,1])
    }
    w.packed = []
    for (let i=0;i<list.length;i+=runs) w.packed.push(list.slice(i,i+runs).flat())
    return w.packed
  }
  function unpack (flat) {
    if (!Array.isArray(flat) || !flat.length || flat.length%5 || flat.length>runs*5 || !flat.every(Number.isInteger)) return
    const blocks = []
    for (let i=0;i<flat.length;i+=5) {
      const [x,y,z,kind,long] = flat.slice(i,i+5)
      if (Math.max(Math.abs(x),Math.abs(y),Math.abs(z),long)>widest || kind<0 || kind>=blockNames.length || long<1 || blocks.length+long>mostFalling) return
      for (let n=0;n<long;n++) blocks.push([x,y+n,z,kind])
    }
    return blocks
  }
  // Up to two messages' worth of blocks at a time, whatever was sent least
  // first. Each goes out three times, then every second or so for anyone who
  // just came. The ground replaces a big ruin before its stand-in could arrive.
  function shared (now) {
    const list = wrecks.filter(w=>w.way!==rests || w.blocks.length<=brief), parts = []
    for (const w of list) {
      w.sent ??= pack(w).map(()=>({ times:0,at:-1e9 }))
      w.sent.forEach((s,i)=>{ if (s.times<3 || now-s.at>1500) parts.push({ w,i,s,size:pack(w)[i].length }) })
    }
    parts.sort((a,b)=>a.s.times-b.s.times || a.s.at-b.s.at)
    const chosen = new Map()
    let left = runs*10
    for (const { w,i,s,size } of parts) {
      if (chosen.has(w) || size>left) continue
      left -= size
      s.times++
      s.at = now
      chosen.set(w,i)
    }
    return list.map(w=>[w.id,...[...w.p,w.spin].map(n=>Math.round(n*100)/100),chosen.has(w) ? pack(w)[chosen.get(w)] : 0,w.way,chosen.get(w) ?? 0])
  }
  function receive (list, now) {
    if (!Array.isArray(list)) list = []
    const here = new Set()
    for (const item of list.slice(0,mostWrecks+mostParts)) {
      if (!Array.isArray(item) || !item.slice(0,5).every(Number.isFinite)) continue
      const [id,x,y,z,spin,flat,way,part] = item
      let w = wrecks.find(w=>w.id===id)
      const fresh = flat && Number.isInteger(part) && part>=0 && part<mostFalling/runs*2 && !w?.parts.has(part)
      if (fresh) {
        const blocks = Number.isInteger(way) && way>=tumbles && way<=rests && unpack(flat)
        if (!blocks || wrecks.reduce((n,w)=>n+w.blocks.length,blocks.length)>mostDrawn) continue
        if (!w) wrecks.push(w = { id,p:[x,y,z],spin,way,blocks:[],parts:new Set() })
        w.parts.add(part)
        w.blocks.push(...blocks)
        w.skin = skin(w.blocks)
      }
      if (!w) continue
      w.to = [x,y,z]
      w.toSpin = spin
      here.add(id)
    }
    for (let i=wrecks.length;i--;) if (!here.has(wrecks[i].id)) {
      const [w] = wrecks.splice(i,1)
      if (w.way!==rests) show(placed(w),now)
    }
  }
  function draw (cube) {
    let left = mostDrawn
    for (const w of wrecks) {
      const list = w.skin ?? w.blocks, at = placed(w,list), root = w.root ??= w.p.map(Math.floor)
      for (let i=0;i<at.length;i++) {
        if (left--<=0) return
        const [x,y,z,kind] = at[i], from = list[i]
        // A fraction on the kind tells blast-view.js which way it tips.
        cube([x-.5,y-.5,z-.5],w.way===rests ? .97 : 1,8+kind+(w.way>=0 && w.way<rests ? (w.way+1)/8 : 0),w.spin,0,0,0,
          [root[0]+from[0],root[1]+from[1],root[2]+from[2]])
      }
    }
  }
  return { wrecks,drop,update,follow,shared,receive,draw,reset () { wrecks.length = 0 } }
}
