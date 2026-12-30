// Continue the matched 5k experiment with new Custom roofs. Preserve
// the exact prefix so the optimizer and its moving average can resume.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile,rename,copyFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {lotSize} from '../../schematics/lot-roles.js'
import {rises} from '../../schematics/storeys.js'
import {fingerprint,unpackShapes} from './lot-fingerprint.mjs'
import {inventionPrompts,drawInvention,packInvention} from './custom-pairs.mjs'

const [reference,prefix,base,out,...holdouts]=process.argv.slice(2)
if (!out || holdouts.length<2)
  throw Error('Usage: node dev/diffusion/extend-inventions.mjs <invent-mix> <invent-varied prefix> <fresh-varied> <new folder> <lot-pairs> <floors> [other tests...]')
const read=async (dir,key)=>JSON.parse(await readFile(join(dir,key+'.json')))
const load=async (dir,n)=>gunzipSync(await readFile(join(dir,n+'.bin.gz')))
const size=lotSize+1
const origin=await read(reference,'manifest'), pilot=await read(prefix,'manifest')
const source=await read(base,'manifest'), meta=await read(prefix,'lot')
const {shard,count}=source
assert.equal(origin.seed,'invent-mix-v1')
assert.equal(pilot.seed,'invent-varied-v1')
assert.equal(pilot.base,source.seed)
assert.equal(source.seed,'fresh-varied-v1')
assert.equal(pilot.shard,shard)
assert.equal(pilot.complete%shard,0)
assert.ok(pilot.complete>=origin.complete && pilot.complete<count)
assert.equal(source.complete,count)
assert.equal(count%shard,0)
assert.equal(meta.splits.train.stream,pilot.seed)
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
assert.equal(origin.trainingSteps,net.meta.step)
const describe=inventionPrompts(net)
const training=(await read(prefix,'training')).slice(0,pilot.inventions)
const summary={...pilot,count,generated:pilot.generated ?? origin.generated,
  prefix:pilot.complete,trainingSteps:net.meta.step}
assert.equal(training.length,pilot.inventions)
for (const {prompt,seed} of training) {
  const n=Number(seed.slice(4))
  assert.ok(seed==='mix-'+n && n<summary.generated)
  assert.equal(describe(n),prompt)
}
const reserved=new Set(), finished=new Set(), bareShapes=new Set(), future=new Set()
function* rows (bytes,n=shard) {
  assert.equal(bytes.length,n*size)
  for (let i=0;i<n;i++) yield bytes.subarray(i*size,(i+1)*size)
}
for (const dir of [reference,prefix,...holdouts]) {
  const bytes=await load(dir,'validation')
  for (const row of rows(bytes,(await read(dir,'lot')).splits.validation.total)) {
    const {bare,full}=unpackShapes(row)
    for (const cells of [bare,full]) if (cells.length)
      for (let d=0;d<8;d++) reserved.add(fingerprint(cells,d))
  }
}
function include (row) {
  const {bare,full}=unpackShapes(row)
  const hash=fingerprint(full)
  assert.ok(!reserved.has(hash) && !finished.has(hash),'Reserved or duplicate finished shape')
  finished.add(hash)
  if (bare.length) {
    const key=fingerprint(bare)
    assert.ok(!reserved.has(key),'Reserved input shape')
    bareShapes.add(key)
  }
}
// Reserve unchanged future targets before sampling a new roof. A clash
// must redraw the invention, never a paired control from the base stream.
let houses=pilot.counts[3]
for (let j=pilot.complete/shard;j<count/shard;j++) {
  for (const row of rows(await load(base,j))) {
    if (row[0]!==3 || houses++%2===1) future.add(fingerprint(unpackShapes(row).full))
  }
}
assert.equal(houses,source.counts[3])
await mkdir(out)
const save=async (name,bytes)=>{
  const path=join(out,name)
  await writeFile(path+'.tmp',bytes)
  await rename(path+'.tmp',path)
}
const json=(name,object)=>save(name+'.json',JSON.stringify(object)+'\n')
const copy=name=>copyFile(join(prefix,name),join(out,name))
await copy('validation.json')
await copy('validation.bin.gz')
meta.splits.train.total=count
await json('lot',meta)
const saveState=async ()=>{
  summary.distinctFinished=finished.size
  summary.distinctBare=bareShapes.size
  await json('training',training)
  await json('manifest',summary)
}
for (let j=0;j<pilot.complete/shard;j++) {
  for (const row of rows(await load(prefix,j))) include(row)
  await copy(j+'.bin.gz')
}
assert.equal(finished.size,pilot.distinctFinished)
assert.equal(bareShapes.size,pilot.distinctBare)
for (const hash of finished) assert.ok(!future.has(hash))
await saveState()
console.log('Verified prefix',summary.complete,'next seed',summary.generated,'protected poses',reserved.size)

function invent (index,row) {
  for (let trial=0;trial<1000;trial++) {
    const n=summary.generated++, prompt=describe(n), seed='mix-'+n, heights='varied'
    const {field,words}=diffuseField(net,{seed,prompt,passes:summary.passes,guidance:summary.guidance})
    const pair=drawInvention(field,seed,heights)
    let issue=pair ? packInvention(pair,row) : 'noFit'
    if (!issue) {
      const {bare,full}=unpackShapes(row)
      if (reserved.has(fingerprint(bare)) || reserved.has(fingerprint(full))) issue='reserved'
      for (let d=0;!issue && d<8;d++) {
        const hash=fingerprint(full,d)
        if (finished.has(hash) || future.has(hash)) issue='duplicate'
      }
    }
    if (issue) {
      const reasons=summary.retries
      reasons[issue]=(reasons[issue]||0)+1
      continue
    }
    const {levels,volumes,overlap}=pair.layout, profile=rises(levels).join('/')
    summary.heights[profile]=(summary.heights[profile]||0)+1
    return {index,seed,prompt,words,entry:pair.target.entry,levels,profile,heights,sections:volumes.length,overlap}
  }
  throw Error('Too few independent inventions')
}

for (let j=pilot.complete/shard;j<count/shard;j++) {
  const bytes=await load(base,j)
  for (const row of rows(bytes)) {
    if (row[0]===3 && summary.counts[3]%2===0) {
      training.push(invent(summary.complete,row))
      summary.inventions++
    }
    summary.counts[row[0]]++
    summary.complete++
    include(row)
  }
  await save(j+'.bin.gz',gzipSync(bytes,{level:1}))
  await saveState()
  console.log(summary.complete,'records,',summary.inventions,'inventions')
}
assert.deepEqual(summary.counts,source.counts)
assert.equal(training.length,Math.ceil(summary.counts[3]/2))
assert.equal(summary.complete,count)
assert.equal(finished.size,count)
console.log(bareShapes.size,'distinct bare shapes and',finished.size,'distinct finished shapes')
