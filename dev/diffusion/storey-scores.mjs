// Ask a specific counterfactual question. Where the two bare walls
// coincide, does a completed window or beam follow the changed floor?
// This is evaluated on the sampled, connected homes, without shell guards.
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {lotSize,lotMaterials} from '../../schematics/lot-roles.js'
import {loadReport} from './lot-photo.mjs'

const [root,out,...models]=process.argv.slice(2)
if (!out || !models.length) throw Error('Usage: node dev/diffusion/storey-scores.mjs <root> <results.json> attention varied')
const load=async (dir,file)=>readFile(join(root,dir,file))
const size=lotSize+1
const cases=JSON.parse(await load('floors','validation.json'))
const reference=JSON.parse(await load('lot-pairs','validation.json'))
const even=gunzipSync(await load('lot-pairs','validation.bin.gz'))
const uneven=gunzipSync(await load('floors','validation.bin.gz'))
assert.deepEqual(cases.map(c=>c.seed),reference.map(c=>c.seed))
assert.equal(uneven.length,cases.length*size)
const offset=even.length/size-cases.length
const beam=lotMaterials.indexOf('oakLog'),glass=lotMaterials.indexOf('glass')
const wall=lotMaterials.indexOf('quartz')
const tests=['newWindows','oldWindows','newBands','oldBands']
const summary={count:cases.length,multi:cases.filter(c=>c.levels.length>2).length,models:{}}

for (const model of models) {
  const report=await loadReport(join(root,'reports','all-'+model+'-floors'))
  const {meta}=report
  assert.equal(meta.passes,12)
  assert.equal(meta.network,model)
  assert.equal(meta.generator,'floors')
  assert.deepEqual(meta.records.map(c=>c.seed),cases.map(c=>c.seed))
  const sum=Object.fromEntries(tests.map(test=>[test,{houses:0,cells:0,hits:0}]))
  const rows=[]
  for (const [i,{levels,seed}] of cases.entries()) {
    // The hypothesis concerns storeys, so exclude single-storey plans.
    if (levels.length<3) continue
    const predicted=report.cells('details',i),target=report.cells('original',i)
    const row=Object.fromEntries(tests.map(t=>[t,[0,0]]))
    const q=(i+offset)*size+1,r=i*size+1
    const top=Math.min(levels.at(-1),6*(levels.length-1))
    function check (test,match) {
      row[test][0]+=Number(match)
      row[test][1]++
    }
    for (let j=4096;j<(top+1)*4096;j++) {
      const a=even[q+j],b=uneven[r+j]
      if ((b&15)!==target[j]) throw Error('Reference has changed for '+seed)
      if (a>>4!==wall || b>>4!==wall || a===b) continue
      const old=a&15,next=b&15,y=j>>12
      if (next===glass) check('newWindows',predicted[j]===glass)
      if (old===glass) check('oldWindows',predicted[j]===glass)
      if (next===beam && levels.includes(y) && y%6) check('newBands',predicted[j]===beam)
      if (old===beam && !levels.includes(y) && !(y%6)) check('oldBands',predicted[j]===beam)
    }
    for (const test of tests) {
      const [hits,cells]=row[test]
      sum[test].houses+=Number(cells>0)
      sum[test].cells+=cells
      sum[test].hits+=hits
    }
    rows.push({seed,levels,...row})
  }
  for (const counts of Object.values(sum)) counts.rate=counts.cells ? counts.hits/counts.cells : null
  console.log(model,meta.step,JSON.stringify(sum))
  summary.models[model]={step:meta.step,totals:meta.totals.details,sum,rows}
}
await writeFile(out,JSON.stringify(summary)+'\n')
