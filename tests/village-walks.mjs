// These are real walks in the meadow tour. If the seed, planning or
// starting village changes, update the photographs and printed routes.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import terrain from '../libs/chunk-data.js'
import { villageTour } from '../libs/village-tour.js'
import { settlementLife } from '../libs/town.js'
import { makeBlast } from '../libs/blast.js'

const page=readFileSync(new URL('../blog/turn-left-at-the-bell/index.html',import.meta.url),'utf8')
const tour=villageTour(new URLSearchParams('village=meadow&at=street'))
const gen=terrain(tour.seed,tour.open)
tour.arrive(gen)
const {x,y,z}=tour.square
const world={loaded:()=>true,solid:()=>false}
const game=makeBlast(world)
const town=settlementLife(game,world,gen)
town.tick(0,tour.feet,8)
const village=town.near(tour.feet)
assert.deepEqual([x,y,z,tour.count,village.name],[102,13,110,14,'Heronstead'])
for (const [slot,name,plan] of [[5,'Fen',7],[4,'Bea',45],[3,'Nico',34]]) {
  assert.equal(town.name(village,slot),name)
  assert.equal(gen.homes(x,z)[slot].plan.id,plan)
  const points=[[0,0],...town.route(village,slot).map(([u,v])=>[u-x-.5,v-z-.5])]
  const line=points.filter(([u,v],i)=>{
    if (!i || i===points.length-1) return true
    const [a,b]=points[i-1],[c,d]=points[i+1]
    return 2*u!==a+c || 2*v!==b+d
  })
  const tag=page.match(new RegExp('<polyline id="'+name.toLowerCase()+'-route"[^>]*>'))?.[0]
  assert.ok(tag?.includes('points="'+line.join(' ')+'"'),name+'’s walk should follow the game route')
}
console.log('Heronstead, its three houses and the map routes match the live game generator')
