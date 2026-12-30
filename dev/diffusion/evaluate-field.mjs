// Separate geometric fidelity, novelty relative to the corpus, and
// envelope checks. None of these alone measures visual preference.
import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fieldNetwork } from '../../schematics/wasm-models.js'
import { diffuseField } from '../../schematics/field-sampler.js'
import { surfaceLayout } from '../../schematics/field-layout.js'
import { surfaceSchematic } from '../../schematics/build-field.js'
import { checkShell } from './check-shell.mjs'

const [data,out,count='192',weights='schematics/field-model.bin',passes='32']=process.argv.slice(2)
if (!data || !out) throw Error('Usage: node dev/diffusion/evaluate-field.mjs <corpus> <results.json> [count] [model] [passes]')
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile(weights))
const {train}=net.meta, size=24, record=12+size*size*4
const bytes=await readFile(join(data,'train.bin'))
if (bytes.length!==train*record) throw Error('Corpus mismatch')
const rows=new Uint32Array(train*size), areas=new Uint16Array(train)
function bits (x) {
  x-=(x>>>1)&0x55555555
  x=(x&0x33333333)+((x>>>2)&0x33333333)
  return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24
}

// Translate the bounding box to the centre of the 24 x 24 frame. The
// eight query orientations cover all quarter turns and their reflections.
function normalize (points,transform=0) {
  let left=size, right=-size, back=size, front=-size
  const cells=points.map(p=>{
    let x=p%size, z=Math.floor(p/size)
    if (transform&1) x=-x
    if (transform&2) z=-z
    if (transform&4) [x,z]=[z,x]
    left=Math.min(left,x); right=Math.max(right,x)
    back=Math.min(back,z); front=Math.max(front,z)
    return [x,z]
  })
  const x0=Math.floor((size-1-left-right)/2), z0=Math.floor((size-1-back-front)/2)
  const binary=new Uint32Array(size)
  for (const [x,z] of cells) binary[z+z0]|=1<<(x+x0)
  return binary
}
for (let i=0;i<train;i++) {
  const points=[]
  for (let p=0;p<size*size;p++) if (bytes.readInt8(i*record+12+p)>0) points.push(p)
  rows.set(normalize(points),i*size)
  areas[i]=points.length
}
function nearest (mask) {
  const points=[]
  for (let i=0;i<mask.length;i++) if (mask[i]) points.push(i)
  const n=points.length
  let best=0,signature
  for (let j=0;j<8;j++) {
    const query=normalize(points,j)
    const value=Buffer.from(query.buffer).toString('base64')
    if (!signature || value<signature) signature=value
    for (let t=0;t<train;t++) {
      const m=areas[t]
      if (m<=best*n || n<=best*m) continue
      let both=0
      for (let y=0;y<size;y++) both+=bits(rows[t*size+y]&query[y])
      best=Math.max(best,both/(m+n-both))
    }
  }
  return {best,signature}
}

const prompts=['','compact steep','steep hipped','irregular low broad','narrow tall',
  'flat tiered','broad hipped','sprawling steep irregular','irregular tiered','steep broad','simple','sprawling tiered']
const result=[], raw=new Set(), built=new Set(),failed=[]
for (let n=0;n<Number(count);n++) {
  const seed='field-'+n, prompt=prompts[n%prompts.length]
  const {field}=diffuseField(net,{seed,prompt,passes:+passes})
  const layout=surfaceLayout(field)
  if (!layout) { failed.push(seed); continue }
  const {blocks,entry}=surfaceSchematic(layout,seed)
  const predicted=nearest(layout.mask), fitted=nearest(layout.used)
  raw.add(predicted.signature)
  built.add(fitted.signature)
  result.push({seed,prompt,sections:layout.volumes.length,overlap:layout.overlap,nearest:predicted.best,
    built:fitted.best,blocks:blocks.length,...checkShell(blocks,entry)})
}
await writeFile(out,JSON.stringify({failed,result})+'\n')
const average=key=>result.reduce((sum,r)=>sum+Number(r[key]),0)/result.length
console.log('Requested',+count,'no fit',failed.length,'distinct predicted footprints',raw.size,'distinct fitted',built.size)
for (const name of ['sections','overlap','nearest','built','blocks','grounded','clear','step','closed']) {
  const sorted=result.map(r=>+r[name]).sort((a,b)=>a-b)
  console.log(name,'mean',average(name).toFixed(4),'min, median, max',sorted[0],sorted[Math.floor(sorted.length/2)],sorted.at(-1))
}
for (const name of ['nearest','built']) console.log(name,'exact training matches',result.filter(r=>r[name]===1).length)
