// Matched counterfactuals for the validation split. Keep each seed, plan
// and wing. Change elevations at the construction stage, before placing
// windows and stairs. None of these input pairs is used for training.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {designHouse,layoutHouse} from '../../schematics/house-geometry.js'
import {housePair} from '../../schematics/lot-sampler.js'
import {lotTokens,lotSize,lotMaterials} from '../../schematics/lot-roles.js'
import {readBlocks} from '../../schematics/format.js'
import {checkShell} from './check-shell.mjs'
import {rises} from '../../schematics/storeys.js'

const [reference,out,pattern='varied']=process.argv.slice(2)
if (!out) throw Error('Usage: node dev/diffusion/floor-corpus.mjs <pairs> <out> [pattern]')
const meta=JSON.parse(await readFile(join(reference,'lot.json')))
const original=JSON.parse(await readFile(join(reference,'validation.json')))
const upper=pattern==='upper-slabs', isolate=pattern==='slabs' || upper
const bytes=Buffer.alloc((lotSize+1)*original.length*(isolate ? 2 : 1))
const rows=[],profiles={},stats={grounded:0,closed:0,clear:0,step:0}
function pack (plan,{seed,prompt,wing}) {
  const pair=housePair(plan)
  const full=readBlocks(pair.full()),bare=readBlocks(pair.bare)
  const check=checkShell(full,pair.entry)
  for (const key of Object.keys(stats)) stats[key]+=Number(check[key])
  const a=lotTokens(bare),b=lotTokens(full)
  const start=rows.length*(lotSize+1)
  bytes[start]=3
  for (let j=0;j<lotSize;j++) bytes[start+j+1]=16*a[j]+b[j]
  const profile=rises(plan.levels).join('/')
  profiles[profile]=(profiles[profile]||0)+1
  rows.push({seed,prompt,wing,entry:pair.entry,levels:plan.levels,profile})
  return a
}
const plank=lotMaterials.indexOf('oakPlanks')
for (const row of original) {
  const {seed,prompt,wing}=row
  const plan=designHouse(prompt,seed,1.45,{wing},isolate ? 'fixed' : pattern)
  if (!isolate) {
    pack(plan,row)
    continue
  }
  // A lower wing ending on this floor would give its location away in
  // the roofline. For the upper test hold both the ground storey and
  // the attic still. Repeating a seven-block rise never occurs in the
  // varied training stream.
  const index=upper ? 2 : 1
  if (plan.levels.length<index+2 || plan.volumes.some(v=>v.eave===plan.levels[index]+1)) continue
  const [bottom,top]=upper ? [12,14] : [5,8]
  const [low,high]=upper
    ? ['7-5-6','7-7-4'].map(h=>pack(layoutHouse(plan.plan,seed,h),row))
    : [bottom,top].map(y=>pack({...plan,levels:[0,y,...plan.levels.slice(2)]},row))
  const delta=(top-bottom)*4096
  let moved=0
  for (let j=0;j<lotSize;j++) {
    if (low[j]===high[j]) continue
    const y=j>>12
    assert.ok(y===bottom || y===top,'Change outside the moved floor for '+seed)
    assert.equal(low[j],y===bottom ? plank : 0,seed)
    assert.equal(high[j],y===top ? plank : 0,seed)
    if (y===bottom) {
      assert.equal(high[j+delta],plank,seed)
      moved++
    } else assert.equal(low[j-delta],plank,seed)
  }
  assert.ok(moved>0,seed)
}
console.log(rows.length,'houses',Object.keys(profiles).length,'floor profiles',stats)
for (const [k,n] of Object.entries(stats)) assert.equal(n,rows.length,k)
meta.generator=isolate ? pattern : 'floors'
meta.heights=pattern
meta.splits.validation={total:rows.length,counts:[0,0,0,rows.length]}
await mkdir(out,{recursive:true})
await writeFile(join(out,'validation.bin.gz'),gzipSync(bytes.subarray(0,rows.length*(lotSize+1)),{level:1}))
await writeFile(join(out,'validation.json'),JSON.stringify(rows)+'\n')
await writeFile(join(out,'lot.json'),JSON.stringify(meta,null,2)+'\n')
