import assert from 'node:assert/strict'
import { makeForecast } from '../libs/forecast.js'
import { makeWeather, snowLine, throwOut, throwUp } from '../libs/weather.js'
import { weatherView, weatherBoxes } from '../libs/weather-view.js'
import { makeBlast, craterFall } from '../libs/blast.js'
import { makePlayer } from '../libs/player.js'
import { makeDay } from '../libs/day.js'
import { blocks } from '../libs/blocks.js'
import { maskSize } from '../libs/height.js'
import { makeHowl,howlSeconds,howlRate } from '../libs/weather-audio.js'
import { realmX } from '../libs/realm-place.js'

// The calendar: rain every 3 to 5 days, storms every 4 to 6, a tornado only
// in a storm and never within five days of the last one.
let tornadoes = 0, storms = 0
for (const seed of ['craft','a','b','8494d654','lantern','77','zz']) {
  const { at,events } = makeForecast(seed)
  assert.deepEqual(makeForecast(seed).events,events)
  for (const [kind,lo,hi] of [['rain',3,5],['storm',4,6]]) {
    const days = events.filter(e=>e.kind===kind).map(e=>e.day)
    days.push(days[0]+28)
    for (let i=1;i<days.length;i++) assert.ok(days[i]-days[i-1]>lo-.02 && days[i]-days[i-1]<hi+.02,seed+' '+kind+' '+(days[i]-days[i-1]))
  }
  const wild = events.filter(e=>e.twister).map(e=>e.day)
  assert.ok(wild.length)
  storms += events.filter(e=>e.kind==='storm').length
  tornadoes += wild.length
  wild.push(wild[0]+28)
  for (let i=1;i<wild.length;i++) assert.ok(wild[i]-wild[i-1]>=5-.02,seed+' tornado '+(wild[i]-wild[i-1]))
  assert.equal(at(8).kind,'clear','a new world starts dry')
  let seen = 0
  for (let h=0;h<28*24;h+=.1) {
    const f = at(h)
    if (f.twister) { seen++; assert.equal(f.kind,'storm') }
    assert.deepEqual(at(h+28*24).kind,f.kind)
  }
  assert.ok(seen>10)
  // Everything that starts was announced: a full minute for rain and storms,
  // half a minute for a tornado, counting down to the moment itself.
  const clock = makeForecast(seed)
  let told = '', was = {kind:'clear',twister:0}, count = 0, before
  for (let h=0;h<28*24;h+=1/30) {
    const f = at(h), a = clock.alert(h)
    if (f.twister && !was.twister) { assert.ok(before?.kind==='tornado' && before.seconds<=2 && told==='tornado'); count++ }
    // Rain left over when a storm ends is already falling.
    else if (f.kind!=='clear' && f.kind!==was.kind && !(was.kind==='storm' && f.kind==='rain')) {
      assert.ok(before?.kind===f.kind && before.seconds<=2,seed+' '+f.kind+' '+JSON.stringify(before))
      count++
    }
    if (a && a.kind!==before?.kind) {
      if (before===undefined) assert.ok(a.seconds>=(a.kind==='tornado' ? 29 : 59),a.kind+' '+a.seconds)
      told = a.kind
    }
    before = a
    was = f
  }
  assert.ok(count>=10)
}
assert.ok(tornadoes>=storms*.4)

// Clouds darken the day, and a storm more than rain.
const day = makeDay(12)
const glow = gloom => { day.update(0,12,false,gloom); return day.tint[0]+day.tint[1]+day.tint[2]+day.fog[0]+day.fog[1]+day.fog[2] }
assert.ok(glow(0)>glow(.6) && glow(.6)>glow(.95))

// A tornado turns the sky green, by day and by night.
for (const hour of [0,12]) {
  const sky = makeDay(hour)
  sky.update(0,hour,false,.95,0,0)
  assert.ok(sky.fog[2]>=sky.fog[1],'a storm is grey')
  sky.update(0,hour,false,.95,0,1)
  assert.ok(sky.fog[1]>sky.fog[0]*1.3 && sky.fog[1]>sky.fog[2]*1.3,'green at '+hour)
}

// The howl: deep and steady, with no beat, no click where it loops and no
// clipping. Its loudness only ever drifts.
{
  let dice = 5
  const making = makeHowl(()=>(dice = dice*16807%2147483647)/2147483647)
  let data, slices = 0
  while (!data) { data = making.next().value; slices++ }
  assert.ok(slices>100 && slices<400,'made within a few seconds, '+slices)
  const n = data.length
  assert.equal(n,howlRate*howlSeconds)
  let peak = 0, step = 0, sum = 0
  for (let i=0;i<n;i++) {
    peak = Math.max(peak,Math.abs(data[i]))
    sum += data[i]**2
    if (i) step = Math.max(step,Math.abs(data[i]-data[i-1]))
  }
  assert.ok(peak<=.951 && Math.sqrt(sum/n)>.1,'loud but not clipped')
  assert.ok(Math.abs(data[0]-data[n-1])<=step)
  // Above the rumble, no half second is much louder than the one before.
  const loud = [], part = howlRate/2
  for (let i=1;i<n;i++) loud[Math.floor(i/part)] = (loud[Math.floor(i/part)] || 0)+(data[i]-data[i-1])**2
  loud.forEach((v,i)=>{ const r = Math.sqrt(v/loud.at(i-1)); assert.ok(r<1.8 && r>.55,'steady '+i+' '+r) })
}

// Ground from a height function, with anything else set by hand.
function stage (height,forced,{survival=true,top=blocks.grass,live=false,land}={}) {
  const cells = new Map(), key = (...p)=>p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<height(x,z) ? y===height(x,z)-1 ? top.index : blocks.dirt.index : -1)
  const wood = new Set([blocks.oakLog.index,blocks.oakPlanks.index,blocks.leaves.index])
  const world = { edits:[],loaded:(x)=>Math.abs(x)<70 || Math.abs(x-realmX)<70,solid:(x,y,z)=>y<0 || at(x,y,z)>=0,kindAt:at,
    roof (x,z) { for (let y=63;y>=0;y--) if (at(x,y,z)>=0) return y+1; return 0 },
    flammable:(x,y,z)=>wood.has(at(x,y,z)),
    melt:(x,y,z)=>{ cells.set(key(x,y,z),-1); world.edits.push([x,y,z,0]) },
    place:(x,y,z,kind,turn)=>{ cells.set(key(x,y,z),kind); world.edits.push([x,y,z,0,kind,turn]) } }
  // Creatures look for ground in the real column masks. Here it is flat.
  const mask = new Uint32Array(maskSize), kinds = new Uint8Array(96*256).fill(blocks.grass.index+1)
  mask.fill(255,0,256)
  const column = {kinds,occupancy:mask,fuel:new Uint32Array(maskSize).fill(~0)}
  if (live) world.columns = {get:()=>column,values:()=>[column],has:()=>true}
  const set = (x,y,z,b)=>cells.set(key(x,y,z),b ? b.index : -1)
  let rolls = 7, heard
  const random = () => (rolls = (rolls*16807)%2147483647)/2147483647
  const game = makeBlast(world)
  if (game.gear.survival!==survival) game.gear.toggleMode(0)
  const weather = game.weather = makeWeather(game,world,'test',{forced,random,land,ambience:(...a)=>{ heard = a }})
  const feet = [.5,height(0,0),.5], eye = [.5,feet[1]+1.62,.5]
  let now = 1000
  return { game,world,weather,set,at,feet,eye,get now () { return now },get heard () { return heard },
    run (seconds,each) {
      for (let i=0;i<seconds*30;i++) {
        now += 1000/30
        // The harness applies its edits at once, the way the worker would.
        for (const [x,y,z,r,kind] of world.edits.splice(0)) if (!r) cells.set(key(x,y,z),kind ?? -1)
        weather.sense(now/30000,now)
        game.update(now,null,feet,eye)
        weather.update(now,feet)
        each?.()
      }
    } }
}
const slope = (x,z) => Math.max(3,Math.min(23,12-Math.floor(x/3)))

// Rain makes no real water on a hillside. See tests/puddles.mjs.
let t = stage(slope,'rain')
t.run(20)
assert.equal(t.game.liquids.cells.size,0)
// Nothing spawned and the ground is untouched.
assert.equal(t.game.mobs.animals.length,0)

// Rain puts out a burning tree but not lava. Running water turns lava to stone.
t = stage(slope,'rain')
for (let y=13;y<17;y++) t.set(-3,y,6,blocks.oakLog)
t.set(-3,17,6,blocks.leaves)
for (const x of [20,21,22]) for (let y=5;y<9;y++) t.set(x,y,20,blocks.oakPlanks)
t.run(1)
t.game.apply('fire',[-3,14,6],[-2,14,6])
t.game.apply('pour',[-14,slope(-14,0),0],'lava')
assert.ok(t.game.flames.size>0)
t.run(3)
assert.equal(t.game.flames.size,0)
assert.equal(t.game.liquids.get(-14,slope(-14,0),0)?.type,'lava','rain leaves lava alone')
t = stage(slope,undefined)
t.run(.1)
const path = Array.from({length:12},(_,i)=>[-9+i,slope(-9+i,0),0])
// Beside the stream, level with it, a spill of lava creeps closer.
const [a,b,c] = path[2]
for (let i=0;i<3;i++) t.game.apply('pour',[a,b,c+2],'lava')
for (const p of path) t.game.liquids.trickle(...p,3,0)
t.run(4)
let hard = 0
for (let i=-4;i<=6;i++) for (let j=-2;j<=5;j++) for (let y=b-3;y<=b+1;y++) if (t.at(a+i,y,c+j)===blocks.basalt.index) hard++
assert.ok(hard>0,'flowing lava hardens beside a stream')
// Under a roof a fire keeps burning.
t = stage(()=>8,'rain')
for (let x=2;x<7;x++) for (let z=2;z<7;z++) t.set(x,13,z,blocks.stone)
t.set(4,8,4,blocks.oakLog)
t.run(1)
t.game.apply('fire',[4,8,4],[4,9,4])
t.run(1.2)
assert.equal(t.game.flames.size,1)

// On a mountain the ground turns to snow and ponds to ice.
t = stage(()=>snowLine+4,'rain',{top:blocks.stone})
for (let x=-9;x<9;x++) for (let z=4;z<16;z++) {
  t.set(x,snowLine+3,z,null)
  t.game.liquids.pour(x,snowLine+3,z,'water')
}
t.run(60)
let snow = 0, ice = 0
for (let x=-36;x<36;x++) for (let z=-36;z<36;z++) {
  const k = t.at(x,snowLine+3,z)
  if (k===blocks.snow.index) snow++
  if (k===blocks.ice.index) ice++
}
assert.ok(snow>50 && ice>3,'snow '+snow+' ice '+ice)

// Lightning: crystal on stone, and on soil a chest, wraiths or nothing.
t = stage(()=>8,'storm',{live:true})
t.run(.1)
t.set(12,7,0,blocks.granite)
assert.equal(t.weather.strike(12,0),'crystal')
assert.equal(t.at(12,7,0),blocks.crystal.index)
assert.equal(t.weather.strike(12,5,.04),'treasure')
assert.equal(t.at(12,8,5),blocks.treasure.index)
assert.equal(t.weather.strike(12,-5,.9),'nothing')
t.set(9,8,9,blocks.oakPlanks)
assert.equal(t.weather.strike(9,9,.04),'nothing','a building is only struck')
assert.equal(t.weather.bolts.length,4)
assert.equal(t.weather.strike(14,14,.3),'wraiths')
const ghosts = t.game.mobs.animals.filter(m=>m.ghost)
assert.ok(ghosts.length && ghosts.every(m=>m.hostile && m.loot===1))
assert.ok(t.weather.flash(t.now)>.9 && t.weather.flash(t.now+500)===0)
// A chest is a rare find: one strike in twenty on soil.
{
  const s = stage(()=>8,'storm',{live:true})
  s.run(.1)
  let chests = 0
  for (let i=0;i<400;i++) if (s.weather.strike(-30+i%20*3,-30+Math.floor(i/20)*3)==='treasure') chests++
  assert.ok(chests>=8 && chests<=34,chests+' chests in 400 strikes')
}
// Strikes keep their distance from people.
let close = Infinity, many = 0, last
t.run(120,()=>{ const b = t.weather.bolts.at(-1); if (b && b!==last) { last = b; many++; close = Math.min(close,Math.hypot(b.p[0]-.5,b.p[2]-.5)) } })
assert.ok(many>=7 && many<=22 && close>=6,many+' strikes, nearest '+close)

// A tornado rips up a wooden house and a tree, throws people and creatures,
// and leaves bare ground alone.
t = stage(()=>8,'tornado',{survival:false,live:true})
for (let x=-20;x<=20;x+=5) for (let z=-20;z<=20;z+=5) if (x || z) for (let y=8;y<13;y++) t.set(x,y,z,y<12 ? blocks.oakLog : blocks.leaves)
const count = () => { let n = 0; for (let x=-20;x<=20;x+=5) for (let z=-20;z<=20;z+=5) for (let y=8;y<13;y++) if (t.at(x,y,z)>=0) n++; return n }
const before = count()
let tossed = false
let far = 0, start, pulled = false, lifted = false
t.run(100,()=>{
  const w = t.weather.twister
  if (!w) return
  start ??= [...w.p]
  far = Math.max(far,Math.hypot(w.p[0]-start[0],w.p[2]-start[2]))
  // Stand in its way to be thrown.
  if (!pulled) { t.feet[0] = w.p[0]+1; t.feet[2] = w.p[2]; t.eye[0] = t.feet[0]; t.eye[2] = t.feet[2] }
  if (t.game.gear.pull) pulled = true
  const m = t.game.mobs.animals[0]
  if (m && !tossed) { m.p[0] = w.p[0]+1; m.p[2] = w.p[2]; if (m.caught) tossed = true }
  if (t.game.gear.toss) lifted = true
})
assert.ok(far>20,'it travels '+far)
assert.ok(count()<before,'trees torn '+before+' to '+count())
assert.ok(pulled && lifted,'throws people')
assert.ok(tossed,'throws creatures')
for (let x=-30;x<30;x++) for (let z=-30;z<30;z++) assert.ok(t.at(x,7,z)>=0,'the ground holds')

// It catches a flyer from ten blocks off, high up the funnel, and in Creative.
// Outside that the wind only drags them in. A roof still shelters.
for (const [off,up,held,over] of [[9,0,true],[9,40,true],[14,0,false],[9,80,false],[9,0,true,'leaves'],[9,0,false,'oakPlanks']]) {
  t = stage(()=>8,'tornado',{survival:false,live:true})
  let grabbed = 0, thrown = false, wind = 0
  t.run(20,()=>{
    const w = t.weather.twister
    if (!w || thrown) return
    if (!grabbed) { t.feet[0] = t.eye[0] = w.p[0]+off; t.feet[2] = t.eye[2] = w.p[2]; t.feet[1] = w.p[1]+up; t.eye[1] = t.feet[1]+1.62
      if (over) t.set(Math.floor(t.feet[0]),12,Math.floor(t.feet[2]),blocks[over]) }
    if (t.game.gear.pull) { grabbed ||= t.now; assert.ok(t.game.gear.grounded,'out of flight') }
    if (t.game.gear.toss) { thrown = true; assert.ok(t.now-grabbed>1500) }
    wind = Math.min(wind,t.game.mobs.stats.current?.[0] ?? 0)
  })
  assert.equal(!!grabbed && thrown,held,'caught at '+off+', '+up+' '+over)
  if (off===14) assert.ok(wind<-1,'dragged '+wind)
}

// Rain keeps every creature away. A storm keeps animals away and lets
// monsters out, even at noon.
for (const [forced,animals,monsters] of [[undefined,true,false],['rain',false,false],['storm',false,true]]) for (const night of [false,true]) {
  if (night && forced==='storm') continue
  t = stage(()=>8,forced,{live:true})
  t.game.night = night
  t.run(4)
  const wild = t.game.mobs.animals
  assert.equal(wild.some(m=>!m.hostile),animals && !night,forced+' animals')
  assert.equal(wild.some(m=>m.hostile),monsters || (night && !forced),forced+' monsters '+night)
}

// Lightning around a tornado explodes and lights fires the rain can't put out
// at once. It stays clear of people, and the fires do go out.
t = stage(()=>8,'tornado',{live:true,survival:false})
for (let x=-40;x<=40;x+=3) for (let z=-40;z<=40;z+=3) if (Math.hypot(x,z)>6) for (let y=8;y<12;y++) t.set(x,y,z,blocks.oakLog)
const blasts = [], explode = t.game.explode
// The tornado's wreckage explodes as well, in its own style.
t.game.explode = (p,at,r,...more) => { if (more.at(-1)==='fire') blasts.push({p,r,near:Math.hypot(p[0]-t.feet[0],p[2]-t.feet[2]),off:Math.hypot(p[0]-t.weather.twister.p[0],p[2]-t.weather.twister.p[2])}); explode(p,at,r,...more) }
let fires = 0
t.run(25,()=>{ if (blasts.length) fires = Math.max(fires,t.game.flames.size) })
assert.ok(blasts.length>=4 && blasts.length<=13,blasts.length+' blasts')
assert.ok(blasts.every(b=>b.r===2 && b.near>=7 && b.off<18))
assert.ok(fires>0,'fires')

// A thrown body: up from ten blocks or so, over in an arc, then a normal fall.
{
  const gear = { toss:[throwOut,throwUp,0] }, body = makePlayer((x,y)=>y<8,0,17,0)
  let top = 0, landing
  for (let i=0;i<300 && !landing;i++) { landing = body.move(1/60,0,0,false,null,1.62,false,undefined,false,false,gear); top = Math.max(top,body.feet[1]) }
  assert.ok(top>30 && body.feet[0]>90 && body.feet[0]<130,[top,body.feet[0]].join())
  assert.ok(landing.thrown && landing.fall>craterFall && landing.fall<32,'a small crater '+landing.fall)
  assert.equal(gear.toss,null)
  // The next fall is an ordinary one.
  body.feet[1] = 20
  landing = undefined
  for (let i=0;i<300 && !landing;i++) landing = body.move(1/60,0,0,false,null,1.62,false,undefined,false,false,gear)
  assert.equal(landing.thrown,false)
  // A wall in the way is a crash, and ends it.
  const wall = makePlayer((x,y)=>y<8 || x>30,0,17,0)
  gear.toss = [throwOut,throwUp,0]
  landing = undefined
  for (let i=0;i<300 && !landing;i++) landing = wall.move(1/60,0,0,false,null,1.62,false,undefined,false,false,gear)
  assert.ok(landing.crash && landing.thrown && !gear.toss)
  // Flying off ends the throw.
  gear.toss = [20,20,0]
  body.move(1/60,0,0,false,0,1.62,false,undefined,false,false,gear)
  assert.equal(gear.toss,null)
}

// A creature is lifted, thrown far and hurt by the landing.
t = stage(()=>8,'tornado',{live:true,survival:false})
let prey, from, high = 0, landed
t.run(60,()=>{
  const w = t.weather.twister
  // Near enough that the throw doesn't carry it out of the simulated area.
  if (!w || landed || (!from && Math.hypot(w.p[0]-t.feet[0],w.p[2]-t.feet[2])>16)) return
  prey ??= t.game.mobs.animals.find(m=>!m.aquatic && !m.dead)
  if (!prey) return
  prey.hp = Math.max(prey.hp,9)
  if (!from && !prey.caught) { prey.p[0] = w.p[0]+1; prey.p[1] = 8; prey.p[2] = w.p[2] }
  if (prey.caught) from = [...prey.p]
  if (from) high = Math.max(high,prey.p[1])
  // Follow, so it stays in the simulated area.
  if (from) { t.feet[0] = t.eye[0] = prey.p[0]+13; t.feet[2] = t.eye[2] = prey.p[2] }
  if (from && prey.peak===undefined) landed = {far:Math.hypot(prey.p[0]-from[0],prey.p[2]-from[2]),hurt:prey.hurt>t.now-200}
})
assert.ok(landed && high>18 && landed.far>12 && landed.hurt,JSON.stringify({landed,high}))

// The howl swells as a tornado nears, drops indoors and stops with it.
t = stage(()=>8,undefined)
t.game.coop = { hosting:false,players:new Map() }
t.run(.1)
assert.equal(t.heard[1],0)
const listen = x => { t.weather.receive({weather:'tornado',twister:[x,8,0]}); t.run(1); return t.heard[1] }
const far60 = listen(60), near30 = listen(30), near5 = listen(5)
assert.ok(far60>0 && near30>far60*2 && near5>near30*1.5,[far60,near30,near5].join())
assert.equal(t.heard[2],true)
t.set(0,12,0,blocks.stone)
t.run(.1)
assert.equal(t.heard[2],false)
assert.ok(t.weather.green>.5)
t.weather.receive({})
t.run(20)
assert.ok(t.heard[1]===0 && t.weather.green<.01)

// Underground and in the glowing forest there is no weather to feel.
t = stage(()=>8,'storm',{live:true})
t.feet[0] = t.eye[0] = realmX+.5
t.run(30)
assert.equal(t.weather.bolts.length+t.game.puddles.columns.size,0)

// A guest changes nothing and follows the host's tornado.
t = stage(slope,undefined)
t.game.coop = { hosting:false,players:new Map() }
t.run(.1)
t.weather.receive({weather:'tornado',twister:[20,8,0]})
t.run(1)
assert.equal(t.weather.kind,'storm')
assert.deepEqual(t.weather.twister.p.map(Math.round),[20,8,0])
t.run(2)
assert.equal(t.weather.twister,null,'it goes when the host stops sending it')
t.weather.receive({weather:'hail'})
t.weather.receive({weather:'rain',twister:['x',0,0]})
t.run(5)
assert.equal(t.world.edits.length+t.game.liquids.cells.size,0)

// The drawing stays inside its share of the batch.
let boxes = 0
const busy = { power:1,kind:'storm',formAt:()=>'rain',roof:()=>8,bolts:[0,1,2,3].map(i=>({p:[i,8,9],at:1000,seed:i})),twister:{p:[9,8,9],born:0} }
weatherView((...b)=>{ boxes++; assert.ok(b.every(Number.isFinite)) },busy,[0,10,0],1100)
assert.ok(boxes>200 && boxes<=weatherBoxes,boxes+' of '+weatherBoxes)
weatherView(()=>assert.fail('dry'),{power:0,kind:'clear',formAt:()=>'rain',roof:()=>8,bolts:[],twister:null},[0,10,0],1100)
assert.equal(makeForecast('a','storm').alert(8),undefined)
// High water freezes in any weather, and again after somebody melts it. Low
// water stays open, and so does water beside lava or under a roof.
{
  const y = snowLine+3
  t = stage(x=>x<20 ? snowLine+4 : 9,undefined,{top:blocks.stone})
  for (const [x,z] of [[5,5],[10,5],[15,5]]) t.set(x,y,z,null)
  t.set(25,8,5,null)
  t.run(.1)
  t.game.liquids.pour(5,y,5,'water')
  t.game.liquids.pour(15,y,5,'water')
  t.game.liquids.pour(25,8,5,'water')
  t.set(15,y+3,5,blocks.stone)
  t.run(8)
  assert.equal(t.at(5,y,5),-1,'not at once')
  t.run(28)
  assert.equal(t.at(5,y,5),blocks.ice.index)
  assert.equal(t.at(15,y,5),-1,'sheltered')
  assert.equal(t.at(25,8,5),-1,'low')
  assert.ok(t.game.apply('fire',[5,y,5],[5,y+1,5])===undefined)
  t.run(.2)
  assert.equal(t.at(5,y,5),-1)
  assert.equal(t.game.liquids.get(5,y,5)?.type,'water')
  t.run(36)
  assert.equal(t.at(5,y,5),blocks.ice.index,'it comes back')
}

// Weather is local. A front fades out smoothly at its edge, neighbors have
// weather of their own, and everybody works out the same.
{
  const f = makeForecast('craft'), g = makeForecast('craft')
  let wet = 0, apart = 0, step = 0, asked = 0
  for (let h=0;h<28*24;h+=1.3) for (const x of [0,900,-2400]) {
    const a = f.at(h,x,300), b = f.at(h,x+3000,300)
    assert.deepEqual(a,g.at(h,x,300))
    asked++
    if (a.power>.5) { wet++; if (b.power<.1) apart++ }
    step = Math.max(step,Math.abs(a.power-f.at(h,x+2,300).power))
  }
  assert.ok(wet>asked*.03 && wet<asked*.3,'wet '+wet+' of '+asked)
  assert.ok(apart>wet*.6 && step<.05,'soft edges '+step)
  // From outside, a storm shows on its side of the sky.
  const s = makeForecast('craft','storm',[0,0]), far = s.distant(8,350,0)
  assert.ok(far && far[0]<-.9 && far[3]>.5,String(far))
  assert.equal(s.at(8,100,0).power,1)
  assert.equal(s.at(8,350,0).power,f.at(8,350,0).power)
}
// Fly far from a tornado and the sky clears. Come back and it is still there.
{
  t = stage(()=>8,undefined,{live:true,survival:false})
  t.run(.1)
  t.weather.set('tornado',0)
  t.run(12)
  const w = t.weather
  assert.ok(w.twister && w.green>.8 && w.gloom>.9 && w.shared().over.join()==='1,1',[w.green,w.gloom,w.shared().over].join())
  // Every sign goes with a funnel in sight, over loaded ground or not.
  w.twister.p[0] = 150
  t.run(3)
  assert.ok(w.twister && w.green>.5 && t.heard[1]>0 && /1[4-7]0 blocks/.test(w.alert.text),w.alert?.text)
  t.game.viewYaw = -Math.PI/2
  assert.match(w.alert.text,/↑/,'facing it')
  t.game.viewYaw = 0
  assert.match(w.alert.text,/→/)
  const f = makeForecast('test')
  let dry = 420
  while ([.4,.8,1.2].some(h=>f.at(h,dry,0).power)) dry += 20
  t.feet[0] = t.eye[0] = dry
  t.run(20)
  assert.ok(w.power===0 && w.gloom===0 && w.green<.05 && !w.alert && w.kind==='clear',[w.power,w.gloom,w.green,w.kind].join())
  assert.ok(t.heard[0]===0 && t.heard[1]===0,'quiet')
  assert.equal(w.choice,'natural')
  assert.equal(w.calmAt([dry,8,0]),false)
  t.feet[0] = t.eye[0] = .5
  t.run(6)
  assert.ok(w.gloom>.9 && w.choice==='tornado',w.gloom+w.choice)
}
// One player can stand in rain while another has sun. Fire tells them apart.
{
  t = stage(()=>8,undefined,{survival:false})
  t.run(.1)
  const w = t.weather
  w.receive({weather:'rain',over:[-280,0]})
  t.run(.1)
  assert.ok(w.wetAt(-60,0) && !w.wetAt(60,0))
  for (const x of [-60,60]) { t.set(x,8,0,blocks.oakLog); t.game.apply('fire',[x,8,0],[x,9,0]) }
  t.game.coop = {hosting:true,players:new Map([['g',{survival:false,feet:[-60,8,4],eye:[-60,9,4]}]])}
  t.run(1.2)
  assert.equal([...t.game.flames.values()].map(f=>f.p[0]).join(),'60')
  assert.equal(w.power,0,'dry for the host')
  w.receive({weather:'rain',over:['x',0]})
  t.run(.1)
  assert.ok(w.wetAt(60,0),'an older host names no place')
}

// Creative sets the weather. A choice waits a moment, so passing one by is
// harmless, and the forecast returns with Survival.
{
  t = stage(()=>8,undefined,{live:true,survival:false})
  const w = t.weather, gear = t.game.gear
  t.run(.1)
  assert.equal(gear.weather,w)
  for (let i=0;i<4;i++) w.cycle()
  assert.equal(w.choice,'tornado')
  t.run(.5)
  assert.equal(w.kind,'clear')
  w.cycle(); w.cycle(); w.cycle()
  assert.equal(w.choice,'rain')
  t.run(2)
  assert.equal(w.kind,'rain')
  assert.ok(w.power>0 && w.power<.5,'comes on gently '+w.power)
  t.run(3)
  assert.equal(w.power,1)
  assert.equal(w.shared().weather,'rain')
  gear.toggleMode(t.now)
  t.run(.2)
  assert.equal(w.choice,'natural')
  w.cycle()
  assert.equal(w.choice,'natural','not in Survival')
  // A guest's choice lasts while they are here and in Creative.
  const guest = {survival:false,feet:[3,8,3],eye:[3,9.6,3]}
  t.game.coop = {hosting:true,players:new Map([['g',guest]])}
  w.set('storm','g')
  t.run(4)
  assert.equal(w.kind,'storm')
  w.set('hail','g')
  assert.equal(w.choice,'storm')
  t.game.coop.players.clear()
  t.run(.2)
  assert.equal(w.choice,'natural')
  // As a guest it asks the host.
  const sent = []
  gear.toggleMode(t.now)
  t.game.coop = {hosting:false,players:new Map(),weather:n=>sent.push(n)}
  w.cycle()
  t.run(2)
  assert.deepEqual(sent,['clear'])
  assert.equal(w.choice,'clear')
  w.receive({weather:'clear'})
  assert.equal(w.choice,'clear')
}

// What falls depends on the land: snow, dust and ash each do their own thing.
{
  const names = ['snows','dunes','cinder','meadow'], strip = x => ({ id:names[Math.max(0,Math.min(3,Math.floor((x+60)/30)))] })
  for (const [id,label,said] of [['snows','Blizzard',/shoves/],['dunes','Dust storm',/glass/],['cinder','Ash storm',/lightning/],['meadow','Thunderstorm',/lightning/]]) {
    t = stage(()=>8,'storm',{live:true,survival:false,land:()=>({id})})
    t.run(6)
    const w = t.weather
    assert.equal(w.label,label)
    assert.match(t.game.gear.message,said)
    assert.ok(id==='meadow' ? w.thick===0 : w.thick>.01 && w.cast[w.form]===1,id+' '+w.thick)
    assert.equal(w.wetAt(5,5),id==='snows' || id==='meadow')
    assert.ok(w.underAt(5,5))
    assert.equal(t.game.puddles.columns.size>0 && w.form!=='rain',false)
    // The gale pushes in the open and not under a roof.
    const push = () => { t.game.mobs.stats.current = [0,0,0]; w.update(t.now,t.feet); return Math.hypot(...t.game.mobs.stats.current) }
    assert.equal(push()>.5,id==='snows' || id==='dunes',id+' wind')
    t.set(0,12,0,blocks.stone)
    assert.equal(push(),0)
    let bolts = 0
    t.run(30,()=>{ bolts = Math.max(bolts,w.bolts.length) })
    assert.equal(bolts>0,id!=='snows',id+' lightning')
    // Every kind of drop fits in the batch.
    let n = 0
    weatherView((...b)=>{ n++; assert.ok(b.every(Number.isFinite),id) },w,[0,10,0],t.now)
    assert.ok(n>100 && n<=weatherBoxes,id+' '+n)
  }
  // Lightning makes glass of sand.
  t = stage(()=>8,undefined,{top:blocks.sand,land:()=>({id:'dunes'})})
  t.run(.1)
  assert.equal(t.weather.strike(12,5,.9),'glass')
  assert.equal(t.at(12,7,5),blocks.glass.index)
  // Snow settles low down in the white reach, and nothing does in the dunes.
  for (const [id,some] of [['snows',true],['dunes',false],['meadow',false]]) {
    t = stage(()=>8,'rain',{land:()=>({id})})
    t.run(20)
    let white = 0
    for (let x=-36;x<36;x++) for (let z=-36;z<36;z++) if (t.at(x,7,z)===blocks.snow.index) white++
    assert.equal(white>20,some,id+' '+white)
  }
  // Fire burns on through dust and goes out in snow.
  for (const [id,left] of [['dunes',1],['snows',0]]) {
    t = stage(()=>8,'rain',{land:()=>({id})})
    t.set(8,8,0,blocks.oakLog)
    t.run(1)
    t.game.apply('fire',[8,8,0],[8,9,0])
    t.run(1.2)
    assert.equal(t.game.flames.size,left,id)
  }
  // Over a border the weather turns a moment later, without flickering.
  t = stage(()=>8,'storm',{live:true,survival:false,land:strip})
  t.feet[0] = t.eye[0] = -20.5
  t.run(5)
  assert.equal(t.weather.form,'dust')
  let turns = 0, was = 'dust'
  t.run(6,()=>{ t.feet[0] = t.eye[0] = Math.floor(t.now/400)%2 ? -28 : -33; if (t.weather.form!==was) { turns++; was = t.weather.form } })
  assert.equal(turns,0)
  t.feet[0] = t.eye[0] = -45
  t.run(6)
  assert.equal(t.weather.form,'snow')
  assert.match(t.game.gear.message,/^Blizzard/)
  assert.ok(t.weather.cast.dust===0)
  // Seen from outside, a front over the dunes is a wall of dust.
  const f = makeWeather(t.game,t.world,'test',{forced:'storm',land:()=>({id:'dunes'})})
  f.sense(8,0,[0,9,0]); f.sense(8,100,[330,9,0])
  assert.ok(f.ahead?.length===4 && f.ahead.wall[0]>f.ahead.wall[2]*2,JSON.stringify(f.ahead))
}
// Dust turns the day orange, snow leaves it pale and ash darkens it.
{
  const look = dust => { const d = makeDay(12); d.update(0,12,false,.95,0,0,{snow:0,dust:0,ash:0,...dust}); return d.fog }
  const plain = look({}), sand = look({dust:1}), white = look({snow:1}), grey = look({ash:1})
  assert.ok(sand[0]>sand[2]*1.6 && Math.min(...white)>plain[0]+.15 && grey[2]<plain[2])
}
console.log('Rain, storms and tornadoes follow the forecast')
