// Replay the live workshop's optional finishing steps. Start before
// unsupported blocks are removed, exactly as the browser does.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {designHouse} from '../../schematics/house-geometry.js'
import {houseTreads,surfaceTreads} from '../../schematics/stairs.js'
import {lotSize,lotMaterials} from '../../schematics/lot-roles.js'
import {protectShell,fitStairs} from '../../schematics/lot-sampler.js'
import {measureLot,groundAccess} from './lot-metrics.mjs'

const [test,out,...dirs]=process.argv.slice(2)
if (!dirs.length) throw Error('Usage: node dev/diffusion/finish-study.mjs <floor or Custom holdout> <results.json> <12-pass report folder> ...')
const read=async (dir,name)=>JSON.parse(await readFile(join(dir,name+'.json')))
const unpack=async (dir,name)=>gunzipSync(await readFile(join(dir,name+'.bin.gz')))
const {generator}=await read(test,'lot'), custom=generator==='custom'
assert.ok(custom || generator==='floors')
const cases=await read(test,'validation'), packed=await unpack(test,'validation')
const count=cases.length
assert.equal(packed.length,count*(lotSize+1))
const map=custom && await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
const runs=[]
for (const dir of dirs) {
  const {network,step,stats,records,modes,passes,generator:name}=await read(dir,'report')
  assert.equal(name,generator)
  assert.equal(passes,12)
  assert.deepEqual(records.map(r=>r.seed),cases.map(c=>c.seed))
  assert.deepEqual(modes,['original','details'])
  const bytes=await unpack(dir,'raw')
  assert.equal(bytes.length,2*count*lotSize)
  runs.push({id:network+'-'+step,stats:stats.details,bytes:bytes.subarray(count*lotSize)})
}
assert.equal(new Set(runs.map(r=>r.id)).size,runs.length)
const totals={}, rows=[], area=64*64
const plank=lotMaterials.indexOf('oakPlanks'), parquet=lotMaterials.indexOf('parquet')
for (const [i,item] of cases.entries()) {
  const {seed,prompt,wing,levels,entry}=item
  const layout=custom ? surfaceLayout(diffuseField(map,{seed,prompt,passes:32,guidance:1.5}).field,'survey','',{seed,heights:'varied'})
    : designHouse(prompt,seed,1.45,{wing},'varied')
  assert.deepEqual(layout.levels,levels)
  const treads=Array.from(custom ? surfaceTreads(layout,new Set(),false) : houseTreads(layout,false))
  const start=i*(1+lotSize)
  assert.equal(packed[start],3)
  const hint=new Uint8Array(lotSize)
  for (let j=0;j<lotSize;j++) hint[j]=packed[start+1+j]>>4
  const row={seed,levels}
  function check (id,data) {
    const {grid,stats}=measureLot(data,'details',entry)
    const reached=groundAccess(grid)
    const floors=levels.slice(0,-1).map(y=>{
      let n=0
      for (let j=y*area;j<(y+1)*area;j++)
        if (hint[j]===(y ? plank : parquet) && grid[j] && reached[j+area]) n++
      return n
    })
    const all=floors.every(n=>n>=4)
    const item=totals[id]??={houses:0,entry:0,enclosed:0,multi:0,upstairs:0,allChecks:0}
    item.houses++
    item.entry+=Number(stats.allReachable)
    item.enclosed+=Number(stats.enclosed)
    if (floors.length>1) {
      item.multi++
      item.upstairs+=Number(all)
    }
    item.allChecks+=Number(stats.allReachable && stats.enclosed && all)
    row[id]={entry:stats.allReachable,enclosed:stats.enclosed,floors}
    return stats
  }
  for (const {id,stats,bytes} of runs) {
    const draft=new Uint8Array(bytes.subarray(i*lotSize,(i+1)*lotSize))
    const raw=check(id,draft)
    for (const key of ['allReachable','enclosed','removed']) assert.equal(raw[key],stats[i][key],seed+' '+key)
    protectShell(draft,hint,entry)
    check(id+'-shell',draft)
    row[id+'-edits']=fitStairs(draft,hint,treads,entry)
    check(id+'-stairs',draft)
  }
  rows.push(row)
}
await writeFile(out,JSON.stringify({generator,totals,rows})+'\n')
console.log(generator,JSON.stringify(totals))
