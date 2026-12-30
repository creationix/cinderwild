// Capture actual network decisions within one sample, at two scales.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { fieldNetwork,lotNetwork } from '../../schematics/wasm-models.js'
import { diffuseField } from '../../schematics/field-sampler.js'
import { surfaceLayout,surfaceBlocks } from '../../schematics/field-layout.js'
import { surfaceSchematic,surfaceStyle } from '../../schematics/build-field.js'
import { lotSample } from '../../schematics/lot-sampler.js'
import { makeCamera } from './lot-photo.mjs'

const [preview,path,weights,seed='66']=process.argv.slice(2)
if (!weights) throw Error('Usage: node dev/diffusion/post-steps.mjs <site> <photo.png> <full-lot FP32 file> [seed]')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const load=(name,model)=>Promise.all([readFile('schematics/'+name+'.wasm'),readFile(model)])
const surface=await fieldNetwork(...await load('field','schematics/field-model.bin'))
const voxel=await lotNetwork(...await load('lot-global',weights))
assert.ok(voxel.meta.step>0)
const prompt='irregular tiered hipped',passes=16, moments=[1,4,8,16]
const maps=[],details=[],rates=[]
const {field}=diffuseField(surface,{seed,prompt,passes},({step},f)=>{
  if (moments.includes(step)) maps.push(surfaceBlocks(f))
})
const layout=surfaceLayout(field)
const shell=surfaceSchematic(layout,seed,'slate',4)
const style=surfaceStyle(seed)
const finish=lotSample(voxel,{seed,style,mode:'details',passes,protect:false,temperature:.6,airBias:1},
  ({step,missing},snapshot)=>{
    if (moments.includes(step)) {
      rates.push(Math.round(100*(1-missing/voxel.tokens.length)))
      details.push(snapshot())
    }
  },{bare:shell.blocks,entry:shell.entry})
assert.equal(rates.at(-1),100)
const built=surfaceSchematic(layout,seed,style)
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  const w=333,h=270, camera=await makeCamera(browser,preview,w,h,errors)
  const sheet=await browser.newPage({viewport:{width:1830,height:1250}})
  const css=`
    *{box-sizing:border-box}body{margin:0;background:#102524;color:#fff8e7;font:24px Lato,sans-serif;width:1729px;padding:26px 24px}
    h1{font-size:56px;line-height:1.05;letter-spacing:-1.2px;margin:7px 0 15px;font-weight:900}
    .tag{color:#ffc485;letter-spacing:4px;font:900 18px Lato,sans-serif}
    header,section,footer{display:flex;align-items:center;justify-content:space-between}
    main{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;overflow:hidden;border-radius:9px}
    figure{position:relative;margin:0}img{display:block;width:100%}
    figure b{position:absolute;top:8px;left:8px;background:#112423ed;color:#fff7e5;font-size:19px;border-radius:5px;padding:5px 9px}
    section{margin:19px 3px 11px}section strong{font-size:29px;color:#ffd595;font-weight:900}
    article{font:700 24px Lato,sans-serif;text-align:right}small{color:#c0d4ca;display:block;font-size:20px;margin-top:7px}
    footer{font-size:18px;color:#bad0c7;border-top:1px solid #46625b;padding:16px 0 0;margin-top:18px}p{margin:17px 0 0}
  `
  const html=['<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div><div class=tag>CINDERWILD &nbsp;/&nbsp; BUILDING FROM NOISE</div>',
    '<h1>What changes on each pass?</h1></div><article>Irregular · Tiered · Hipped'+
    '<small>Seed '+seed+' · 16 passes per model · Full precision</small></article></header>']
  for (const [row,list] of [[0,[...maps,built.blocks]],[1,[...details,finish.blocks]]]) {
    html.push(row ? '<section><strong>2 &nbsp; Predict the blocks</strong>Each pass fills in more cells, including air. The model sees a bare shell as a guide.</section>' :
      '<section><strong>1 &nbsp; Draw a roof map</strong>The whole outline, height and slope map can change. Colours show slope directions.</section>')
    html.push('<main>')
    const bounds=row ? built.blocks : maps.flat()
    for (const [i,blocks] of list.entries()) {
      const label=i===4 ? (row ? 'Floaters removed' : 'Builder finish') :
        'Pass '+moments[i]+(row ? ' · '+rates[i]+'% set' : '')
      const image=await camera(blocks,i===4 && !row ? built.blocks : bounds,row ? -100 : -155,'png')
      html.push('<figure><img src="data:image/png;base64,'+image.toString('base64')+'"><b>'+label+'</b></figure>')
    }
    html.push('</main>')
  }
  html.push('<p>Two finishes on the same shape. The voxel model never sees the decorations chosen by the builder.</p>',
    '<footer><div>Roof map · 216k weights &nbsp; / &nbsp; Blocks · '+Math.round(voxel.meta.parameters/1e6)+'M weights · '+
    voxel.meta.step.toLocaleString('en-US')+' updates · EMA</div><div>© 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0 + Low Poly City Kit · CC0</div></footer>')
  await sheet.setContent(html.join(''))
  await sheet.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  console.log(path,await sheet.locator('body').boundingBox(),rates,finish.raw.length,finish.blocks.length)
  await sheet.locator('body').screenshot({path})
} finally { await browser.close() }
