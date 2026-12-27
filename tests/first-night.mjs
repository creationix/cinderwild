import assert from 'node:assert/strict'
import { makeMobs, hostileLimit } from '../libs/mobs.js'
import { blocks } from '../libs/blocks.js'

// A new player meets a few monsters at a time, after a warning. A weapon or a
// night under a roof brings the rest, and waking up brings a pause.
const kinds = new Uint8Array(8192).fill(blocks.grass.index+1,8*256,9*256)
const occupancy = new Uint32Array(256).fill(511), columns = new Map()
for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) columns.set(i+','+j,{ kinds,occupancy })
const world = { columns,edits:[],loaded:()=>true,solid:(x,y)=>y<9,kindAt:()=>-1 }
const dry = { get () {},contact (m) { m.current = [0,0,0]; return false },underwater:()=>false,hot:()=>false }
const eye = [14.5,10.62,23.5], feet = [14.5,9,23.5]
function play (tasks,armed) {
  const mobs = makeMobs(world,dry), players = new Map()
  const game = mobs.game = { mobs,gear:mobs.gear,quest:{ state:{ tasks } },night:false,coop:{ players,hosting:true },liquids:dry }
  if (!mobs.gear.survival) mobs.gear.toggleMode(0)
  if (armed) mobs.gear.durability.sword = 9
  let now = 0
  return { mobs,game,players,
    hunters:() => mobs.animals.filter(m=>m.hostile && !m.dead).length,
    run (ms,night) {
      game.night = night
      let most = 0
      for (const end=now+ms;now<end;) {
        now += 50
        // Only who comes matters here, not who wins.
        mobs.stats.immune = now+2000
        mobs.update(now,eye,false,feet,night)
        most = Math.max(most,this.hunters())
      }
      return most
    } }
}
const novice = play(0)
novice.run(1000,false)
assert.equal(novice.run(9000,true),0,'time to find a roof')
assert.match(novice.mobs.gear.message,/roof/)
assert.equal(novice.run(20000,true),2)
for (const other of [play(0,true),play(32)]) {
  other.run(1000,false)
  assert.equal(other.run(9000,true),hostileLimit)
  // Falling and waking up clears those close by, unless a friend is with them.
  other.mobs.stats.respawn = 1e9
  other.run(100,true)
  other.mobs.stats.respawn = 0
  assert.equal(other.run(9000,true),0,'a rest after waking')
  assert.equal(other.run(9000,true),hostileLimit)
  other.players.set('friend',{ feet,eye,look:{ name:'Bea' },survival:true })
  other.mobs.stats.respawn = 1e9
  other.run(100,true)
  other.mobs.stats.respawn = 0
  other.run(50,true)
  assert.ok(other.hunters(),'a friend still has a fight on')
}
{
  // The same goes for a guest, wherever they wake.
  const night = play(0,true), { mobs } = night
  const guest = { feet:[50.5,9,23.5],eye:[50.5,10.6,23.5],survival:true,look:{},respawning:true }
  night.run(100,false)
  night.players.set('guest',guest)
  night.run(3000,true)
  const [a,b] = mobs.animals.filter(m=>m.type==='hopper' || m.type==='ram')
  a.p.splice(0,3,42.5,9,23.5)
  b.p.splice(0,3,20.5,9,23.5)
  mobs.animals.splice(0,mobs.animals.length,a,b)
  guest.respawning = false
  night.run(50,true)
  assert.ok(!mobs.animals.includes(a) && mobs.animals.includes(b))
}
console.log('New players get a gentler night, and waking up is safe')

// A monster that lands on the player can be hit there, and doesn't stay.
{
  const start = play(0,true), { mobs } = start
  start.run(100,false)
  const spot = { p:[...feet],type:'hopper',home:'near',r:.43,height:1.05,hp:6,maxHP:6,hostile:true,dead:0,exposed:0 }
  mobs.animals.splice(0,mobs.animals.length,spot)
  mobs.gear.hold('sword')
  const ahead = [0,0,-1]
  assert.equal(mobs.target(eye,ahead,null,5),undefined,'under the crosshair')
  assert.ok(mobs.interact(eye,ahead,null,5000,false,5,null))
  assert.ok(spot.hp<6)
  spot.p = [feet[0],feet[1],feet[2]+1.4]
  assert.ok(!mobs.interact(eye,ahead,null,6000,false,5,null),'not behind the back')
  assert.ok(!mobs.interact(eye,ahead,null,6000,false,5),'and only a swing')
  const night = play(0,true)
  night.run(100,false)
  night.run(3000,true)
  const hopper = night.mobs.animals.find(m=>m.type==='hopper')
  night.mobs.animals.splice(0,night.mobs.animals.length,hopper)
  hopper.p.splice(0,3,feet[0]+.05,9,feet[2])
  hopper.ready = hopper.hop = 1e9
  night.game.town = { near () {},folk:()=>[],towns:[] }
  night.run(900,true)
  assert.ok(Math.hypot(hopper.p[0]-feet[0],hopper.p[2]-feet[2])>.8,'it steps back')
}
