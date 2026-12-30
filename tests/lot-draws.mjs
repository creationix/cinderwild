import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtemp,writeFile,unlink,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {noise} from '../dev/diffusion/lot-draws.mjs'
import {lotSize} from '../schematics/lot-roles.js'

// Captured from the original fixed frame and Float64 draw arrays.
const plan=noise('lot-0',12), custom=noise('hold-0',12)
assert.equal(plan.hash,'15c033984eb7b0243e0a1a52a104bcc4d79cfd23855b97efb94a7616f07a3e8b')
assert.equal(custom.hash,'fcba904c040b295749d6095e325c5b20e6c753496fb1b89e09a0be309b49b6a4')
assert.equal(plan.buffer.length,10*lotSize)
assert.ok(noise('lot-0',1).frames.every(step=>step===1))
assert.throws(()=>noise('lot-0',0))
assert.throws(()=>noise('lot-0',1025))
const dir=await mkdtemp(join(tmpdir(),'cinderwild-noise-'))
const path=join(dir,'cases.json')
try {
  const fixture={records:[{seed:'lot-0'},{seed:'hold-0'}],passes:12,drawHashes:[plan.hash,custom.hash]}
  const sample=()=>spawnSync(process.execPath,['dev/diffusion/lot-draws.mjs',path],{maxBuffer:12*lotSize*2})
  await writeFile(path,JSON.stringify(fixture))
  const result=sample()
  assert.equal(result.status,0,String(result.stderr))
  assert.ok(result.stdout.equals(Buffer.concat([plan.buffer,custom.buffer])))
  fixture.records[1].seed='hold-5'
  await writeFile(path,JSON.stringify(fixture))
  const broken=sample()
  assert.notEqual(broken.status,0)
  assert.match(String(broken.stderr),/sampling draws changed for hold-5/)
  assert.ok(broken.stdout.equals(plan.buffer))
} finally {
  await unlink(path)
  await rmdir(dir)
}
console.log('Full precision sampling draws replayed. Changed seed rejected.')
