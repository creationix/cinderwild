import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { fieldNetwork } from '../../schematics/wasm-models.js'
const [dir,weights='schematics/field-model.bin']=process.argv.slice(2)
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile(weights))
const floats=async name=>new Float32Array(Uint8Array.from(await readFile(join(dir,name+'.bin'))).buffer)
const fields=await floats('field'),conditions=await floats('condition'),out=await floats('out')
const n=net.input.length
assert.equal(out.length,n*5)
let peak=0, sum=0
for (let i=0;i<5;i++) {
  net.input.set(fields.subarray(n*i,n*i+n))
  net.condition.set(conditions.subarray(i*24,i*24+24))
  const result=net.predict()
  for (let j=0;j<n;j++) {
    const error=Math.abs(result[j]-out[i*n+j])
    sum+=error
    peak=Math.max(peak,error)
  }
}
console.log(out.length,'velocity predictions, worst',peak,'mean',sum/out.length)
assert.ok(peak<.0002 && sum/out.length<.00001)
