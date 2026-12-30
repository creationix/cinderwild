// Stream fresh synthetic examples into small compressed shards. Each
// update takes the next records in order. Replaying exactly the same
// stream across network sizes removes a major confound in the comparison.
import { mkdir,writeFile,readFile,rename } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync,gunzipSync } from 'node:zlib'
import { generate } from '../../schematics/generate.js'
import { designHouse,layoutHouse } from '../../schematics/house-geometry.js'
import { rises } from '../../schematics/storeys.js'
import { houseSchematic } from '../../schematics/build-house.js'
import { keyOf,readBlocks } from '../../schematics/format.js'
import { lotMaterials,lotSize } from '../../schematics/lot-roles.js'
import { seededRandom } from '../../libs/noise.js'
import { fingerprint,unpackShapes } from './lot-fingerprint.mjs'

const [pilot,paired,out,length='100000',varied]=process.argv.slice(2)
const count=+length, stride=lotSize+1, size=500
if (!out || !Number.isInteger(count) || count<1 || count%size)
  throw Error('Usage: node dev/diffusion/fresh-lots.mjs <pilot> <pairs> <out> [records, multiple of 500] [varied validation folder]')
const base=JSON.parse(await readFile(join(pilot,'corpus.json')))
const meta=JSON.parse(await readFile(join(paired,'lot.json')))
const ids=new Map(lotMaterials.map((name,i)=>[name,i]))
ids.set('furnaceOn',9)
const remap=[0,2,3,4,5,6,7]
const pilotIds=new Map(base.roles.flatMap((role,i)=>role.map(name=>[name,remap[i]])))
const unique=new Set(),shells=new Set(),reserved=new Set(),families=meta.families
const seed='fresh-cinderwild-v1', random=seededRandom(seed)
await mkdir(out,{recursive:true})

function exclude (cells) {
  for (let d=0;d<8;d++) reserved.add(fingerprint(cells,d))
}
const valid=gunzipSync(await readFile(join(paired,'validation.bin.gz')))
if (valid.length!==stride*meta.splits.validation.total) throw Error('Invalid validation split')
for (let p=0;p<valid.length;p+=stride) {
  const {bare,full}=unpackShapes(valid.subarray(p,p+stride))
  if (bare.length) exclude(bare)
  exclude(full)
}
const heightKeys=new Set(),heightShells=new Set(),heightFull=new Set()
if (varied) {
  const extra=gunzipSync(await readFile(join(varied,'validation.bin.gz')))
  for (let p=0;p<extra.length;p+=stride) {
    const {bare,full}=unpackShapes(extra.subarray(p,p+stride))
    for (const cells of [bare,full]) for (let d=0;d<8;d++) heightKeys.add(fingerprint(cells,d))
  }
}

const prompts=['','high hip roof','steep','low','two floors','clipped gable','long house','shallow pitch','tall']
function build (n,kind) {
  const id=seed+'-'+n
  if (kind!==3) {
    const cells=new Map()
    for (const [,rows] of generate(families[kind],id,!!(n%2))) for (const row of rows) cells.set(keyOf(...row),row)
    return {full:readBlocks([...cells.values()])}
  }
  const pick=(list,i)=>list[Math.floor(random(n,i,485)*list.length)]
  const wing=pick(['none','parallel','cross','parallel','cross'],0)
  const locks={wing}
  if (random(n,0,117)<.55) {
    locks.length=pick([14,18,22,26,30,34,38],1)
    locks.span=pick([10,12,14,16,18,20,22],2)
    locks.storeys=pick([1,2,3],3)
    locks.pitch=pick([.5,2/3,1,1.25],4)
  }
  const layout=designHouse(pick(prompts,5),id,1.45,locks)
  return {layout,bare:readBlocks(houseSchematic(layout,'slate',true).blocks),
    full:readBlocks(houseSchematic(layout,'slate').blocks)}
}
const stats={count,shard:size,seed,holdout:meta.splits.validation.total,holdoutKeys:reserved.size,
  generated:0,skippedHoldout:0,duplicate:0,counts:[0,0,0,0],distinctBare:0,distinctFinished:0,complete:0}
if (varied) Object.assign(stats,{seed:'fresh-varied-v1',base:seed,heights:{},fallback:0})
const data=Buffer.alloc(size*stride)
for (let emitted=0;emitted<count;) {
  const n=stats.generated++
  if (n>count*10) throw Error('Insufficient variation')
  const kind=Math.min(3,Math.floor(random(n,2,4)*12))
  let {bare,full,layout}=build(n,kind)
  const outline=bare && fingerprint(bare.map(row=>keyOf(...row)))
  const finished=fingerprint(full.map(row=>keyOf(...row)))
  if (reserved.has(finished) || reserved.has(outline)) { stats.skippedHoldout++;continue }
  if (unique.has(finished)) { stats.duplicate++;continue }
  unique.add(finished)
  if (outline) shells.add(outline)
  // Select examples using the original stream first. Changing a storey
  // must not change the sequence of footprints, families or prompts.
  if (varied && layout) {
    for (const pattern of ['varied','grand','upper','fixed']) {
      const design=layoutHouse(layout.plan,layout.seed,pattern)
      bare=readBlocks(houseSchematic(design,'slate',true).blocks)
      full=readBlocks(houseSchematic(design,'slate').blocks)
      const shell=fingerprint(bare.map(row=>keyOf(...row)))
      const done=fingerprint(full.map(row=>keyOf(...row)))
      if (heightFull.has(done) || [shell,done].some(key=>reserved.has(key) || heightKeys.has(key))) {
        if (pattern==='fixed') throw Error('No matched pair for '+layout.seed)
        continue
      }
      heightShells.add(shell)
      heightFull.add(done)
      const profile=rises(design.levels).join('/')
      stats.heights[profile]=(stats.heights[profile]||0)+1
      if (pattern!=='varied') stats.fallback++
      break
    }
  }
  const start=emitted%size*stride
  const row=data.subarray(start+1,start+stride)
  row.fill(bare ? 0 : 240)
  data[start]=kind
  if (bare) for (const cell of bare) row[keyOf(...cell)]=16*ids.get(cell[3])
  for (const cell of full) {
    const role=(bare ? ids : pilotIds).get(cell[3])
    if (!role) throw Error('Unknown role for '+cell[3])
    row[keyOf(...cell)]|=role
  }
  stats.counts[kind]++
  emitted++
  if (emitted%size===0) {
    stats.complete=emitted
    stats.distinctBare=varied ? heightShells.size : shells.size
    stats.distinctFinished=varied ? heightFull.size+emitted-stats.counts[3] : unique.size
    const path=join(out,(emitted/size-1)+'.bin.gz')
    await writeFile(path+'.tmp',gzipSync(data,{level:1}))
    await rename(path+'.tmp',path)
    await writeFile(join(out,'manifest.tmp'),JSON.stringify(stats,null,2)+'\n')
    await rename(join(out,'manifest.tmp'),join(out,'manifest.json'))
    if (emitted===size || emitted%5000===0 || emitted===count) console.log(JSON.stringify(stats))
  }
}
