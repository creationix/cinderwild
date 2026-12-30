import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { format,readSchematic } from '../../schematics/format.js'

const [first,second,output]=process.argv.slice(2)
if (!first || !second || !output) throw Error('Usage: node dev/diffusion/compare-passes.mjs <step32 dir> <step128 dir> <output.json>')
const families=['cottage','roundhouse','stilt']
const comparisons=await Promise.all(families.map(async (family,index)=>{
  const basename=`whole-${family}-0${index+1}.json`
  const [draft,reference]=await Promise.all([first,second].map(async dir=>{
    const source=await readFile(join(dir,basename),'utf8')
    return { format,...readSchematic(source) }
  }))
  const name=draft.name+' · 32 vs 128 passes'
  return { id:`passes-${family}`,name,caption:'Same checkpoint, seed 42 and temperature 0.60. Each run starts from a fully masked lot.',
    draft:{ ...draft,name },reference,comparison:['32 passes','128 passes'] }
}))
await writeFile(output,JSON.stringify(comparisons)+'\n')
