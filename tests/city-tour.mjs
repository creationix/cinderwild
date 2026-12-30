import assert from 'node:assert/strict'
import terrain,{ index } from '../libs/chunk-data.js'
import { villageTour } from '../libs/village-tour.js'
import { makeBlast } from '../libs/blast.js'
import { settlementLife } from '../libs/town.js'

assert.equal(villageTour(new URLSearchParams('village=underground&coop=new')),undefined)
const kits=new Set()
for (let visit=1;visit<=4;visit++) {
  const tour=at=>villageTour(new URLSearchParams({village:'underground',visit,at}))
  const overlook=tour('air')
  const gen=terrain(overlook.seed,overlook.open)
  overlook.arrive(gen)
  const {x,y,z,kit}=overlook.square
  kits.add(kit)
  assert.equal(gen.city(x,z),overlook.square)
  assert.equal(gen.city(12,15),undefined)
  assert.ok(y<0 && overlook.count>=6)
  const world={loaded:()=>true,solid:()=>false}
  const game=makeBlast(world)
  const life=game.town=settlementLife(game,world,gen)
  let time=0
  for (const view of [overlook,tour('street'),tour('map')]) {
    view.arrive(gen)
    assert.equal(view.square,overlook.square)
    const [a,h,b]=view.feet.map(Math.floor)
    const chunk=gen(a>>4,b>>4,[],[],[],[],[])
    assert.ok(!chunk[index(a,h,b)] && !chunk[index(a,h+1,b)],'clear camera')
    if (view!==overlook) assert.ok(chunk[index(a,h-1,b)],'solid footing')
    // The far side of the dock used to register one city on every tick.
    for (let i=0;i<24;i++) life.tick(time+=600,view.feet,9)
    assert.equal(life.towns.length,1)
    assert.equal(life.near(view.feet)?.key,'city:'+x+','+z)
    assert.equal(life.near([x,y+100,z]),undefined)
  }
  const data=structuredClone(life.shared)
  life.reset()
  life.bind(data)
  life.tick(time+=600,overlook.feet,9)
  assert.equal(life.towns.length,1)
}
assert.equal(kits.size,4)
console.log('All four city tours have clear viewpoints and register one town each')
