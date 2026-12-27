import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { full } from '../libs/liquids.js'
import { index } from '../libs/height.js'

// Flat ground at 8 with a pond four deep in it. Blasts dig real holes.
function stage () {
  const holes = new Map(), key = (...p)=>p.join(), heard = []
  const world = { edits:[],loaded:(x,z)=>Math.abs(x)<64 && Math.abs(z)<64,
    solid:(x,y,z)=>holes.get(key(x,y,z)) ?? y<8,place(){},rebuild(){} }
  const game = makeBlast(world,s=>heard.push(s))
  game.gear.toggleMode(0)
  const slots = new Map()
  for (let x=-6;x<=6;x++) for (let z=-6;z<=6;z++) for (let y=4;y<8;y++) {
    holes.set(key(x,y,z),false)
    const id = (x>>4)+','+(z>>4)
    if (!slots.has(id)) slots.set(id,[])
    slots.get(id).push(index(x,y,z))
  }
  for (const [id,list] of slots) game.columnReady(...id.split(',').map(Number),0,list)
  game.liquids.raining = true
  let now = 0
  const t = { game,heard,
    get now () { return now },
    units:()=>[...game.liquids.cells.values()].reduce((n,c)=>n+c.level,0)+game.splash.blobs.reduce((n,b)=>n+b.units,0),
    boom (x,y,z,r) {
      for (let a=-r;a<=r;a++) for (let b=-r;b<=r;b++) for (let c=-r;c<=r;c++) if (a*a+b*b+c*c<=r*r && y+b>0) holes.set(key(x+a,y+b,z+c),false)
      game.explode([x,y,z],now,r)
    },
    run (seconds,feet=()=>null) { for (let i=0;i<seconds*60;i++) { now += 1000/60; const f = feet(i/60); game.update(now,null,f,f && [f[0],f[1]+1.62,f[2]]) } } }
  t.run(.1)
  return t
}

// A blast in a pond throws its water up, and every unit comes down again.
let t = stage()
const was = t.units()
assert.equal(was,13*13*4*full)
t.boom(0,6,0,4)
assert.ok(t.game.splash.blobs.length>20)
assert.equal(t.units(),was)
let high = 0, wide = 0
t.run(4,()=>{ for (const {p} of t.game.splash.blobs) { high = Math.max(high,p[1]); wide = Math.max(wide,Math.abs(p[0]),Math.abs(p[2])) } })
assert.ok(high>11 && high<30,'thrown up to '+high)
assert.ok(wide>5,'and outward '+wide)
assert.equal(t.game.splash.blobs.length,0)
assert.equal(t.units(),was)
assert.ok(t.heard.includes('plunge'))
t.run(30)
assert.equal(t.units(),was)
// On dry ground there is nothing to throw.
t = stage()
t.boom(40,6,40,4)
assert.equal(t.game.splash.blobs.length+t.game.splash.rings.length,0)

// A guest sees the same show, but only the host's water is real.
t = stage()
t.game.coop = { hosting:false,players:new Map(),update(){} }
t.boom(0,6,0,4)
const left = [...t.game.liquids.cells.values()].length
t.run(4)
assert.equal(t.game.liquids.cells.size,left)
assert.equal(t.game.splash.blobs.length,0)

// Faster dives make bigger rings. Wading in makes none.
const dive = speed => {
  const t = stage()
  t.run(.8,s=>[.5,Math.max(7.3,8+speed*.4-s*speed),.5])
  return { force:t.game.splash.rings[0]?.force ?? 0,beads:t.game.debris.length,heard:t.heard,t }
}
const small = dive(7), big = dive(30)
assert.ok(small.force>0 && big.force>small.force*2)
assert.ok(big.beads>small.beads)
assert.ok(small.heard.includes('splash') && big.heard.includes('plunge'))
assert.equal(dive(1.5).force,0)
// A dive is one splash, and so is another player's.
assert.equal(big.t.game.splash.rings.length,1)
t = stage()
const players = new Map([['a',{ feet:[2.5,14,2.5] }]])
t.game.coop = { hosting:true,players,update(){} }
t.run(1.2,s=>{ if (Math.round(s*60)%6===0) players.get('a').feet = [2.5,Math.max(7.2,14-s*10),2.5]; return null })
assert.equal(t.game.splash.rings.length,1)

// The crest pushes a swimmer away as it passes, then leaves them be.
t = stage()
t.game.splash.blast([-5,7,0],1,{ lost:[],near:7 },t.now)
let pushed = 0
t.run(4,()=>{ pushed = Math.max(pushed,t.game.mobs.stats.current?.[0] ?? 0); return [2.5,6.5,.5] })
assert.ok(pushed>.3 && pushed<4,'pushed '+pushed)
t.run(1.5,()=>[2.5,6.5,.5])
assert.deepEqual(t.game.mobs.stats.current,[0,0,0])
assert.equal(t.game.splash.rings.length,0)
console.log('Splashes: thrown water, dives, rings, pushes and guests passed')
