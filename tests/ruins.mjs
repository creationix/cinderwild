import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { makeWreck } from '../libs/wreck.js'
import { makeTopple } from '../libs/topple.js'
import { tipped } from '../libs/ruins.js'
import { sides as ways } from '../libs/roof.js'
import { rotations } from '../libs/orientation.js'
import { blocks } from '../libs/blocks.js'
import { monuments } from '../libs/monuments.js'
import { targetTower, tower as watchtower } from '../libs/landmarks.js'

const { oakLog,leaves,oakPlanks,stone,grass,dirt,glass,cobblestone,treasure } = blocks
const walls = [cobblestone,oakPlanks,glass].map(b=>b.index)
function stage (height=()=>10,seed=5) {
  const cells = new Map(), turns = new Map(), key = (...p)=>p.join()
  const land = (x,y,z) => { const h = height(x,z); return y>=h ? -1 : (y===h-1 ? grass : y>h-4 ? dirt : stone).index }
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? land(x,y,z)
  const world = { edits:[],loaded:(x,z)=>Math.abs(x)<80 && Math.abs(z)<80,solid:(x,y,z)=>y<-31 || at(x,y,z)>=0,kindAt:at,flammable:()=>false,
    turnAt:(x,y,z)=>turns.get(key(x,y,z)) ?? 24,
    roof (x,z) { for (let y=63;y>=0;y--) if (at(x,y,z)>=0) return y+1; return 0 },salvage () {},
    melt (x,y,z) { cells.set(key(x,y,z),-1); world.edits.push([x,y,z,0]) },
    place (x,y,z,k,t) { cells.set(key(x,y,z),k); turns.set(key(x,y,z),t); world.edits.push([x,y,z,0,k,t]) } }
  const game = makeBlast(world)
  world.salvage = () => {}
  let dice = seed, now = 1000, worst = 0
  game.wreck = makeWreck(game,world,()=>(dice = dice*16807%2147483647)/2147483647,()=>false)
  const topple = makeTopple(game,world), drops = [], drop = game.wreck.drop
  game.wreck.drop = (cells,...rest) => { drops.push(cells.length); drop(cells,...rest) }
  const s = { game,world,at,drops,turns,feet:undefined,
    get worst () { return worst },
    get now () { return now },
    set:(x,y,z,b)=>cells.set(key(x,y,z),b.index),
    list:kinds=>[...cells].filter(([,k])=>kinds.includes(k)).map(([p])=>p.split(',').map(Number)),
    run (seconds,each) {
      for (let i=0;i<seconds*60;i++) {
        now += 1000/60
        game.now = now
        const t = performance.now()
        game.wreck.update(now,1/60,null,s.feet)
        worst = Math.max(worst,performance.now()-t)
        topple.update(now)
        topple.watch(now)
        world.edits.length = 0
        topple.sent()
        each?.()
      }
    } }
  return s
}
function tower (s,tall=24) {
  for (let y=10;y<10+tall;y++) for (let a=0;a<5;a++) for (let c=0;c<5;c++) {
    const floor = y%6===3
    if (floor || !a || !c || a===4 || c===4) s.set(a,y,c,floor ? oakPlanks : y%6===1 && a===2 ? glass : cobblestone)
  }
}
// Cut a ring three blocks up. Returns the share of the top that is still there.
function fell (s) {
  for (let a=0;a<5;a++) for (let c=0;c<5;c++) if (s.at(a,13,c)>=0) s.world.melt(a,13,c)
  const stump = s.list(walls).filter(p=>p[1]<13).length
  s.run(12)
  assert.equal(s.game.wreck.wrecks.length,0)
  assert.ok(s.drops.slice(1).reduce((n,d)=>n+d,0)<6,'what lies there stays: '+s.drops)
  return (s.list(walls).length-stump)/s.drops[0]
}
// Nothing hangs in the air: each block leads to the ground.
function held (s,kinds) {
  const cells = s.list(kinds), mine = new Set(cells.map(String))
  const queue = cells.filter(([x,y,z])=>!mine.has([x,y-1,z].join()) && s.world.solid(x,y-1,z)), seen = new Set(queue.map(String))
  for (const [x,y,z] of queue) for (const p of [[x+1,y,z],[x-1,y,z],[x,y+1,z],[x,y-1,z],[x,y,z+1],[x,y,z-1]]) if (mine.has(String(p)) && !seen.has(String(p))) { seen.add(String(p)); queue.push(p) }
  assert.equal(seen.size,mine.size,'loose blocks')
}

// A cut trunk lies on its side by its stump, end grain along its length.
for (const seed of [5,6,7,8,9]) {
  const s = stage(undefined,seed)
  for (let y=10;y<18;y++) s.set(0,y,0,oakLog)
  for (let a=-2;a<=2;a++) for (let b=-2;b<=2;b++) for (let c=-2;c<3;c++) if (Math.hypot(a,b,c)<2.7 && s.at(a,17+c,b)<0) s.set(a,17+c,b,leaves)
  const green = s.list([leaves.index]).length
  s.feet = [.5,10,-2.5]
  s.world.melt(0,11,0)
  s.run(8)
  const logs = s.list([oakLog.index]).filter(p=>String(p)!=='0,10,0')
  assert.ok(logs.length>=5 && logs.every(([x,y,z])=>x===0 && y===10 && z>0),'away from whoever cut it '+logs.join(' '))
  for (const p of logs) assert.deepEqual([...rotations[s.turns.get(String(p))].slice(3,6)].map(n=>n+0),[0,0,1])
  assert.ok(s.list([leaves.index]).length<green*.45)
}

// A tower stays mostly whole on flat ground and dents it. A ridge breaks its back.
const share = {}
for (const [name,h] of Object.entries({ flat:()=>10,ridge:(x,z)=>[x,z].some(n=>n<-8 && n>-13 || n>12 && n<17) ? 14 : 10,cliff:(x,z)=>Math.max(Math.abs(x),Math.abs(z))>14 ? 0 : 10,
  hill:(x,z)=>10+Math.max(0,Math.floor(Math.max(Math.abs(x),Math.abs(z))/5)-1) })) {
  const all = []
  for (const seed of [5,17,29]) {
    const s = stage(h,seed)
    tower(s)
    all.push(fell(s))
    held(s,walls)
    if (name==='flat') {
      assert.ok(s.list(walls).some(([x,y,z])=>y===9 && s.at(x,8,z)===dirt.index),'pressed into the turf')
      assert.ok(s.list(walls).every(p=>p[1]>=8))
      assert.ok(s.game.regrow===undefined || s.game.regrow.areas.size)
    }
    assert.ok(s.worst<60,'one landing takes '+s.worst)
  }
  share[name] = Math.round(all.reduce((a,b)=>a+b)/3*100)
}
assert.ok(share.flat>=60 && share.flat<=82 && share.ridge<share.flat-8,JSON.stringify(share))

// It goes over away from the last block that held it, and into a blast's hole.
for (const [way,[dx,dz]] of ways.entries()) {
  const s = stage()
  tower(s)
  for (let a=0;a<5;a++) for (let c=0;c<5;c++) if (s.at(a,13,c)>=0 && (a!==2-2*dx || c!==2-2*dz)) s.world.melt(a,13,c)
  s.run(1)
  assert.equal(s.drops.length,0)
  s.world.melt(2-2*dx,13,2-2*dz)
  s.run(1)
  assert.equal(s.game.wreck.wrecks[0].way,way)
  s.game.wreck.reset()
  s.game.wreck.drop([0,1,2,3,4].map(y=>[0,y+20,0,stone.index,24]),s.now,[2*dx,20,2*dz,4])
  assert.equal(s.game.wreck.wrecks[0].way,way)
}

// A squat house comes down upright and stays a house.
{
  const s = stage()
  for (let a=0;a<9;a++) for (let b=0;b<9;b++) for (let y=14;y<19;y++) if (y===14 || y===18 || !a || !b || a===8 || b===8) s.set(a,y,b,oakPlanks)
  const posts = [[0,0],[8,0],[0,8],[8,8]], full = s.list([oakPlanks.index]).length
  for (const [a,b] of posts) for (let y=10;y<14;y++) s.set(a,y,b,stone)
  for (const [a,b] of posts) for (let y=10;y<14;y++) s.world.melt(a,y,b)
  s.run(6)
  const left = s.list([oakPlanks.index])
  assert.ok(left.length>full*.7 && left.every(([x,,z])=>x>=0 && x<9 && z>=0 && z<9) && Math.max(...left.map(p=>p[1]))<=14,left.length+' of '+full)
  held(s,[oakPlanks.index])
}

// Whoever is under it: two hearts, and that's it for a monster. A chest holds.
{
  const s = stage(), { mobs } = s.game, hits = [], monster = { p:[2.5,10,12.5],r:.3,height:1.5,hp:9,hostile:true }
  tower(s)
  s.game.gear.survival || s.game.gear.toggleMode(0)
  const wound = mobs.wound
  s.game.mobs = { ...mobs,animals:[monster,{ ...monster,hostile:false }],hurtPlayer:(...a)=>hits.push(a),wound:(m,n)=>{ m.hp -= n },frighten () {},charm () {} }
  s.game.coop = { hosting:true,players:new Map([['a',{ feet:[2.5,10,14.5],eye:[2.5,11.6,14.5] }],['b',{ feet:[40,10,40],eye:[40,11.6,40] }]]),hurt:(...a)=>hits.push(a) }
  s.set(3,10,16,treasure)
  for (let a=0;a<5;a++) for (let c=0;c<5;c++) if (s.at(a,13,c)>=0 && (a!==2 || c)) s.world.melt(a,13,c)
  s.run(1)
  s.world.melt(2,13,0)
  s.run(.3)
  s.feet = [1.5,10,10.5]
  s.run(8)
  assert.deepEqual(hits.map(h=>h[1]),[2,2])
  assert.ok(hits.some(h=>h[0]==='a') && hits.some(h=>h[2]==='crush'))
  assert.ok(monster.hp<0 && s.game.mobs.animals[1].hp===9)
  assert.equal(s.at(3,10,16),treasure.index)
  assert.ok(wound)
}

// The towers the land is built with. Their chest comes down too, never breaks,
// and is solid again where it lands.
const tile = Object.fromEntries(Object.entries(blocks).map(([k,b])=>[k,(b.index+1)<<5|24]))
function landmark (s,make,r) {
  for (let u=-r;u<=r;u++) for (let v=-r;v<=r;v++) make(u,v,(y,value)=>value ? s.set(u,y+10,v,{ index:(value>>5)-1 }) : s.set(u,y+10,v,{ index:-1 }),tile)
}
let falls = 0
const lands = [()=>10,(x,z)=>10+Math.floor(Math.max(Math.abs(x),Math.abs(z))/6),(x,z)=>Math.max(Math.abs(x),Math.abs(z))>7 ? 0 : 10,
  (x,z)=>Math.max(Math.abs(x),Math.abs(z))>8 ? 34 : 10]
for (const [i,h] of lands.entries()) for (let seed=3;seed<11;seed++) {
  const s = stage(h,seed*7+i)
  landmark(s,watchtower,4)
  const cut = 11+seed%4
  assert.equal(s.list([treasure.index]).length,1)
  for (let a=-3;a<=3;a++) for (let c=-3;c<=3;c++) if (s.at(a,cut,c)>=0) s.world.melt(a,cut,c)
  s.run(9)
  assert.ok(s.drops[0]>250,'it falls '+s.drops)
  const chests = s.list([treasure.index])
  assert.equal(chests.length,1,'one chest on land '+i)
  const [[x,y,z]] = chests
  assert.ok(s.world.solid(x,y-1,z) && y<40,'on something '+chests)
  falls++
}
// Even the target tower, and a chest that falls with only crumbs.
{
  const s = stage()
  landmark(s,targetTower,16)
  const full = s.list(Object.values(blocks).map(b=>b.index).filter(k=>k!==grass.index)).length
  for (let a=-13;a<=13;a++) for (let c=-13;c<=13;c++) if (s.at(a,13,c)>=0) s.world.melt(a,13,c)
  s.run(12)
  assert.ok(s.drops[0]>8000,'whole: '+s.drops[0])
  const left = s.list(Object.values(blocks).map(b=>b.index).filter(k=>k!==grass.index)).length
  assert.ok([13,18,23,28].every(y=>s.at(0,y+10,0)<0),'nothing it held stays in the air')
  assert.ok(left>full*.35 && s.game.wreck.wrecks.length===0,left+' of '+full)
  console.log('The target tower',{ full,left,worst:Math.round(s.worst) })
  s.game.wreck.drop([[40,30,40,treasure.index,24]],s.now)
  s.run(3)
  assert.equal(s.at(40,10,40),treasure.index)
}
// And the great buildings, cut through above the door.
for (const id of ['blossom','giants','moor','cinder']) {
  const s = stage(), chests = () => s.list([treasure.index]).length
  landmark(s,monuments[id],18)
  const before = chests()
  for (let a=-18;a<=18;a++) for (let c=-18;c<=18;c++) if (s.at(a,16,c)>=0) s.world.melt(a,16,c)
  const above = s.list(Object.values(blocks).map(b=>b.index)).filter(p=>p[1]>16).length
  s.run(12)
  assert.ok(s.drops.reduce((n,d)=>n+d,0)>above*.95,id+' falls: '+s.drops+' of '+above)
  assert.equal(chests(),before,id+' keeps its chests')
  assert.equal(s.game.wreck.wrecks.length,0)
  console.log(id,s.drops.slice(0,5).join(),'slowest frame',Math.round(s.worst))
}
// A hill stays, however well it is dug out.
{
  const s = stage()
  for (let a=0;a<16;a++) for (let c=0;c<16;c++) for (let y=14;y<24;y++) s.set(a,y,c,y===23 ? grass : y>20 ? dirt : stone)
  s.set(0,13,0,stone)
  s.world.melt(0,13,0)
  s.run(1)
  assert.equal(s.drops.length,0)
}

// A guest sees the same pieces, and the ruin takes over without a burst.
{
  const s = stage(), guest = stage()
  tower(s)
  for (let a=0;a<5;a++) for (let c=0;c<5;c++) if (s.at(a,13,c)>=0) s.world.melt(a,13,c)
  let whole = 0, rested = 0, size = 0
  s.run(12,()=>{
    const sent = JSON.stringify(s.game.wreck.shared(s.now))
    size = Math.max(size,sent.length)
    guest.game.wreck.receive(JSON.parse(sent),s.now)
    guest.game.wreck.follow(1/60)
    for (const w of guest.game.wreck.wrecks) if (w.way===4) rested = w.blocks.length; else whole = w.blocks.length
    let drawn = 0
    guest.game.wreck.draw((p,size,kind)=>{ drawn++; assert.ok(p.every(Number.isFinite) && kind>=8) })
  })
  assert.equal(whole,s.drops[0])
  assert.ok(rested>whole/2 && size<20000,'message of '+size)
  assert.equal(guest.game.wreck.wrecks.length,0)
}

// Turning all four ways is a real turn, and four the same way bring it back.
for (let way=0;way<4;way++) for (let turn=0;turn<24;turn++) {
  let t = turn
  for (let i=0;i<4;i++) { t = tipped(t,way); assert.ok(t>=0) }
  assert.equal(t,turn)
}
console.log('Trees and towers come down as ruins: ok',share)
