// Pick the first 64 usable multi-storey roofs that visibly match all
// three tags. Selection sees the roof map and builder, never a voxel
// prediction. Audit the saved bytes against each training stream before
// scoring. This is a deliberately narrow stress test.
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {lotSize} from '../../schematics/lot-roles.js'
import {rises} from '../../schematics/storeys.js'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {shapeMatch} from '../../schematics/shape-match.js'
import {packInvention,drawInvention} from './custom-pairs.mjs'
import {fingerprint,unpackShapes} from './lot-fingerprint.mjs'

const [reference,out]=process.argv.slice(2)
if (!reference || !out) throw Error('Usage: node dev/diffusion/tiered-test.mjs <invent-varied> <new folder>')
const meta=JSON.parse(await readFile(join(reference,'lot.json')))
assert.equal(meta.generator,'custom')
assert.equal(meta.heights,'varied')
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
const count=64, size=lotSize+1, data=Buffer.alloc(count*size)
const options={prompt:'irregular tiered hipped',heights:'varied',passes:32,guidance:1.5}
const stats={...options,trainingSteps:net.meta.step,draws:0,matched:0,levels:{},rejected:{}}
const shapes=new Set(),cases=[]
for (let i=0;i<20000 && cases.length<count;i++) {
  const seed='hip-'+i
  const {field,words}=diffuseField(net,{...options,seed})
  const layout=surfaceLayout(field,'survey','',{seed,heights:options.heights})
  stats.draws++
  if (!layout || shapeMatch(layout,words).matched.length!==3) continue
  stats.matched++
  if (layout.levels.length<3) continue
  const pair=drawInvention(field,seed,options.heights)
  const row=data.subarray(cases.length*size,(cases.length+1)*size)
  const issue=packInvention(pair,row)
  if (issue) {
    stats.rejected[issue]=(stats.rejected[issue]||0)+1
    continue
  }
  const {bare,full}=unpackShapes(row)
  assert.ok(!shapes.has(fingerprint(bare)) && !shapes.has(fingerprint(full)))
  for (const cells of [bare,full]) for (let turn=0;turn<8;turn++) shapes.add(fingerprint(cells,turn))
  const {levels,volumes,overlap}=layout, profile=rises(levels).join('/')
  stats.levels[profile]=(stats.levels[profile]||0)+1
  cases.push({...options,seed,words,profile,levels,entry:pair.target.entry,sections:volumes.length,overlap})
  if (cases.length%8===0) console.log(cases.length,'of',stats.draws,'draws')
}
assert.equal(cases.length,count)
meta.splits={validation:{total:count,counts:[0,0,0,count]}}
await mkdir(out)
await writeFile(join(out,'validation.bin.gz'),gzipSync(data))
for (const [name,items] of Object.entries({lot:meta,validation:cases,screen:stats}))
  await writeFile(join(out,name+'.json'),JSON.stringify(items,null,2)+'\n')
console.log(stats.draws,'draws,',stats.matched,'matches,',count,'multi-storey tests,',Object.keys(stats.levels).length,'profiles.')
