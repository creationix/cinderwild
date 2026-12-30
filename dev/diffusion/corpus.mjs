import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { designs, generate } from '../../schematics/generate.js'
import { keyOf, readBlocks } from '../../schematics/format.js'

const [out,trainText='400',validationText='48'] = process.argv.slice(2)
const trainCount=Number(trainText), validationCount=Number(validationText)
if (!out || ![trainCount,validationCount].every(n=>Number.isInteger(n) && n>0 && n<=5000)) {
  throw Error('Usage: node dev/diffusion/corpus.mjs <output directory> [train per family] [validation per family]')
}

const shape=[24,32,32], families=['cottage','roundhouse','stilt']
const materials=['air','stoneBrick','oakPlanks','oakLog','slateTile','glass','stair']
const roles = [[],['cobblestone','stoneBrick','slateBrick','mossBrick','redBrick','limestone'],
  ['oakPlanks','spruce','parquet','barrel','lantern','furnace','furnaceOn','bookshelf','craftingTable'],
  ['oakLog','strippedOak'],['clayTile','slateTile','thatch'],['glass'],['stair']]
const token = new Map(roles.flatMap((names,index)=>names.map(name=>[name,index])))
const [height,depth,width]=shape, cells=height*depth*width
const train=Buffer.alloc(families.length*trainCount*(cells+1))
const validation=Buffer.alloc(families.length*validationCount*(cells+1))
const references=[], seen=new Set()

function encode (rows) {
  const volume=Buffer.alloc(cells)
  for (const [x,y,z,name] of rows) {
    const i=x+width/2, j=z+depth/2
    if (i<0 || i>=width || j<0 || j>=depth || y>=height) return undefined
    const kind=token.get(name)
    if (kind===undefined) throw Error(`No diffusion material role for ${name}`)
    volume[(y*depth+j)*width+i]=kind
  }
  return volume
}

for (const [family,type] of families.entries()) {
  let collected=0
  for (let n=0;n<50*(trainCount+validationCount) && collected<trainCount+validationCount;n++) {
    const seed=`diffusion-${type}-${n}`
    const pieces=[...generate(type,seed,!!(n%2))].flatMap(([,batch])=>batch)
    const blocks=readBlocks([...new Map(pieces.map(row=>[keyOf(...row),row])).values()])
    const volume=encode(blocks)
    if (!volume) continue
    // The same occupancy can have different palettes. Keep it in one split.
    const structure=createHash('sha256').update(volume.map(n=>Number(n>0))).digest('hex')
    if (seen.has(structure)) continue
    seen.add(structure)
    const heldOut=collected<validationCount, target=heldOut ? validation : train
    const index=heldOut ? family*validationCount+collected : family*trainCount+collected-validationCount
    target[index*(cells+1)]=family
    volume.copy(target,index*(cells+1)+1)
    if (heldOut) references.push({ family:type,seed,blocks })
    collected++
  }
  if (collected!==trainCount+validationCount) throw Error(`Only ${collected} unique ${type} structures fit the grid`)
}

await mkdir(out,{ recursive:true })
await Promise.all([
  writeFile(join(out,'train.bin'),train),
  writeFile(join(out,'validation.bin'),validation),
  writeFile(join(out,'references.json'),JSON.stringify(references)),
  writeFile(join(out,'corpus.json'),JSON.stringify({ shape,families,materials,roles,labels:families.map(type=>designs[type]),
    source:'Cinderwild procedural workshop',train:families.length*trainCount,validation:families.length*validationCount },null,2))
])
console.log(`Wrote ${families.length*trainCount} training and ${families.length*validationCount} held-out structures`)
