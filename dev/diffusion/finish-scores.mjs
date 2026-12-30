// Score the sampled blocks after grounding, before shell or stair repairs.
// These predictions can differ from the single forward pass in score-lot.py.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {lotSize,lotMaterials} from '../../schematics/lot-roles.js'
import {loadReport} from './lot-photo.mjs'

const [data,out,...reports]=process.argv.slice(2)
if (!reports.length) throw Error('Usage: node dev/diffusion/finish-scores.mjs <holdout> <results.json> <report folder> ...')
const read=file=>readFile(join(data,file))
const validation=JSON.parse(await read('validation.json'))
const packed=gunzipSync(await read('validation.bin.gz'))
const offset=packed.length/(1+lotSize)-validation.length
assert.ok(Number.isInteger(offset) && offset>=0)
const glass=lotMaterials.indexOf('glass')
const scores={}
const counts=()=>({matched:0,placed:0,required:0})
function metrics (c) {
  const {matched,placed,required}=c
  return {...c,precision:placed ? matched/placed : null,recall:required ? matched/required : null,
    f1:placed+required ? 2*matched/(placed+required) : null}
}
let seeds
for (const dir of reports) {
  const {meta,cells}=await loadReport(dir)
  const {network,step,sampler,passes,temperature,airBias,records,totals}=meta
  const order=records.map(r=>r.seed)
  assert.equal(totals.details.n,records.length)
  assert.ok(records.length>0)
  seeds??=validation.slice(0,records.length).map(r=>r.seed)
  assert.deepEqual(order,seeds)
  const edit=counts(),windows=counts(),perRise={},houses=[]
  for (const [i,seed] of seeds.entries()) {
    const target=cells('original',i), grid=cells('details',i)
    const start=(offset+i)*(1+lotSize)+1
    assert.equal(packed[start-1],3)
    const row=counts(),bands=[]
    let errors=0
    const {levels}=validation[i]
    if (records[i].levels) assert.deepEqual(records[i].levels,levels)
    if (levels) for (let k=1;k<levels.length;k++) {
      const rise=levels[k]-levels[k-1]
      const band=perRise[rise]??={floors:0,...counts()}
      band.floors++
      // A window on a slab or above the eaves only counts in the global total.
      for (let y=levels[k-1]+1;y<levels[k];y++) bands[y]=band
    }
    for (let j=0;j<lotSize;j++) {
      const value=packed[start+j],hint=value>>4,a=target[j],b=grid[j]
      if (a!==(value&15)) throw Error('Wrong reference for '+seed)
      if (a!==b) errors++
      if (a!==hint) row.required++
      if (b!==hint) {
        row.placed++
        if (a===b) row.matched++
      }
      if (a!==glass && b!==glass) continue
      const band=bands[j>>12]
      for (const w of band ? [windows,band] : [windows]) {
        if (a===glass) w.required++
        if (b===glass) w.placed++
        if (a===b) w.matched++
      }
    }
    for (const k of Object.keys(edit)) edit[k]+=row[k]
    const {allReachable,enclosed}=meta.stats.details[i]
    houses.push({seed,...row,errors,entry:allReachable,enclosed})
  }
  for (const k of Object.keys(perRise)) perRise[k]=metrics(perRise[k])
  const {n,removed,allReachable,enclosed}=totals.details
  const result={network,step,sampler,passes,temperature,airBias,n,removed,allReachable,enclosed,
    edits:metrics(edit),glass:metrics(windows)}
  scores[dir]={...result,perRise,houses}
  console.log(dir,n,removed,allReachable,enclosed,...[result.edits.f1,result.glass.f1].map(v=>v?.toFixed(4)))
}
await writeFile(out,JSON.stringify(scores)+'\n')
