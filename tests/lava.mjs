import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { makeVolcano } from '../libs/volcano.js'
import { makePlayer } from '../libs/player.js'
import { gatherFires, fireFloats } from '../libs/firelight.js'
import { full, lake } from '../libs/lava.js'
import { blocks } from '../libs/blocks.js'
import { index } from '../libs/height.js'

// Ground from a height function, with changes made at once.
function stage (height,top=blocks.stone) {
  const cells = new Map(), key = (...p) => p.join(), placed = []
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<height(x,z) ? top.index : -1)
  const world = { edits:[],loaded:x=>Math.abs(x)<90,solid:(x,y,z)=>y<0 || at(x,y,z)>=0,kindAt:at,flammable:()=>false,
    roof (x,z) { for (let y=80;y>=0;y--) if (at(x,y,z)>=0) return y+1; return 0 },
    melt:(x,y,z)=>cells.set(key(x,y,z),-1),
    place:(x,y,z,kind)=>{ cells.set(key(x,y,z),kind); placed.push([x,y,z,kind]) } }
  const game = makeBlast(world), flow = game.liquids
  let now = 1000
  return { game,world,flow,at,placed,set:(x,y,z,b)=>cells.set(key(x,y,z),b ? b.index : -1),
    get now () { return now },
    get units () { let n = 0; for (const c of flow.cells.values()) if (c.type==='lava') n += c.level; return n },
    // Rock is placed twice in one spot, as magma and then basalt, but is one block.
    count:b=>new Set(placed.filter(([x,y,z])=>at(x,y,z)===b.index).map(([x,y,z])=>key(x,y,z))).size,
    run (seconds,each,feet) {
      for (let i=0;i<seconds*20;i++) {
        now += 50
        for (const [x,y,z,r] of world.edits.splice(0)) {
          if (!r) { cells.set(key(x,y,z),-1); continue }
          for (let a=-r;a<=r;a++) for (let b=-r;b<=r;b++) for (let c=-r;c<=r;c++) if (a*a+b*b+c*c<=r*r) cells.set(key(x+a,y+b,z+c),-1)
        }
        game.update(now,null,feet,feet && [feet[0],feet[1]+1.62,feet[2]])
        each?.()
      }
    } }
}

// On the flat it stands in a round mound, keeps every unit and then cools:
// first glowing magma, then basalt.
{
  const s = stage(()=>5)
  s.flow.lava.add(0,5,0,40)
  s.run(8)
  assert.equal(s.units,40,'none is lost')
  const levels = [...s.flow.cells.values()]
  assert.ok(levels.every(c=>c.y===5 || c.y===6) && Math.max(...levels.map(c=>Math.hypot(c.x,c.z)))<=5,'a mound, not a sheet')
  assert.ok(levels.length>10 && s.flow.get(0,5,0).level>=5)
  s.run(30)
  const hot = s.count(blocks.magma)
  assert.ok(hot>=3,'magma '+hot)
  s.run(120)
  assert.equal(s.units,0)
  assert.equal(s.count(blocks.magma),0)
  const rock = s.count(blocks.basalt)
  assert.ok(rock>=3 && rock<=10,'forty units leave about five blocks '+rock)
}
// Downhill it runs in a tongue and leaves a ridge of rock behind.
{
  const s = stage((x)=>Math.max(5,Math.min(30,20-Math.floor(x/2))))
  for (let i=0;i<50;i++) { s.flow.lava.add(0,20,0,4); s.run(.5) }
  let far = 0, wide = 0
  for (const c of s.flow.cells.values()) { far = Math.max(far,c.x); wide = Math.max(wide,Math.abs(c.z)) }
  assert.ok(far>=8 && wide<far,'downhill '+far+', wide '+wide)
  s.run(150)
  assert.equal(s.units,0)
  assert.ok(s.count(blocks.basalt)>8)
}
// A walled pool stays molten for good, and costs nothing at rest. A bucket
// takes a block from it.
{
  const s = stage((x,z)=>x>=0 && x<3 && z>=0 && z<3 ? 4 : 6)
  for (let x=0;x<3;x++) for (let z=0;z<3;z++) s.flow.pour(x,4,z,'lava')
  s.run(120)
  assert.equal(s.units,72)
  assert.equal(s.placed.length,0)
  const version = s.flow.version
  s.run(5)
  assert.equal(s.flow.version,version,'at rest')
  assert.ok(s.flow.scoopable(1,4,1))
  s.flow.scoop(1,4,1)
  assert.equal(s.units,64)
}
// It falls down a hole and fills it from the bottom.
{
  const s = stage((x,z)=>x || z ? 9 : 2)
  s.flow.lava.add(0,9,0,24)
  s.run(8)
  assert.deepEqual([2,3,4].map(y=>s.flow.get(0,y,0)?.level),[8,8,8])
}
// Water turns it to basalt in a cloud of steam that lifts a player.
{
  const s = stage(()=>5), feet = [.5,5,2.5]
  s.flow.lava.add(0,5,0,24)
  s.run(2)
  let steam = 0, lift = 0
  for (let i=0;i<4;i++) s.flow.pour(2,5,0,'water')
  s.run(4,()=>{ steam = Math.max(steam,s.flow.lava.steam.length)
    const h = s.flow.lava.steam.at(-1)
    if (h) { feet[0] = h.p[0]+.5; feet[1] = h.p[1]+1; feet[2] = h.p[2]+.5 }
    lift = Math.max(lift,s.game.mobs.stats.current?.[1] ?? 0) },feet)
  assert.ok(steam>0 && lift>8,'steam '+steam+' lift '+lift)
  assert.ok(s.count(blocks.basalt)>0)
  s.run(3)
  assert.equal(s.flow.lava.steam.length,0)
}
// Wading is slow. Sinking is slow too, and jumping climbs back out.
{
  const go = mired => { const p = makePlayer((x,y)=>y<5,0,5,0), gear = { mired }; for (let i=0;i<30;i++) p.move(1/60,.08,0,false,null,1.62,false,[0,0,0],false,false,gear); return p.feet[0] }
  assert.ok(go(true)<go(false)*.5)
  const p = makePlayer((x,y)=>y<-20,0,5,0), gear = { mired:true }
  for (let i=0;i<60;i++) p.move(1/60,0,0,false,null,1.62,false,[0,0,0],false,false,gear)
  assert.ok(p.feet[1]>3,'sinks slowly '+p.feet[1])
  for (let i=0;i<60;i++) p.move(1/60,0,0,true,null,1.62,false,[0,0,0],false,false,gear)
  assert.ok(p.feet[1]>5.5,'climbs '+p.feet[1])
  const s = stage(()=>5), feet = [.5,5,.5]
  s.flow.lava.add(0,5,0,8)
  s.run(.2,null,feet)
  assert.equal(s.game.gear.mired,true)
  feet[0] = 30
  s.run(.2,null,feet)
  assert.equal(s.game.gear.mired,false)
}
// A deep natural lake wells up again. A breach lets it out, but not forever.
{
  const s = stage((x,z)=>x>=0 && x<8 && z>=0 && z<8 ? 4 : 6)
  const pool = []
  for (let x=0;x<8;x++) for (let z=0;z<8;z++) pool.push(index(x,4,z))
  assert.ok(pool.length>=lake)
  s.game.columnReady(0,0,0,[],pool,[])
  const rest = s.units
  assert.equal(rest,64*full)
  s.run(3)
  assert.equal(s.units,rest)
  s.flow.scoop(4,4,4)
  assert.equal(s.units,rest-8)
  s.run(40)
  assert.equal(s.units,rest,'wells up')
  for (const y of [4,5]) s.set(8,y,4,null)
  s.flow.remove(8,4,4)
  s.flow.lava.wake({x:7,y:4,z:4})
  s.run(60)
  assert.ok(s.flow.get(8,4,4)?.level>0 || s.world.solid(8,4,4),'runs into the breach')
}
// The save keeps what is on the move, down to the unit.
{
  const s = stage(()=>5), saved = new Map()
  s.world.sourceChanged = (x,y,z,type) => saved.set([x,y,z].join(),type)
  s.flow.lava.add(0,5,0,20)
  s.run(3)
  s.flow.save()
  const t = stage(()=>5)
  for (const [p,type] of saved) t.flow.restore(...p.split(',').map(Number),type)
  for (const x of [-1,0]) for (const z of [-1,0]) t.flow.columnReady(x,z)
  assert.equal(t.units,20)
  t.run(200)
  assert.equal(t.units,0,'and it cools after loading')
  // A guest gets the levels and the heat.
  const g = stage(()=>5)
  g.flow.replace([],g.flow.unpack(s.flow.pack()))
  assert.equal(g.units,20)
  assert.ok([...g.flow.cells.values()].every(c=>c.type==='lava' && c.heat===[...s.flow.cells.values()].find(o=>o.x===c.x && o.y===c.y && o.z===c.z).heat))
}
// It lights what is near it.
{
  const s = stage(()=>5)
  s.flow.lava.add(0,5,0,16)
  const list = new Float32Array(fireFloats)
  gatherFires(s.game,null,[0,7,0],1000,list)
  assert.ok(list[3]>4 && Math.hypot(list[0],list[1],list[2])<5)
}
// The volcano wakes by the clock, or by TNT. It throws bombs all round and
// sends a flow down one side, but never for a guest, and the rock stays.
{
  const cone = (x,z) => { const d = Math.hypot(x,z); return d<11 ? 30 : Math.round(Math.max(6,34-Math.max(0,d-11)*.9)) }
  for (const guest of [false,true]) {
    const s = stage(cone,blocks.ash), feet = [60.5,6,.5]
    s.game.ground = cone
    s.world.settled = true
    if (guest) s.game.coop = { hosting:false,players:new Map() }
    const heard = [], v = makeVolcano(s.game,s.world,(x,z)=>({ x:0,z:0,far:Math.hypot(x,z) }),n=>heard.push(n))
    let seen = 0, high = 0, wet = 0, start, told = new Set()
    for (let h=0;h<22;h+=.05) { v.update(s.now,h,feet); if (/🌋/.test(s.game.gear.message)) { start ??= h; told.add(s.game.gear.message) } }
    assert.ok(told.size===2 && heard.includes('quake'),[...told].join())
    if (guest) { assert.ok(s.game.volley.shots.every(q=>!q.mine && q.spell.quiet) && !s.units,'a guest only looks'); continue }
    s.game.volley.shots.length = 0
    v.reset()
    v.struck(2,3,s.now)
    const out = new Set(), fell = new Set(), far = []
    let big = 0, column
    const watch = () => {
      for (const q of s.game.volley.shots) {
        out.add(q)
        if (q.done && !fell.has(q)) { fell.add(q); far.push(Math.hypot(q.p[0],q.p[2])) }
      }
      big = Math.max(big,...s.game.booms.list.map(b=>b.r))
      column ||= v.plume?.size
    }
    // First the ground rumbles, for a minute or until the land is made.
    s.world.settled = false
    heard.length = 0
    const shook = []
    s.game.impact = (p,boom,reach)=>shook.push(1-Math.hypot(...p.map((n,i)=>n-feet[i]))/reach)
    s.run(62,()=>v.update(s.now,start-1,feet),feet)
    assert.ok(shook[0]<.15 && shook.at(-1)>.25,'it builds up')
    assert.ok(!s.game.volley.shots.length && heard.length>60 && heard.every(n=>n==='quake'),'a long rumble first')
    s.world.settled = true
    s.run(26,()=>{ v.update(s.now,start-1,feet); watch(); seen = Math.max(seen,s.game.volley.shots.length); wet = Math.max(wet,s.units); for (const q of s.game.volley.shots) high = Math.max(high,q.p[1]) },feet)
    assert.ok(seen>1 && high>40 && wet>60,JSON.stringify({ seen,high,wet }))
    far.sort((a,b)=>a-b)
    if (process.env.SHOW) console.log({ out:out.size,most:seen,median:far[far.length>>1],far:far[Math.floor(far.length*.95)],high,big,column })
    // About forty a second, far out over the land, after one enormous blast.
    assert.ok(out.size>1000 && seen<=625,'thrown '+[out.size,seen])
    assert.ok(far[far.length>>1]>210 && far[Math.floor(far.length*.95)]>310,'they fly far')
    assert.ok(big>20 && column>10,'a great blast and a column of smoke')
    assert.ok(s.game.booms.list.length<=8)
    s.run(220,()=>v.update(s.now,start-1,feet),feet)
    // Some may fill a pit the bombs dug, and a walled pool stays molten.
    const pooled = c => c.level>=6 && [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]].every(([a,b,d])=>s.world.solid(c.x+a,c.y+b,c.z+d) || s.flow.get(c.x+a,c.y+b,c.z+d)?.type==='lava')
    const loose = [...s.flow.cells.values()].filter(c=>c.type==='lava' && !pooled(c)).reduce((n,c)=>n+c.level,0)
    assert.ok(loose<40,'cools '+loose)
    assert.ok(s.count(blocks.basalt)+s.count(blocks.magma)>10,'new rock')
  }
}
// TNT in a pool spits lava, and doesn't go on forever.
{
  const s = stage((x,z)=>Math.hypot(x,z)<5 ? 4 : 6)
  for (let x=-4;x<5;x++) for (let z=-4;z<5;z++) if (Math.hypot(x,z)<5) s.flow.pour(x,4,z,'lava')
  s.game.explode([0,5,0],s.now,4)
  assert.ok(s.game.volley.shots.length>=3)
  s.run(12)
  assert.equal(s.game.volley.shots.length,0)
}
console.log('Lava flows, cools, builds land, steams, glows and erupts')
