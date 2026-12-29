import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { makeWreck } from '../libs/wreck.js'
import { makeTopple } from '../libs/topple.js'
import terrain from '../libs/chunk-data.js'
import { blocks } from '../libs/blocks.js'
import { index } from '../libs/height.js'

const { oakLog,leaves,oakPlanks,stone,grass } = blocks
function stage (ground=(x,y,z)=>y<10 ? grass.index : -1) {
  const cells = new Map(), key = (...p)=>p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? ground(x,y,z)
  const salvaged = [], world = { edits:[],loaded:(x,z)=>x>=-48 && x<48 && z>=-48 && z<48,solid:(x,y,z)=>y<-31 || at(x,y,z)>=0,kindAt:at,flammable:()=>false,
    roof (x,z) { for (let y=63;y>=0;y--) if (at(x,y,z)>=0) return y+1; return 0 },
    place (x,y,z,k) { cells.set(key(x,y,z),k); world.edits.push([x,y,z,0,k]) },
    melt (x,y,z) { cells.set(key(x,y,z),-1); world.edits.push([x,y,z,0]) } }
  const game = makeBlast(world)
  world.salvage = list=>salvaged.push(...list)
  let dice = 5, now = 1000
  game.wreck = makeWreck(game,world,()=>(dice = dice*16807%2147483647)/2147483647,()=>false)
  const topple = makeTopple(game,world,()=>(dice = dice*16807%2147483647)/2147483647)
  const s = { game,world,at,salvaged,most:0,
    set (x,y,z,b) { cells.set(key(x,y,z),b.index) },
    mine:(x,y,z)=>world.melt(x,y,z),
    run (seconds) {
      for (let i=0;i<seconds*30;i++) {
        now += 1000/30
        game.now = now
        game.wreck.update(now,1/30,null)
        topple.update(now,s.feet)
        topple.watch(now)
        world.edits.length = 0
        topple.sent()
        s.most = Math.max(s.most,game.wreck.wrecks.length)
      }
    },
    count (x,z,r) { let n = 0; for (let a=x-r;a<=x+r;a++) for (let b=z-r;b<=z+r;b++) for (let y=10;y<60;y++) if (at(a,y,b)>=0) n++; return n } }
  return s
}
function tree (s,x,z,tall=6) {
  for (let y=10;y<10+tall;y++) s.set(x,y,z,oakLog)
  for (let a=-2;a<=2;a++) for (let b=-2;b<=2;b++) for (let c=0;c<3;c++) if (Math.hypot(a,b,c)<2.7 && s.at(x+a,9+tall+c,z+b)<0) s.set(x+a,9+tall+c,z+b,leaves)
}
function house (s,x,z,prop) {
  for (let a=0;a<7;a++) for (let b=0;b<7;b++) for (let y=14;y<19;y++) if (y===14 || y===18 || !a || !b || a===6 || b===6) s.set(x+a,y,z+b,y===14 ? stone : oakPlanks)
  for (const [a,b] of prop) for (let y=10;y<14;y++) s.set(x+a,y,z+b,stone)
}

// Cut anywhere, the part above comes down whole and leaves wood.
let s = stage()
tree(s,0,0)
s.run(1)
const whole = s.count(0,0,4)
s.mine(1,16,0)
s.run(1)
assert.equal(s.count(0,0,4),whole-1,'losing a leaf fells nothing')
s.mine(0,11,0)
s.run(.4)
assert.equal(s.count(0,0,4),1,'only the stump stays until it lands')
assert.equal(s.game.wreck.wrecks.length,1,'in one piece')
s.run(6)
assert.equal(s.game.wreck.wrecks.length,0)
assert.ok(s.salvaged.some(d=>d.kind===leaves.index) && s.game.fragments.length>10,'most leaves break off')
assert.ok(s.count(0,0,9)>4,'and the trunk lies there')
assert.ok(s.salvaged.every(d=>!s.world.solid(...d.p)))

// In the game a mined block goes only once the worker has replied.
s = stage()
tree(s,0,0)
s.world.edits.push([0,11,0,0])
s.run(.5)
assert.equal(s.at(0,14,0),oakLog.index)
s.set(0,11,0,{ index:-1 })
s.run(.3)
assert.equal(s.at(0,14,0),-1)

// Neighbours whose leaves touch neither hold it up nor go with it.
s = stage()
tree(s,0,0); tree(s,4,0)
s.mine(0,10,0)
s.run(5)
for (let y=11;y<16;y++) { assert.ok(s.at(0,y,0)<0); assert.equal(s.at(4,y,0),oakLog.index) }
assert.equal(s.at(5,16,0),leaves.index)

// Taking the trunk out from the top drops the leaves too.
s = stage()
tree(s,0,0)
for (let y=15;y>=10;y--) s.mine(0,y,0)
s.run(5)
assert.equal(s.count(0,0,4),0)

// A house stands on its last post, and comes down without it.
s = stage()
house(s,0,0,[[0,0],[6,6]])
s.mine(0,11,0)
s.run(5)
assert.equal(s.at(3,18,3),oakPlanks.index)
assert.equal(s.most,0)
s.mine(6,10,6)
s.run(.3)
assert.equal(s.at(3,18,3),-1)
s.run(8)
assert.equal(s.game.wreck.wrecks.length,0)
assert.ok(s.salvaged.some(d=>d.kind===oakPlanks.index))
for (let x=-5;x<12;x++) assert.ok(s.at(x,7,3)>=0,'the ground holds')

// Leaves do carry a house in a treetop.
s = stage()
tree(s,0,0)
for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) s.set(a,18,b,oakPlanks)
s.mine(1,18,1)
s.run(2)
assert.equal(s.at(0,18,0),oakPlanks.index)

// A guest leaves it to the host.
s = stage()
tree(s,0,0)
s.game.coop = { hosting:false }
s.mine(0,11,0)
s.run(2)
assert.equal(s.at(0,14,0),oakLog.index)

// Bits left in the air near a player come down by themselves. What somebody
// put there by hand, a stair that hangs on by a corner and a real build stay.
s = stage()
const hand = new Set(['12,20,12'])
s.world.save = { laid:(...p)=>hand.has(p.join()) }
s.set(5,18,5,leaves); s.set(5,19,5,leaves); s.set(-9,14,3,oakPlanks); s.set(12,20,12,stone)
for (let y=10;y<16;y++) s.set(-6+y-10,y,-8,stone)
house(s,14,-20,[])
s.set(14,13,-20,stone)
s.run(5)
assert.equal(s.at(5,18,5),leaves.index,'nobody there')
s.feet = [0,10,0]
s.run(120)
assert.ok(s.at(5,18,5)<0 && s.at(5,19,5)<0 && s.at(-9,14,3)<0,'bits fall')
assert.equal(s.at(12,20,12),stone.index)
for (let y=10;y<16;y++) assert.equal(s.at(-6+y-10,y,-8),stone.index)
assert.equal(s.at(14,18,-20),oakPlanks.index,'a floating house waits until someone digs into it')

// Water carries a boat, even with a hole in it, but not a stone one, nor a
// tree cut off at the waterline. Without the water the boat comes down.
const pond = (x,y,z)=>y<6 ? grass.index : -1, water = (x,y,z)=>y>5 && y<10 && Math.abs(x)<20 && Math.abs(z)<20 ? { type:'water',level:8 } : undefined
function boat (s,x,z,hull) {
  for (let a=-1;a<2;a++) for (let b=-3;b<4;b++) for (let y=10;y<12;y++) if (y===10 || a || Math.abs(b)===3) s.set(x+a,y,z+b,y===10 ? hull : stone)
  for (let y=11;y<16;y++) s.set(x,y,z,oakLog)
}
s = stage(pond)
s.game.liquids.get = water
s.feet = [0,10,0]
boat(s,0,0,oakPlanks); boat(s,8,0,stone)
for (let y=6;y<18;y++) s.set(-8,y,0,oakLog)
s.run(60)
assert.equal(s.at(0,15,0),oakLog.index,'a boat stays up')
assert.ok(s.at(8,10,0)<0,'stone sinks')
s.mine(1,10,1); s.mine(-8,9,0)
s.run(4)
assert.equal(s.at(0,15,0),oakLog.index,'a hole does not tip it')
assert.ok(s.at(-8,17,0)<0,'a tree in the water falls')
s.game.liquids.get = ()=>{}
s.run(60)
assert.ok(s.at(0,15,0)<0,'the lake is gone')

// A trunk bent at the corners falls as one.
s = stage()
for (let y=10;y<18;y++) s.set(Math.floor((y-10)/3),y,0,oakLog)
s.mine(0,11,0)
s.run(.3)
for (let y=12;y<18;y++) assert.ok(s.at(Math.floor((y-10)/3),y,0)<0)

// Digging in real ground leaves the land standing, and doesn't take long.
const made = terrain('craft',true), columns = new Map()
for (let x=-3;x<3;x++) for (let z=-3;z<3;z++) columns.set(x+','+z,made(x,z,[],[],[],[]))
s = stage((x,y,z)=>{ const c = columns.get((x>>4)+','+(z>>4)), k = c?.[index(x,y,z)]; return k ? (k>>5)-1 : -1 })
let worst = 0, dice = 3
const roll = n => (dice = dice*16807%2147483647)%n
let fell = 0
const clear = s.game.wreck.drop
s.game.wreck.drop = (cells,...rest) => { fell += cells.length; clear(cells,...rest) }
for (let i=0;i<150;i++) {
  const x = roll(64)-24, z = roll(64)-24, y = s.world.roof(x,z)-1-roll(12)
  const at = performance.now()
  if (y>-25 && s.world.solid(x,y,z)) s.mine(x,y,z)
  s.run(.2)
  worst = Math.max(worst,performance.now()-at)
}
assert.ok(fell<400,'mostly nothing falls: '+fell)
console.log('Cut trees and unsupported buildings fall: ok',{ worst:Math.round(worst),fell })
