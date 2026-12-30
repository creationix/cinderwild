import assert from 'node:assert/strict'
import {available,downloadWeights,shardSize} from '../schematics/lot-weights.js'

const release={size:10,step:5000,bytes:39985436}
const runs={10:[5000,10000],'10v':[5000],20:[5000],30:[5000]}
const list=available({runs,live:[release,{...release,varied:true},
  {size:20,step:5000,bytes:80000000},{size:30,step:5000,bytes:120000000}]})
assert.deepEqual(list.map(m=>m.id),['10-5000','10v-5000','20-5000','30-5000'])
assert.deepEqual(available({runs}),[])
for (const item of [{size:12},{step:1},{bytes:1024},{step:10000,varied:true},{varied:'yes'}])
  assert.throws(()=>available({runs,live:[{...release,...item}]}),/Unrecognized/)
const small={size:3,step:5000,bytes:1589896,varied:true}
const catalog={runs:{varied:[5000],neutral:[5000]}}
assert.deepEqual(available({...catalog,live:[small,{...small,cycle:false}]}).map(m=>m.id),['varied-5000','neutral-5000'])
assert.throws(()=>available({...catalog,live:[{...small,varied:false}]}),/Unrecognized/)
const before=globalThis.fetch
try {
  const calls=[],events=[]
  globalThis.fetch=async url=>{
    calls.push(url.pathname.split('/').slice(-3).join('/'))
    return new Response(new Uint8Array(calls.length===1 ? shardSize : 2).fill(calls.length))
  }
  const spec={...list[1],bytes:shardSize+2}
  const bytes=await downloadWeights(spec,({download})=>events.push(download.loaded))
  assert.deepEqual(calls,['weights/10v-5000/0.bin','weights/10v-5000/1.bin'])
  assert.deepEqual(events,[0,shardSize,shardSize+2])
  assert.equal(bytes[shardSize-1],1)
  assert.equal(bytes[shardSize],2)
  await assert.rejects(downloadWeights(spec,()=>{}),/Incomplete/)
  globalThis.fetch=async()=>new Response(null,{status:404})
  await assert.rejects(downloadWeights(spec,()=>{}),/failed/)
} finally { globalThis.fetch=before }
console.log('FP32 model identity, progress, missing and truncated shards passed')
