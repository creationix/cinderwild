// Supervision for a free-form, four-channel roof and footprint diffusion
// model. No generated workshops, preset plans, family IDs or addresses.
import { readFile,mkdir,open,writeFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createGunzip } from 'node:zlib'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { cityFaces,contains,orient } from './surface-polygons.mjs'

const [out,...dirs]=process.argv.slice(2)
const through=dirs[0]?.startsWith('--through=') ? Number(dirs.shift().slice(10)) : undefined
if (!out || !dirs.length || through!==undefined && ![1550,1750].includes(through))
  throw Error('Usage: node dev/diffusion/field-corpus.mjs <output> [--through=1550|1750] <harvest dir> … [--historic=<dated survey dir>]')
const side=24, area=side*side
const id=(x,z)=>z*side+x
const tags=['compact','sprawling','narrow','broad','simple','irregular','low','tall','flat','steep','tiered','hipped']
const quantize=v=>Math.max(-127,Math.min(127,Math.round(127*v)))
// The zero crossing of this distance field can move between cells. Empty
// margins let the sampler reshape the entire building from pure noise.
function distance (mask) {
  const d=new Int8Array(area)
  for (let z=0;z<side;z++) for (let x=0;x<side;x++) {
    const p=id(x,z), v=mask[p]
    let nearest=16
    for (let w=Math.max(0,z-3);w<=Math.min(side-1,z+3);w++) {
      for (let u=Math.max(0,x-3);u<=Math.min(side-1,x+3);u++) {
        if (mask[id(u,w)]!==v) nearest=Math.min(nearest,(u-x)**2+(w-z)**2)
      }
    }
    d[p]=quantize((v ? 1 : -1)*(Math.sqrt(nearest)-.5)/3)
  }
  return d
}

function field (shape,voxel=false) {
  if (!shape || !shape.top.length) return
  const { floor,top }=shape
  const heights=new Float32Array(area), mask=new Uint8Array(area)
  const result=new Int8Array(area*4)
  let count=0,missing=0,x0=side,z0=side,x1=0,z1=0,total=0,flat=0,steep=0,jumps=0
  const slopes=[0,0,0,0]
  for (let z=0;z<side;z++) for (let x=0;x<side;x++) {
    const p=id(x,z), u=z-(side-1)/2,v=x-(side-1)/2
    if (!floor.some(face=>contains(face,u,v))) continue
    let y=0,normal
    for (const face of top) if (contains(face.rings,u,v)) {
      const value=face.height(u,v)
      if (value>y) { y=value;normal=face }
    }
    if (y<1.2 || y>21 || !normal) { missing++; continue }
    const {dx:dz,dz:dx}=normal, pitch=Math.hypot(dx,dz)
    if (pitch<.18) flat++
    if (pitch>.65) steep++
    if (pitch>.3) slopes[Math.abs(dx)>Math.abs(dz) ? (dx>0 ? 0 : 1) : dz>0 ? 2 : 3]++
    heights[p]=y
    mask[p]=1
    result[area+p]=quantize((y-7)/12)
    result[2*area+p]=quantize(dx/1.4)
    result[3*area+p]=quantize(dz/1.4)
    total+=y
    count++
    x0=Math.min(x0,x); x1=Math.max(x1,x)
    z0=Math.min(z0,z); z1=Math.max(z1,z)
    for (const q of [p-1,p-side]) if (heights[q] && Math.abs(y-heights[q])>2.1) jumps++
  }
  if (count<44 || missing>count*.04 || total/count<2.5 || x1-x0<6 || z1-z0<4) return
  if (voxel) {
    // A stepped voxel roof has horizontal top faces, even at a pitch of
    // 1:1. Measure its rise across nearby occupied columns instead.
    flat=steep=0
    slopes.fill(0)
    for (let i=0;i<area;i++) if (mask[i]) {
      const slope=(stride,position)=>{
        const a=position && mask[i-stride] ? i-stride : i
        const b=position<side-1 && mask[i+stride] ? i+stride : i
        return a===b ? 0 : (heights[b]-heights[a])*stride/(b-a)
      }
      const dx=slope(1,i%side),dz=slope(side,Math.floor(i/side)),pitch=Math.hypot(dx,dz)
      result[2*area+i]=quantize(dx/1.4)
      result[3*area+i]=quantize(dz/1.4)
      if (pitch<.18) flat++
      if (pitch>.65) steep++
      if (pitch>.3) slopes[Math.abs(dx)>Math.abs(dz) ? (dx>0 ? 0 : 1) : dz>0 ? 2 : 3]++
    }
  }
  const fill=count/((x1-x0+1)*(z1-z0+1)), aspect=(z1-z0+1)/(x1-x0+1)
  const features=[count<=105,count>=210,aspect<=.47,aspect>=.78,fill>=.96,fill<=.8,
    total/count<5,total/count>=9,flat/count>=.85,steep/count>.6,jumps>=Math.sqrt(count)*.65,
    slopes.every(n=>n>=count*.07)]
  result.set(distance(mask))
  return { result,features }
}

async function * examples (dir,manifest) {
  if (Array.isArray(manifest)) {
    for (const {name,split,file,take} of manifest) {
      const { features,metadata }=JSON.parse(await readFile(file))
      for (const feature of features.slice(0,take)) {
        if (feature.CityObjects[feature.id]?.attributes?.b3_is_glas_dak) continue
        const year=Number(feature.CityObjects[feature.id]?.attributes?.oorspronkelijkbouwjaar)
        const group=year>=1100 && year<=1750 ? (year<=1550 ? 1 : 2) : 0
        yield { polygon:cityFaces(feature,metadata.transform.scale),id:feature.id,region:name,split,group }
      }
    }
  } else {
    for (const tile of Object.keys(manifest).sort()) {
      const {place,split,file,style,voxel}=manifest[tile]
      const stream=createReadStream(join(dir,file)).pipe(createGunzip())
      let n=0
      for await (const line of createInterface({input:stream})) {
        yield { polygon:JSON.parse(line),id:tile+'-'+n++,region:place,split,group:style==='fantasy' ? 3 : 0,voxel }
      }
    }
  }
}

await mkdir(out,{recursive:true})
const seen=new Set(), shapes=new Set(), counts={}, files={}
const data={ side,tags,train:0,validation:0,regions:{},source:[] }
if (through) data.years=[1100,through]
const groups={train:[],validation:[]}
for (const split of ['train','validation']) {
  files[split]=await open(join(out,split+'.bin'),'w')
  counts[split]=tags.map(()=>0)
}
try {
  for (const arg of dirs) {
    const dated=arg.startsWith('--historic=')
    const dir=dated ? arg.slice('--historic='.length) : arg
    const manifest=JSON.parse(await readFile(join(dir,'manifest.json')))
    if (through && !Array.isArray(manifest)) throw Error('Use dated 3DBAG survey folders with --through')
    if (!Array.isArray(manifest)) data.source.push(...Object.values(manifest))
    for await (const {polygon,id,region,split,group,voxel} of examples(dir,manifest)) {
      if (through && !(group===1 || through===1750 && group===2)) continue
      if (seen.has(id) || dated && !group) continue
      seen.add(id)
      // The artist meshes have already been scaled and aligned. Their
      // triangle diagonals do not indicate the bearing of the building.
      const record=field(orient(polygon,long=>Math.min(group===3 ? 1 : 1.35,21/long),group===3),voxel)
      if (!record) continue
      const {result,features}=record
      const key=createHash('sha256').update(result).digest('hex')
      if (shapes.has(key)) continue
      shapes.add(key)
      const row=Buffer.concat([Buffer.from(features),Buffer.from(result.buffer)])
      await files[split].write(row)
      groups[split].push(group)
      counts[split].forEach((_,i)=>counts[split][i]+=Number(features[i]))
      data[split]++
      const stats=data.regions[region]??={split,used:0}
      stats.used++
    }
    console.log(dir,'through',seen.size,'examples,',data.train,'train and',data.validation,'validation')
  }
} finally {
  for (const file of Object.values(files)) await file.close()
}
data.seen=seen.size
data.groups={}
for (const [split,codes] of Object.entries(groups)) {
  await writeFile(join(out,split+'-groups.bin'),Buffer.from(codes))
  data.groups[split]=[0,1,2,3].map(k=>codes.filter(g=>g===k).length)
  console.log(split,'other, 1100–1550, 1551–1750, fantasy',data.groups[split])
}
await writeFile(join(out,'field.json'),JSON.stringify(data,null,2)+'\n')
for (const name of ['train','validation']) console.log(name,tags.map((tag,i)=>tag+'='+counts[name][i]).join(' '))
