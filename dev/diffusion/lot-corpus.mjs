// Pair bare and finished Design a house results, at their original block
// coordinates. Each byte holds the finished token and its bare counterpart.
// The three first pilot families have no paired input, denoted by 15.
import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'
import { houseSchematic } from '../../schematics/build-house.js'
import { designHouse,houseSource } from '../../schematics/house-geometry.js'
import { height,width,keyOf,readBlocks } from '../../schematics/format.js'
import { lotSize,lotMaterials,lotTokens } from '../../schematics/lot-roles.js'

const [pilot,out,trainText='4096',validationText='384']=process.argv.slice(2)
const counts={train:+trainText,validation:+validationText}
if (!pilot || !out || !Object.values(counts).every(n=>Number.isInteger(n) && n>=1 && n<=20000))
  throw Error('Usage: node dev/diffusion/lot-corpus.mjs <pilot corpus> <out> [house train] [house validation]')
const base=JSON.parse(await readFile(join(pilot,'corpus.json')))
if (base.families.join()!=='cottage,roundhouse,stilt' || base.shape.join()!=='24,32,32' ||
    base.materials.join()!=='air,stoneBrick,oakPlanks,oakLog,slateTile,glass,stair')
  throw Error('Unexpected pilot family or material order.')
const meta={shape:[height,width,width],families:[...base.families,'house'],materials:lotMaterials,
  source:houseSource,changes:'Bare and finished Design a house pairs and the three pilot families at native scale.',
  splits:{}}
const seen=new Set()
let attempt=0

// Keep even mirrored copies of a shell in the same split. Porch type,
// palette and other decorations do not participate in this fingerprint.
function signature (shell) {
  const array=Buffer.from(shell)
  const flip=Buffer.alloc(lotSize)
  for (let i=0;i<lotSize;i+=width) for (let x=1;x<width;x++) flip[i+width-x]=array[i+x]
  return createHash('sha256').update(array.compare(flip)<0 ? array : flip).digest('hex')
}

function house (n) {
  const seed='lot-'+n
  const prompt=['','steep','two floors','three floors','hip roof','long house','clipped','shallow'][n%8]
  // Limit domination by rectangular houses. The dimensions and all other
  // choices come from the same plan network used by the workshop.
  const wing=['none','parallel','cross'][n%3]
  const plan=designHouse(prompt,seed,1.45,{wing})
  const bare=readBlocks(houseSchematic(plan,'slate',true).blocks)
  const shell=lotTokens(bare), key=signature(shell)
  if (seen.has(key)) return
  seen.add(key)
  const rows=readBlocks(houseSchematic(plan,'slate').blocks)
  const finished=lotTokens(rows)
  const record=Buffer.alloc(lotSize+1)
  record[0]=3
  let changed=0,added=0,removed=0
  for (let i=0;i<lotSize;i++) {
    record[i+1]=finished[i]+16*shell[i]
    if (finished[i]!==shell[i]) {
      changed++
      if (!shell[i]) added++
      if (!finished[i]) removed++
    }
  }
  const fits=rows.every(([x,y,z])=>x>=-16 && x<16 && z>=-16 && z<16 && y<24)
  return {record,info:{seed,prompt,wing,porch:plan.entry.porch,fits,changed,added,removed,key}}
}

async function * split (part) {
  const stats={counts:[0,0,0,0],fits:0,changed:0,added:0,removed:0,wings:{none:0,parallel:0,cross:0}}
  const info=[]
  const old=await readFile(join(pilot,part+'.bin'))
  const remap=[0,2,3,4,5,6,7] // Represent the old stair label with a solid block.
  if (old.length!==(24*32*32+1)*base[part]) throw Error('Incomplete pilot input.')
  for (let p=0;p<old.length;) {
    const record=Buffer.alloc(lotSize+1,240)
    const family=old[p++]
    record[0]=family
    for (let y=0;y<24;y++) for (let z=-16;z<16;z++) {
      const start=1+keyOf(-16,y,z)
      for (let x=0;x<32;x++) record[start+x]+=remap[old[p++]]
    }
    stats.counts[family]++
    yield record
  }
  while (info.length<counts[part]) {
    if (attempt>50*(counts.train+counts.validation)) throw Error('Too few distinct bare structures.')
    const pair=house(attempt++)
    if (!pair) continue
    info.push(pair.info)
    for (const key of ['fits','changed','added','removed']) stats[key]+=Number(pair.info[key])
    stats.wings[pair.info.wing]++
    stats.counts[3]++
    if (info.length%512===0) console.log(part,info.length,'house pairs')
    yield pair.record
  }
  stats.total=stats.counts.reduce((a,b)=>a+b)
  meta.splits[part]=stats
  console.log(part,JSON.stringify(stats))
  await writeFile(join(out,part+'.json'),JSON.stringify(info)+'\n')
}

await mkdir(out,{recursive:true})
for (const part of ['validation','train']) {
  await pipeline(split(part),createGzip({level:1}),createWriteStream(join(out,part+'.bin.gz')))
}
await writeFile(join(out,'lot.json'),JSON.stringify(meta,null,2)+'\n')
