// A true elevation through the back wall, one square per voxel. All three
// drawings in a row share their extent, palette and floor marks.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { designHouse } from '../../schematics/house-geometry.js'
import { keyOf } from '../../schematics/format.js'
import { rises } from '../../schematics/storeys.js'
import { loadReport } from './lot-photo.mjs'

const [root,path,first='attention',next='varied',name='floor-check.json']=process.argv.slice(2)
if (!path) throw Error('Usage: node dev/diffusion/post-floors.mjs <root> <output.png> [baseline] [varied run] [scores.json]')
const {multi,models}=JSON.parse(await readFile(join(root,name)))
const folders=[first,next].map(id=>join(root,'reports','floors-'+id+'-'+models[id].step))
const [a,b]=await Promise.all(folders.map(loadReport))
for (const key of ['records','step','parameters','passes','airBias','temperature','ema'])
  assert.deepEqual(a.meta[key],b.meta[key],key)
assert.equal(a.meta.generator,'floors')
assert.equal(a.meta.network,first)
assert.equal(b.meta.network,next)
const percent=rate=>(100*rate).toFixed(1)+'%'
const plots=[]
const palette=['#112623','#f2dfb1','#8e9693','#a27853','#75472f','#697d89',
  '#2ed5e8','#4b342b','#849d63','#ffb33d','#565d67','#ae885f']
for (let i=0;i<6;i++) {
  const {seed,wing,prompt,levels}=a.meta.records[i]
  if (levels.length<3) continue
  const {main}=designHouse(prompt,seed,1.45,{wing},'varied')
  const {left,right,back}=main.walls, cols=right-left+1,rows=levels.at(-1)+1
  assert.ok(a.cells('original',i).equals(b.cells('original',i)))
  const title=rises(levels).join(' / ')
  const cells=[a.cells('original',i),a.cells('details',i),b.cells('details',i)]
  plots.push({title,seed,rows,cols,levels,sets:cells.map(grid=>Array.from({length:rows*cols},(_,j)=>
    grid[keyOf(left+j%cols,rows-1-Math.floor(j/cols),back)]))})
}
assert.equal(plots.length,3)
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome'})
try {
  const p=await browser.newPage({viewport:{width:1728,height:1490}})
  const css=`
  *{box-sizing:border-box}body{background:#0f201f;color:#f5efde;margin:0;font:24px Lato,sans-serif;width:1728px;padding:34px 40px}
  header,footer,section{display:flex;justify-content:space-between;align-items:center}
  header{padding-bottom:22px}strong{color:#ffc88c;font-size:20px;letter-spacing:3px}
  h1{margin:8px 0 0;font-size:58px;font-weight:900;letter-spacing:-1px;line-height:1.02}
  aside{text-align:right;font-weight:800;font-size:26px}small{display:block;font-size:21px;color:#c6d2c7;margin-top:8px;font-weight:400}
  main{display:grid;grid-template-columns:168px repeat(3,1fr);gap:4px;align-items:stretch}
  article,b,figure{margin:0;display:grid;align-content:center;justify-items:center}
  article{justify-items:start;font-size:29px;font-weight:900}article small{margin:5px 0}
  b{background:#2c4842;font-size:26px;padding:11px 0}b:last-of-type{background:#facb8e;color:#172922}
  figure{background:#17332f;padding:12px 0}canvas{display:block}
  section{margin-block:19px;font-size:25px}i{display:inline-block;width:20px;height:20px;background:#2ed5e8;margin-right:9px;vertical-align:-1px}
  .measure{display:grid;grid-template-columns:repeat(3,1fr);column-gap:4px}
  .measure div{background:#233f39;text-align:center;padding:12px 8px;font-weight:bold}
  .measure span{display:block;font-size:21px;margin-top:5px;color:#c9d8cd}
  em{font-style:normal;color:#ffcf90}
  footer{font-size:18px;margin-top:19px;color:#bcd2c6}`
  const numbers=['newWindows','oldWindows','newBands'].map((test,i)=>{
    const score=id=>percent(models[id].sum[test].rate)
    return '<div>'+score(first)+' &nbsp;→&nbsp; <em>'+score(next)+'</em><span>'+
      ['Glass at new window positions','Glass at obsolete positions ↓','Beams at new floor heights'][i]+'</span></div>'
  }).join('')
  const {parameters,step,passes}=a.meta
  const number=n=>n.toLocaleString('en-US')
  await p.setContent('<!doctype html><meta charset=utf-8><style>'+css+'</style>'+
    '<header><div><strong>CINDERWILD &nbsp; / &nbsp; VOXEL DIFFUSION</strong><h1>Can the windows follow the floor?</h1></div>'+
    '<aside>'+number(parameters)+' parameters · '+number(step)+' updates<small>Same test shells · '+passes+' passes · EMA · FP32</small></aside></header>'+
    '<main><article>Heights</article><b>Target wall</b><b>Trained on 6-block floors</b><b>Trained on varied floors</b>'+
    plots.map(({title,seed})=>'<article>'+title+'<small>'+seed+' · blocks</small></article>'+'<figure><canvas></canvas></figure>'.repeat(3)).join('')+
    '</main><section><div><i></i>Glass &nbsp; · &nbsp; Each square is one block in the rear wall</div>'+
    '<div>Changed wall positions across '+multi+' unseen multi-storey plans</div></section><div class="measure">'+numbers+'</div>'+
    '<footer><div>Same plans, masks and random draws. Three examples shown. Unsupported blocks removed. No shell protection.</div>'+
    '<div>Plans derived from © 3DBAG by tudelft3d and 3DGI · CC BY 4.0</div></footer>')
  await p.evaluate(({plots,palette})=>{
    const views=document.querySelectorAll('canvas')
    for (const [i,{cols,rows,levels,sets}] of plots.entries()) for (const [col,grid] of sets.entries()) {
      const canvas=views[3*i+col],u=16
      canvas.width=cols*u+36
      canvas.height=rows*u
      const ctx=canvas.getContext('2d')
      for (const [j,role] of grid.entries()) {
        ctx.fillStyle=palette[role]
        ctx.fillRect(18+j%cols*u,Math.floor(j/cols)*u,u-1,u-1)
      }
      ctx.fillStyle='#ffce8e'
      for (const level of levels) for (const x of [0,canvas.width-12])
        ctx.fillRect(x,(rows-level-.5)*u-2,12,4)
    }
  },{plots,palette})
  await p.evaluate(()=>document.fonts.ready)
  await p.locator('body').screenshot({path})
  console.log(path,await p.locator('body').boundingBox())
} finally { await browser.close() }
