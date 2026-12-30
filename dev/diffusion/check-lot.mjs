import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { lotNetwork } from '../../schematics/wasm-models.js'
import { lotMaterials,lotSize } from '../../schematics/lot-roles.js'

const [folder,weights='schematics/lot-model.bin',wasm='schematics/lot.wasm']=process.argv.slice(2)
if (!folder) throw Error('Usage: node dev/diffusion/check-lot.mjs <checks> [model] [wasm]')
const load=file=>readFile(join(folder,file))
const net=await lotNetwork(await readFile(wasm),await readFile(weights))
assert.deepEqual(net.meta.materials,lotMaterials)
const tokens=await load('tokens.bin'), hints=await load('hint.bin')
const kinds=[0,3,4]
for (let i=0;i<kinds.length;i++) {
  net.tokens.set(tokens.subarray(i*lotSize,(i+1)*lotSize))
  net.hint.set(hints.subarray(i*lotSize,(i+1)*lotSize))
  const ref=await load('lot-'+i+'.bin')
  const expected=new Float32Array(ref.buffer,ref.byteOffset,ref.byteLength/4)
  const start=performance.now()
  const result=net.predict(kinds[i])
  const time=performance.now()-start
  assert.equal(result.length,expected.length)
  let max=0,errors=0,regret=0
  for (let p=0;p<result.length;p+=12) {
    let a=p,b=p
    for (let j=p;j<p+12;j++) {
      max=Math.max(max,Math.abs(result[j]-expected[j]))
      if (result[j]>result[a]) a=j
      if (expected[j]>expected[b]) b=j
    }
    if (a!==b) {
      errors++
      regret=Math.max(regret,expected[b]-expected[a])
    }
  }
  console.log(net.meta.step,'steps, case',i,result.length,'logits, peak error',max,
    'different winners',errors,'largest gap',regret,'ms',Math.round(time),net.bytes,'WASM bytes')
  assert.ok(max<.001 && regret<.001)
}
