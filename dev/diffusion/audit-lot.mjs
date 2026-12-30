// Audit the actual packed files, independently of the generator. Treat
// a palette change, reflection, quarter turn or horizontal translation as
// the same occupied shape. Look for both bare and finished house matches.
import {createHash} from 'node:crypto'
import {createGunzip,gunzipSync} from 'node:zlib'
import {createReadStream} from 'node:fs'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {lotSize} from '../../schematics/lot-roles.js'

const [paired,fresh,...otherTests]=process.argv.slice(2)
if (!paired || !fresh) throw Error('Usage: node dev/diffusion/audit-lot.mjs <primary holdout> <fresh shards> [other holdout ...]')
const size=lotSize+1
const data=JSON.parse(await readFile(join(paired,'lot.json')))
const manifest=JSON.parse(await readFile(join(fresh,'manifest.json')))
const forbidden=new Map()
const result={}

function shapes (bytes) {
  const shell=[],full=[]
  const paired=bytes[0]===3
  for (let i=0;i<lotSize;i++) {
    const cell=bytes[i+1]
    if (cell&15) full.push(i)
    if (paired && cell>=16) shell.push(i)
  }
  return paired ? {shell,full} : {full}
}
function hash (positions,pose) {
  const sorted=new Uint32Array(positions.length)
  let x0=64,z0=64
  for (let j=0;j<positions.length;j++) {
    const i=positions[j]
    let x=i%64,z=i>>6&63
    if (pose&1) [x,z]=[z,x]
    if (pose&2) x=63-x
    if (pose&4) z=63-z
    sorted[j]=(i&~4095)+z*64+x
    if (x<x0) x0=x
    if (z<z0) z0=z
  }
  if (pose) sorted.sort()
  const offset=z0*64+x0
  for (let j=0;j<positions.length;j++) sorted[j]-=offset
  return createHash('sha256').update(sorted).digest('hex')
}

async function reserve (path) {
  const validation=gunzipSync(await readFile(join(path,'validation.bin.gz')))
  const meta=JSON.parse(await readFile(join(path,'lot.json')))
  if (validation.length!==size*meta.splits.validation.total) throw Error('Unexpected holdout length')
  const canonical={shell:new Set(),full:new Set()}, poses=new Map()
  const matched=path!==paired && (meta.generator==='floors' ||
    meta.generator==='custom' && data.generator==='invent' ||
    meta.generator==='invent' && data.generator==='custom')
  const cases=matched && JSON.parse(await readFile(join(path,'validation.json')))
  const control=matched ? JSON.parse(await readFile(join(paired,'validation.json'))) : []
  const original=matched && gunzipSync(await readFile(join(paired,'validation.bin.gz')))
  const unchanged=new Set()
  for (let k=0;k<validation.length;k+=size) {
    const record=validation.subarray(k,k+size)
    for (const [part,positions] of Object.entries(shapes(record))) {
      const keys=Array.from({length:8},(_,d)=>hash(positions,d))
      canonical[part].add(keys.sort()[0])
      for (const key of keys) poses.set(key,{part,index:path+'/'+k/size})
    }
  }
  console.log(path,validation.length/size,'records.',canonical.shell.size,'distinct bare shapes,',
    canonical.full.size,'distinct finished shapes,',poses.size,'oriented fingerprints.')
  for (const [key,record] of poses) {
    if (forbidden.has(key)) {
      const previous=forbidden.get(key)
      const i=Number(record.index.slice(path.length+1))
      const j=i+data.splits.validation.total-control.length
      // A six-block single-storey control is byte-for-byte the same
      // validation house. Only this exact matched seed may repeat.
      if (!matched || (cases[i].profile || control[i]?.profile)!=='6' || cases[i].seed!==control[i]?.seed ||
          previous.index!==paired+'/'+j || record.part!==previous.part ||
          !validation.subarray(size*i,size*(i+1)).equals(original.subarray(size*j,size*(j+1))))
        throw Error('Overlap between holdouts: '+record.index+' and '+previous.index)
      unchanged.add(i)
      continue
    }
    forbidden.set(key,record)
  }
  if (matched) console.log(unchanged.size,'unchanged single-storey controls.')
}
await reserve(paired)
if (manifest.holdoutKeys!==forbidden.size) throw Error('Validation poses do not match the shard manifest')
for (const path of otherTests) await reserve(path)
async function inspect (name,paths,expected) {
  const stats=result[name]={samples:0,shells:0,shellHits:0,finishedHits:0,overlap:0}
  const example=Buffer.alloc(size)
  const seen=new Set()
  for (const path of paths) {
    let used=0
    for await (const piece of createReadStream(path).pipe(createGunzip({chunkSize:1024*1024}))) {
      let i=0
      while (i<piece.length) {
        const n=piece.copy(example,used,i,i+size-used)
        used+=n
        i+=n
        if (used!==size) continue
        used=0
        stats.samples++
        const {shell,full}=shapes(example)
        if (shell) stats.shells++
        const a=shell && forbidden.get(hash(shell,0)),b=forbidden.get(hash(full,0))
        if (a) { stats.shellHits++;seen.add(a.index) }
        if (b) { stats.finishedHits++;seen.add(b.index) }
        if (a || b) stats.overlap++
      }
    }
    if (used) throw Error('Partial example in '+path)
    if (stats.samples%25000===0) console.log(name,stats.samples,'checked')
  }
  stats.affectedHoldouts=seen.size
  if (expected!==stats.samples) throw Error('Wrong number of records')
  console.log(name,JSON.stringify(stats))
}
if (!data.splits.train.stream) await inspect('pilot',[join(paired,'train.bin.gz')],data.splits.train.total)
if (manifest.complete!==manifest.count || manifest.count%manifest.shard) throw Error('Incomplete training stream')
const paths=Array.from({length:manifest.complete/manifest.shard},(_,i)=>join(fresh,i+'.bin.gz'))
await inspect('fresh',paths,manifest.count)
if (result.fresh.overlap) throw Error('Fresh set includes held-out geometry')
