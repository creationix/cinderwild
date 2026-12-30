// Evaluate actual in-browser sampling policies on a held-out stream.
// Run reporting separately so unprotected role grids remain available.
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {gzipSync,gunzipSync} from 'node:zlib'
import {join} from 'node:path'
import {lotNetwork} from '../../schematics/wasm-models.js'
import {housePair,lotSample,lotRows} from '../../schematics/lot-sampler.js'
import {designHouse} from '../../schematics/house-geometry.js'
import {lotSize,lotTokens} from '../../schematics/lot-roles.js'

const [data,weights,output,n='24',budget='16',...requested]=process.argv.slice(2)
if (!output) throw Error('Usage: node dev/diffusion/sample-samplers.mjs <data> <model.bin> <output> [count] [passes] [samplers...]')
const count=Number(n),passes=Number(budget)
const samplers=requested.length ? requested : ['posterior','confident','revise']
const model=await lotNetwork(await readFile('schematics/lot-global.wasm'),await readFile(weights))
const {meta}=model
const corpus=JSON.parse(await readFile(join(data,'lot.json')))
const validation=gunzipSync(await readFile(join(data,'validation.bin.gz')))
const records=JSON.parse(await readFile(join(data,'validation.json'))).slice(0,count)
const offset=corpus.splits.validation.total-corpus.splits.validation.counts[3]
assert.equal(records.length,count)
const bare=[],original=[]
for (let i=0;i<count;i++) {
  const p=(offset+i)*(lotSize+1)
  assert.equal(validation[p],3)
  const cells=validation.subarray(p+1,p+lotSize+1)
  bare.push(cells.map(v=>v>>4))
  original.push(cells.map(v=>v&15))
  if (corpus.generator!=='invent') {
    const {seed,prompt,wing}=records[i]
    const pair=housePair(designHouse(prompt,seed,1.45,{wing}))
    assert.ok(original[i].equals(lotTokens(pair.full())))
    assert.ok(bare[i].equals(lotTokens(pair.bare)))
    records[i].entry=pair.entry
  }
  assert.ok(records[i].entry)
}
const modes=['original','details','whole']
const settings={passes,offset,records,modes,parameters:meta.parameters,step:meta.step,ema:meta.ema,
  network:String(meta.architecture),generator:corpus.generator,data:meta.splits.train.stream,
  orientations:meta.splits.train.poses,temperature:.6,airBias:1}
for (const sampler of samplers) {
  const dir=join(output,sampler)
  const all=original.slice(),start=performance.now()
  for (const mode of modes.slice(1)) {
    for (const [i,record] of records.entries()) {
      const result=lotSample(model,{...settings,mode,sampler,seed:record.seed,protect:false,style:'slate'},null,
        mode==='details' ? {bare:lotRows(bare[i]),entry:record.entry} : undefined)
      all.push(lotTokens(result.raw))
    }
    console.log(sampler,mode,Math.round((performance.now()-start)/1000),'s')
  }
  await mkdir(dir,{recursive:true})
  await writeFile(join(dir,'samples.json'),JSON.stringify({...settings,sampler})+'\n')
  await writeFile(join(dir,'raw.bin.gz'),gzipSync(Buffer.concat(all)))
  if (corpus.generator==='invent') await writeFile(join(dir,'bare.bin.gz'),gzipSync(Buffer.concat(bare)))
}
