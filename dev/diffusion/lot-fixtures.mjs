// Freeze the test inputs and sampling random numbers independently from
// PyTorch so all model sizes see exactly the same masks and random draws.
import assert from 'node:assert/strict'
import { link,mkdir,readFile,rename,stat,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { noise } from './lot-draws.mjs'
import { lotSize,lotTokens } from '../../schematics/lot-roles.js'
import { designHouse } from '../../schematics/house-geometry.js'
import { housePair } from '../../schematics/lot-sampler.js'
import { fieldNetwork } from '../../schematics/wasm-models.js'
import { diffuseField } from '../../schematics/field-sampler.js'
import { surfaceLayout } from '../../schematics/field-layout.js'
import { surfaceSchematic } from '../../schematics/build-field.js'

const [data,out,countText='6',passText='12',option]=process.argv.slice(2)
if (!data || !out) throw Error('Usage: node dev/diffusion/lot-fixtures.mjs <pairs> <fixtures> [count] [passes] [--stream | matching fixture folder]')
const stream=option==='--stream', reuse=stream ? null : option
const passes=+passText, count=+countText
const cases=JSON.parse(await readFile(join(data,'validation.json'))).slice(0,count)
const bytes=gunzipSync(await readFile(join(data,'validation.bin.gz')))
const manifest=JSON.parse(await readFile(join(data,'lot.json')))
const offset=manifest.splits.validation.total-manifest.splits.validation.counts[3]
assert.ok(count===cases.length && passes>=1 && passes<=1024)
// Masks and random draws depend only on pass count and seed order.
// When those match, share the two large read-only files between sets.
if (reuse) {
  const fixed=JSON.parse(await readFile(join(reuse,'cases.json')))
  assert.equal(fixed.passes,passes)
  assert.deepEqual(fixed.records.map(r=>r.seed),cases.map(r=>r.seed))
}
const frames=new Uint16Array(reuse || stream ? 0 : cases.length*lotSize), draws=new Float64Array(frames.length)
const drawHashes=stream ? [] : undefined
const records=[]
const generator=manifest.generator
const net=['invent','custom'].includes(generator) ?
  await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin')) : null
for (const [i,{seed,prompt,wing}] of cases.entries()) {
  let pair
  if (net) {
    const layout=surfaceLayout(diffuseField(net,{seed,prompt,passes:32,guidance:1.5}).field,'survey','',{seed,heights:manifest.heights})
    if (cases[i].levels) assert.deepEqual(layout.levels,cases[i].levels)
    const bare=surfaceSchematic(layout,seed,'slate',4)
    pair={bare:bare.blocks,entry:bare.entry,full:()=>surfaceSchematic(layout,seed,'slate').blocks}
  } else pair=housePair(designHouse(prompt,seed,1.45,{wing},manifest.heights))
  const bare=lotTokens(pair.bare), full=lotTokens(pair.full())
  const group=(offset+i)*(1+lotSize)
  assert.equal(bytes[group],3)
  for (let n=0;n<lotSize;n++) {
    if ((bare[n]*16+full[n])!==bytes[group+1+n]) throw Error('Held-out plan changed for '+seed)
  }
  if (!reuse) {
    const sample=noise(seed,passes)
    if (stream) drawHashes.push(sample.hash)
    else {
      frames.set(sample.frames,i*lotSize)
      draws.set(sample.draws,i*lotSize)
    }
  }
  records.push({seed,prompt,wing,entry:pair.entry,heights:manifest.heights,levels:cases[i].levels})
}
await mkdir(out,{recursive:true})
for (const [name,array] of [['frames.bin',frames],['draws.bin',draws]]) {
  if (stream) break
  const file=join(out,name)
  if (reuse) {
    const src=join(reuse,name),original=await stat(src)
    assert.equal(original.size,count*lotSize*array.BYTES_PER_ELEMENT)
    try { await link(src,file) }
    catch (err) {
      if (err.code!=='EEXIST') throw err
      const existing=await stat(file)
      assert.ok(existing.dev===original.dev && existing.ino===original.ino,'Different draw file already exists')
    }
  } else {
    // Replace the path, preserving any other fixture's hard link.
    await writeFile(file+'.tmp',Buffer.from(array.buffer))
    await rename(file+'.tmp',file)
  }
}
await writeFile(join(out,'cases.json'),JSON.stringify({generator,records,passes,offset,drawHashes},null,2)+'\n')
console.log('Verified both halves of',count,'held-out pairs and froze',passes,'sampling passes for each.')
