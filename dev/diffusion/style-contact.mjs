// A matched-seed contact sheet for judging the roof training mix.
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {fieldNetwork} from '../../schematics/wasm-models.js'
import {invent} from '../../schematics/invent.js'
import {makeCamera} from './lot-photo.mjs'
const argv=process.argv.slice(2)
const focus=argv[0]==='--pitch'
if (focus) argv.shift()
const [preview,root,photo,words,...seeds]=argv
if (!seeds.length || !/^[a-z ]*$/.test(words) || !seeds.every(s=>/^[a-z0-9-]+$/.test(s)))
  throw Error('Usage: node dev/diffusion/style-contact.mjs [--pitch] <preview> <runs> <sheet.png> "<shape tags>" <seeds…>')
const columns=focus ?
  {control:'Usual mix',pitched:'Pitch preference',medieval:'Historic mix',guild:'Historic + pitch'} :
  {control:'Usual mix','games-only':'+ Game models',period:'+ Older surveys',medieval:'+ Both'}
const wasm=await readFile('schematics/field.wasm'),nets=[]
for (const id of Object.keys(columns)) {
  const net=await fieldNetwork(wasm,await readFile(join(root,id,'net.bin')))
  assert.equal(net.meta.step,13000)
  nets.push(net)
}
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  const proof=seeds.length>3, w=proof ? 315 : 413, h=proof ? 224 : 298
  const camera=await makeCamera(b,preview,w,h,errors)
  const sheet=await b.newPage({viewport:{width:1820,height:1200}})
  const shots=[]
  for (const seed of seeds) {
    const group=nets.map(net=>invent(net,{seed,prompt:words,passes:32,guidance:1.5}))
    for (const [j,r] of group.entries()) {
      const data=await camera(r.blocks,r.blocks,-128,'png')
      shots.push('<figure><img src="data:image/png;base64,'+data.toString('base64')+'">'+(j===0?'<b>'+seed+'</b>':'')+'</figure>')
    }
  }
  const css=`
    *{box-sizing:border-box}body{margin:0;width:${w*4+60}px;padding:23px 24px;color:#fff8e7;background:#112423;font:23px Lato,sans-serif}
    header,footer,aside{display:flex;align-items:center;justify-content:space-between;gap:18px}
    header{margin:0 4px 19px}strong{color:#ffbf83;letter-spacing:4px;font:900 18px Lato,sans-serif}
    h1{font-size:46px;line-height:1.02;letter-spacing:-1px;margin:7px 0 0;font-weight:900}
    .run{font-size:23px;text-align:right}small{display:block;color:#d1e0d6;margin-top:6px;font-size:19px}
    main{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;overflow:hidden;border-radius:8px}
    figure{position:relative;margin:0}img{display:block;width:100%}b{position:absolute;top:10px;left:10px;background:#10231fe6;border-radius:6px;padding:4px 9px;font-size:19px}
    section{background:#264440;text-align:center;font-weight:900;padding:9px}section:nth-child(4){background:#ffd193;color:#152821}
    aside{font-size:21px;line-height:1.4;margin:18px 2px 12px}
    footer{padding-top:10px;border-top:1px solid #46625b;line-height:1.35;color:#c0d4ca;font-size:16px}
  `
  await sheet.setContent('<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div>'+
    '<strong>CINDERWILD &nbsp;/&nbsp; ROOF DIFFUSION</strong><h1>Can we teach it medieval roofs?</h1></div>'+
    '<div class="run">'+(words || 'Free draw')+'<small>Same seeds · 13,000 updates · 32 passes</small></div></header><main>'+
    Object.values(columns).map(title=>'<section>'+title+'</section>').join('')+shots.join('')+
    '</main><aside>'+(focus ?
      'Historic mix draws 40% from older survey records and 4% from game models. Pitch preference samples steeper survey roofs more often.' :
      'The game models replace 4% of draws and older surveys replace 40%. All four use the same builder.')+
    ' Only the final 3,000 updates differ.</aside>'+
    '<footer>© 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0<br>'+
    'CC0 geometry · Low Poly City Kit · Kay Lousberg · Quaternius · Felix Muñoz</footer>')
  await sheet.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  assert.equal(await sheet.locator('img').count(),4*seeds.length)
  await sheet.locator('body').screenshot({path:photo})
} finally { await b.close() }
