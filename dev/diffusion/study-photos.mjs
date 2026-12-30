// Individual in-game photographs for the article. Keep presentation text
// in HTML, so the post stays legible and navigable on small screens.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {fieldNetwork,voxelNetwork,repairNetwork} from '../../schematics/wasm-models.js'
import {voxelSample} from '../../schematics/voxel-sampler.js'
import {repairedBallot} from '../../schematics/ballot.js'
import {invent} from '../../schematics/invent.js'
import {checkShell} from './check-shell.mjs'
import {makeCamera,loadReport} from './lot-photo.mjs'

const [preview,root,out,group='all']=process.argv.slice(2)
if (!out) throw Error('Usage: node dev/diffusion/study-photos.mjs <preview> <experiment root> <images> [invent|repair|lot|all]')
const net=async (name,create)=>create(await readFile('schematics/'+name+'.wasm'),
  await readFile('schematics/'+name+'-model.bin'))
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
await mkdir(out,{recursive:true})
try {
  const shoot=await makeCamera(b,preview,768,576,errors)
  async function photo (name,blocks,bounds=blocks,zoom=-120) {
    await writeFile(join(out,name+'.jpg'),await shoot(blocks,bounds,zoom))
    console.log(name,blocks.length)
  }
  if (group==='all' || group==='invent') {
    const surface=await net('field',fieldNetwork)
    for (const seed of ['78','103','25','66','56','101']) {
      const arg={seed,prompt:'irregular tiered hipped',passes:32,guidance:1.5}
      const {blocks,entry,raw}=invent(surface,{...arg,compare:'surface'})
      const check=checkShell(blocks,entry)
      assert.ok(check.grounded && check.step && check.clear && check.closed)
      if (seed==='66') {
        const {source}=invent(surface,{...arg,compare:'structure'})
        await photo('prediction',raw,blocks)
        await photo('bare',source,blocks)
      }
      await photo('example-'+seed,blocks)
    }
  }
  if (group==='all' || group==='repair') {
    const args={...repairedBallot,seed:'42',family:'cottage'}
    const result=voxelSample(await net('voxel',voxelNetwork),args,null,await net('repair',repairNetwork))
    await photo('draft',result.draft,result.draft,-185)
    await photo('repaired',result.blocks,result.draft,-185)
  }
  if (group==='all' || group==='lot') {
    for (const step of [5000,10000]) {
      const report=await loadReport(join(root,'reports','10-'+step))
      for (const mode of ['details','whole']) {
        const blocks=report.blocks(mode,4)
        await photo('ten-'+step+'-'+mode,blocks,mode==='whole' ? blocks : report.blocks('original',4))
      }
    }
  }
  assert.deepEqual(errors,[])
} finally {await b.close()}
