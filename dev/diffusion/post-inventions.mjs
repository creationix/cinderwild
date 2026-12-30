// Render a selection of fresh Custom seeds using the workshop model.
// The seed labels are sufficient to reopen them at default settings.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic} from '../../schematics/build-field.js'
import {checkShell} from './check-shell.mjs'
import {makeCamera} from './lot-photo.mjs'

const [preview,out,prompt,...seeds]=process.argv.slice(2)
if (!out || !/^[a-z ]{1,120}$/.test(prompt) || ![6,12].includes(seeds.length) ||
    seeds.some(seed=>!/^[a-z0-9-]{1,16}$/.test(seed)))
  throw Error('Usage: node dev/diffusion/post-inventions.mjs <preview> <out.png> "<tags>" <six or twelve seeds>')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  const proof=seeds.length===12
  const cols=proof ? 4 : 3,w=proof ? 386 : 546,h=proof ? 273 : 371
  const camera=await makeCamera(browser,preview,w,h,errors)
  const photos=[]
  for (const seed of seeds) {
    const {field}=diffuseField(net,{seed,prompt})
    const layout=surfaceLayout(field)
    const {blocks,entry}=surfaceSchematic(layout,seed)
    const {grounded,closed,step,clear}=checkShell(blocks,entry)
    assert.ok(grounded && closed && step && clear,'Invalid house at '+seed)
    const image=await camera(blocks,blocks,-125,'png')
    photos.push('<figure><img src="data:image/png;base64,'+image.toString('base64')+'">'+
      '<b>Seed '+seed+'</b></figure>')
  }
  const css=`
    *{box-sizing:border-box}body{width:${(w+5)*cols+43}px;margin:0;padding:24px;background:#102524;color:#fff7e7;font:24px Lato,sans-serif}
    header,footer{display:flex;justify-content:space-between;align-items:center;gap:20px;margin:4px 6px 24px}
    strong{letter-spacing:4px;color:#ffc485;font-size:18px}h1{font-size:58px;font-weight:900;margin:4px 0 0;line-height:1.08;letter-spacing:-1.4px}
    aside{text-align:right;font-weight:800;font-size:28px}small{display:block;font-size:21px;color:#c4d7cf;font-weight:400;margin-top:7px}
    main{display:grid;grid-template-columns:repeat(${cols},1fr);gap:5px;border-radius:10px;overflow:hidden}
    figure{margin:0;position:relative}img{display:block}
    b{position:absolute;top:11px;left:12px;padding:5px 10px;font:800 21px Lato,sans-serif;background:#142723e8;color:#fff4da;border-radius:5px}
    p{font-size:26px;font-weight:700;margin:17px 6px;color:#e7f2e8}
    footer{font-size:18px;color:#c4d8cf;margin:0 6px;border-top:1px solid #48645d;padding-top:14px}
  `
  const title=prompt.split(' ').map(w=>w[0].toUpperCase()+w.slice(1)).join(' · ')
  const page=await browser.newPage({viewport:{width:1800,height:1400}})
  await page.setContent('<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div>'+
    '<strong>CINDERWILD &nbsp;/&nbsp; INVENT A BUILDING</strong><h1>'+title+'</h1></div><aside>'+
    'One prompt, '+seeds.length+' selected seeds<small>32 passes · Guidance 1.5 · Full blocks</small></aside></header><main>'+
    photos.join('')+'</main><p>A diffusion model draws footprints, heights and slopes. Cinderwild fits the roof planes and builds the details.</p>'+
    '<footer>Derived from © 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0 &nbsp; + &nbsp; Low Poly City Kit · CC0</footer>')
  await page.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  await page.locator('body').screenshot({path:out})
  console.log(out,await page.locator('body').boundingBox())
} finally { await browser.close() }
