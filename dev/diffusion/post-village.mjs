import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {diffuseField} from '../../schematics/field-sampler.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic} from '../../schematics/build-field.js'
import {makeCamera} from './lot-photo.mjs'

const [preview,root,photo,selection,...models]=process.argv.slice(2)
if (!selection || !models.length) throw Error('Usage: node dev/diffusion/post-village.mjs <preview> <models> <sheet.png> <seeds.json> <model/building> …')
const cases=JSON.parse(await readFile(selection))
const labels={model3:'Original',guild:'Historic mix',medieval:'Historic mix',period:'Older mix',
  'old-1750':'1100–1750 only','old-1550':'1100–1550 only',pitched:'Pitched roofs'}
const builders={survey:'original',house:'house',hall:'guildhall',keep:'keep'}
const wasm=await readFile('schematics/field.wasm')
const nets={}
const columns=[]
for (const value of models) {
  const [id,b]=value.split('/')
  assert.ok(Object.hasOwn(labels,id) && Object.hasOwn(builders,b))
  nets[id]??=await fieldNetwork(wasm,await readFile(join(root,id,'net.bin')))
  columns.push({id,b,text:labels[id]+' · '+builders[b]})
}
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  const wide=cases.length<4,n=columns.length
  const w=Math.floor((wide ? 1690 : 1320)/n),h=Math.floor(w*.73)
  const camera=await makeCamera(browser,preview,w,h,errors)
  const sheet=await browser.newPage({viewport:{width:1840,height:1420}})
  const shots=[]
  let shared=true
  for (const item of cases) {
    const maps={}
    const row=columns.map(({id,b})=>{
      const {field}=maps[id]??=diffuseField(nets[id],item)
      const layout=surfaceLayout(field,b)
      return surfaceSchematic(layout,item.seed,item.style).blocks
    })
    shared &&=Object.keys(maps).length===1
    for (const [i,blocks] of row.entries()){
      const data=await camera(blocks,blocks,-110,'png')
      assert.match(item.label??item.seed,/^[a-zA-Z0-9 -]+$/)
      shots.push('<figure><img src="data:image/png;base64,'+data.toString('base64')+'">'+
        (i?'':'<b>'+(item.label??item.seed)+'</b>')+'</figure>')
    }
  }
  const css=`
    *{box-sizing:border-box}body{margin:0;width:${(w+4)*n+44}px;padding:23px 24px;color:#fff8e7;background:#112423;font:23px Lato,sans-serif}
    header,footer{display:flex;align-items:center;justify-content:space-between;gap:18px}
    header{margin:0 4px 19px}strong{color:#ffbf83;letter-spacing:4px;font:900 18px Lato,sans-serif}
    h1{font-size:46px;line-height:1.02;letter-spacing:-1px;margin:7px 0 0;font-weight:900}
    .run{font-size:23px;text-align:right}small{display:block;color:#d1e0d6;margin-top:6px;font-size:19px}
    main{display:grid;grid-template-columns:repeat(${n},1fr);gap:4px;overflow:hidden;border-radius:8px}
    figure{position:relative;margin:0}img{display:block;width:100%}b{position:absolute;top:10px;left:10px;background:#10231fe6;border-radius:6px;padding:4px 9px;font-size:19px}
    section{background:#264440;text-align:center;font-weight:900;padding:9px}section:nth-child(${n}){background:#ffd193;color:#152821}
    footer{margin-top:16px;line-height:1.4;color:#c0d4ca;font-size:17px}
  `
  await sheet.setContent('<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div>'+
    '<strong>CINDERWILD &nbsp;/&nbsp; ROOF DIFFUSION</strong><h1>From city blocks to village roofs</h1></div>'+
    '<div class="run">'+(shared?'Same predicted map':'Same seeds and prompts')+
    '<small>32 passes · Full blocks · Game renderer</small></div></header><main>'+
    columns.map(({text})=>'<section>'+text+'</section>').join('')+shots.join('')+
    '</main><footer>© 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0<br>'+
    'CC0 geometry · Low Poly City Kit'+(nets.guild || nets.medieval ? ' · Kay Lousberg · Quaternius · Felix Muñoz' : '')+'</footer>')
  await sheet.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  assert.equal(await sheet.locator('img').count(),cases.length*n)
  await sheet.locator('body').screenshot({path:photo})
} finally { await browser.close() }
