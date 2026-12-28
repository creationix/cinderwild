// Every lair that stands in the open can be walked to in a new world, one step
// up at a time. Worlds from before the trails keep their ground.
import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { lands } from '../libs/lands.js'

const first = 5+lands.length
// Each of these had a lair nobody could reach on foot.
for (const [seed,start,id] of [['f91249b4',2,3],['comet',1,3],['ember',3,3],['maple',10,3],['q7',10,3],['otter',10,0],['maple',10,1]]) {
  const make = terrain(seed,first+start), [x,y,z] = make.sky.home(id), columns = new Map()
  const solid = (a,h,c) => {
    const key = (a>>4)+','+(c>>4)
    if (!columns.has(key)) columns.set(key,make(a>>4,c>>4,[],[],[],[]))
    return h<64 && !!columns.get(key)[index(a,h,c)]
  }
  // From the ring outward: a place counts if somebody there could step in.
  const queue = [[0,y,8]], seen = new Set([[0,y,8].join()])
  let out = false
  for (const [a,h,b] of queue) for (const [c,d] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const u = a+c, v = b+d
    out ||= Math.hypot(u,v)>70
    if (Math.hypot(u,v)<=72) for (let k=h-1;k<=h+3;k++) {
      const key = [u,k,v].join()
      if (k<1 || seen.has(key) || !solid(x+u,k-1,z+v) || solid(x+u,k,z+v) || solid(x+u,k+1,z+v) || k<h && solid(x+u,k+2,z+v)) continue
      seen.add(key)
      queue.push([u,k,v])
    }
  }
  assert.ok(out,seed+' has a way up to lair '+id)
  // Nothing stands where the trail meets the ring.
  for (let k=0,met=0;k<24;k++) {
    const u = Math.sin(k*Math.PI/12), v = Math.cos(k*Math.PI/12), place = s => [Math.round(x+u*s),Math.round(z+v*s)]
    if (![10,30,50].every(s => Math.abs(make.sky.trail(...place(s),2)?.side)<1)) { assert.ok(k<23 || met,'the trail was found'); continue }
    met++
    for (let s=6;s<=10;s++) for (const h of [0,1]) assert.ok(!solid(place(s)[0],y+h,place(s)[1]),seed+' lair '+id+' is open at '+s)
  }
  assert.equal(terrain(seed,5+start).sky.trail(x,z+30,99),undefined)
}
console.log('Every open lair has a trail, and older worlds have none')
