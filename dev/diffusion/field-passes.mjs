// Compare how many roof-map steps are useful on a fixed prompt. Distance
// to the longest run measures convergence only. It cannot measure taste.
import {readFile,writeFile} from 'node:fs/promises'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic} from '../../schematics/build-field.js'
import {shapeMatch} from '../../schematics/shape-match.js'
import {keyOf} from '../../schematics/format.js'
import {checkShell} from './check-shell.mjs'

const [out,count='64',prompt='irregular tiered hipped',...times]=process.argv.slice(2)
if (!out) throw Error('Usage: node dev/diffusion/field-passes.mjs <out.json> [count] [prompt] [passes ...]')
const budgets=times.length ? times.map(Number) : [4,8,16,32,64,128]
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
const tests=[]
for (let i=0;i<+count;i++) {
  const seed='passes-'+i
  let last
  for (const passes of [...budgets].sort((a,b)=>b-a)) {
    const {field,words,elapsed}=diffuseField(net,{seed,prompt,passes})
    const layout=surfaceLayout(field)
    const row={seed,passes,fit:!!layout,elapsed}
    tests.push(row)
    if (!layout) continue
    const {blocks,entry}=surfaceSchematic(layout,seed)
    const cells=new Set(blocks.map(b=>keyOf(...b)))
    if (passes===Math.max(...budgets)) last=cells
    if (last) {
      let common=0
      for (const x of cells) if (last.has(x)) common++
      row.similarity=common/(last.size+cells.size-common)
    }
    const {matched}=shapeMatch(layout,words)
    const {step,grounded,closed,clear}=checkShell(blocks,entry)
    Object.assign(row,{words,matched,all:matched.length===words.length,sound:step && grounded && closed && clear,
      sections:layout.volumes.length,blocks:blocks.length,overlap:layout.overlap})
  }
  if ((i+1)%16===0) console.log(i+1,'seeds')
}
const results={}
for (const passes of budgets) {
  const rows=tests.filter(t=>t.passes===passes)
  const column=k=>rows.map(t=>t[k]).filter(x=>x!=null)
  const sum=k=>column(k).reduce((s,v)=>s+v,0)
  const mean=k=>+(sum(k)/column(k).length).toFixed(4)
  results[passes]={fits:sum('fit'),sound:sum('sound'),matchedAll:sum('all'),overlap:mean('overlap'),
    similarity:mean('similarity'),sections:mean('sections'),ms:mean('elapsed')}
  console.log(passes,JSON.stringify(results[passes]))
}
await writeFile(out,JSON.stringify({step:net.meta.step,prompt,results,tests})+'\n')
