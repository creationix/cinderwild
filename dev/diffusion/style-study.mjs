// Blind the proposed roof to the builder. Compare observable structure
// on the same seeds and tags across the parent and each adaptation.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic} from '../../schematics/build-field.js'
import {shapeMatch} from '../../schematics/shape-match.js'
import {checkShell} from './check-shell.mjs'

const [folder,name,n='192',building='survey']=process.argv.slice(2)
if (!name || !['survey','house','hall','keep'].includes(building))
  throw Error('Usage: node dev/diffusion/style-study.mjs <runs dir> <model folder> [count] [building]')
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile(join(folder,name,'net.bin')))
const prompts=['','irregular tiered hipped','steep','compact steep','sprawling steep irregular','broad hipped']
const rows=[]
for (let i=0;i<+n;i++) {
  const seed='style-'+i, prompt=prompts[i%prompts.length]
  const {field,words}=diffuseField(net,{seed,prompt})
  const layout=surfaceLayout(field,building)
  if (!layout) {
    rows.push({seed,prompt,fit:false})
    continue
  }
  const {blocks,entry}=surfaceSchematic(layout,seed,'slate')
  const {grounded,clear,step,closed}=checkShell(blocks,entry)
  const {matched}=shapeMatch(layout,net.meta.tags)
  const {volumes}=layout
  const area=v=>(v.walls.right-v.walls.left)*(v.walls.front-v.walls.back)
  const size=volumes.reduce((s,v)=>s+area(v),0)
  const mean=f=>volumes.reduce((s,v)=>s+area(v)*f(v),0)/size
  const match=words.length ? words.filter(t=>matched.includes(t)).length/words.length : undefined
  rows.push({seed,prompt,fit:true,valid:grounded && clear && step && closed,overlap:layout.overlap,
    matched,match,sections:volumes.length,blocks:blocks.length,height:Math.max(...volumes.map(v=>v.ridge)),
    pitch:mean(v=>v.pitch),flat:mean(v=>v.shape==='flat'),hip:mean(v=>v.shape==='hip'),
    anyFlat:volumes.some(v=>!v.pitch),allFlat:volumes.every(v=>!v.pitch),
    tall:volumes.some(v=>v.eave>13),glazing:blocks.filter(b=>b[3]==='glass').length,
    gable:mean(v=>['gable','clipped'].includes(v.shape)),storeys:mean(v=>(v.eave-1)/6)})
  if ((i+1)%64===0) console.log(name,i+1,'seeds')
}
const summary={}
for (const prompt of [null,...prompts]) {
  const samples=rows.filter(x=>prompt===null || x.prompt===prompt)
  const mean=k=>{
    const values=samples.map(x=>x[k]).filter(v=>v!==undefined)
    return values.length ? +(values.reduce((s,x)=>s+Number(x),0)/values.length).toFixed(4) : null
  }
  const result=summary[prompt??'all']={n:samples.length,valid:samples.filter(t=>t.valid).length}
  for (const key of ['match','sections','height','pitch','flat','hip','gable','storeys','blocks','overlap','anyFlat','allFlat','tall','glazing']) result[key]=mean(key)
}
assert.equal(rows.length,+n)
console.log(name,JSON.stringify(summary.all))
const file=building==='survey' ? 'style-study.json' : building+'-study.json'
await writeFile(join(folder,name,file),JSON.stringify({building,rows,summary})+'\n')
