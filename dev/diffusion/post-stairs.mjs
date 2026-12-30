// Cut through the two stair flights at the back of a paired test plan.
// Nothing is painted onto the blocks. All three views have one camera.
import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {makeCamera,loadReport} from './lot-photo.mjs'
import {designHouse} from '../../schematics/house-geometry.js'
import {housePair,lotRows,protectShell,fitStairs,supported} from '../../schematics/lot-sampler.js'
import {lotTokens} from '../../schematics/lot-roles.js'
import {groundAccess} from './lot-metrics.mjs'

const [preview,path,output,index='1']=process.argv.slice(2)
if (!output) throw Error('Usage: node dev/diffusion/post-stairs.mjs <preview> <report folder> <folder> [index or seed]')
const {cells,meta}=await loadReport(path)
const i=index.startsWith('lot-') ? meta.records.findIndex(row=>row.seed===index) : Number(index)
assert.ok(Number.isInteger(i) && meta.records[i],'Unknown stair example')
assert.equal(meta.generator,'floors')
const {seed,prompt,wing,heights,levels}=meta.records[i]
const layout=designHouse(prompt,seed,1.45,{wing},heights)
const pair=housePair(layout),hint=lotTokens(pair.bare)
assert.deepEqual(layout.levels,levels)
const source=cells('original',i),raw=cells('details',i)
assert.ok(source.equals(lotTokens(pair.full())))
const repaired=new Uint8Array(raw)
protectShell(repaired,hint,pair.entry)
const edits=fitStairs(repaired,hint,pair.treads(),pair.entry)
const supportedCells=supported(repaired)
for (let j=0;j<repaired.length;j++) if (!supportedCells[j]) repaired[j]=0
const {back,left,right}=layout.main.walls
const crop=grid=>lotRows(grid).filter(([x,y,z])=>z>=back && z<=back+4 && x>=left && x<=right && y<=levels.at(-1))
const reserved=crop(source)
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  await mkdir(output,{recursive:true})
  const camera=await makeCamera(browser,preview,768,640,errors)
  for (const [name,grid] of [['target',source],['model',raw],['stairs',repaired]]) {
    const walk=groundAccess(grid)
    const tiles=levels.slice(0,-1).map(y=>{
      let n=0
      for (let j=y*4096;j<(y+1)*4096;j++) if (hint[j]===(y?3:11) && grid[j] && walk[j+4096]) n++
      return n
    })
    const picture=await camera(crop(grid),reserved,-155,'jpeg',undefined,'front')
    await writeFile(join(output,'cut-'+name+'.jpg'),picture)
    console.log(name,meta.network,meta.step,seed,levels,'tiles reached',tiles,'stair edits',name==='stairs'?edits:0)
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
