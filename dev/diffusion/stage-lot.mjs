// For a dedicated training preview only. Keep the game checkout small.
// Accept already verified browser binaries, never PyTorch checkpoints.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {available,shardSize} from '../../schematics/lot-weights.js'

const [target,...paths]=process.argv.slice(2)
if (!paths.length) throw Error('Usage: node dev/diffusion/stage-lot.mjs <preview schematics dir> <model.bin> …')
const file=join(target,'checkpoints/index.json')
const index=JSON.parse(await readFile(file))
index.live=[]
for (const path of paths) {
  const data=await readFile(path),length=data.readUInt32LE(0)
  const {architecture:size,step,format,ema,splits,floor_cycle=true,stair_weight}=JSON.parse(data.subarray(4,4+length))
  if (stair_weight) throw Error('The experimental staircase objective needs a separate deployment identifier.')
  if (format!=='cinderwild-lot-1' || ema!==.998) throw Error('Expected exported EMA lot weights.')
  const stream=splits?.train?.stream
  if (!['fresh-cinderwild-v1','fresh-varied-v1','invent-varied-v1'].includes(stream)) throw Error('Unexpected training stream.')
  index.live.push({size,step,bytes:data.length,varied:stream!=='fresh-cinderwild-v1',cycle:floor_cycle,
    inventions:stream==='invent-varied-v1'})
  const {id}=available(index).at(-1)
  if (available(index).slice(0,-1).some(item=>item.id===id)) throw Error('Duplicate model.')
  const directory=join(target,'weights',id)
  await mkdir(directory,{recursive:true})
  let parts=0
  for (let i=0;i<data.length;i+=shardSize) {
    const target=join(directory,(parts++)+'.bin'), chunk=data.subarray(i,i+shardSize)
    // A seed link and a vote both identify the weights by run and step.
    // Stage new IDs alongside them without changing an existing release.
    try {
      await writeFile(target,chunk,{flag:'wx'})
    } catch (error) {
      if (error.code!=='EEXIST') throw error
      if (!(await readFile(target)).equals(chunk)) throw Error('Weights changed for '+id)
    }
  }
  console.log(id,data.length,'bytes in',parts,'parts')
}
await writeFile(file,JSON.stringify(index)+'\n')
