// Check the same spread of seeds in each land. All samples use the
// exact WASM models and full-block construction shipped to the workshop.
import { readFile,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fieldNetwork } from '../../schematics/wasm-models.js'
import { regions,regionalOptions } from '../../schematics/regions.js'
import { diffuseField } from '../../schematics/field-sampler.js'
import { surfaceLayout } from '../../schematics/field-layout.js'
import { surfaceSchematic } from '../../schematics/build-field.js'
import { lotTokens } from '../../schematics/lot-roles.js'
import { customInvention,encodeBallot,decodeBallot } from '../../schematics/ballot.js'
import { groundAccess } from './lot-metrics.mjs'
import { checkShell } from './check-shell.mjs'
import { shapeMatch } from '../../schematics/shape-match.js'
import { fingerprint } from './lot-fingerprint.mjs'
import { keyOf,height,width } from '../../schematics/format.js'

const [out,count='16',...only]=process.argv.slice(2)
const extremes=only[0]==='--extremes'
if (extremes) only.shift()
if (!out || !(+count>0 && +count<=500 && Number.isInteger(+count)))
  throw Error('Usage: node dev/diffusion/region-study.mjs <results.json> [pairs per land] [--extremes] [lands...]')
const wasm=await readFile('schematics/field.wasm'), nets={}
const results={}
const failed=[]
for (const land of only.length ? only : Object.keys(regions)) {
  const {roofs}=regions[land]
  const file=roofs==='survey' ? 'model' : roofs
  const net=nets[roofs]??=await fieldNetwork(wasm,await readFile('schematics/field-'+file+'.bin'))
  const records=[], sizes=[]
  for (let i=0;i<+count;i++) {
    const builds=[]
    for (let j=0;j<2;j++) {
      const options=regionalOptions(land,'travel-'+(2*i+j),'cue-'+i)
      if (extremes) options.heights=['5-4-4-4-4','9-7-6-6-6','5-7-4-6-4','9-4-6-4-6'][i%4]
      const {field,words,trainingSteps}=diffuseField(net,options)
      const layout=surfaceLayout(field,options.building,land,options)
      if (!layout) {
        failed.push([land,options.seed,'no fit'])
        continue
      }
      const {blocks,entry}=surfaceSchematic(layout,options.seed,options.style)
      const {grounded,step,clear,closed}=checkShell(blocks,entry)
      const grid=new Uint8Array(width*height*width)
      for (const b of blocks) grid[keyOf(...b)]=1
      const walk=groundAccess(grid)
      const inaccessible=layout.levels.slice(0,-1).filter(level=>
        !blocks.some(([x,y,z,m])=>y===level && (m==='oakPlanks' || m==='parquet') && walk[keyOf(x,y+1,z)]))
      if (inaccessible.length) failed.push([land,options.seed,'stairs',inaccessible])
      const {volumes}=layout, glazing=blocks.filter(row=>row[3]==='glass').length
      const tall=layout.levels.length-1,flat=volumes.some(v=>!v.pitch)
      const {matched}=shapeMatch(layout,words)
      const story={seed:options.seed,building:options.building,prompt:options.prompt,blocks:blocks.length,
        sections:volumes.length,inaccessible,levels:layout.levels,glazing,flat,tall,grounded,clear,step,closed,matched,overlap:layout.overlap}
      records.push(story)
      if (!(grounded && step && clear && closed)) {
        failed.push([land,options.seed,'envelope'])
        console.log(land,'failed',options.seed,{grounded,step,clear,closed})
      }
      if (['house','hall','snow','lodge','forge','shrine','steppe'].includes(options.building)) assert.ok(!flat)
      if (['house','snow'].includes(options.building)) assert.ok(tall<=2)
      if (options.building==='hall') assert.ok(tall<=3)
      if (land==='underground') assert.ok(tall>=3)
      if (land==='snows') assert.ok(volumes.every(v=>v.pitch>=1.25))
      if (land==='blossom') assert.ok(volumes.every(v=>v.shape==='hip'))
      const bare=surfaceSchematic(layout,options.seed,'slate',4)
      lotTokens(bare.blocks)
      const floor=bare.blocks.filter(row=>!row[1]).map(row=>keyOf(...row))
      story.plan=Array.from({length:8},(_,i)=>fingerprint(floor,i)).sort()[0]
      story.stepped=new Set(volumes.map(v=>v.eave)).size>1
      builds.push(customInvention({blocks,trainingSteps},options,true))
    }
    if (builds.length!==2) continue
    const ballot={mode:'pair',reviewer:'agent',answer:'neither',at:'2026-12-30T00:00:00Z',builds}
    const wire=await encodeBallot(ballot)
    sizes.push(wire.payload.length)
    const restored=await decodeBallot(wire)
    for (const [j,b] of builds.entries()) assert.deepEqual(restored.builds[j].blocks,b.blocks)
  }
  const all=records.length
  const plans=new Set(records.map(r=>r.plan)).size
  const summary={all,plans,stepped:records.filter(r=>r.stepped).length,
    flat:records.filter(r=>r.flat).length,highest:Math.max(...records.map(r=>r.tall)),
    glass:Math.round(records.reduce((a,r)=>a+r.glazing,0)/all),maxPayload:Math.max(...sizes)}
  results[land]={summary,records}
  console.log(land,JSON.stringify(summary))
  await writeFile(out,JSON.stringify({failed,results})+'\n')
}
console.log('Failures',failed.length)
assert.deepEqual(failed,[])
