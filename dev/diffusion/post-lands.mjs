// Turn the real worker models and the game's WebGL view into a contact
// sheet. The JPEGs also drive the links from the article to the workshop.
import assert from 'node:assert/strict'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {invent} from '../../schematics/invent.js'
import {regions,regionalOptions} from '../../schematics/regions.js'
import {checkShell} from './check-shell.mjs'
import {makeCamera} from './lot-photo.mjs'

const [preview,output,seed='6']=process.argv.slice(2)
if (!output || !/^[a-z0-9-]{1,16}$/.test(seed))
  throw Error('Usage: node dev/diffusion/post-lands.mjs <preview> <folder> [seed or gallery]')
const order=['meadow','dunes','snows','blossom','amber','mesas','pillars','giants','steppe','moor','cinder','underground']
const selection=['101','25','66','103','103','101','25','1','10','11','7','10']
const gallery=seed==='gallery'
const wasm=await readFile('schematics/field.wasm')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const nets={},errors=[],images=[],briefs=[]
try {
  await mkdir(output,{recursive:true})
  const camera=await makeCamera(browser,preview,600,444,errors)
  for (const [i,land] of order.entries()) {
    const options=regionalOptions(land,gallery ? selection[i] : seed)
    const id=options.roofs==='survey' ? 'model' : options.roofs
    const net=nets[id]??=await fieldNetwork(wasm,await readFile('schematics/field-'+id+'.bin'))
    const {blocks,entry}=invent(net,options)
    const {grounded,closed,step,clear}=checkShell(blocks,entry)
    assert.ok(grounded && closed && step && clear,'Invalid house in '+land)
    const photo=await camera(blocks,blocks,0,'jpeg',land)
    const file='land-'+land+'.jpg'
    await writeFile(join(output,file),photo)
    briefs.push({...options,file,count:blocks.length})
    const name=regions[land].name.replace(/^The |^An /,'')
    images.push('<figure><img src="data:image/jpeg;base64,'+photo.toString('base64')+'">'+
      '<figcaption>'+name[0].toUpperCase()+name.slice(1)+(gallery ? ' <span>· '+options.seed+'</span>' : '')+'</figcaption></figure>')
  }
  const page=await browser.newPage({viewport:{width:1792,height:1350}})
  const title=gallery ? 'What belongs here?' : 'One seed, twelve places'
  const top=gallery ? 'Twelve builds from the workshop' : 'Seed '+seed+' in every land'
  const css=`
    *{box-sizing:border-box}body{width:1792px;margin:0;background:#10211f;color:#fff4df;padding:30px;font:24px Lato,sans-serif}
    header,footer{display:flex;justify-content:space-between;align-items:center;gap:24px;padding:0 4px}
    header{margin-bottom:22px}
    strong{font-size:19px;letter-spacing:4px;color:#f7bd74}
    h1{font-weight:900;letter-spacing:-2px;font-size:64px;margin:3px 0 0;line-height:1.04}
    aside{font-size:28px;font-weight:800;text-align:right}
    small{display:block;color:#c6d5c7;font-size:21px;margin-top:8px;font-weight:400}
    main{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;border-radius:10px;overflow:hidden}
    figure{margin:0;position:relative}img{width:100%;display:block}
    figcaption{position:absolute;top:10px;left:10px;border-radius:6px;padding:5px 11px;font-size:21px;font-weight:900;background:#112320e8}
    span{color:#ffc98a}
    p{margin:19px 4px;font-size:27px;font-weight:700}
    footer{border-top:1px solid #4c6059;padding-top:15px;line-height:1.4;color:#c6d5c7;font-size:17px}
    address{font:800 24px Lato,sans-serif;color:#ffcc89}
  `
  await page.setContent('<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div>'+
    '<strong>CINDERWILD &nbsp; / &nbsp; THE SCHEMATIC WORKSHOP</strong><h1>'+title+'</h1></div><aside>'+top+
    '<small>32 passes · Full blocks · Game renderer</small></aside></header><main>'+images.join('')+'</main>'+
    '<p>Diffusion draws the footprint and roof. Local building rules set the pitch, height, materials and details.</p>'+
    '<footer><div>Derived from © 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0<br>'+
    'CC0 geometry · Low Poly City Kit · Kay Lousberg · Quaternius · Felix Muñoz</div><address>cinderwild.com</address></footer>')
  await page.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  assert.equal(await page.locator('img').count(),12)
  await page.locator('body').screenshot({path:join(output,'cinderwild-lands-'+seed+'.png')})
  await writeFile(join(output,'briefs.json'),JSON.stringify(briefs,null,2)+'\n')
  console.log('Rendered twelve lands.',await page.locator('body').boundingBox())
} finally { await browser.close() }
