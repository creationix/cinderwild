// Replay a completed Custom mix with different floor heights, without
// reselecting seeds, tags or positions in the reference training stream.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic} from '../../schematics/build-field.js'
import {lotTokens,lotSize} from '../../schematics/lot-roles.js'
import {rises} from '../../schematics/storeys.js'
import {readBlocks} from '../../schematics/format.js'
import {checkShell} from './check-shell.mjs'
import {groundAccess} from './lot-metrics.mjs'
import {fingerprint,unpackShapes} from './lot-fingerprint.mjs'

const [reference,varied,out,...holdouts]=process.argv.slice(2)
if (!out || holdouts.length<2)
  throw Error('Usage: node dev/diffusion/vary-inventions.mjs <invent-mix> <fresh-varied> <new output> <lot-pairs> <floors> [other tests...]')
const read=async (dir,file)=>JSON.parse(await readFile(join(dir,file+'.json')))
const load=async (dir,part)=>gunzipSync(await readFile(join(dir,part+'.bin.gz')))
const meta=await read(reference,'lot'),original=await read(reference,'manifest')
const base=await read(varied,'manifest'),train=await read(reference,'training')
const tests=await read(reference,'validation')
const {count,shard,holdout,passes,guidance}=original
assert.equal(original.seed,'invent-mix-v1')
assert.equal(base.seed,'fresh-varied-v1')
assert.ok(count===original.complete && count%shard===0 && base.shard===shard && base.complete>=count)
assert.ok(train.length===original.inventions && tests.length===holdout)
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
assert.equal(net.meta.step,original.trainingSteps)
const size=lotSize+1
const summary={seed:'invent-varied-v1',count,shard,holdout,passes,guidance,complete:0,
  base:base.seed,reference:original.seed,inventions:0,counts:[0,0,0,0],heights:{},validationHeights:{},
  retries:{reserved:0,duplicate:0,landing:0,envelope:0},fallback:0}
const reserved=new Set(),finished=new Set(),shells=new Set()
const save=async (name,bytes)=>{
  const path=join(out,name)
  await writeFile(path+'.tmp',bytes)
  await rename(path+'.tmp',path)
}
const json=(name,value)=>save(name+'.json',JSON.stringify(value)+'\n')
const row=(data,i)=>data.subarray(i*size,(i+1)*size)
await mkdir(out,{recursive:true})

function rebuild (info,before,after,validation) {
  const {seed,prompt}=info
  const {field}=diffuseField(net,{seed,prompt,passes,guidance})
  function draw (heights) {
    const layout=surfaceLayout(field,'survey','',{seed,heights})
    const shell=surfaceSchematic(layout,seed,'slate',4),target=surfaceSchematic(layout,seed,'slate')
    const a=lotTokens(readBlocks(shell.blocks)),b=lotTokens(readBlocks(target.blocks))
    return {layout,target,a,b}
  }
  const fixed=draw('fixed')
  assert.equal(before[0],3)
  for (let j=0;j<lotSize;j++)
    if (16*fixed.a[j]+fixed.b[j]!==before[j+1]) throw Error('Original changed at '+seed)
  // Keep every validation draw. A new rise can collapse two previously
  // distinct buildings to the same outline, especially for a flat roof.
  // In training, try another height on that exact map before accepting.
  function check ({layout,target,a,b}) {
    const {grounded,clear,step,closed}=checkShell(target.blocks,target.entry)
    if (!grounded || !clear || !step || !closed) return 'envelope'
    const walk=groundAccess(b)
    for (const y of layout.levels.slice(1,-1)) {
      let n=0
      for (let j=y*4096;j<(y+1)*4096;j++) if (a[j]===3 && b[j] && walk[j+4096]) n++
      if (n<4) return 'landing'
    }
    after[0]=3
    for (let j=0;j<lotSize;j++) after[j+1]=16*a[j]+b[j]
    const {bare,full}=unpackShapes(after)
    const done=fingerprint(full)
    if (reserved.has(done) || reserved.has(fingerprint(bare))) return 'reserved'
    if (finished.has(done)) return 'duplicate'
  }
  for (const heights of ['varied','grand','upper','8-4-6-5-4','7-5-4-6-5','fixed']) {
    const sample=heights==='fixed' ? fixed : draw(heights)
    const issue=check(sample)
    if (issue) {
      if (validation) throw Error(seed+' failed '+issue)
      summary.retries[issue]++
      continue
    }
    if (heights!=='varied') summary.fallback++
    const {levels,volumes,overlap}=sample.layout,profile=rises(levels).join('/')
    const hist=validation ? summary.validationHeights : summary.heights
    hist[profile]=(hist[profile]||0)+1
    return {...info,entry:sample.target.entry,levels,profile,heights,sections:volumes.length,overlap}
  }
  throw Error('No independent height on map '+seed)
}
const old=await load(reference,'validation')
const data=Buffer.alloc(holdout*size),cases=[]
for (const [i,info] of tests.entries()) {
  const result=row(data,i)
  cases.push(rebuild(info,row(old,i),result,true))
  const {bare,full}=unpackShapes(result)
  for (const shape of [bare,full]) for (let d=0;d<8;d++) reserved.add(fingerprint(shape,d))
  if ((i+1)%64===0) console.log(i+1,'test houses replayed')
}
summary.holdoutKeys=reserved.size
meta.splits.train.stream=summary.seed
meta.heights='varied'
meta.generator='custom'
await json('lot',meta)
await json('validation',cases)
await save('validation.bin.gz',gzipSync(data,{level:1}))
console.log('Rebuilt',cases.length,'inventions at',Object.keys(summary.validationHeights).length,'profiles')
for (const dir of [reference,...holdouts]) {
  const bytes=await load(dir,'validation')
  assert.equal(bytes.length%size,0)
  for (let j=0;j<bytes.length/size;j++) {
    const {bare,full}=unpackShapes(row(bytes,j))
    for (const shape of [bare,full]) if (shape.length) for (let d=0;d<8;d++) reserved.add(fingerprint(shape,d))
  }
}
const training=[]
for (let j=0;j<count/shard;j++) {
  const bytes=await load(varied,j),orig=await load(reference,j)
  assert.ok(bytes.length===shard*size && orig.length===bytes.length)
  for (let i=0;i<shard;i++) {
    const example=row(bytes,i),prior=row(orig,i),info=train[training.length]
    assert.equal(example[0],prior[0])
    if (info?.index===j*shard+i) {
      training.push(rebuild(info,prior,example,false))
      summary.inventions++
    } else if (example[0]!==3) assert.ok(example.equals(prior))
    summary.counts[example[0]]++
    const {bare,full}=unpackShapes(example)
    const id=fingerprint(full)
    assert.ok(!reserved.has(id),'Reused test building')
    finished.add(id)
    if (bare.length) {
      const shell=fingerprint(bare)
      assert.ok(!reserved.has(shell),'Reused test shell')
      shells.add(shell)
    }
  }
  summary.complete+=shard
  summary.distinctFinished=finished.size
  summary.distinctBare=shells.size
  await save(j+'.bin.gz',gzipSync(bytes,{level:1}))
  await json('training',training)
  await json('manifest',summary)
  console.log(summary.complete,'records,',training.length,'inventions')
}
assert.deepEqual(summary.counts,original.counts)
assert.equal(training.length,train.length)
console.log(summary.distinctBare,'bare shapes and',summary.distinctFinished,'finished shapes')
