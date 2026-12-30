import { favor } from './favors.js'
import { advanceBell, bellScene } from './bell.js'
import { blocks } from './blocks.js'
import { villagers, households, hermits, nameOf, projects, supplies, costText, request, conversation } from './council.js'
import { atlas, hash, placeKinds } from './places.js'
import { makeHomes, enough } from './homes.js'
import { lair } from './cities.js'

const front=['Hearth','Rowan','Mist','Copper','Fox','Cloud','Star','West','Amber','Birch','Clover','Dawn',
  'Elder','Fern','Heron','Juniper','Kestrel','Linden','Maple','Otter','Quarry','Raven','Thistle','Willow']
const back=['vale',' Ford','wick',' Hollow','glove','mere','fall','reach','brook','stead','haven','moor']
const elders=['Bran','Tam','Wren','Pip','Odo','Fen']
const limit=16
const range=(t,p)=>Math.hypot(t.x-p[0],t.z-p[2],t.y-p[1])
function remember (t,text) {
  if (t.news[0]===text) return
  t.news.unshift(text)
  t.news.length=Math.min(t.news.length,6)
}
function found (x,y,z,name,key='village:'+x+','+z) {
  return {x,y,z,name,key,level:0,given:0,orders:0,startOrders:0,defenses:0,letters:0,
    completed:0,favor:null,festival:0,lost:false,gone:[],news:[],path:[]}
}
// Keep only what a village still uses. Older saves also hold stores,
// morale and housing.
function tidy (t) {
  const fresh=found(t.x,t.y,t.z,t.name)
  for (const k in fresh) if (t[k]!=null) fresh[k]=t[k]
  if (!fresh.favor?.key) fresh.favor=null
  if (projects[fresh.level][2][fresh.given]===undefined) fresh.given=0
  return fresh
}

export function settlementLife (game,world,gen) {
  const gear=game.gear
  const open=!!gen.open
  const places=gen.sites ? atlas(gen) : {near:()=>[],nearest:()=>undefined}
  let towns,lost,letter,sent,feet=[13,9,15],hour=8,next=0,persist,dirty,version=0
  let scan=0, nextGuard=0, nextDim=0
  let selected=0, pending, ticket=0
  const doors=new Map(), memo=new Map()
  // Villages whose square a player blew up. Their people fight or leave.
  const shaken=new Map()
  const identity=()=>game.look?.name || 'Explorer'
  const alive=t=>t && !t.lost
  const gone=key=>lost.includes(key)
  function inside (t,p) {
    if (t.y<0) return Math.abs(t.y-p[1])<45 && flat(t,p)<50
    if (!gen.market) return range(t,p)<36
    if (Math.abs(t.y-p[1])>32 || flat(t,p)>100) return false
    const square=gen.market(p[0],p[2])
    return square?.x===t.x && square.z===t.z
  }
  const near=(p)=>towns.find(t=>alive(t) && inside(t,p))
  const townAt=key=>towns.find(t=>t.key===key)
  const asPlace=t=>({kind:'village',x:t.x,y:t.y,z:t.z,key:t.key,stand:[t.x,t.y,t.z]})
  const flat=(a,p)=>Math.hypot(a.x-p[0],a.z-p[2])
  function update () { dirty=true;version++;memo.clear() }
  function save () {
    if (dirty && !game.guest) persist?.({towns,lost,letter,sent,homes:homes.records})
    dirty=false
  }
  function reset () {
    towns=open ? [] : [found(13,9,15,'Hearthvale')]
    lost=[]
    letter=null
    next=nextGuard=nextDim=selected=sent=0
    pending=undefined
    homes.reset()
    shaken.clear()
    update()
  }
  const cottages=t=>{
    if (!doors.has(t.key)) doors.set(t.key,gen.homes?.(t.x,t.z) || [])
    return doors.get(t.key)
  }
  // The homes near a point, each with the people who live there. Six
  // residents may share five cottages.
  const homes=makeHomes(game,world,gen,{changed:update,around(p) {
    const list=places.near(p,48).filter(v=>v.kind!=='village' && v.kind!=='cave' && !gone(v.key))
      .map(v=>({key:v.key,x:v.x,y:v.y,z:v.z,r:6,tall:16,people:[v.key]}))
    for (const t of towns) if (alive(t) && flat(t,p)<(gen.market?110:64)) cottages(t).forEach((s,k,all)=>list.push({key:t.key+'#'+k,x:s.x,y:s.y+1,z:s.z,r:s.plan?.r??5,tall:s.plan?.h??10,
      people:households.map((_,i)=>i).filter(i=>i%all.length===k && !t.gone.includes(i)).map(i=>t.key+'/'+i)}))
    return list
  },wrecked(home,r) {
    const names=home.people.map(called), t=townAt(home.key.split('#')[0])
    const whose=names.length ? names.join(' and ')+'’s home' : 'A house in '+t?.name, seen=r.saw.length ? called(r.saw[0]) : ''
    if (t) remember(t,whose+(r.storm ? ' was lost to the storm.' : ' was wrecked. '+(seen ? seen+' saw '+r.by+' do it.' : 'Nobody saw who did it.')))
    const wrecks=t && r.by ? homes.count(t.key,r.by) : 0, you=r.by===identity() ? 'you' : r.by
    if (wrecks===enough) remember(t,'Nobody here will stand for '+r.by+' any longer.')
    if (wrecks>=enough) gear.notice(t.name+' has turned on '+you+' · Build the homes back to make peace',game.now)
    else if (r.by) gear.notice(whose+' is wrecked · '+(wrecks===enough-1 ? 'One more and they will fight' : seen ? seen+' saw '+you : 'Nobody saw'),game.now)
  }})
  // A person's name from their place, or from their village and household.
  const called=id=>{
    const [key,slot]=id.split('/')
    return personAt(key,Number(slot || 0))
  }
  const homeOf=id=>{
    const [key,slot]=id.split('/'), t=slot && townAt(key)
    return homes.records[t ? key+'#'+slot%cottages(t).length : key]
  }
  // The wrecked home of someone else that this person watched a player ruin.
  function witnessed (id,name) {
    const found=Object.entries(homes.records).find(([,r])=>r.by===name && !r.mended && !r.sorry && r.saw.includes(id) && r!==homeOf(id))
    if (!found) return
    const [key,k]=found[0].split('#'), t=townAt(key)
    if (k===undefined) return called(key)
    const slot=t ? [0,1,2,3,4,5].find(i=>i%cottages(t).length===+k && !t.gone.includes(i)) : undefined
    if (slot!==undefined) return called(key+'/'+slot)
  }
  reset()
  function townName (key) {
    const h=hash(key)
    for (let k=0;;k++) {
      const name=front[(h+k)%front.length]+back[((h>>>8)+k)%back.length]
      if (!towns.some(t=>t.name===name)) return name
    }
  }
  // A household that lost its person stays empty. Their neighbor takes
  // over any promise they made.
  const home=(t,who)=>{
    const slot=households.indexOf(who)
    return slot>=0 && !t.gone.includes(slot)
  }
  function localFavor (t) {
    const f=favor(t)
    for (let k=0;k<6 && t.gone.includes(f.who);k++) f.who=(f.who+1)%6
    return f
  }
  function view () {
    const town=towns[selected] || towns[0]
    if (!town) return {near:false}
    return {town,near:alive(town) && inside(town,feet),job:request(town),favor:localFavor(town)}
  }
  // Names come from the place, so a village keeps its people when it is
  // found again and every player reads the same nameplate.
  // The starter village of older worlds keeps the smith and the engineer
  // its players already know.
  const personAt=(key,slot)=>!open && key==='village:13,15' ? elders[slot] : nameOf(hash(key),slot)
  const name=(t,slot=0)=>personAt(t.key,slot)
  const title=who=>villagers[who][1].toLowerCase()
  const nameAt=(place,who)=>personAt(place.key,place.kind==='village' ? households.indexOf(who) : 0)
  const tenant=place=>place.kind==='village' ? 0 : hermits[place.kind]
  function byKey (key) {
    const t=townAt(key)
    if (t) return asPlace(t)
    const [kind,at]=key.split(':'), [x,z]=at.split(',').map(Number)
    return places.near([x,0,z],1).find(place=>place.key===key) || {kind,x,y:0,z,key,stand:[x,0,z]}
  }
  // The nearest home of this kind of person that still stands. Villages
  // count before anyone has visited them.
  // The compass can wait a few frames for its answer, so while it asks every
  // search has a limit in milliseconds, the names in the story's text too.
  let patience
  function find (who,p=feet,except,limit=patience) {
    const kind=villagers[who][0]
    const id=who+'|'+(p[0]>>5)+','+(p[2]>>5)+'|'+except
    if (memo.has(id)) return memo.get(id)
    const lives=key=>{
      const t=kind==='village' && townAt(key)
      return !t || home(t,who)
    }
    let best=places.nearest(p,place=>place.kind===kind && place.key!==except && !gone(place.key) && lives(place.key),undefined,limit,kind==='village')
    if (best===null) return
    if (kind==='village') for (const t of towns) {
      if (alive(t) && t.key!==except && home(t,who) && (!best || flat(t,p)<flat(best,p))) best=asPlace(t)
    }
    if (memo.size>=96) memo.clear()
    memo.set(id,best)
    return best
  }
  function where (place,p=feet) {
    const t=townAt(place.key)
    const label=place.kind==='village' ? (t ? 'in '+t.name : 'in a village') : placeKinds[place.kind][1]
    if (t && inside(t,p) || flat(place,p)<40 && Math.abs(place.y-p[1])<24) {
      return place.kind==='village' ? 'here in '+(t?.name || 'this village') : 'right here, '+label
    }
    return label+', '+Math.round(flat(place,p))+'m away at X '+place.x+', Z '+place.z+
      (place.mouth ? '. Go in at X '+place.mouth[0]+', Z '+place.mouth[1]+' and follow the cave down to Y '+place.y : '')
  }
  const call=who=>{
    const place=find(who)
    return place ? nameAt(place,who)+' the '+title(who) : 'a '+title(who)
  }
  function locate (who) {
    const place=find(who)
    if (!place) return 'No '+title(who)+' lives within a day’s walk. Explore further out.'
    return nameAt(place,who)+' the '+title(who)+' is '+where(place)+'.'+(place.kind==='cave' ? '' : ' Visit by day.')
  }
  const resident=(t,slot)=>name(t,slot)+' the '+title(households[slot])+' is '+where(asPlace(t))+'.'
  // Every home a player is standing at, nearest first.
  function around (p) {
    const t=near(p)
    const list=places.near(p,40).filter(place=>place.kind!=='village' && !gone(place.key) && Math.abs(place.y-p[1])<24)
    if (t) list.push(asPlace(t))
    return list.sort((a,b)=>flat(a,p)-flat(b,p))
  }
  const hereAt=p=>around(p)[0]
  const present=(who,p)=>around(p).some(place=>place.kind===villagers[who][0] &&
    (place.kind!=='village' || home(townAt(place.key),who)))
  function routes (key) {
    const from=byKey(key), p=[from.x,from.y,from.z]
    const lone=places.nearest(p,place=>place.kind!=='village' && place.key!==key && !gone(place.key))
    return [find(0,p,key),lone].filter(Boolean).map(place=>({place,
      label:nameAt(place,tenant(place))+' the '+title(tenant(place))+', '+Math.round(flat(place,p))+'m away'}))
  }
  function address () {
    if (!letter) return 'You aren’t carrying a letter.'
    const place=byKey(letter.to)
    return 'The letter is for '+nameAt(place,tenant(place))+' the '+title(tenant(place))+', '+where(place)+'.'
  }
  function neighbors (key) {
    const lines=routes(key).map(({place})=>nameAt(place,tenant(place))+' the '+title(tenant(place))+' lives '+where(place)+'.')
    return lines.join(' ') || 'I don’t know of anyone nearby. Explore further out.'
  }
  const seek={stage:0,who:0,title:'The Hollow Bell',lead:'A broken bell rang by itself. A village smith knows more.',
    guide:'',goal:'Find a village.',ready:false,line:'',answers:['','']}
  const story=()=>towns.length ? bellScene(towns[0],game.quest,towns,call) : seek
  // What the compass should point at between other goals.
  function lead () {
    if (letter) {
      const place=byKey(letter.to)
      return {title:'Letter for '+nameAt(place,tenant(place)),p:place.stand}
    }
    patience=3
    const s=story(), place=s.answers && find(s.who)
    patience=undefined
    if (place) return {title:(s.ready?'Talk to ':'Find ')+nameAt(place,s.who)+' the '+title(s.who),p:place.stand}
  }
  const chat=conversation(game,view,{name,call,locate,resident,routes,address,neighbors,place:byKey,
    homeOf,witnessed,called,get letter(){return letter},get first(){return towns[0]}})
  // A letter never waits on someone who is gone. It goes to the next
  // person of the same kind.
  function reroute (key) {
    if (letter?.to!==key) return
    const from=byKey(key), p=[from.x,from.y,from.z]
    const next=from.kind==='village' ? find(0,p,letter.from) :
      places.nearest(p,place=>place.kind===from.kind && place.key!==letter.from && !gone(place.key))
    letter=next ? {...letter,to:next.key} : null
  }
  // Nobody stays where the ground has been blown away or the last
  // neighbor has died. Quests then look for the next such place, however far.
  function lose (key,text) {
    if (game.guest || gone(key)) return
    lost.push(key)
    if (lost.length>256) lost.shift()
    memo.clear()
    const t=townAt(key)
    if (t) {
      t.lost=true
      remember(t,'Everyone has left '+t.name+'.')
    }
    reroute(key)
    gear.notice((text || (t ? t.name+' is abandoned' : 'A home was lost'))+' · Your journal has a new lead',game.now)
    update()
  }
  function fallen (m) {
    if (game.guest) return
    if (m.place) return lose(m.place.key,m.name ? m.name+' the '+title(m.role)+' is gone' : '')
    const t=m.town, slot=m.resident
    if (!alive(t) || !(slot>=0 && slot<6) || t.gone.includes(slot)) return
    t.gone.push(slot)
    remember(t,'We lost '+name(t,slot)+'. The village is in mourning.')
    memo.clear()
    if (t.gone.length>=6) return lose(t.key)
    if (!slot) reroute(t.key)
    gear.notice(name(t,slot)+' the '+title(households[slot])+' is gone'+(slot%3 ? '' : ' · Your journal has a new lead'),game.now)
    update()
  }
  const folk=p=>places.near(p,34).filter(place=>place.kind!=='village' && !gone(place.key))
    .map(place=>({place,role:hermits[place.kind],name:personAt(place.key,0)}))
  const route=(t,i)=>{
    const list=cottages(t)
    return list[i%list.length]?.route
  }
  // Residents head to work in the morning and back to the market at
  // noon. Rejoin the nearest part of the walk after being pushed aside.
  function work (m) {
    // People who live alone wait at their own door.
    if (m.place) return [m.place.stand[0]+.5,m.place.stand[2]+.5]
    const {town:t,resident:i}=m
    const path=route(t,i)
    if (path) {
      let best=0, d=Infinity
      for (let j=0;j<path.length;j++) {
        const n=Math.hypot(m.p[0]-path[j][0],m.p[2]-path[j][1])
        if (n<d) { d=n;best=j }
      }
      const step=d<3 ? 4 : 0
      if (hour<12) return path[Math.min(best+step,path.length-1)]
      if (best>4) return path[Math.max(2,best-step)]
      // Get inside the four supports of the bell before spreading out.
      const angle=i*Math.PI/3
      return [t.x+.5+2*Math.sin(angle),t.z+.5+2*Math.cos(angle)]
    }
    if (hour<12) {
      const list=cottages(t)
      const s=list[i%list.length]
      if (s?.plan) {
        const [u,v]=s.plan.door, d=v+2
        return [s.x+[u,d,-u,-d][s.turn]+.5,s.z+[d,-u,-d,u][s.turn]+.5]
      }
      if (s) return [s.x+[0,5,0,-5][s.turn],s.z+[5,0,-5,0][s.turn]]
    }
    const angle=i*1.047+(hour>=15?.5:0)
    const r=hour<12?7:4
    return [t.x+r*Math.sin(angle),t.z+r*Math.cos(angle)]
  }
  // Make room for a new village by forgetting an abandoned one.
  function room () {
    if (towns.length<limit) return true
    const i=towns.findIndex((t,n)=>n && t.lost)
    if (i>0) towns.splice(i,1)
    return i>0
  }
  const grudge=t=>homes.foe(t.key)
  // The nearest village the player has found, to wake up in. Not one that is
  // after them.
  function refuge (p) {
    let best=null
    for (const t of towns) if (alive(t) && grudge(t)!==identity() && (!best || flat(t,p)<flat(best,p))) best=t
    // Home is nearer than any village found so far.
    return gen.home && best && flat(gen.home,p)<flat(best,p) ? null : best
  }
  function settle (x,y,z,key,now) {
    const town=found(x,y,z,townName(key),key)
    towns.push(town)
    remember(town,towns.length>1 ? 'We joined the road to '+towns[0].name+'.' : 'A traveler found our village.')
    gear.notice(town.name+(towns.length>1 ? ' joined the road' : ' · Tap someone to talk')+' · Open Town',now)
    update()
  }
  function tick (now,p,h) {
    feet=p;hour=h
    if (now<next) return
    next=now+500
    homes.tick(now,p,h<6 || h>=18)
    if (!game.guest) {
      // Limit site lookups to one explorer per check, including guests.
      const peers=game.coop?.players
      const slot=peers?.size ? scan%(peers.size+1) : 0
      const visitor=slot?[...peers.values()][slot-1].feet:p
      if ((open || visitor[1]>0 && visitor[1]<48) && !near(visitor)) {
        const c=gen.city?.(visitor[0],visitor[2]), id=c && 'city:'+c.x+','+c.z
        if (c && visitor[1]<c.y+45) {
          if (c.kind!==lair.id && Math.hypot(visitor[0]-c.x,visitor[2]-c.z)<50 && !gone(id) && !townAt(id) && room()) settle(c.x,c.y+1,c.z,id,now)
        } else if (open) {
          if (gen.market) {
            const s=gen.market(visitor[0],visitor[2]),key=s && 'village:'+s.x+','+s.z
            if (s && Math.abs(visitor[1]-s.y-1)<32 && !gone(key) && !townAt(key) && room()) settle(s.x,s.y+1,s.z,key,now)
          } else {
            const s=places.near(visitor,26).find(v=>v.kind==='village' && !gone(v.key) && !townAt(v.key) && Math.abs(visitor[1]-v.y)<16)
            if (s && room()) settle(s.x,s.y,s.z,s.key,now)
          }
        } else {
          const s=gen.site(Math.floor(visitor[0]),Math.floor(visitor[2]))
          // Mills, lodges and towers belong to the people who live alone.
          if (s && s.type===0 && !s.build && Math.abs(visitor[1]-s.y)<16 && !gone('village:'+s.x+','+s.z) &&
              Math.hypot(visitor[0]-s.x,visitor[2]-s.z)<14 && towns.every(t=>Math.hypot(t.x-s.x,t.z-s.z)>=80) && room()) {
            settle(s.x,s.y+1,s.z,'village:'+s.x+','+s.z,now)
          }
        }
      }
      scan++
      // Give the wrecked homes time to be counted.
      for (const [key,at] of shaken) if (now-at>25000) {
        shaken.delete(key)
        if (!homes.foe(key)) lose(key)
      }
      const living=towns.filter(alive)
      if (now>=nextDim) {
        nextDim=now+15000
        for (const t of living) if (t.festival) {
          t.festival--
          update()
        }
      }
      if (now>=nextGuard) {
        nextGuard=now+3000
        for (const a of living) if (a.level>=2) {
          const target=game.mobs.animals.find(m=>m.hostile && !m.grudge && !m.dead && range(a,m.p)<10)
          if (target) game.mobs.guard(target,now)
        }
      }
      save()
    }
    const town=near(p)
    if (town) selected=towns.indexOf(town)
  }
  function disaster (p,r) {
    if (game.guest) return
    for (const t of towns) {
      // The starter village of older worlds sits beside its own powder.
      if (alive(t) && range(t,p)<r+1 && (open || t!==towns[0])) {
        if (homes.cause(p,r)?.by) shaken.set(t.key,game.now)
        else lose(t.key)
      }
    }
    // A hermit stays beside a wrecked home. A vault that caves in has no beside.
    for (const place of places.near(p,r+2)) {
      if (place.kind==='cave' && Math.hypot(place.x-p[0],place.y-p[1],place.z-p[2])<r+1) {
        lose(place.key,personAt(place.key,0)+' the '+title(hermits[place.kind])+' has moved away')
      }
    }
  }
  function victory (p,actor) {
    const t=near(p)
    if (!t || !actor || game.guest) return
    t.defenses++
    remember(t,actor+' defended the road. The watch owes them a favor.')
    update()
  }
  // Each delivery fills one slot of the next building. The last building
  // starts a lantern festival, and so does every full round after it.
  function supply (t) {
    const [building,,needs]=projects[t.level]
    t.orders++
    if (++t.given<needs.length) return 'Delivery complete'
    t.given=0
    t.level=Math.min(4,t.level+1)
    if (t.level===4) t.festival=6
    remember(t,'The '+building.toLowerCase()+' is ready. Come and see!')
    return building+' ready'
  }
  // Story and letter choices happen wherever the right person lives.
  // Everything else belongs to the town the player is standing in.
  function decide (id,op,n,p,name) {
    if (!Number.isInteger(n)) return 'Visit the town first'
    let result,reward=0
    if (op==='bell') {
      const scene=story()
      if (!towns.length || !present(scene.who,p)) return 'Find '+call(scene.who)+' first'
      const answer=advanceBell(towns[0],scene,n,towns)
      if (!answer) return 'Check the next clue in Story'
      result=story().title+' · '+story().goal
      remember(towns[0],name+' said “'+answer+'”')
    } else if (op==='letter') {
      const here=hereAt(p)
      const road=here && routes(here.key)[n]
      if (letter) return 'Deliver the letter you carry first'
      if (!road) return 'Nobody here has a letter'
      letter={to:road.place.key,from:here.key}
      result='Letter for '+road.label
    } else if (op==='deliver') {
      if (!letter || !around(p).some(place=>place.key===letter.to)) return 'This letter is for someone else'
      const from=townAt(letter.from), here=near(p)
      letter=null
      sent++
      reward=2
      if (from) from.letters++
      if (here) remember(here,name+' brought a letter up the road.')
      result='Letter delivered · +2 gems'
    } else if (op==='home') {
      // Owning up to it, to a resident by their slot or to a hermit nearby.
      const t=towns[id], place=around(p).find(v=>v.kind!=='village')
      const who=n<6 ? t && inside(t,p) && t.key+'/'+n : place?.key
      const r=who && homeOf(who)
      if (!r || r.by!==name) return 'That isn’t yours to answer for'
      r.sorry=true
      result='You told '+called(who)+' the truth'
    } else {
      const t=towns[id]
      if (!Number.isInteger(id) || !alive(t) || !inside(t,p)) return 'Visit the town first'
      if (op==='favor') {
        const f=localFavor(t)
        if (f.code!==n || (f.active && !f.ready)) return 'Check the favor in Town'
        if (f.ready) {
          t.completed++
          t.favor=null
          result=f.title+' · +2 gems'
          reward=2
          remember(t,name+' kept a promise to '+personAt(t.key,f.who)+'.')
        } else {
          t.favor={key:f.key,before:f.progress}
          result=f.goal
          remember(t,name+' took on “'+f.title+'”.')
        }
      } else if (op==='supply' && supplies[n] && n===request(t)) {
        remember(t,name+' brought the '+supplies[n][0]+' we needed.')
        result=supply(t)+' · +1 gem'
      } else return 'The council has a new request'
    }
    update()
    save()
    return {result,reward}
  }
  function complete (reply) {
    if (!pending || pending.ticket!==reply.ticket) return
    const {cost,respond}=pending
    pending=null
    let text=reply.error || reply.result
    if (!reply.error && cost) {
      if (gear.spend(cost)) gear.gem(game.now,0)
      else text='Supplies no longer in pack'
    }
    if (!reply.error && reply.reward===2 && !cost) {
      gear.gem(game.now,0)
      gear.gem(game.now,0)
    }
    gear.notice(text,game.now)
    gear.version++
    if (respond) {
      respond(!!reply.error,text)
      return
    }
    if (game.guest) {
      gear.result=text
      api.onReply?.(text)
    }
    return text
  }
  function action (op,n,respond) {
    const roaming=op!=='favor' && op!=='supply'
    if (!roaming && !view().near) return 'Visit the town first'
    if (pending && performance.now()-pending.at<5000) return 'Waiting for the council'
    if (!gear.survival && op!=='home') return 'Switch to Survival to help'
    const cost=op==='supply' && supplies[n][1]
    if (cost && Object.entries(cost).some(([k,v])=>!(gear.stats[k]>=v))) return 'Bring '+costText(cost)
    pending={respond,cost,ticket:++ticket,at:performance.now()}
    if (game.guest) {
      game.coop.council({id:selected,op,n,ticket})
      return 'Sent to the council'
    }
    const reply=decide(selected,op,n,feet,identity())
    return complete(typeof reply==='string'?{ticket,error:reply}:{ticket,...reply})
  }
  const atlasRows=()=>towns.map(a=>['🗺',a.name,a.lost ? 'Abandoned after a blast' :
    'X '+a.x+' Z '+a.z,a.lost ? 'Empty' : inside(a,feet) ? 'Here' : 'On the road'])
  function rows () {
    const {town:t,job,favor:f}=view()
    if (!t) return [['🧭','No village found yet',locate(0),'Explore']]
    if (t.lost) return [['🏚',t.name+' is empty','The square was blown up and everyone left. '+locate(0),'Abandoned'],...atlasRows()]
    const [item,cost,where]=supplies[job]
    const [building,effect,needs]=projects[t.level]
    const list=[
      ['📦','Deliver '+item,where+' Earn 1 gem.',costText(cost),()=>action('supply',job)],
      ['🔨','Next: '+building,effect,t.given+'/'+needs.length+' deliveries'],
      ['✉',f.title,f.goal+' '+resident(t,f.who),(f.ready?'Report to ':f.active?'Helping ':'Ask ')+name(t,f.who)]
    ]
    for (const [title,about] of projects.slice(0,t.level)) list.push(['🏠',title,about,'✓ Built'])
    list.push(...atlasRows())
    for (const text of t.news) list.push(['📜','Village news',text,''])
    return list
  }
  const sound=t=>t && [t.x,t.y,t.z].every(Number.isFinite) && [0,1,2,3,4].includes(t.level) &&
    typeof t.name==='string' && [t.path,t.news,t.gone].every(Array.isArray)
  // Tall worlds once had villages wall to wall. One that isn't there any more
  // is forgotten, but the first one's story goes on in the nearest that is.
  function resettle () {
    if (!gen.squares) return
    const there=key=>{
      const {x,z}=byKey(key)
      return key.startsWith('city') || places.near([x,0,z],1).some(p=>p.key===key)
    }
    const [first,...rest]=towns
    towns=rest.filter(t=>there(t.key))
    if (!first) return
    const v=!there(first.key) && places.nearest([first.x,0,first.z],p=>!gone(p.key) && !townAt(p.key),undefined,undefined,true)
    if (v) Object.assign(first,{x:v.x,y:v.y,z:v.z,key:v.key,lost:false,gone:[]})
    towns.unshift(first)
    if (letter && ![letter.to,letter.from].every(there)) letter=null
  }
  const api={locate,resident,name,call,find,lead,folk,fallen,gone,address,favor:localFavor,route,work,story,tick,rows,view,action,decide,complete,reset,save,disaster,victory,near,chat,homes,grudge,
    market:open ? null : [13,9,15],
    bind(data,write) {
      persist=write
      if (!data?.towns || !(data.towns.length || open)) return
      towns=data.towns.map(tidy)
      lost=data.lost||[]
      letter=data.letter||null
      sent=data.sent||0
      homes.receive(data.homes)
      resettle()
      memo.clear()
    },
    receive(data) {
      const list=Array.isArray(data) ? data : data?.towns
      if (!Array.isArray(list) || list.length>limit || !(list.length || open) || !list.every(sound)) return
      towns=list.map(tidy)
      if (!Array.isArray(data)) {
        homes.receive(data.homes)
        lost=Array.isArray(data.lost) ? data.lost.filter(k=>typeof k==='string').slice(-256) : []
        const mail=data.letter
        letter=mail && typeof mail.to==='string' && typeof mail.from==='string' ? {to:mail.to,from:mail.from} : null
      }
      memo.clear()
      gear.version++
    },
    get shared(){return {towns,lost,letter,homes:homes.records}},get letter(){return letter},get sent(){return sent},
    refuge,get version(){return version},get towns(){return towns}}
  return api
}
