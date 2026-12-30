// Make a single shareable graphic from real game renders. A single
// report contrasts the four tasks. Several reports compare networks.
import assert from 'node:assert/strict'
import { loadReport,makeCamera } from './lot-photo.mjs'

const [preview,path,...folders]=process.argv.slice(2)
if (!path || ![1,2,3,4].includes(folders.length))
  throw Error('Usage: node dev/diffusion/post-lot.mjs <preview> <output.png> <one report, two tiered runs, or three to four comparisons>')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const reports=await Promise.all(folders.map(loadReport))
const {meta}=reports[0]
const number=n=>n.toLocaleString('en-US')
const percent=n=>Math.round(100*n)+'%'
const parameters=n=>n<1e6 ? Math.round(n/1000)+'k' : Math.round(n/1e6)+'M'
const one=reports.length===1
const mix=reports.length===2
const sameNetwork=reports.every(r=>r.meta.network===meta.network)
const sameStep=reports.every(r=>r.meta.step===meta.step)
const sweep=!one && sameNetwork && sameStep && reports.some(r=>r.meta.passes!==meta.passes)
const policies={posterior:'Random reveal',confident:'Confident first',revise:'Reopen uncertain cells'}
const sampler=!one && sameNetwork && sameStep && reports.some(r=>r.meta.sampler!==meta.sampler)
const finishes=(mix || sampler) && meta.modes.length===2 && meta.modes[1]==='details'
if (mix) {
  assert.ok(finishes && sameStep && meta.generator==='custom')
  assert.deepEqual(reports.map(r=>r.meta.network),['varied','mixedv'])
  assert.deepEqual(reports.map(r=>r.meta.data),['fresh-varied-v1','invent-varied-v1'])
  assert.equal(meta.parameters,reports[1].meta.parameters)
  assert.equal(meta.sampler,reports[1].meta.sampler)
  assert.ok(meta.records.every(r=>r.prompt==='irregular tiered hipped'))
  for (const i of meta.records.keys()) for (const mode of ['bare','original'])
    assert.ok(reports[0].cells(mode,i).equals(reports[1].cells(mode,i)))
}
if (sampler && sweep) throw Error('Vary passes or sampling method separately')
if (sampler) for (const r of reports) assert.ok(Object.hasOwn(policies,r.meta.sampler))
const acrossTime=!one && sameNetwork && !sameStep
for (const report of reports) {
  for (const key of ['records','temperature','airBias','ema','modes','generator'])
    assert.deepEqual(report.meta[key],meta[key],'Unequal '+key)
  if (!mix) assert.equal(report.meta.data,meta.data,'Unequal training streams')
  if (!sweep) assert.equal(report.meta.passes,meta.passes)
  if (!sameStep && !acrossTime) throw Error('Vary one factor at a time')
}
const runs={conv:'Convolutions',local:'Local gates',attention:'Attention',upright:'No transforms',pilot:'Pilot',
  mixedv:'Varied with inventions',mixed:'With inventions',varied:'Varied floors',
  '10v':'Varied floors','20v':'Varied floors','30v':'Varied floors'}
const cols=mix ? ['Bare shell','Builder’s example','Trained on plans','Plans + inventions'] :
  one ? ['Bare shell','Procedural target','Voxel finish','From scratch'] :
  reports.map(({meta:m})=>sampler ? policies[m.sampler] : sweep ? m.passes+' passes' : acrossTime ? number(m.step)+' updates' :
    parameters(m.parameters)+' · '+(runs[m.network] || 'Attention'))
// Keep the three gallery houses and their order fixed across checkpoints.
const rows=mix ? ['hip-532','hip-47','hip-664'].map(seed=>{
  const i=meta.records.findIndex(r=>r.seed===seed)
  assert.ok(i>=0,'Missing gallery house '+seed)
  return ['details',i]
}) : finishes ? [1,2,4].map(i=>['details',i]) :
  one ? [['',4],['',3]] : (sampler || sweep) ? [['details',4],['whole',4],['whole',1]] :
  [['details',4],['roof',5],['whole',4]]
const w=cols.length===4 ? 410 : 548,h=one ? 320 : 296
const heading=mix ? 'Can a model learn from invented houses?' :
  finishes ? 'When should the model place a block?' :
  one ? 'Can voxel diffusion build a house?' :
  sampler ? 'Can it fix its mistakes?' : sweep ? 'Do more passes help?' :
  acrossTime ? 'How much does training help?' : 'Does a bigger model build better houses?'
const sub=one || mix ? number(meta.step)+' updates  ·  '+parameters(meta.parameters)+' parameters' :
  (sampler || sweep) ? parameters(meta.parameters)+' parameters · '+number(meta.step)+' updates' :
  acrossTime ? parameters(meta.parameters)+' parameters  ·  Same seeds' : number(meta.step)+' updates  ·  Same seeds'
const css=`
  *{box-sizing:border-box}
  html,body{margin:0;color:#fff7e5;background:#112423;font:25px Lato,sans-serif}
  body{width:${(w+4)*cols.length+44}px;padding:27px 24px 19px}
  header,footer,aside,article{display:flex;align-items:center;justify-content:space-between;gap:16px}
  header{margin:0 4px 24px;line-height:1.08}
  h1{margin:8px 0 0;font-size:${one?58:51}px;letter-spacing:-1.3px;font-weight:900}
  .brand{color:#ffbb79;letter-spacing:4px;font-size:19px;font-weight:900}
  .brand:before{content:'';display:inline-block;width:13px;height:13px;background:#ffb76d;margin-right:14px;box-shadow:6px -6px #ffdeb2}
  .run{text-align:right;font-size:26px;font-weight:700}
  small{font:21px Lato,sans-serif;color:#c0d4ca;display:block;margin-top:8px}
  main{display:grid;gap:4px;grid-template-columns:repeat(${cols.length},${w}px);overflow:hidden;border-radius:11px}
  .tag{text-align:center;padding:10px 0 13px;font-weight:900;font-size:28px;background:#26423e}
  .accent{background:#ffd296;color:#1d3028}
  figure{margin:0;position:relative}
  figure b{position:absolute;top:10px;left:10px;border-radius:4px;padding:4px 10px;background:#112423df;color:#ffeed0;font-size:21px}
  img{display:block;width:100%}
  aside{padding:18px 6px;line-height:1.25;color:#e5f1ea;font-size:27px;font-weight:700}
  strong{color:#ffd296;font-weight:900}
  article{font-size:24px;gap:0;justify-content:space-evenly;background:#203b37;padding:13px 4px}
  footer{color:#bad0c7;font-size:19px;line-height:1.3;border-top:1px solid #46625b;padding:13px 6px 0}
  footer div:last-child{text-align:right}
`
const html=['<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div>',
  '<div class=brand>CINDERWILD &nbsp;/&nbsp; VOXEL DIFFUSION</div><h1>'+heading+'</h1></div>',
  '<div class=run>'+sub+'<small>64 × 48 × 64 &nbsp;·&nbsp; FP32 &nbsp;·&nbsp; EMA &nbsp;·&nbsp; '+
    (sweep ? 'Same seeds' : meta.passes+' passes')+
    (mix && meta.sampler==='revise' ? ' with revision' : '')+'</small></div></header><main>',
  ...cols.map((c,i)=>'<div class="tag '+(one && i===2 || mix && i===3?'accent':'')+'">'+c+'</div>')]
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
const errors=[]
try {
  const camera=await makeCamera(browser,preview,w,h,errors)
  for (const [task,i] of rows) {
    const modes=mix ? ['bare','original','details','details'] : one ? ['bare','original','details','whole'] : cols.map(()=>task)
    const sources=mix ? [0,0,0,1] : modes.map((mode,j)=>one ? 0 : j)
    const shots=modes.map((mode,j)=>reports[sources[j]].blocks(mode,i))
    const guide=reports[0].blocks('original',i)
    for (const [j,blocks] of shots.entries()) {
      const free=modes[j]==='whole'
      const image=await camera(blocks,free ? blocks : guide,finishes ? -66 : free ? -100 : i===3 ? -108 : -167,'png')
      const {seed,levels}=meta.records[i]
      const label=finishes && levels ? (mix ? seed+' · Floors' : 'Heights')+' · '+levels.slice(1).map((y,k)=>y-levels[k]).join(' / ') :
        {details:'Shell supplied',roof:'Roof erased',whole:'From scratch'}[task]+(sweep || sampler ? ' · '+seed : '')
      html.push('<figure><img src="data:image/png;base64,'+image.toString('base64')+'">'+
        (!one && j===0 ? '<b>'+label+'</b>' : '')+'</figure>')
    }
  }
  html.push('</main>')
  if (one) {
    const {details,whole}=meta.totals
    html.push('<aside><div>Across '+details.n+' seeds</div><div>With a shell &nbsp; <strong>'+details.allReachable+'/'+details.n+
      ' usable entrances</strong> &nbsp;·&nbsp; '+number(details.removed)+' floating blocks</div>'+
      '<div>From scratch &nbsp; <strong>'+whole.allReachable+'/'+whole.n+' usable entrances*</strong> &nbsp;·&nbsp; '+number(whole.removed)+' floating blocks</div></aside>')
  } else if (mix) {
    const [first,second]=reports.map(r=>r.meta.totals.details)
    const change=key=>'<strong>'+number(first[key])+' → '+number(second[key])+'</strong>'
    html.push('<aside><div>'+first.n+' unseen houses</div><div>Loose blocks '+change('removed')+'</div>'+
      '<div>Walkable entries '+change('allReachable')+'</div><div>Enclosed rooms '+change('enclosed')+'</div></aside>')
  } else if (finishes) {
    html.push('<aside><div>Across '+meta.records.length+' bare shells</div><div>Floating blocks removed &nbsp;·&nbsp; Walkable entrances &nbsp;·&nbsp; Enclosed rooms</div></aside>')
    html.push('<main>'+reports.map(({meta:{totals:{details:r}}})=>'<article><strong>'+number(r.removed)+'</strong> · '+r.allReachable+'/'+r.n+' · '+r.enclosed+'/'+r.n+'</article>').join('')+'</main>')
  } else {
    html.push('<aside><div>From scratch across '+meta.records.length+' seeds</div><div>Floating blocks removed &nbsp;·&nbsp; Roof mirror match &nbsp;·&nbsp; Usable entrances*</div></aside>')
    html.push('<main>'+reports.map(({meta:{totals:{whole:r}}})=>'<article><strong>'+number(r.removed)+'</strong> · '+percent(r.symmetry)+' · '+r.allReachable+'/'+r.n+'</article>').join('')+'</main>')
  }
  const extra=['invent','custom'].includes(meta.generator) || ['mixed','mixedv'].includes(meta.network) ?
    '<br>Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · CC BY 4.0 + Low Poly City Kit · CC0' : ''
  html.push('<footer><div>'+(finishes ? 'Same seeds. No shell protection or fitted stairs.' : '* Doors inferred on blank lots. Missing doors fail.')+' Floating blocks removed before rendering.</div>',
    '<div>Plans derived from © 3DBAG by tudelft3d and 3DGI · CC BY 4.0'+extra+'</div></footer>')
  const sheet=await browser.newPage({viewport:{width:1800,height:1550}})
  await sheet.setContent(html.join(''))
  await sheet.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  assert.ok(await sheet.evaluate(()=>[...document.images].every(i=>i.complete && i.naturalWidth>0)))
  console.log(path,await sheet.locator('body').boundingBox())
  await sheet.locator('body').screenshot({path})
} finally { await browser.close() }
