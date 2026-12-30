// On ryze, in a checkout matching the preview. The offscreen page uses
// the workshop's own camera, mesher, game textures and WebGL renderer.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { houseExamples } from '../../schematics/house-controls.js'
import { houseSteps, houseSchematic } from '../../schematics/build-house.js'
import { designHouse, layoutHouse } from '../../schematics/house-geometry.js'
import { housePlan } from '../../schematics/house-plan.js'
import { keyOf, readBlocks } from '../../schematics/format.js'
import { voxelNetwork } from '../../schematics/wasm-models.js'
import { voxelSample } from '../../schematics/voxel-sampler.js'

const [preview,out,review]=process.argv.slice(2)
if (!preview || !out) throw Error('Usage: node dev/diffusion/article-images.mjs <preview> <output dir> [agent review export]')
const { chromium }=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const samples=JSON.parse(await readFile(new URL('../../schematics/pilot-samples.json',import.meta.url)))
await mkdir(out,{recursive:true})
const browser=await chromium.launch({ channel:'chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1'] })
const errors=[]
try {
  const page=await browser.newPage({ serviceWorkers:'block',viewport:{width:1000,height:730} })
  page.on('pageerror',error=>errors.push(error.message))
  const url=new URL('/schematics/article-capture.html?graphics=beautiful',preview)
  await page.route(url.href,route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><style>body{margin:0} canvas{display:block;width:100vw;height:100vh}</style><canvas tabindex="0"></canvas>'}))
  await page.goto(url.href)
  await page.evaluate(async ()=>{
    const { makeViewport }=await import('./viewport.js')
    window.viewport=await makeViewport(document.querySelector('canvas'))
  })
  async function frame (blocks,width=1000,height=730,keys=['+'],light=9.5) {
    await page.setViewportSize({width,height})
    await page.evaluate(({blocks,keys,light})=>{
      const canvas=document.querySelector('canvas')
      viewport.light(light)
      viewport.fit(blocks)
      for (const key of keys) canvas.dispatchEvent(typeof key==='number'
        ? new WheelEvent('wheel',{deltaY:key}) : new KeyboardEvent('keydown',{key}))
    },{blocks,keys,light})
  }
  async function capture (name,blocks) {
    await page.evaluate(async rows=>{
      const { keyOf }=await import('./format.js')
      viewport.show(new Map(rows.map(row=>[keyOf(...row),row])),47)
      await viewport.photograph()
    },blocks)
    await page.locator('canvas').screenshot({path:join(out,name+'.jpg'),type:'jpeg',quality:90})
    console.log(name,blocks.length)
  }
  const stages={}, finished={}
  for (const [seed,,prompt,style] of houseExamples.slice(0,3)) {
    const layout=designHouse(prompt,seed)
    const cells=new Map(), title=['footprint','walls','roof','finished']
    const full=houseSchematic(layout,style).blocks
    await frame(full,1180,856,[-53,'ArrowRight'])
    finished[seed]=full
    stages[seed]=[]
    let index=0
    for (const [,rows] of houseSteps(layout,style)) {
      for (const row of rows) cells.set(keyOf(...row),row)
      const blocks=[...cells.values()].filter(row=>index || row[1]===0)
      await capture(seed+'-'+title[index++],blocks)
      stages[seed].push(blocks.length)
    }
    assert.deepEqual([...cells.values()],full)
  }
  await writeFile(join(out,'counts.json'),JSON.stringify(stages,null,2)+'\n')

  // Place three complete example schematics on one display lot.
  const scene=[['bramble',-17,-19],['sky',15,-18],['june',4,9]].flatMap(([id,dx,dz])=>
    finished[id].map(([x,y,z,kind])=>[x+dx,y,z+dz,kind]))
  const occupied=new Set(readBlocks(scene).map(row=>keyOf(...row)))
  assert.equal(occupied.size,scene.length)
  await frame(scene.map(([x,y,z])=>[x-3,y-11,z+1]),1560,886,[-150,'ArrowUp','ArrowUp',...Array(3).fill('ArrowRight')],8.4)
  // A path and a few trees dress this one photograph. Never replace a
  // generated block. Each of the four-stage views below uses a bare lot.
  function place (x,y,z,kind) {
    if (occupied.has(keyOf(x,y,z))) return
    occupied.add(keyOf(x,y,z))
    scene.push([x,y,z,kind])
  }
  for (const [x,z,h,kind] of [[-26,10,10,'leaves'],[-22,16,6,'amberLeaves'],
    [-27,26,8,'leaves'],[26,4,9,'leaves'],[28,12,7,'blossom'],[23,21,6,'leaves']]) {
    for (let y=0;y<=h;y++) place(x,y,z,'oakLog')
    for (let u=-4;u<=4;u++) for (let v=-4;v<=4;v++) for (let w=-4;w<=4;w++) {
      if (u*u+v*v+w*w*.8<h*1.45) place(x+u,h+w,z+v,kind)
    }
  }
  for (let z=-4;z<=31;z++) for (let x=-20;x<23;x++) {
    const left=z>=9 && Math.abs(x+16-Math.min(z-9,5))<=1
    const right=z<29 && Math.abs(x-Math.min(19,z+19))<=1
    if (left || right || (Math.abs(z-29)<=1 && x>=-11 && x<=19) || (x>=3 && x<=5 && z>=27))
      place(x,0,z,(x*23+z*71)%13 ? 'stoneBrick' : 'cobblestone')
  }
  readBlocks(scene)
  await capture('street',scene)

  // The measured, quantized training record NL.IMBAG.Pand.1708100000011658.
  // Decode its fields directly to illustrate what our representation loses.
  const survey=layoutHouse(housePlan([3,2,0,2,0,1,3,4,1,0,2]),'giethoorn')
  const example=houseSchematic(survey,'clay').blocks
  await frame(example,864,670,[-60,'ArrowDown','ArrowDown','ArrowRight','ArrowRight','ArrowRight'])
  await capture('giethoorn',example)

  for (const [id,left,right] of [
    ['passes-cottage','voxel-32','voxel-128'],
    ['roof-field-latent-pitched-04','fitted','field']
  ]) {
    const {draft,reference}=samples.find(sample=>sample.id===id)
    await frame([...draft.blocks,...reference.blocks],864,670,[])
    await capture(left,draft.blocks)
    await capture(right,reference.blocks)
  }
  // Save actual intermediate states of one browser-model run. At the last
  // step use exactly the grounded result that the browser makes exportable.
  const network=await voxelNetwork(await readFile('schematics/voxel.wasm'),await readFile('schematics/voxel-model.bin'))
  const moments=[]
  const options={ mode:'whole',seed:'42',family:'cottage',passes:1024,temperature:.6,finish:'raw' }
  const result=voxelSample(network,options,({ step },blocks)=>{
    if (step===16 || (step%128===0 && step<options.passes)) moments.push([step,blocks()])
  })
  moments.push([options.passes,result.blocks])
  await frame(result.blocks,864,670,[])
  for (const [step,rows] of moments) await capture('pass-'+step,rows)
  await writeFile(join(out,'browser-model.json'),JSON.stringify(result.blocks))
  if (review) {
    const { votes }=JSON.parse(await readFile(review,'utf8'))
    const row=votes.find(v=>v.reviewer==='agent' && v.mode==='single' && v.builds[0].seed==='1u5zma2')
    assert.equal(row.answer,'bad')
    const before=row.builds[0].blocks, after=houseSchematic(designHouse('',row.builds[0].seed,1.3)).blocks
    await frame([...before,...after],780,820,[-5,'ArrowUp','ArrowUp',...Array(5).fill('ArrowRight')])
    await capture('entrance-before',before)
    await capture('entrance-after',after)
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
