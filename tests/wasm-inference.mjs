import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { planNetwork, repairNetwork, voxelNetwork } from '../schematics/wasm-models.js'
import { houseExamples } from '../schematics/house-controls.js'
import { houseSampler, sampleHouse } from '../schematics/house-geometry.js'
import { planDenoiser } from '../schematics/plan-diffusion.js'
import { voxelSample } from '../schematics/voxel-sampler.js'
import { format,keyOf,readBlocks } from '../schematics/format.js'
import { encodeBallot,decodeBallot,readBallot,repairedBallot,voxelBallot } from '../schematics/ballot.js'
import { cottageChecks } from '../dev/diffusion/assess-voxels.mjs'
import houses from '../schematics/house-model.js'

const load=name=>readFile(new URL('../schematics/'+name,import.meta.url))
const plan=await load('plan.wasm')
const predict=await planNetwork(plan,houses)
const sample=houseSampler(predict)
for (const [seed,,prompt] of houseExamples) for (const variation of [.55,1,1.45]) {
  const locks=variation===.55 ? { wing:'none' } : {}
  assert.deepEqual(sampleHouse(prompt,seed,variation,locks,sample),sampleHouse(prompt,seed,variation,locks))
}
let calls=0
const counted=houseSampler(input=>{ calls++; return predict(input) })
sampleHouse('hip roof','sky',1,{wing:'none'},counted)
assert.equal(calls,10) // Five unlocked fields, two network calls each.
const descriptions=JSON.parse(await load('plan-model.json'))
const landmark=planDenoiser(descriptions,await planNetwork(plan,descriptions))
for (const text of ['tall gatehouse','white octagonal pavilion','large hall with deep porch'])
  assert.deepEqual(landmark(text,'berry'),planDenoiser(descriptions)(text,'berry'))
const wasm=await load('voxel.wasm'), weights=await load('voxel-model.bin')
await assert.rejects(voxelNetwork(wasm,weights.subarray(0,weights.length-4)),/weights/)
const network=await voxelNetwork(wasm,weights)
const repairWasm=await load('repair.wasm')
const repairWeights=await load('repair-model.bin')
const corrector=await repairNetwork(repairWasm,repairWeights)
assert.equal(corrector.meta.step,repairedBallot.repairTraining)
assert.equal(corrector.meta.parent,network.meta.step)
await assert.rejects(repairNetwork(repairWasm,weights),/Unsupported model format/)
await assert.rejects(repairNetwork(repairWasm,repairWeights.subarray(0,-1)),/Incomplete voxel weights/)
const options={ ...voxelBallot,seed:'42',family:'cottage',passes:8 }
assert.equal(network.meta.step,voxelBallot.trainingSteps)
for (const invalid of [{passes:0},{passes:1025},{passes:1.25},{temperature:NaN},{family:'unknown'},{seed:''}])
  assert.throws(()=>voxelSample(network,{ ...options,...invalid }),/settings/)
let count=0,remaining=network.tokens.length
const first=voxelSample(network,options,({ step,passes,missing },snapshot)=>{
  assert.equal(step,++count)
  assert.equal(passes,8)
  assert.ok(missing<remaining)
  remaining=missing
  readBlocks(snapshot())
})
assert.equal(remaining,0)
assert.equal(count,8)
assert.ok(first.blocks.length>100)
assert.deepEqual(first.blocks,voxelSample(network,options).blocks)
assert.notDeepEqual(first.blocks,voxelSample(network,{ ...options,seed:'77' }).blocks)
const repairOptions={ ...options,repair:'rooms',rounds:3 }
assert.throws(()=>voxelSample(network,repairOptions),/incompatible/)
for (const invalid of [{rounds:0},{rounds:9},{rounds:1.25},{repair:'unknown'},{finish:'fit'}])
  assert.throws(()=>voxelSample(network,{ ...repairOptions,...invalid },null,corrector),/settings/)
const progress=[]
const revised=voxelSample(network,repairOptions,info=>progress.push(info),corrector)
assert.equal(progress.length,11)
assert.ok(progress.every((v,i)=>v.step===i+1 && v.passes===11))
assert.deepEqual(progress.slice(-3).map(v=>v.round),[1,2,3])
assert.equal(progress.at(-1).seal,true)
assert.deepEqual(revised.draft,first.blocks)
assert.notDeepEqual(revised.blocks,first.blocks)
assert.deepEqual(revised.blocks,voxelSample(network,repairOptions,null,corrector).blocks)
const { added,removed,replaced }=revised.changes
assert.ok(added>0 && removed>0 && replaced>0)
assert.equal(revised.blocks.length,first.blocks.length+added-removed)
assert.equal(new Set(revised.blocks.map(row=>keyOf(...row))).size,revised.blocks.length)
function sorted (rows,locked) {
  return readBlocks(rows).filter(row=>locked(...row)).sort((a,b)=>keyOf(...a)-keyOf(...b))
}
for (const [family,cutoff] of [['cottage',4],['roundhouse',3],['stilt',8]]) {
  for (const mode of ['wing','roof']) {
    const args={ ...options,family,mode,finish:'balanced' }
    const edited=voxelSample(network,args)
    const locked=(x,y)=>mode==='wing' ? x<2 : y<cutoff
    assert.ok(edited.source.some(row=>locked(...row)))
    assert.deepEqual(sorted(edited.blocks,locked),sorted(edited.source,locked))
    const corrected=voxelSample(network,{ ...repairOptions,family,mode },null,corrector)
    assert.deepEqual(sorted(corrected.blocks,locked),sorted(edited.source,locked))
    assert.deepEqual(sorted(corrected.draft,locked),sorted(edited.source,locked))
    assert.ok(corrected.blocks.length>0)
    assert.equal(new Set(edited.blocks.map(row=>keyOf(...row))).size,edited.blocks.length)
    if (family==='cottage') {
      const other=voxelSample(network,{ ...args,seed:'different',sourceSeed:options.seed })
      assert.deepEqual(other.source,edited.source)
    }
  }
}
const ballot={ reviewer:'agent',mode:'pair',answer:'b',at:'2026-12-29T12:00:00Z',
  builds:['42','53'].map(seed=>({ format,design:'voxel-cottage',seed,experimental:true,
    diffusion:voxelBallot,blocks:voxelSample(network,{ ...voxelBallot,seed,family:'cottage' }).blocks })) }
assert.deepEqual(await decodeBallot(await encodeBallot(ballot)),readBallot(ballot))
const corrected42=voxelSample(network,{ ...repairedBallot,family:'cottage',seed:'42' },null,corrector)
assert.deepEqual(corrected42.draft,ballot.builds[0].blocks)
assert.equal(cottageChecks(corrected42.draft).closed,false)
assert.equal(cottageChecks(corrected42.blocks).closed,true)
const paired={ ...ballot,builds:[{...ballot.builds[0],diffusion:repairedBallot,blocks:corrected42.blocks},ballot.builds[0]] }
assert.deepEqual(await decodeBallot(await encodeBallot(paired)),readBallot(paired))
paired.builds[0].diffusion={ ...repairedBallot,rounds:7 }
assert.throws(()=>readBallot(paired),/settings/)
ballot.builds[0].diffusion={ ...voxelBallot,passes:64 }
assert.throws(()=>readBallot(ballot),/settings/)
console.log('Both plan networks, voxel diffusion, protected source cells, progress and ballots passed.')
