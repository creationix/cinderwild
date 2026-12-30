// Input arrays and expected logits come from export-voxel.py --check.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { repairNetwork,voxelNetwork } from '../../schematics/wasm-models.js'

const [dir,kind='voxel',path='schematics/'+kind+'-model.bin']=process.argv.slice(2)
if (!dir || !['voxel','repair'].includes(kind)) throw Error('Usage: node dev/diffusion/check-voxel.mjs <check dir> [voxel|repair] [weights]')
const classes=kind==='repair' ? 9 : 7
const network=kind==='repair' ? repairNetwork : voxelNetwork
const net=await network(await readFile('schematics/'+kind+'.wasm'),await readFile(path))
const inputs=await readFile(join(dir,'tokens.bin'))
const data=await readFile(join(dir,'logits.bin'))
const expected=new Float32Array(data.buffer,data.byteOffset,data.byteLength/4)
const cells=net.tokens.length
assert.equal(inputs.length,cells*3)
assert.equal(expected.length,inputs.length*classes)
const best=(values,start)=>{
  let max=0
  for (let i=1;i<classes;i++) if (values[start+i]>values[start+max]) max=i
  return max
}
for (const [index,family] of net.meta.families.entries()) {
  net.tokens.set(inputs.subarray(index*cells,(index+1)*cells))
  const logits=net.predict(index)
  let max=0,sum=0,different=0
  const target=expected.subarray(index*logits.length,(index+1)*logits.length)
  for (let j=0;j<logits.length;j++) {
    const diff=Math.abs(logits[j]-target[j])
    max=Math.max(diff,max)
    sum+=diff
    if (j%classes===0 && best(logits,j)!==best(target,j)) different++
  }
  console.log(family,{max,mean:sum/logits.length,different})
  assert.ok(max<.001 && sum/logits.length<.00005 && different<=1)
}
console.log(expected.length,'logits verified across three inputs')
