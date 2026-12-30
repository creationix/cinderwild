import { readFile,writeFile } from 'node:fs/promises'
import { basename,join } from 'node:path'
import { format,readSchematic } from '../../schematics/format.js'

const [corpus,out,...paths] = process.argv.slice(2)
if (!corpus || !out || !paths.length) throw Error('Usage: node dev/diffusion/showcase.mjs <corpus> <output.json> <sample.json> …')
const refs = new Map(JSON.parse(await readFile(join(corpus,'references.json'),'utf8')).map(source=>[source.seed,source]))
const caption = { roof:'The model redrew the roof and upper structure.', wing:'The model redrew one side of the building.', whole:'The model started from a completely masked lot.' }
const samples = []
for (const path of paths) {
  const text=await readFile(path,'utf8'), { diffusion }=JSON.parse(text), draft=readSchematic(text)
  const source=refs.get(diffusion.reference)
  if (diffusion.reference && !source) throw Error(`Missing reference ${diffusion.reference}`)
  if (!draft.blocks.length) throw Error(`The model produced no grounded blocks in ${path}`)
  samples.push({ id:basename(path,'.json'), name:draft.name, caption:caption[diffusion.mode],
    draft:{ format,...draft }, reference:source ? { format,name:'Procedural source',blocks:source.blocks } : null, diffusion })
}
if (new Set(samples.map(sample=>sample.id)).size!==samples.length) throw Error('Pilot sample filenames must be unique.')
await writeFile(out,JSON.stringify(samples)+'\n')
console.log(`Packed ${samples.length} diffusion samples and ${samples.filter(sample=>sample.reference).length} procedural sources`)
