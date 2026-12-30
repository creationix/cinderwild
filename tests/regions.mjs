import assert from 'node:assert/strict'
import { lands } from '../libs/lands.js'
import { blocks } from '../libs/blocks.js'
import { index,layers } from '../libs/height.js'
import { landLot,lotColumn,lotFloor } from '../libs/lot.js'
import { regions,regionalOptions,landName } from '../schematics/regions.js'

const material=name=>((blocks[name].index+1)<<5)|24
const slab={left:-8,right:16,front:18,back:-11}
assert.deepEqual(Object.keys(regions).sort(),[...lands.map(l=>l.id),'underground'].sort())
assert.throws(()=>landLot({...slab,land:'volcano'}),/Unknown/)
assert.throws(()=>regionalOptions('constructor','6'),/Unknown/)
assert.equal(landName('snows'),'the white reach')
assert.equal(lotColumn(0,0)[index(0,lotFloor-1,0)],material('grass'))
assert.equal(lotColumn(-3,0).some(Boolean),false)
const surfaces={dunes:'sand',mesas:'redSand',snows:'snow',underground:'slateBrick',meadow:'grass'}
for (const [land,{p}] of Object.entries(regions)) {
  for (const name of Object.values(p)) assert.ok(blocks[name],name)
  const {seed:a,...one}=regionalOptions(land,'a','shared')
  const {seed:b,...two}=regionalOptions(land,'b','shared')
  assert.deepEqual(one,two)
  assert.notEqual(a,b)
  const first=landLot({...slab,land}),second=landLot({...slab,land})
  const near=first(0,0,[],[]), edge=first(1,1,[],[])
  assert.equal(near.length,256*layers)
  // Reversing the request order at a chunk boundary must not move a
  // single prop in the second viewport.
  const flowers=[],again=[]
  const far=first(-2,-3,[],flowers)
  assert.deepEqual(second(-2,-3,[],again),far,land)
  assert.deepEqual(again,flowers)
  assert.deepEqual(second(1,1,[],[]),edge,land)
  assert.deepEqual(second(0,0,[],[]),near,land)
  assert.ok(near[index(0,lotFloor-1,0)])
  if (land in surfaces) assert.equal(near[index(0,lotFloor-1,0)],material(surfaces[land]),land)
  for (const [x,z] of [[0,0],[15,15],[16,18],[-8,-11]]) {
    const chunk=first(x>>4,z>>4,[],[])
    assert.ok(chunk[index(x,lotFloor-1,z)])
    for (let y=lotFloor;y<64;y++) assert.equal(chunk[index(x,y,z)],0,land+' has scenery inside a building')
  }
}
console.log('All workshop landscapes share game materials, a level clearing and repeatable scenery.')
