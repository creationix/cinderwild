// Check whether an avatar can reach usable space inside each storey.
// Use the bare slab to identify indoor floor area. A window ledge outside
// the building, or walking on top of a wall, cannot satisfy this check.
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {groundAccess} from './lot-metrics.mjs'
import {loadReport} from './lot-photo.mjs'
import {lotSize,lotMaterials} from '../../schematics/lot-roles.js'
import {protectShell,supported,fitStairs} from '../../schematics/lot-sampler.js'
import {designHouse} from '../../schematics/house-geometry.js'
import {houseTreads} from '../../schematics/stairs.js'
import {width} from '../../schematics/format.js'

const [root,out,...names]=process.argv.slice(2)
if (!out || !names.length) throw Error('Usage: node dev/diffusion/storey-access.mjs <root> <out> attention varied')
const reports=await Promise.all(names.map(n=>loadReport(join(root,'reports','all-'+n+'-floors'))))
const rows=JSON.parse(await readFile(join(root,'floors','validation.json')))
const bytes=gunzipSync(await readFile(join(root,'floors','validation.bin.gz')))
assert.equal(bytes.length,rows.length*(lotSize+1))
for (const {meta} of reports) {
  assert.equal(meta.generator,'floors')
  assert.deepEqual(meta.records.map(r=>r.seed),rows.map(r=>r.seed))
}
const area=width*width, parquet=lotMaterials.indexOf('parquet'), plank=lotMaterials.indexOf('oakPlanks')
const totals={},examples=[]
for (const [i,{levels,entry,seed}] of rows.entries()) {
  if (levels.length<3) continue
  const hint=new Uint8Array(lotSize)
  const offset=i*(lotSize+1)+1
  for (let j=0;j<lotSize;j++) hint[j]=bytes[offset+j]>>4
  const {prompt,wing,heights}=reports[0].meta.records[i]
  const layout=designHouse(prompt,seed,1.45,{wing},heights)
  assert.deepEqual(layout.levels,levels)
  const report={seed,levels}
  function test (label,tokens) {
    const reached=groundAccess(tokens)
    const counts=levels.slice(0,-1).map(y=>{
      let tiles=0
      for (let j=y*area;j<(y+1)*area;j++) if (hint[j]===(y ? plank : parquet) && tokens[j] && reached[j+area]) tiles++
      return tiles
    })
    const row=totals[label]??={n:0,ground:0,all:0,storeys:0,upper:0}
    row.n++
    row.ground+=Number(counts[0]>=4)
    row.all+=Number(counts.every(n=>n>=4))
    row.storeys+=counts.length-1
    row.upper+=counts.slice(1).filter(n=>n>=4).length
    report[label]=counts
  }
  test('reference',reports[0].cells('original',i))
  for (const r of reports) {
    const label=r.meta.network+'-'+r.meta.step
    const sample=r.cells('details',i)
    test(label,sample)
    const guarded=new Uint8Array(sample)
    protectShell(guarded,hint,entry)
    const keep=supported(guarded)
    for (let j=0;j<lotSize;j++) if (!keep[j]) guarded[j]=0
    test(label+'-protected',guarded)
    report[label+'-edits']=fitStairs(guarded,hint,houseTreads(layout,false),entry)
    const joined=supported(guarded)
    for (let j=0;j<lotSize;j++) if (!joined[j]) guarded[j]=0
    test(label+'-stairs',guarded)
  }
  examples.push(report)
}
console.log(totals)
await writeFile(out,JSON.stringify({totals,examples})+'\n')
