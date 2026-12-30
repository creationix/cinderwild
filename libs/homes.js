import { blocks, foliage, ofKind } from './blocks.js'
import { index } from './chunk-data.js'
import { slotY } from './height.js'
import { aim } from './ray.js'
import { grid } from './noise.js'

// Which homes have been wrecked, by whom, and who watched. A record is
// { by, storm, night, saw, sorry, left, builder, mended }, kept by home.
// `saw` lists people: a hermit by their place, a resident by village/slot.
const most = 64, memory = 60000, sight = 40
// This many homes of one village wrecked by one player, and its people fight back.
export const enough = 3
const wild = ofKind(foliage+' glowLeaves grass dirt sand snow')
const personOf = m => m.place ? m.place.key : m.town && m.town.key+'/'+m.resident

export function makeHomes (game,world,gen,{ around,wrecked,changed }) {
  const shapes = new Map(), watch = new Map()
  let records = {}, deeds = [], next = 0, busy = false
  // The blocks a home was built with. What fills them now says how much stands.
  // Working out the ground is slow, so each call does one column of it, and
  // there is no answer until all are done.
  function shape (home) {
    if (typeof gen!=='function') return
    const { x,y,z,r,tall } = home
    let made = shapes.get(home.key)
    if (!made) {
      if (shapes.size>=32) shapes.clear()
      shapes.set(home.key,made = { list:[],left:[] })
      for (let cx=(x-r)>>4;cx<=(x+r)>>4;cx++) for (let cz=(z-r)>>4;cz<=(z+r)>>4;cz++) made.left.push([cx,cz])
    }
    const { list,left } = made
    if (left.length) {
      const [cx,cz] = left.pop()
      const data = gen(cx,cz,[],[],[],[])
      for (let i=index(0,y,0);i<data.length;i++) {
        if (!data[i] || wild.has((data[i]>>5)-1)) continue
        const a = cx*16+(i&15), b = slotY(i), c = cz*16+(i>>4&15)
        if (b>=y && b<y+tall && Math.max(Math.abs(a-x),Math.abs(c-z))<=r) list.push([a,b,c])
      }
    }
    if (!left.length) return list
    busy = true
  }
  // How much of the first building stands, and how much building there is now.
  function standing (home) {
    const list = shape(home), { x,y,z,r,tall } = home
    if (!list?.length || ![[-r,-r],[r,-r],[-r,r],[r,r]].every(([a,b]) => world.loaded(x+a,z+b))) return
    let now = 0
    for (const [a,c] of grid(r,x,z)) for (let b=y;b<y+tall;b++) {
      if (world.solid(a,b,c) && !wild.has(world.kindAt(a,b,c))) now++
    }
    return { whole:list.filter(p => world.solid(...p)).length/list.length, built:now/list.length }
  }
  const eyeOf = id => (id===undefined ? game.eye : game.coop?.players.get(id)?.eye)
  const called = look => look?.name || 'Explorer'
  // Two players with one name can't be told apart, so neither is accused.
  const nameOf = id => {
    const name = called(id===undefined ? game.look : game.coop?.players.get(id)?.look)
    const same = [game,...game.coop?.players.values() ?? []].filter(p => called(p.look)===name).length
    return same>1 ? 'One of the '+name+'s' : name
  }
  // Someone awake, near enough and with nothing in the way.
  function witnesses (eye) {
    if (!eye) return []
    return game.mobs.animals.filter(m => {
      if (m.type!=='villager' || m.dead) return false
      const way = [eye[0]-m.p[0],eye[1]-m.p[1]-1.5,eye[2]-m.p[2]], far = Math.hypot(...way)
      return far<sight && (far<1 || !aim([m.p[0],m.p[1]+1.5,m.p[2]],way.map(n => n/far),world.solid,far))
    }).map(personOf).filter(Boolean)
  }
  const reaches = (home,p,r=0) => Math.hypot(home.x-p[0],home.z-p[2])<home.r+6+r && Math.abs(home.y+4-p[1])<home.tall+r
  // A player is about to change something here, or a storm is. What follows
  // within a minute, such as a fire or a falling roof, is put down to them.
  function deed (p,id,storm = false) {
    // A big blast reaches homes well away from where the player aimed.
    const now = game.now ?? 0, list = around(p).filter(h => reaches(h,p,30))
    if (!list.length || game.guest) return
    deeds.push({ p,at:now,storm,by:storm ? undefined : nameOf(id),saw:storm ? [] : witnesses(eyeOf(id)) })
    if (deeds.length>48) deeds.shift()
    for (const h of list) if (reaches(h,p)) watch.set(h.key,{ home:h,until:now+memory })
  }
  const cause = (p,r) => deeds.findLast(d => (game.now ?? 0)-d.at<memory && Math.hypot(...d.p.map((v,i) => v-p[i]))<r+12)
  // Who has wrecked more of a village than its people will stand for. Homes
  // that were built back are forgiven.
  const count = (key,by) => Object.entries(records).filter(([k,r]) => k.startsWith(key+'#') && r.by===by && !r.mended).length
  const foe = key => Object.values(records).find(r => r.by && count(key,r.by)>=enough)?.by
  // One blast sets off the next, and the blame goes with it.
  function blast (p,r) {
    const last = cause(p,r)
    const list = around(p).filter(h => reaches(h,p,r))
    if (!list.length || game.guest) return
    if (last) deeds.push({ ...last,p,r,at:game.now ?? 0 })
    for (const h of list) watch.set(h.key,{ home:h,until:(game.now ?? 0)+memory })
  }
  function built (p,id) {
    for (const h of around(p)) if (records[h.key] && reaches(h,p)) records[h.key].builder = nameOf(id)
  }
  function assess (home,now,night) {
    const state = standing(home), old = records[home.key]
    if (!state) return
    if (old && !old.mended) {
      if (state.built<old.left) old.left = state.built
      // Any walls and roof will do, as long as there are enough of them.
      if (state.built>=.85 && state.built>=old.left+.2) {
        old.mended = true
        changed()
      }
    } else if (state.whole<.7 && (!old || state.built<old.left-.2)) {
      const near = deeds.filter(d => now-d.at<memory && reaches(home,d.p,(d.r ?? 0)+4)), last = near.at(-1)
      const saw = [...new Set(near.filter(d => last.by && d.by===last.by).flatMap(d => d.saw))].slice(0,8)
      const keys = Object.keys(records)
      if (keys.length>=most) delete records[keys[0]]
      records[home.key] = { by:last?.by,storm:!!last?.storm,night,saw,left:state.built }
      wrecked(home,records[home.key])
      changed()
    } else if (old) old.left = Math.max(old.left,state.built)
  }
  function tick (now,p,night) {
    if (now<next || game.guest) return
    next = now+1500
    busy = false
    deeds = deeds.filter(d => now-d.at<memory)
    for (const h of around(p)) if (records[h.key] && !records[h.key].mended) watch.set(h.key,{ home:h,until:now+1 })
    for (const [key,w] of watch) {
      assess(w.home,now,night)
      if (busy) { next = now; return }
      if (now>=w.until) watch.delete(key)
    }
  }
  const text = v => v===undefined || typeof v==='string' && v.length<=40
  function receive (data) {
    records = {}
    if (data && typeof data==='object') for (const [key,r] of Object.entries(data).slice(-most)) {
      if (r && text(r.by) && text(r.builder) && Array.isArray(r.saw) && r.saw.every(s => typeof s==='string')) records[key] = r
    }
  }
  return { cause,count,foe,deed,blast,built,tick,receive, reset () { records = {}; deeds = []; watch.clear(); next = 0 },
    get records () { return records } }
}
// What each kind of person misses most, in the order of `villagers`.
export const losses = ['My hammers are under there somewhere.','Every map I ever drew was on that wall.','My seed for the spring was in the rafters.',
  'My notebooks were in there. So was the clock.','Forty years of star charts, gone.','The foxes slept under that floor.','My lamps are all broken.',
  'My cart is fine. The bed I slept in is not.','My oven is cold for the first time in years.','I had a blanket on the loom, nearly done.','The lambs won’t go near what’s left.']
