// Exercise the actual released model, including stairs, without a
// second Python installation or the uncompressed training corpus.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {lotNetwork} from '../schematics/wasm-models.js'
import {available,shardSize} from '../schematics/lot-weights.js'
import {lotSample,housePair} from '../schematics/lot-sampler.js'
import {lotTokens} from '../schematics/lot-roles.js'
import {designHouse} from '../schematics/house-geometry.js'
import {groundAccess} from '../dev/diffusion/lot-metrics.mjs'

const load=file=>readFile(new URL('../schematics/'+file,import.meta.url))
const manifest=JSON.parse(await load('checkpoints/index.json'))
const wasm=await load('lot-global.wasm')
const releases=available(manifest)
assert.ok(releases.length)
for (const file of releases) {
  const blobs=[]
  for (let i=0;i*shardSize<file.bytes;i++) blobs.push(await load('weights/'+file.id+'/'+i+'.bin'))
  const bytes=Buffer.concat(blobs)
  assert.equal(bytes.length,file.bytes)
  const net=await lotNetwork(wasm,bytes)
  const {meta}=net
  assert.equal(meta.step,file.step)
  assert.equal(meta.ema,.998)
  assert.equal(meta.architecture,file.size)
  assert.equal(meta.floor_cycle??true,file.cycle)
  assert.equal(meta.splits.train.stream,file.stream)
  assert.equal(meta.splits.train.total,2*file.step)
  await assert.rejects(lotNetwork(wasm,bytes.subarray(0,-4)),/Incomplete/)
  const seed='bramble',layout=designHouse('wide two storey, clipped gable and a parallel annex',seed,1,{},'grand')
  assert.deepEqual(layout.levels,[0,9,14])
  const pair=housePair(layout),initial=structuredClone(pair.bare)
  pair.full=()=>{throw Error('Stair fitting used the finished target')}
  const options={seed,mode:'details',passes:8,heights:'grand',style:'slate',protect:true}
  const progress=[]
  const a=lotSample(net,options,null,pair)
  const b=lotSample(net,{...options,stairs:true},({step,missing})=>progress.push([step,missing]),pair)
  assert.equal(progress.length,8)
  assert.deepEqual(progress.at(-1),[8,0])
  assert.deepEqual(pair.bare,initial)
  assert.deepEqual(a.raw,b.raw)
  assert.equal(a.stairs,undefined)
  assert.ok(b.stairs>0 && b.stairs<200)
  const upper=rows=>{
    const grid=lotTokens(rows),reached=groundAccess(grid)
    const hint=lotTokens(pair.bare)
    let count=0
    for (let i=9*4096;i<10*4096;i++) if (hint[i]===3 && grid[i] && reached[i+4096]) count++
    return count
  }
  assert.equal(upper(a.blocks),0)
  assert.ok(upper(b.blocks)>=4)
  const compare={...options,stairs:true,sampler:'revise'}
  const stages=[]
  const both=lotSample(net,{...compare,compare:'revision'},s=>stages.push(s.stage),pair)
  assert.deepEqual(stages.slice(6),['Revisiting blocks','Revisiting blocks'])
  assert.equal(stages.length,8)
  assert.equal(both.revision.initial,6)
  assert.equal(both.revision.passes,2)
  const before=lotSample(net,{...compare,passes:6,sampler:'confident'},null,pair)
  const after=lotSample(net,compare,null,pair)
  assert.deepEqual(both.revision.before,before.blocks)
  assert.deepEqual(both.raw,after.raw)
  assert.deepEqual(both.blocks,after.blocks)
  assert.equal(after.revision,undefined)
  const previous=lotTokens(before.blocks)
  const changed=lotTokens(after.blocks).reduce((n,b,i)=>n+Number(previous[i]!==b),0)
  assert.ok(changed>0)
  assert.equal(both.revision.revised,changed)
  assert.throws(()=>lotSample(net,{...compare,passes:1,compare:'revision'},null,pair),/four passes/)
  console.log(file.id,'WASM reproduced the same raw sample. Stair edits',b.stairs,'reachable upstairs tiles',upper(b.blocks))
}
