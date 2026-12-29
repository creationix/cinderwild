// The fox friend keeps up, naps, warns, and can't be hurt. Monsters stay away
// from home.
import assert from 'node:assert/strict'
import { makeMobs } from '../libs/mobs.js'
import { friendId } from '../libs/friend.js'
import { hearth } from '../libs/hearths.js'
import { blocks } from '../libs/blocks.js'

const kinds = new Uint8Array(8192).fill(blocks.grass.index+1,8*256,9*256)
const occupancy = new Uint32Array(256).fill(511), columns = new Map()
for (let i=-6;i<=8;i++) for (let j=-6;j<=8;j++) columns.set(i+','+j,{ kinds,occupancy })
const world = { columns,edits:[],loaded:() => true,solid:(x,y) => y<9,kindAt:() => -1 }
const dry = { get () {},contact (m) { m.current = [0,0,0]; return false },underwater:() => false,hot:() => false }
const mobs = makeMobs(world,dry,undefined,undefined,undefined,undefined,() => {}), home = hearth('meadow'), feet = home.wake.map((n,i) => i===1 ? n : n+.5), eye = [0,0,0]
const players = new Map()
const game = mobs.game = { mobs,gear:mobs.gear,home,viewYaw:0,night:false,liquids:dry,quest:{ state:{ tasks:32 } },coop:{ players,hosting:true,feedback () {} },town:{ near () {},folk:() => [],gone:() => false,victory () {},fallen () {} } }
if (!mobs.gear.survival) mobs.gear.toggleMode(0)
let now = 0, growled = false
const fox = () => mobs.animals.find(m => m.home===friendId), away = () => Math.hypot(fox().p[0]-feet[0],fox().p[2]-feet[2])
function run (ms,night = false,walk = 0) {
  game.night = night
  for (const end=now+ms;now<end;) {
    now += 50
    feet[2] += walk/20
    eye.splice(0,3,feet[0],feet[1]+1.62,feet[2])
    mobs.stats.immune = now+2000
    mobs.update(now,eye,false,feet,night)
    growled ||= /growls/.test(mobs.gear.message)
    assert.ok(mobs.animals.filter(m => m.home===friendId).length<2,'only one friend')
    if (home.inside(feet)) for (const m of mobs.animals) assert.ok(!m.hostile || m.dead || !home.inside(m.p),'nothing hunts at home')
  }
}
run(1000)
assert.ok(fox(),'it is home from the start')
run(12000,true)
assert.ok(fox().still && home.inside(fox().p),'it naps in its corner at night')
mobs.frighten(fox().p.map(Math.floor),now,8)
mobs.wound(fox(),99,now)
assert.ok(!fox().dead,'nothing hurts it')
run(14000,false,5.5)
assert.ok(away()<9,'it keeps up with a walk: '+away())
run(3000)
assert.ok(away()<4.5 && !fox().still,'it stays close by: '+away())
// Slow animals in its way don't hold it up.
const slow = mobs.animals.find(m => m.home!==friendId && !m.hostile && !m.dead)
assert.ok(slow)
feet[2] += 12
const start = fox().p[2]
for (let i=0;i<28;i++) {
  const [x,y,z] = fox().p
  if (i%7===0) slow.p.splice(0,3,x+.1,y,z+1)
  run(50)
}
assert.ok(fox().p[2]-start>4,'it slips round a slow animal: '+(fox().p[2]-start))
run(14000,true)
assert.ok(growled,'it warns of what comes at night')
// Someone who comes back from far away finds it beside them.
feet[0] += 70
run(1500)
assert.ok(away()<9,'it turns up again: '+away())
// With nobody left standing it waits.
mobs.stats.respawn = 1e9
run(500)
mobs.stats.respawn = 0
// Older worlds have no home, and no friend.
game.home = undefined
mobs.reset()
run(2000)
assert.ok(!fox())
console.log('The fox friend follows, naps, warns and stays safe')
