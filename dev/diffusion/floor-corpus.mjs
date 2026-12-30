// Matched counterfactuals for the validation split. Keep each seed, plan
// and wing. Change elevations at the construction stage, before placing
// windows and stairs. None of these input pairs is used for training.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {designHouse} from '../../schematics/house-geometry.js'
import {housePair} from '../../schematics/lot-sampler.js'
import {lotTokens,lotSize} from '../../schematics/lot-roles.js'
import {readBlocks} from '../../schematics/format.js'
import {checkShell} from './check-shell.mjs'
import {rises} from '../../schematics/storeys.js'

const [reference,out,pattern='varied']=process.argv.slice(2)
if (!out) throw Error('Usage: node dev/diffusion/floor-corpus.mjs <pairs> <out> [pattern]')
const meta=JSON.parse(await readFile(join(reference,'lot.json')))
const original=JSON.parse(await readFile(join(reference,'validation.json')))
const bytes=Buffer.alloc((lotSize+1)*original.length)
const rows=[],profiles={},stats={grounded:0,closed:0,clear:0,step:0}
for (const [i,{seed,prompt,wing}] of original.entries()) {
  const plan=designHouse(prompt,seed,1.45,{wing},pattern)
  const pair=housePair(plan)
  const full=readBlocks(pair.full()),bare=readBlocks(pair.bare)
  const check=checkShell(full,pair.entry)
  for (const key of Object.keys(stats)) stats[key]+=Number(check[key])
  const a=lotTokens(bare),b=lotTokens(full)
  const start=i*(lotSize+1)
  bytes[start]=3
  for (let j=0;j<lotSize;j++) bytes[start+j+1]=16*a[j]+b[j]
  const profile=rises(plan.levels).join('/')
  profiles[profile]=(profiles[profile]||0)+1
  rows.push({seed,prompt,wing,entry:pair.entry,levels:plan.levels,profile})
}
console.log(rows.length,'houses',Object.keys(profiles).length,'floor profiles',stats)
for (const [k,n] of Object.entries(stats)) assert.equal(n,rows.length,k)
meta.generator='floors'
meta.heights=pattern
meta.splits.validation={total:rows.length,counts:[0,0,0,rows.length]}
await mkdir(out,{recursive:true})
await writeFile(join(out,'validation.bin.gz'),gzipSync(bytes,{level:1}))
await writeFile(join(out,'validation.json'),JSON.stringify(rows)+'\n')
await writeFile(join(out,'lot.json'),JSON.stringify(meta,null,2)+'\n')
