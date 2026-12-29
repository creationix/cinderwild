import { aim } from './ray.js'
import { blocks, foliage, turf } from './blocks.js'
import { editable, floorY, ceiling } from './height.js'
import { overlapsPlayer } from './player.js'
import { launcher } from './launchers.js'
import { inRealm } from './realm-place.js'
import { growBranch, growTree } from './trees.js'

// Shots in flight. The device that fired one decides where it lands and asks
// the host to change the world there, so a slow connection never moves a hit.
// Everyone else flies a copy that only looks and sounds the part.
export const shotLimit = 640
const tick = 1/60
const fade = 420
const steps = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const wool = ['ruby','tangerine','lemon','lime','teal','blue','violet','pink'].map(n => blocks[n].index)
const brittle = new Set(['glass','ice',...foliage.split(' '),'glowLeaves','pumpkin','lantern','aquaLamp','roseTile','starTile'].map(n => blocks[n].index))
const soil = new Set((turf+' dirt sand redSand snow ash').split(' ').map(n => blocks[n].index))
const loose = new Set([...foliage.split(' '),'glowLeaves','hay','thatch','snow'].map(n => blocks[n].index))

const blasts = new Set(['fire','rock','ice','bomb','pierce'])
const flows = new Set(['water','lava','ignite','frost'])

// Every cell within r of the center, nearest layer first.
function ball ([x,y,z],r,visit) {
  const n = Math.ceil(r)
  for (let b=-n;b<=n;b++) for (let a=-n;a<=n;a++) for (let c=-n;c<=n;c++) {
    const d = Math.hypot(a,b,c)
    if (d<=r && editable(y+b)) visit(x+a,y+b,z+c,d)
  }
}

export function makeVolley (game,world,{ liquids,fire,mobs,gear,occupied,explode,chargeAt,apply,sound }) {
  const shots = [], later = []
  let ready = 0, told = 0, feet, eye, sprouted
  // Only the nearest columns are live. More are drawn, and past those the
  // generator knows how high the ground is.
  const known = (x,z) => world.loaded(x,z) || kindAt(x,floorY,z)!==undefined
  const solid = (x,y,z) => known(x,z) ? occupied(x,y,z) : y<=game.ground?.(x,z)
  solid.step = world.solid.step
  // Working out the height of new land is slow, and a volcano throws hundreds.
  // They land on distant hills that are drawn, and drop from sight past those.
  const plain = (x,y,z) => known(x,z) ? occupied(x,y,z) : y<=(world.distant?.(x,z) ?? 5)
  plain.step = world.solid.step
  // Ice shots stop on the surface of water and lava instead of the bottom.
  const surface = (x,y,z) => !!liquids.get(x,y,z) || solid(x,y,z)
  surface.step = world.solid.step
  // Aiming skips the far hills. They cost too much to search all at once.
  const sight = (x,y,z) => known(x,z) && occupied(x,y,z)
  sight.step = world.solid.step

  function launch (id,origin,direction,mine) {
    const spell = launcher(id)
    if (!spell) return
    if (shots.length>=shotLimit) shots.shift()
    const shot = { spell,mine,p:[...origin],v:direction.map(n=>n*spell.speed),gone:0,trail:[],time:game.now ?? 0,seed:Math.random()*9 }
    // Beyond the lakes only the bow does its job. The rest cast harmless magic.
    shot.dream = spell.does!=='pierce' && inRealm(origin[0])
    shots.push(shot)
    if (mine && !spell.quiet) game.coop?.shot?.(id,shot.p,[...direction])
    if (!spell.quiet) sound(shot.dream ? 'cast' : spell.sound)
    return shot
  }

  // `from` is the eye on a screen and the hand in a headset.
  function shoot (now,spell,from,direction,reach) {
    if (now<ready) return
    ready = now+spell.wait
    mobs.stats.swing = now+340
    let origin = Array.from(from), way = Array.from(direction)
    // On a screen it leaves the hand, then crosses the middle of the view.
    if (reach && Math.hypot(...origin.map((n,i)=>n-reach[i]))<.05) {
      const flat = Math.hypot(way[0],way[2]) || 1
      const hand = [origin[0]+way[0]*.4-way[2]/flat*.26,origin[1]+way[1]*.4-.24,origin[2]+way[2]*.4+way[0]/flat*.26]
      const seen = aim(origin,way,sight,spell.range)
      const far = seen ? Math.hypot(...seen.p.map((n,i)=>n+.5-origin[i])) : spell.range
      if (far>2.5 && !occupied(...hand.map(Math.floor))) {
        const line = hand.map((n,i)=>origin[i]+way[i]*far-n)
        const length = Math.hypot(...line)
        origin = hand
        way = line.map(n=>n/length)
      }
    }
    if (launch(spell.id,origin,way,true)?.dream) {
      // Nothing is used up by what doesn't work.
      if (!(now<told)) gear.notice('Magic has its own way here · Nothing explodes',now)
      told = now+60000
    } else gear.wear(now)
  }

  function seek (shot) {
    const speed = shot.spell.speed
    let best, near = 14
    for (const m of mobs.animals) {
      if (!m.hostile || m.dead) continue
      const to = [m.p[0]-shot.p[0],m.p[1]+m.height*.5-shot.p[1],m.p[2]-shot.p[2]]
      const d = Math.hypot(...to)
      if (d<near && (to[0]*shot.v[0]+to[1]*shot.v[1]+to[2]*shot.v[2])>.3*d*speed) {
        near = d
        best = to.map(n=>n/d*speed)
      }
    }
    if (!best) return
    for (let i=0;i<3;i++) shot.v[i] += (best[i]-shot.v[i])*.16
    const size = speed/Math.hypot(...shot.v)
    for (let i=0;i<3;i++) shot.v[i] *= size
  }

  // It swims along in slow curves, the same ones on every device.
  function wander ({ v,gone }) {
    const turn = Math.cos(gone*.42)*.028, [x,,z] = v
    v[0] = x*Math.cos(turn)+z*Math.sin(turn)
    v[2] = z*Math.cos(turn)-x*Math.sin(turn)
    v[1] += Math.cos(gone*.6)*.09
  }
  function advance (shot,now) {
    const { spell,p,v } = shot
    // A hidden tab resumes the flight instead of finishing it in one frame.
    shot.time = Math.max(shot.time,now-250)
    while (!shot.done && shot.time+tick*1000<=now) {
      shot.time += tick*1000
      if (shot.dream) wander(shot)
      else {
        if (spell.seek) seek(shot)
        v[1] -= spell.drop*tick
      }
      const speed = Math.hypot(...v), length = speed*tick
      const way = v.map(n=>n/speed)
      if (!game.ground && !known(Math.floor(p[0]),Math.floor(p[2]))) { shot.done = now; return }
      // Nothing stands in the way of a clot going up.
      const hit = !(spell.quiet && v[1]>0) && aim(p,way,spell.does==='bomb' ? plain : spell.wet || shot.dream ? surface : solid,length)
      const body = !spell.quiet && mobs.target(p,way,hit,length,.2,m=>m.hostile)
      const boss = shot.mine && guardian(shot,now)
      shot.trail.unshift([...p])
      if (shot.trail.length>9) shot.trail.pop()
      if (body) {
        for (let i=0;i<3;i++) p[i] += way[i]*body.limit
        land(shot,p.map(Math.floor),p.map(Math.floor),body.nearest,now)
      } else if (boss) land(shot,p.map(Math.floor),p.map(Math.floor),null,now)
      else if (hit && spell.does==='drill' && !shot.dream) {
        // It keeps going, cutting the tunnel as it passes.
        shot.bored ??= shot.gone
        if (shot.mine) cast({id:spell.id,p:hit.p,near:hit.near})
        if (shot.gone-shot.bored>10 || !editable(hit.p[1])) shot.done = now
      } else if (hit) land(shot,hit.p,hit.near,null,now)
      if (shot.done) return
      for (let i=0;i<3;i++) p[i] += way[i]*length
      shot.gone += length
      if (spell.hot && !shot.dream && liquids.get(...p.map(Math.floor))?.type==='water') {
        sound('fire')
        shot.done = now
      } else if (shot.gone>=(shot.dream ? 30 : spell.range)) {
        if (shot.dream) land(shot,p.map(Math.floor),p.map(Math.floor),null,now)
        shot.done = now
      }
    }
  }

  // Guardians keep their own rules: a shell needs the right kind of shot.
  function guardian (shot,now) {
    const fight = game.quest?.fight
    if (!fight?.active || !fight.p) return false
    const [x,y,z] = fight.p
    const to = [x+.5-shot.p[0],y+1.6-shot.p[1],z+.5-shot.p[2]]
    if (Math.hypot(...to)>1.9) return false
    fight.shot(shot.spell,now)
    return true
  }

  function land (shot,p,near,m,now) {
    const { spell } = shot
    shot.done = now
    if (shot.dream) {
      game.show?.(near,1.6+(spell.r || 1)*.45,now)
      if (spell.does==='gust') leap(shot.p,spell.r)
      if (shot.mine) cast({id:spell.id,p,near,home:m?.home})
      return
    }
    if (!spell.quiet) sound(spell.does==='frost' || spell.does==='ice' ? 'frost' : spell.does==='water' || spell.does==='lava' ? 'pour' : 'smack')
    if (spell.does==='gust') leap(shot.p,spell.r)
    if (!shot.mine) return
    cast({id:spell.id,p,near,home:m?.home})
    if (spell.next) {
      // It always falls from the open sky, and hits whatever is in the way.
      const at = [near[0]+.5,near[1]+.5,near[2]+.5], x = at[0]+9, z = at[2]+4.5
      const top = Math.max(near[1]+38,(world.roof?.(Math.floor(x),Math.floor(z)) ?? 0)+12)
      const line = [-9,at[1]-top,-4.5], length = Math.hypot(...line)
      launch(spell.next,[x,top,z],line.map(n=>n/length),true)
    }
  }

  // Each device moves its own player, so a leap never waits for the host.
  function leap (p,r) {
    if (!feet) return
    const away = [feet[0]-p[0],feet[1]+.9-p[1],feet[2]-p[2]]
    const d = Math.hypot(...away)
    if (d>=r) return
    const push = 7*(1-d/(r*1.4))/(d || 1)
    gear.pull = [feet[0]+away[0]*push,feet[1]+Math.max(4.5,away[1]*push+3),feet[2]+away[2]*push,.5]
    game.soft = game.now+3000
  }

  // Lava thrown up in some direction, all the way out of a volcano or, as
  // spatter, just out of a pool. It leaves room for what players shoot.
  function toss (p,id = 'spatter') {
    if (shots.length>shotLimit-16) return
    const a = Math.random()*Math.PI*2, up = 1.02+Math.random()*(id==='clot' ? .5 : .35)
    launch(id,p,[Math.sin(a)*Math.cos(up),Math.sin(up),Math.cos(a)*Math.cos(up)],!game.guest)
  }
  function cast (order) {
    if (game.guest) game.coop.cast?.(order)
    else strike(order)
  }

  const crowded = (x,y,z) => {
    if (feet && overlapsPlayer(x,y,z,feet,eye)) return true
    if (game.coop) for (const q of game.coop.players.values()) if (overlapsPlayer(x,y,z,q.feet,q.eye)) return true
    return mobs.animals.some(m=>!m.dead && Math.abs(x+.5-m.p[0])<.5+m.r && Math.abs(z+.5-m.p[2])<.5+m.r &&
      y<m.p[1]+m.height && y+1>m.p[1])
  }
  const kindAt = (x,y,z) => world.kindAt?.(x,y,z)
  const safe = (x,y,z) => known(x,z) && kindAt(x,y,z)!==blocks.treasure.index && !chargeAt([x,y,z])
  // Only a fall may move a chest, which then lands with the rest.
  function clear (x,y,z,chest) {
    if (!(chest || safe(x,y,z)) || !world.solid(x,y,z)) return
    fire.remove(x,y,z)
    if (world.melt) world.melt(x,y,z)
    else world.edits.push([x,y,z,0])
  }
  function set (x,y,z,block,turn=24) {
    if (!safe(x,y,z) || kindAt(x,y,z)===block.index) return
    if (world.solid(x,y,z)) {
      fire.remove(x,y,z)
      world.edits.push([x,y,z,0])
    } else {
      if (crowded(x,y,z)) return
      liquids.remove(x,y,z)
    }
    world.place(x,y,z,block.index,turn)
  }
  function chill (p,r,shell) {
    ball(p,r,(x,y,z,d)=>{
      if (d<shell) return
      const wet = liquids.get(x,y,z)
      if (wet) set(x,y,z,wet.type==='water' ? blocks.ice : blocks.basalt)
      else if (world.solid(x,y,z) && (shell || !surface(x,y+1,z)) && kindAt(x,y,z)!==blocks.ice.index) {
        set(x,y,z,shell && (x*7+y*3+z*5)%3 ? blocks.ice : blocks.snow)
      }
    })
    fire.douse(p,r+1)
    mobs.freeze(p,r+1,game.now)
  }
  const plant = cells => { for (const [x,y,z,block,turn] of cells) if (editable(y) && !occupied(x,y,z)) set(x,y,z,block,turn) }
  // A `young` one is small, for the little room there is in a crater.
  function tree ([x,y,z],young,random=Math.random) {
    for (let i=0;i<8 && !world.solid(x,y-1,z);i++) y--
    if (!world.solid(x,y-1,z) || crowded(x,y,z)) return
    let room = 0
    while (room<20 && editable(y+room) && !occupied(x,y+room,z)) room++
    if (room<2) return
    const under = kindAt(x,y-1,z), ground = young ? 'young' : under===blocks.sand.index ? 'sand' : under===blocks.snow.index ? 'snow' : ''
    const { sort,cells } = growTree([x,y,z],random,room,ground,sprouted,game.land?.(x,z)?.id)
    if (!young) sprouted = sort
    // Under a low roof the trunk stops there, and so does all that hung on it.
    plant(cells.filter(c=>c[1]<y+room))
  }
  // A wand shot at a side grows a branch there, but a step in the ground isn't
  // a wall: a tree stands on that.
  function sprout (p,near) {
    const way = near.map((n,i)=>n-p[i])
    const wall = way.filter(Boolean).length===1 && way[1]<=0 && world.solid(...p)
    if (!wall || !way[1] && soil.has(kindAt(...p)) && world.solid(near[0],near[1]-1,near[2])) return tree(near)
    plant(growBranch(near,way,Math.random,kindAt(...p),game.land?.(near[0],near[2])?.id))
  }

  // Only the host gets here. `owner` is the guest who fired, if any.
  function strike ({id,p,near,home},owner) {
    const spell = launcher(id), now = game.now
    if (!spell) return
    // Nobody is to blame for what a volcano throws.
    if (spell.does!=='bomb' || world.loaded(p[0],p[2])) game.town?.homes.deed(p,owner,spell.does==='bomb')
    if (spell.does!=='pierce' && inRealm(p[0])) return void mobs.charm(near,2.5+(spell.r || 1)*.4,now)
    const m = home!==undefined && mobs.animals.find(a=>a.home===home && a.hostile && !a.dead)
    if (m) {
      mobs.wound(m,spell.hit,now,owner)
      if (spell.does==='ignite') {
        m.burning = now+3400
        m.nextBurn = now+650
      }
    }
    work(spell,p,near,m)
  }
  // Blasts change the ground anywhere. The rest waits for somebody to come
  // near enough: water, lava, fire and frost for live ground, others until it's drawn.
  const early = ({ does },[x,,z]) => !blasts.has(does) && !(flows.has(does) ? world.loaded(x,z) : known(x,z))
  function work (spell,p,near,m) {
    if (early(spell,near)) {
      if (later.push([spell,p,near])>64) later.shift()
      return
    }
    const now = game.now
    const center = [p[0],Math.max(floorY+1,Math.min(ceiling,p[1])),p[2]]
    switch (spell.does) {
      case 'fire': case 'rock': case 'ice':
        explode(center,now,spell.r,true,undefined,spell.does)
        if (spell.does==='ice') chill(center,spell.r+1.4,spell.r+.01)
        break
      case 'pierce':
        if (!m && brittle.has(kindAt(...p))) {
          clear(...p)
          sound('break','glass')
        }
        break
      case 'ignite':
        if (chargeAt(p)) apply('light',p)
        else if (!m) {
          fire.ignite(...p,now,near)
          for (const [a,b,c] of steps) if (world.flammable?.(p[0]+a,p[1]+b,p[2]+c)) fire.ignite(p[0]+a,p[1]+b,p[2]+c,now)
        }
        break
      case 'frost': chill(p,spell.r,0); break
      case 'lava': case 'water':
        if (editable(near[1]) && world.loaded(near[0],near[2])) for (let i=3;i--;) apply('pour',near,spell.does)
        break
      case 'bomb': {
        // It digs itself in and leaves lava there. Into lava it only falls.
        if (!world.loaded(near[0],near[2])) { if (spell.r) game.booms.add(near,spell.r+1,now,'fire'); break }
        const wet = liquids.get(...near), lava = wet?.type==='lava' || liquids.get(...p)?.type==='lava'
        if (spell.r && !lava) explode(center,now,spell.r,true,undefined,'fire')
        if (wet?.type==='water') { liquids.lava.hiss(...near); break }
        liquids.lava.add(...(spell.r && !lava ? center : near),spell.lava)
        break
      }
      case 'mud':
        ball(near,spell.r,(x,y,z)=>{ if (!occupied(x,y,z)) set(x,y,z,blocks.dirt) })
        break
      case 'drill':
        if (chargeAt(p)) apply('light',p)
        ball(p,spell.r,(x,y,z)=>clear(x,y,z))
        break
      case 'paint':
        ball(p,spell.r,(x,y,z)=>{
          if (!world.solid(x,y,z) || steps.every(([a,b,c])=>world.solid(x+a,y+b,z+c))) return
          set(x,y,z,{index:wool[(x+y+z)&7]})
        })
        break
      case 'tree': sprout(p,near); break
      case 'gust':
        mobs.shove(p,spell.r,now)
        ball(p,3,(x,y,z)=>{ if (loose.has(kindAt(x,y,z))) clear(x,y,z) })
    }
  }

  function update (now,body,head) {
    feet = body
    eye = head
    for (let i=later.length-1;i>=0;i--) if (!early(later[i][0],later[i][2])) work(...later.splice(i,1)[0])
    // Landing can launch another shot, so walk the list from the end.
    for (let i=shots.length-1;i>=0;i--) {
      const shot = shots[i]
      if (!shot.done) advance(shot,now)
      else if (now-shot.done>fade) shots.splice(i,1)
    }
  }
  return { toss, sight, shots,shoot,launch,strike,update,fade,set,clear,safe,tree, reset () { shots.length = later.length = 0; ready = 0 } }
}
