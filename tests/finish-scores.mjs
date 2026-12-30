import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtemp,readFile,writeFile,unlink,rmdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {lotSize,lotMaterials} from '../schematics/lot-roles.js'

const root=await mkdtemp(join(tmpdir(),'cinderwild-scores-'))
const file=name=>join(root,name)
const pane=lotMaterials.indexOf('glass')
const row=y=>4096*y
const target=Buffer.alloc(lotSize),predicted=Buffer.alloc(lotSize)
const records=[{seed:'probe',levels:[0,9,13,17]}]
const meta={records,modes:['original','details'],totals:{details:{n:1}},
  stats:{details:[{enclosed:false,allReachable:true}]}}
const packed=Buffer.alloc(lotSize+1)
packed[0]=3
// Correct first window, missed second, correct third with an extra pane.
// Count misplaced glass on the slab and in the attic only globally.
for (const y of [2,10,15]) target[row(y)]=pane
for (const y of [2,9,14,15,19]) predicted[row(y)]=pane
target.copy(packed,1)
// Also test removing one unwanted block in the bare shell.
packed[1+row(1)]=16
try {
  const check=()=>spawnSync(process.execPath,['dev/diffusion/finish-scores.mjs',root,file('results.json'),root])
  await writeFile(file('validation.json'),JSON.stringify(records))
  await writeFile(file('validation.bin.gz'),gzipSync(packed))
  const data=Buffer.concat([Buffer.from(JSON.stringify(meta)+'\n'),target,predicted])
  await writeFile(file('examples.bin'),gzipSync(data))
  const result=check()
  assert.equal(result.status,0,String(result.stderr))
  const {edits,glass,perRise,houses}=JSON.parse(await readFile(file('results.json')))[root]
  assert.equal(houses[0].errors,4)
  assert.equal(houses[0].entry,true)
  assert.equal(edits.f1,6/10)
  assert.equal(glass.f1,4/8)
  assert.equal(perRise[9].f1,1)
  assert.equal(perRise[4].floors,2)
  assert.equal(perRise[4].f1,2/4)
  assert.equal(perRise[4].required,2)
  records[0].levels=[0,6,12,17]
  await writeFile(file('validation.json'),JSON.stringify(records))
  assert.notEqual(check().status,0)
} finally {
  for (const name of ['validation.json','validation.bin.gz','examples.bin','results.json']) {
    await unlink(file(name)).catch(e=>{if (e.code!=='ENOENT') throw e})
  }
  await rmdir(root)
}
console.log('Window scores respect repeated storeys, slab boundaries and attic glass.')
