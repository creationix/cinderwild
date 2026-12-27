import assert from 'node:assert/strict'
import { makeFire } from '../libs/fire.js'
import { makeLiquids, full } from '../libs/liquids.js'
import { blocks } from '../libs/blocks.js'

function run (height,feet) {
  const grid = new Map()
  const world = {
    loaded:()=>true,
    solid:(x,y,z)=>y<height || grid.has([x,y,z].join()),
    kindAt:(x,y,z)=>grid.get([x,y,z].join()),
    place:(x,y,z,k)=>grid.set([x,y,z].join(),k),
    melt:(x,y,z)=>grid.delete([x,y,z].join())
  }
  const liquids=makeLiquids(world)
  liquids.raining=true // Puddles don't dry
  const fire=makeFire(world,[],()=>{},liquids)
  world.place(0,height,0,blocks.snow.index)
  assert.ok(fire.ignite(0,height,0,0,[0,height+1,0]))
  for(let t=0;t<3500;t+=100) liquids.update(t,fire,feet,feet && [feet[0],feet[1]+1.6,feet[2]])
  // One block of snow makes one block of water, which settles as a puddle.
  assert.equal([...liquids.cells.values()].reduce((n,c)=>n+c.level,0),full)
  assert.ok(liquids.cells.size>=4)
  assert.equal(fire.flames.size,0)
  return {grid,fire,liquids}
}
assert.equal(run(10).grid.size,0)
const {grid,fire,liquids}=run(25)
grid.set('3,25,3',blocks.ice.index)
assert.ok(fire.ignite(3,25,3,4000))
assert.ok(liquids.source(3,25,3))
console.log('Snow and ice melt into the water they held')
