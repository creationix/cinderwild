// Draw a scorecard directly from the paired holdout evaluation. All
// three views illustrate one of the source houses in the test partition.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {loadReport,makeCamera} from './lot-photo.mjs'
import {orientRow} from './orient-lot.mjs'

const [preview,file,folder,output]=process.argv.slice(2)
if (!output) throw Error('Usage: node dev/diffusion/post-scores.mjs <preview> <scores.json> <report folder> <image.png>')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const report=JSON.parse(await readFile(file))
const {houses,updates,batch,scores}=report
const runs=['conv','local','upright','attention','10','20','30'].filter(id=>scores[id])
const models={conv:'Convolutions',local:'Local gates',upright:'Attention',attention:'Attention'}
const fmt=n=>n.toLocaleString('en-US')
const size=n=>n>=1e6 ? Math.round(n/1e6)+'M' : Math.round(n/1000)+'k'
const source=await loadReport(folder)
const house=source.blocks('original',4)
const errors=[]
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1']})
try {
  const camera=await makeCamera(browser,preview,264,178,errors)
  const views=[]
  for (const variant of [0,1,4]) {
    const blocks=house.map(row=>orientRow(row,variant))
    const image=await camera(blocks,blocks,-121,'png')
    views.push('<figure><img src="data:image/png;base64,'+image.toString('base64')+'"><figcaption>'+
      ['Original','Quarter turn','Mirrored'][views.length]+'</figcaption></figure>')
  }
  const css=`
    *{box-sizing:border-box}body{margin:0;background:#112423;color:#f8f5e5;width:1620px;padding:38px;font:26px Lato,sans-serif}
    header,footer{display:flex;align-items:center;justify-content:space-between}
    .brand{color:#ffbf7d;letter-spacing:4px;font-size:19px;font-weight:900;margin-left:4px}
    h1{font-size:58px;letter-spacing:-1.3px;font-weight:900;line-height:1.02;margin:14px 0 18px}
    p{line-height:1.36;color:#d8eae1;margin:0}
    section{display:flex;gap:4px;overflow:hidden;border-radius:9px}
    figure{margin:0}img{display:block}figcaption{background:#28423d;font-weight:800;text-align:center;padding:6px;font-size:21px}
    table{margin:30px 0 22px;width:100%;border-spacing:0 5px;font-size:27px;font-variant-numeric:tabular-nums}
    thead th{text-align:left;font-weight:900;color:#c3d7cd;padding:4px 16px 8px;font-size:24px;vertical-align:bottom}
    tbody tr{background:#1d3734;height:75px}tbody th,td{text-align:left;padding:9px 16px}
    tbody th{font-weight:800}td{width:20%;color:#f5edda}
    td:first-of-type{width:10%;text-align:center;padding-right:45px;color:#ffca87;font-weight:900}
    th:first-child{width:24%;border-radius:6px 0 0 6px}td:last-child{border-radius:0 6px 6px 0}
    td:nth-last-child(-n+2){width:15%}
    b{font-weight:900;color:#ffd296}
    .stat{display:flex;align-items:center;font-weight:800;gap:14px}
    .stat span{width:79px;text-align:right}i{width:100%;display:block;border-radius:3px;height:17px;background:#102623}
    i em{height:100%;display:block;background:#94dcca;border-radius:3px}
    td:nth-child(4) em{background:#f6b971}td:nth-child(n+5) em{background:#9eb7d5}
    .legend{font-size:24px;line-height:1.43;color:#e5f0e7}
    footer{border-top:1px solid #59716b;margin-top:22px;padding-top:14px;font-size:19px;color:#b8d2c8;gap:22px}
  `
  function meter (value) {
    assert.ok(value>=0 && value<=1)
    const amount=(value*100).toFixed(1)
    return '<td><div class="stat"><i><em style="width:'+amount+'%"></em></i><span>'+amount+'%</span></div></td>'
  }
  const html=['<!doctype html><meta charset=utf-8><style>'+css+'</style><header><div>',
    '<div class=brand>CINDERWILD &nbsp;/&nbsp; VOXEL DIFFUSION</div>',
    '<h1>How well does it finish<br>an unseen house?</h1>',
    '<p>'+fmt(updates)+' updates · '+fmt(updates*batch)+' training builds<br>'+fmt(houses)+' held-out houses · '+fmt(houses*8)+' test views</p></div>',
    '<section>'+views.join('')+'</section></header><table><thead><tr><th>Network</th><th>Train<br>poses</th>',
    '<th>Edit F1<br>Original pose</th><th>Edit F1<br>Other 7 poses</th><th>Roof<br>IoU</th><th>Side<br>IoU</th></tr></thead><tbody>']
  for (const id of runs) {
    const {parameters,poses,details,reoriented,roof,wing}=scores[id]
    html.push('<tr><th scope="row">'+size(parameters)+' · '+(models[id] || 'Attention')+'</th><td>'+poses+'</td>',
      meter(details.f1),meter(reoriented.f1),meter(roof.iou),meter(wing.iou),'</tr>')
  }
  html.push('</tbody></table><p class="legend"><b>Edit F1</b> rewards correct changes to a bare shell and penalizes extra or missed edits.<br>',
    '<b>Roof and side IoU</b> measure block overlap in a missing region, tested in the original pose. Higher is better.</p>',
    '<footer><span>Single prediction · EMA weights · FP32 · One training seed · Photos show a test target</span>',
    '<span>Adapted from © 3DBAG by tudelft3d and 3DGI · CC BY 4.0</span></footer>')
  const page=await browser.newPage({viewport:{width:1700,height:1400}})
  await page.setContent(html.join(''))
  await page.evaluate(()=>document.fonts.ready)
  assert.deepEqual(errors,[])
  await page.locator('body').screenshot({path:output})
  console.log(output,await page.locator('body').boundingBox())
} finally { await browser.close() }
