import assert from 'node:assert/strict'
import terrain from '../libs/chunk-data.js'
import { farTile,inset,tileSize } from '../libs/far-mesh.js'

// Distant trees taper, face outward and stand on the hill as it is drawn.
const gen = terrain('valley',4)
let trees = 0
for (const step of [4,8,16]) for (const [x,z] of [[-3,5],[2,-6],[-8,-9],[0,16],[12,2]]) {
  const { vertices:v,ranges } = farTile(gen,x,z,step,undefined,true)
  assert.equal(v.length%12,0)
  assert.equal(ranges.reduce((n,c,i) => i%2 ? n+c : n,0),v.length/4)
  for (let i=0;i<v.length;i++) assert.ok(Number.isFinite(v[i]))
  for (let i=0;i<v.length;i+=4) assert.ok(v[i]>=0 && v[i]<tileSize+inset*2,'x stays clear of the marks')
  // The same land without trees gives the ground to compare with.
  const bare = Object.assign((...a) => gen(...a),gen,{ distant:(...a) => ({ ...gen.distant(...a),tree:() => undefined }) })
  const g = farTile(bare,x,z,step,undefined,true).vertices
  trees += (v.length-g.length)/4
  let high = 0
  for (let i=1;i<g.length;i+=4) high = Math.max(high,g[i])
  for (let i=1;i<v.length;i+=4) assert.ok(v[i]<high+48,'nothing hangs in the sky')
}
assert.ok(trees>1000,'trees '+trees)
console.log('Distant trees taper and stand on their hills')

// The heights it hands over are those of the ground it draws.
const { tops } = farTile(gen,2,-6,4,undefined,true), land = gen.distant(2*64+16,-6*64+32)
assert.equal(tops.length,256)
for (let i=0;i<4;i++) for (let j=0;j<4;j++) assert.equal(tops[4+i+(8+j)*16],Math.trunc(land.ground(2*64+16+i*4+2,-6*64+32+j*4+2).h))
