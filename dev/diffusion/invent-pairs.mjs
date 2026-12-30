// Compare fresh Design a house examples against a controlled mix with
// invented, tag-conditioned buildings. Never modify the reference stream.
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {join} from 'node:path'
import {gzipSync,gunzipSync} from 'node:zlib'
import {seededRandom} from '../../libs/noise.js'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic,surfaceSource} from '../../schematics/build-field.js'
import {lotTokens,lotSize} from '../../schematics/lot-roles.js'
import {readBlocks} from '../../schematics/format.js'
import {fingerprint,unpackShapes} from './lot-fingerprint.mjs'
import {checkShell} from './check-shell.mjs'

const [paired,fresh,out,count='10000',tests='384']=process.argv.slice(2)
if (!out) throw Error('Usage: node dev/diffusion/invent-pairs.mjs <pairs> <fresh> <output> [training examples] [invented holdout]')
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
const base=JSON.parse(await readFile(join(fresh,'manifest.json')))
const meta=JSON.parse(await readFile(join(paired,'lot.json')))
const size=lotSize+1, shard=base.shard
if (![+tests,+count].every(n=>Number.isInteger(n) && n>0) || +count%shard || +count>base.complete)
  throw Error('Expected whole shards of available training records')
const id='invent-mix-v1', random=seededRandom(id)
const original=new Set(), reserved=new Set(), finished=new Set(), trainShells=new Set()
const summary={seed:id,count:+count,shard,complete:0,base:base.seed,holdout:+tests,passes:32,guidance:1.5,
  trainingSteps:net.meta.step,source:surfaceSource,generated:0,noFit:0,invalid:0,conflicts:0,duplicates:0,
  counts:[0,0,0,0],inventions:0,uniquePrompts:0,distinctBare:0,distinctFinished:0}
const packed=async path=>gunzipSync(await readFile(path))
function* records (bytes) {
  if (bytes.length%size) throw Error('Incomplete packed record')
  for (let i=0;i<bytes.length;i+=size) yield bytes.subarray(i,i+size)
}
function keys (points) {
  return Array.from({length:8},(_,i)=>fingerprint(points,i))
}

await mkdir(out,{recursive:true})
for (const row of records(await packed(join(paired,'validation.bin.gz')))) {
  const {bare,full}=unpackShapes(row)
  for (const cells of [bare,full]) if (cells.length) for (const key of keys(cells)) reserved.add(key)
}
// The new test set must be novel for the unmixed models too, including
// ones that went on to train beyond the end of this short comparison.
for (let j=0;j<base.complete/shard;j++) {
  for (const row of records(await packed(join(fresh,j+'.bin.gz')))) {
    const {bare,full}=unpackShapes(row)
    original.add(fingerprint(full))
    if (bare.length) original.add(fingerprint(bare))
  }
}
console.log('Reserved',reserved.size,'validation poses and checked',original.size,'reference training shapes.')

// Draw subsets of the very same controls as Custom. Most combinations
// pick at most one word for each opposing attribute. Some deliberately
// mix surprising tags, and some leave the prompt completely free.
const groups=[['compact','sprawling'],['narrow','broad'],['simple','irregular'],
  ['low','tall'],['flat','steep'],['tiered'],['hipped']]
if (groups.flat().join()!==net.meta.tags.join()) throw Error('Shape vocabulary changed')
function description (n) {
  if (n%20===0) return ''
  const all=n%7===0 ? net.meta.tags : groups.map((g,i)=>g[Math.floor(random(n,i,23)*g.length)])
  const limit=Math.min(all.length,1+Math.floor(random(n,0,24)*5))
  const ranked=all.map((tag,i)=>({tag,score:random(n,i,25)})).sort((a,b)=>a.score-b.score)
  return net.meta.tags.filter(t=>ranked.slice(0,limit).some(x=>x.tag===t)).join(' ')
}
function build (test) {
  for (let tries=0;tries<1000;tries++) {
    const n=summary.generated++
    const seed=(test ? 'hold-' : 'mix-')+n, prompt=description(n)
    const {field,words}=diffuseField(net,{seed,prompt,passes:summary.passes,guidance:summary.guidance})
    const layout=surfaceLayout(field)
    if (!layout) { summary.noFit++; continue }
    const bare=surfaceSchematic(layout,seed,'slate',4)
    const full=surfaceSchematic(layout,seed,'slate')
    const quality=checkShell(full.blocks,full.entry)
    if (!(quality.grounded && quality.closed && quality.step && quality.clear)) {
      summary.invalid++
      continue
    }
    const a=lotTokens(readBlocks(bare.blocks)),b=lotTokens(readBlocks(full.blocks))
    const row=Buffer.allocUnsafe(size)
    row[0]=3
    for (let i=0;i<lotSize;i++) row[i+1]=a[i]*16+b[i]
    const cells=unpackShapes(row)
    const hashes=[...keys(cells.bare),...keys(cells.full)]
    if (hashes.some(key=>reserved.has(key) || original.has(key))) { summary.conflicts++;continue }
    if (hashes.slice(8).some(key=>finished.has(key))) { summary.duplicates++;continue }
    if (test) for (const hash of hashes) reserved.add(hash)
    return {row,info:{seed,prompt,words,entry:full.entry,sections:layout.volumes.length,overlap:layout.overlap}}
  }
  throw Error('Too few novel buildings')
}

const validation=[],examples=[]
for (let i=0;i<+tests;i++) {
  const {row,info}=build(true)
  validation.push(row)
  examples.push(info)
  if ((i+1)%64===0) console.log(i+1,'new test houses')
}
const testPoses=new Set()
for (const row of validation) {
  const {bare,full}=unpackShapes(row)
  for (const key of [...keys(bare),...keys(full)]) testPoses.add(key)
}
summary.holdoutKeys=testPoses.size
meta.splits.train={total:+count,stream:id}
meta.splits.validation={total:+tests,counts:[0,0,0,+tests]}
meta.source=surfaceSource
meta.generator='invent'
await writeFile(join(out,'lot.json'),JSON.stringify(meta,null,2)+'\n')
await writeFile(join(out,'validation.json'),JSON.stringify(examples)+'\n')
await writeFile(join(out,'validation.bin.gz'),gzipSync(Buffer.concat(validation),{level:1}))
console.log('Held out',examples.length,'invented houses. Starting matched training mix.')
const prompts=new Set(), training=[]
for (let j=0;j<+count/shard;j++) {
  const bytes=await packed(join(fresh,j+'.bin.gz'))
  let i=0
  for (const row of records(bytes)) {
    if (row[0]===3 && summary.counts[3]%2===0) {
      const candidate=build(false)
      candidate.row.copy(row)
      training.push({index:j*shard+i,...candidate.info})
      prompts.add(candidate.info.prompt)
      summary.inventions++
    }
    summary.counts[row[0]]++
    const {bare,full}=unpackShapes(row)
    finished.add(fingerprint(full))
    if (bare.length) trainShells.add(fingerprint(bare))
    i++
  }
  if (i!==shard) throw Error('Unexpected shard length')
  summary.complete+=i
  summary.distinctBare=trainShells.size
  summary.distinctFinished=finished.size
  summary.uniquePrompts=prompts.size
  const path=join(out,j+'.bin.gz')
  await writeFile(path+'.tmp',gzipSync(bytes,{level:1}))
  await rename(path+'.tmp',path)
  await writeFile(join(out,'training.json'),JSON.stringify(training)+'\n')
  await writeFile(join(out,'manifest.tmp'),JSON.stringify(summary,null,2)+'\n')
  await rename(join(out,'manifest.tmp'),join(out,'manifest.json'))
  console.log(summary.complete,'builds,',summary.inventions,'invented houses,',prompts.size,'different Custom prompts')
}
console.log(JSON.stringify(summary))
