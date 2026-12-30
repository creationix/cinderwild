import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// Drive the same module worker and FP32 files the browser uses. Copy
// replies across the worker boundary to catch accidental live closures.
const replies=[]
globalThis.self={postMessage:message=>replies.push(structuredClone(message))}
globalThis.fetch=async url=>new Response(await readFile(url))
await import('../schematics/model-worker.js')
const options={seed:'78',prompt:'irregular tiered hipped',land:'blossom',heights:'8-4-6-4-6',
  passes:16,guidance:1.5,finishPasses:4,protect:true,stairs:true,temperature:.45,airBias:1.4}
async function run (network,againstNetwork) {
  const dual=againstNetwork!==undefined
  replies.length=0
  await self.onmessage({data:{type:'field',id:1,options:{...options,network,againstNetwork,compare:dual?'finishes':'learned'}}})
  const {result,error}=replies.pop()
  assert.ifError(error)
  const ticks=replies.map(m=>m.progress).filter(p=>p.step)
  const total=options.passes+(dual?2:1)*options.finishPasses
  assert.deepEqual(ticks.map(p=>p.step),Array.from({length:total},(_,i)=>i+1))
  assert.ok(ticks.every(p=>p.passes===total))
  const split=replies.map(m=>m.progress.split).filter(Boolean)
  assert.equal(split.length,dual?1:0)
  if (dual) {
    assert.notEqual(result.labels[0],result.labels[1])
    assert.equal(split[0].label,result.labels[0])
    assert.deepEqual(split[0].blocks,result.blocks)
  }
  assert.deepEqual(result.levels,[0,8,12])
  assert.equal(result.pair,undefined)
  return result
}
const a='varied-50000',b=''
const pair=await run(a,b)
const left=await run(a),right=await run(b)
assert.notDeepEqual(pair.blocks,pair.learned)
assert.deepEqual(pair.blocks,left.learned)
assert.deepEqual(pair.learned,right.learned)
assert.deepEqual(pair.provenance,left.rightSource)
assert.deepEqual(pair.rightSource,right.rightSource)
console.log('Matched each side to a separate worker run on the same 8/4-block shell.')
