import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { makePlayer, crashSpeed } from '../libs/player.js'

// Set off a blast beside somebody on flat ground, and see where they end up.
function hit ({ at, radius = 4, feet = [.5,9,.5], mode = 0, flying = false, swimming = false, shield = false, wall = Infinity, more = [] }) {
  const solid = (x,y) => y<9 || x>=wall
  const game = makeBlast({ solid, loaded:() => true, edits:[], rebuild () { this.edits.length = 0 } })
  game.gear.toggleMode(mode)
  if (shield) game.mobs.stats.immune = 1e9
  const player = makePlayer(solid,...feet)
  let now = 1000, top = feet[1], fastest = 0, crash = false, rest
  for (const p of [at,...more]) game.detonate(p,now,radius)
  for (let n=0;n<360;n++) {
    const before = player.feet.slice()
    const landing = player.move(1/60,0,0,false,flying ? 0 : null,1.62,false,undefined,swimming,false,game.gear)
    if (landing?.crash) crash = true
    top = Math.max(top,player.feet[1])
    fastest = Math.max(fastest,Math.hypot(player.feet[0]-before[0],player.feet[2]-before[2])*60)
    // Only the throw is under test, not what the landing does.
    game.update(now += 1000/60,null,player.feet,player.eye)
    if (n>5 && !game.gear.toss && rest===undefined) rest = n/60
  }
  assert.equal(game.gear.toss ?? null,null,'every throw ends')
  return { far:Math.hypot(player.feet[0]-feet[0],player.feet[2]-feet[2]), x:player.feet[0]-feet[0], high:top-feet[1], fastest, crash, rest, hearts:game.mobs.stats.hearts }
}

const beside = hit({ at:[-3,9,0] }), under = hit({ at:[0,8,0] }), edge = hit({ at:[-7,9,0] })
const rocket = hit({ at:[-4,9,0],radius:6 }), star = hit({ at:[-8,9,0],radius:16 })
for (const [name,r] of Object.entries({ beside,under,edge,rocket,star })) {
  console.log(name+': '+r.far.toFixed(1)+' blocks away, '+r.high.toFixed(1)+' up, '+(r.rest ?? 0).toFixed(1)+' s')
  assert.ok(r.fastest<crashSpeed && !r.crash,name+' is no crash')
}
assert.ok(beside.x>5 && beside.high>1,'TNT throws whoever is beside it away from it')
assert.ok(under.high>6 && under.far<2,'one underfoot throws straight up')
assert.ok(edge.x>0 && edge.x<beside.x/2,'the edge of it only nudges')
assert.ok(rocket.x>beside.x && star.x>rocket.x,'a bigger blast throws farther')
assert.ok(hit({ at:[-12,9,0] }).far<.01,'and one too far off does nothing')

assert.ok(hit({ at:[-3,9,0],shield:true }).x>5,'a shield keeps hearts, not footing')
assert.ok(hit({ at:[-3,9,0],mode:1 }).x>5,'Survival too')
const flyer = hit({ at:[-3,12,0],feet:[.5,12,.5],flying:true })
assert.ok(flyer.x>3 && flyer.x<14 && flyer.high<8,'a flyer is shoved and stays up')
const swimmer = hit({ at:[-3,9,0],swimming:true })
assert.ok(swimmer.x>2 && swimmer.x<beside.x,'a swimmer is shoved less far')
assert.ok(hit({ at:[-3,9,0],wall:3 }).x<3,'walls still stop them')
const many = hit({ at:[-3,9,0],more:[[-3,9,1],[-3,9,-1],[-3,10,0],[-4,9,0]] })
assert.ok(many.fastest<crashSpeed && many.high<15,'blasts at once add up to one big one')
assert.ok(hit({ at:[-3,9,0],more:[[3,9,0]] }).far<2,'and opposite ones cancel')
console.log('Blasts throw walkers, flyers and swimmers')
