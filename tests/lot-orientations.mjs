import assert from 'node:assert/strict'
import { rotations,stairRotation } from '../libs/orientation.js'
import { orientRow,direction } from '../dev/diffusion/orient-lot.mjs'
import { houseSchematic } from '../schematics/build-house.js'
import { layoutHouse } from '../schematics/house-geometry.js'
import { keyOf,readBlocks } from '../schematics/format.js'

const layout=layoutHouse({span:16,length:32,storeys:2,pitch:1,roof:'clipped',wing:'cross',
  wingSpan:12,reach:10,offset:1,lower:true,wingPitch:1},'offset')
const source=houseSchematic(layout,'slate').blocks
const variants=new Set()
function basis(turn) { return rotations[turn===undefined || turn===24 ? 10 : turn] }
for (let t=0;t<8;t++) {
  const inverse=t>=4 ? t : (4-t)%4
  const oriented=readBlocks(source.map(row=>orientRow(row,t)))
  variants.add(oriented.map(row=>keyOf(...row)).sort((a,b)=>a-b).join(','))
  for (const [i,row] of oriented.entries()) {
    const original=orientRow(row,inverse)
    assert.deepEqual(original.slice(0,4),source[i].slice(0,4))
    assert.deepEqual(basis(original[4]),basis(source[i][4]))
  }
  for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const stair=orientRow([0,0,0,'stair',stairRotation(dx,dz)],t)
    assert.equal(stair[4],stairRotation(...direction(dx,dz,t)))
  }
  for (const name of ['oakLog','furnace','furnaceOn','stair']) for (let turn=0;turn<24;turn++) {
    const row=orientRow([-32,1,31,name,turn],t)
    const a=basis(turn),b=basis(row[4])
    for (const j of [3,6]) {
      const [x,z]=direction(a[j],a[j+2],t)
      assert.ok(b[j]===x && b[j+1]===a[j+1] && b[j+2]===z)
    }
  }
}
assert.equal(variants.size,8)
console.log('Eight distinct poses invert correctly. Uphill, log axes and furnace facings passed.')
