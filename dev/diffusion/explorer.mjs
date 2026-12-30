import { readFile,writeFile,readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { readBlocks } from '../../schematics/format.js'

const [corpus,source,out] = process.argv.slice(2)
if (!corpus || !source || !out) throw Error('Usage: node dev/diffusion/explorer.mjs <corpus> <sweep directory> <output.json>')

const settings=JSON.parse(await readFile(join(source,'settings.json'),'utf8'))
const refs=new Map(JSON.parse(await readFile(join(corpus,'references.json'),'utf8')).map(build=>[build.seed,build]))
const palette=[], reference={}, builds={}

function encode (rows) {
  const bytes=Buffer.alloc(rows.length*4)
  for (const [index,[x,y,z,name,turn=24]] of readBlocks(rows).entries()) {
    if (x< -16 || x>=16 || z< -16 || z>=16 || y>=24) throw Error('Diffusion preview block falls outside its grid')
    let material=palette.indexOf(name)
    if (material===-1) material=palette.push(name)-1
    if (material>=128) throw Error('Diffusion preview palette exceeds 128 blocks')
    const value=(x+16) | ((z+16)<<5) | (y<<10) | (material<<15) | (turn<<22)
    bytes.writeUInt32LE(value,index*4)
  }
  return bytes.toString('base64')
}

for (const mode of settings.modes) for (const seed of settings.seeds) for (const [weirdness] of settings.temperatures.entries()) {
  const folder=join(source,`${mode}-${seed}-${weirdness}`)
  for (const file of (await readdir(folder)).filter(name=>name.endsWith('.json')).sort()) {
    const build=JSON.parse(await readFile(join(folder,file),'utf8'))
    const meta=build.diffusion, key=[mode,meta.family,seed,weirdness].join('/')
    if (builds[key]) throw Error(`Duplicate diffusion preview ${key}`)
    if (meta.reference && !reference[meta.reference]) reference[meta.reference]=encode(refs.get(meta.reference).blocks)
    builds[key]={ voxels:encode(build.blocks),source:meta.reference,step:meta.training_steps }
  }
}
const total=settings.modes.length*settings.seeds.length*settings.temperatures.length*settings.families.length
if (Object.keys(builds).length!==total) throw Error(`Expected ${total} diffusion previews`)
await writeFile(out,JSON.stringify({ format:'cinderwild-diffusion-explorer-1',settings,palette,reference,builds })+'\n')
console.log(`Packed ${total} settings and ${Object.keys(reference).length} source buildings`)
