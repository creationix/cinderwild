import assert from 'node:assert/strict'
import {createWorld} from '../libs/world.js'
import terrain from '../libs/chunk-data.js'
import {index,ceiling} from '../libs/height.js'
import {makeBlast} from '../libs/blast.js'
import {blocks} from '../libs/blocks.js'
import {fox} from '../libs/fox.js'
import {coats} from '../libs/friend.js'

for (const [x,z,seed='craft'] of [[14,20],[-144,144],[48,144],[-48,48],[240,144],[-144,-144,'honey'],[144,48,'honey'],[240,-48,'honey']]) {
  const columns = new Map(), eye=[x,x===14 ? 12 : terrain(seed).height(x,z)+4,z]
  const next=createWorld(seed,()=>null)
  const at = (a,b)=>columns.get([a>>4,b>>4].join())
  const kindAt=(a,y,b)=>y>=ceiling ? -1 : at(a,b)?.kinds[index(a,y,b)]-1
  const solid=(a,y,b)=>!at(a,b) || kindAt(a,y,b)>=0
  const game=makeBlast({seed,columns,kindAt,solid,loaded:(a,b)=>!!at(a,b),edits:[]})
  for (;;) {
    const c=next(eye,[],4)
    if (!c) break
    columns.set([c.x,c.z].join(),c)
    game.columnReady(c.x,c.z,0,c.pond,c.lava)
  }
  const {animals,stats,interact,update}=game.mobs
  update(0,eye,false,null,false,true)
  const guide=animals.find(m=>m.type==='fox')
  if (x===14) { assert.ok(!guide); continue }
  assert.ok(guide,'fox at '+[x,z])
  assert.ok(animals.every(m=>!m.hostile))
  const p=guide.p
  stats.hearts=4
  assert.ok(interact([p[0],p[1]+.6,p[2]+1],[0,0,-1],null,1))
  assert.equal(stats.hearts,4.5)
  assert.ok(stats.trail,'trail at '+[x,z])
  const {chest,path}=stats.trail
  assert.ok(path.length>1 && path.length<=80)
  const depth = path.at(-1)[1]-chest[1]-1
  assert.ok(depth>=4 && depth<=7)
  assert.deepEqual(path.at(-1),[chest[0],chest[1]+depth+1,chest[2]])
  for(let i=1;i<=depth;i++) assert.ok(solid(chest[0],chest[1]+i,chest[2]))
  assert.equal(stats.trail.depth,depth)
  assert.ok(Math.hypot(chest[0]-x,chest[2]-z)>6)
  assert.equal(kindAt(...chest),blocks.treasure.index)
  for (const [a,b,c] of path) {
    assert.ok(!solid(a,b,c) && !solid(a,b+1,c) && solid(a,b-1,c))
    assert.ok(!game.liquids.get(a,b,c))
  }
  console.log('Fox near',x,z,'led to',chest,'in',path.length,'steps')
  const initial=p.slice()
  for (let t=50;t<=2000;t+=50) update(t,[initial[0]+11,initial[1]+1.62,initial[2]],false,null,false,true)
  assert.equal(stats.trail.step,1)
  for (let t=2050;t<40000;t+=50) update(t,[p[0],p[1]+1.62,p[2]],false,null,false,true)
  assert.equal(stats.trail.step,path.length-1)
  assert.equal(stats.trail.arrived,true)
  assert.ok(Math.hypot(p[0]-chest[0]-.5,p[2]-chest[2]-.5)<2)
  const [a,b,c]=chest
  at(a,c).kinds[index(a,b,c)]=0
  update(40100,eye,false,null,false,true)
  assert.equal(stats.trail,null)
  const parts=[]
  fox((...args)=>parts.push(args),guide,.5,false,100)
  assert.ok(parts.flat().every(Number.isFinite) && parts.length<30)
}
// Every home's fox can be drawn, awake and asleep. One that throws leaves the
// whole screen black.
for (const [home,coat] of Object.entries(coats)) for (const still of [false,true]) for (const turns of [false,true]) {
  const parts = [], within = turns ? (at,pitch,yaw,roll,draw) => { parts.push([...at,pitch,yaw,roll]); draw() } : undefined
  fox((...args) => parts.push(args),{ x:1,still,small:1,petUntil:0 },.5,false,100,undefined,within,coat)
  assert.ok(parts.length>8 && parts.flat().every(Number.isFinite),home)
}
