// Contact sheets for the fixed-seed EMA assessments. This uses the
// actual game renderer and a separate, consistent layout for the labels.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {loadReport,makeCamera} from './lot-photo.mjs'

const [preview,folder]=process.argv.slice(2)
if (!preview || !folder) throw Error('Usage: node dev/diffusion/render-lot.mjs <preview> <report dir>')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const {meta:settings,blocks:example}=await loadReport(folder)
const {records,modes,stats,totals,step,parameters}=settings
const count=records.length
const names={original:'Procedural',details:'From bare walls',whole:'From scratch',roof:'Redrawn roof',wing:'Redrawn side'}
const missed=n=>Math.round(100*n)+'%'
const params=parameters>1e6 ? Math.round(parameters/1e6)+'M' : Math.round(parameters/1000)+'k'
const network={conv:' · conv',attention:' · attention',upright:' · attention, no transforms',local:' · local gates',mixed:' · with inventions',uncued:' · even, no cycle',
  stairs:' · stair training ×8',neutral:' · varied, no cycle',varied:' · varied heights',mixedv:' · inventions, varied heights'}[settings.network] ||
  (settings.data==='fresh-varied-v1' ? ' · varied heights' : '')
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader',
  '--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  const w=332,h=244
  const camera=await makeCamera(browser,preview,w,h,errors)
  const sheet=await browser.newPage({viewport:{width:1716,height:1400}})
  const details='<header><div><span>CINDERWILD</span><h1>Can the model build a house?</h1></div>'+
    '<div>'+params+' parameters'+network+' · '+step.toLocaleString('en-US')+' updates<small>EMA '+settings.ema+' · 64 × 48 × 64 · '+settings.passes+
    ' passes · Temperature '+settings.temperature+' · Air bias +'+settings.airBias+'</small></div></header>'
  const css='*{box-sizing:border-box}body{margin:0;background:#141f1f;color:#fff6e0;font:20px Arial,sans-serif;padding:0 16px;width:1716px}'+
    'main{display:grid;gap:6px;grid-template-columns:repeat(5,332px)}header,footer{display:flex;align-items:center;justify-content:space-between}'+
    'header{font-size:27px;text-align:right;height:100px;padding:0 8px}header div:first-child{text-align:left}h1{font:normal 41px Georgia,serif;letter-spacing:-.6px;margin:2px 0}'+
    'span{font:bold 15px Arial;color:#ffb675;letter-spacing:4px}small{font-size:18px;color:#bfcfc6;display:block;line-height:1.55}'+
    'h2{font:normal 25px Georgia,serif;margin:0 0 2px 0}section,article{position:relative;background:#263634;border-radius:6px;overflow:hidden}'+
    'article{padding:13px 14px}img{display:block}b{font-size:16px;position:absolute;top:6px;left:6px;background:#142329cc;padding:4px 8px;border-radius:5px}'+
    'section div{padding:9px 10px;font-size:17px;color:#f7ddbf}footer{min-height:79px;padding:0 4px;color:#c7d4cc;font-size:17px;line-height:1.45}'+
    'footer div:last-child{text-align:right;color:#f4ca9c}strong{color:#f4ca9c;font-weight:500}'
  const headings=modes.map(mode=>{
    const result=totals[mode]
    return '<article><h2>'+names[mode]+'</h2><small>'+missed(result.symmetry)+' mirror match<br>'+result.allReachable+'/'+count+' entrances pass'+
      (mode==='whole' ? ' *' : '')+'<br>'+result.removed.toLocaleString('en-US')+' floating blocks removed</small></article>'
  }).join('')
  const extra=['invent','custom'].includes(settings.generator) || ['mixed','mixedv'].includes(settings.network) ?
    '<br>Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0 · Low Poly City Kit (CC0)' : ''
  const footer='<footer><div>Numbers above each column cover all '+count+' seeds. Tiles below show roof mirror match and floating blocks removed.<br>'+
    '* From scratch, doors are inferred. A missing doorway fails. The other runs test the planned entrance.</div>'+
    '<div>Full precision · No shell guard<br>Plans derived from © 3DBAG by tudelft3d and 3DGI · CC BY 4.0'+extra+'</div></footer>'
  const shots=[]
  for (let i=0;i<count;i++) {
    const views=modes.map(mode=>example(mode,i))
    // Lock the camera to the reference and guided views. Frame the blank
    // lot separately because it can have a completely different scale.
    const bounds=views.filter((v,j)=>modes[j]!=='whole').flat()
    for (const [j,mode] of modes.entries()) {
      const blocks=views[j]
      const image=await camera(blocks,mode==='whole' ? blocks : bounds)
      const row=stats[mode][i]
      const note=missed(row.symmetry)+' · '+row.removed+' removed · '+(row.allReachable ? 'Entry OK' : 'Entry failed')
      shots.push('<section><img width="'+w+'" height="'+h+'" src="data:image/jpeg;base64,'+
        image.toString('base64')+'"><b>'+row.seed+'</b><div>'+note+'</div></section>')
      if (row.seed===records[0].seed) await writeFile(join(folder,mode+'.jpg'),image)
    }
    if (shots.length>=3*modes.length || i===count-1) {
      await sheet.setContent('<!doctype html><meta charset="utf-8"><style>'+css+'</style>'+details+'<main>'+headings+
        shots.join('')+'</main>'+footer)
      const name='review-'+Math.floor(i/3)+'.jpg'
      await sheet.locator('body').screenshot({type:'jpeg',quality:92,path:join(folder,name)})
      console.log(name,step,params,shots.length,'renders')
      shots.length=0
    }
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
