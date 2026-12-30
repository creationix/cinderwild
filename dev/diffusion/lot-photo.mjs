// Render directly from the checkpoint's role grid using the game pipeline.
// Loading a blank capture page keeps the editor controls out of the photo.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { lotSize,palette,lotTokens } from '../../schematics/lot-roles.js'
import { lotRows,housePair } from '../../schematics/lot-sampler.js'
import { houseStyles } from '../../schematics/build-house.js'
import { designHouse } from '../../schematics/house-geometry.js'

export const tones=['clay','slate','jade','straw','clay','slate']

export async function loadReport (folder) {
  const bytes=gunzipSync(await readFile(join(folder,'examples.bin')))
  const start=bytes.indexOf(10)+1
  const meta=JSON.parse(bytes.subarray(0,start).toString())
  const {records,modes}=meta
  const invented=['invent','custom'].includes(meta.generator)
  const saved=invented ? [...modes,'bare'] : modes
  if (bytes.length!==start+records.length*saved.length*lotSize) throw Error('Wrong report length')
  function cells (mode,i) {
    const index=saved.indexOf(mode)
    if (index<0 || !records[i]) throw Error('Missing example')
    const pos=start+lotSize*(index*records.length+i)
    return bytes.subarray(pos,pos+lotSize)
  }
  function blocks (mode,i) {
    const materials=palette(houseStyles[tones[i%tones.length]])
    if (mode!=='bare' || invented) return lotRows(cells(mode,i),materials)
    const {seed,prompt,wing}=records[i]
    const pair=housePair(designHouse(prompt,seed,1.45,{wing},records[i].heights))
    if (!cells('original',i).equals(lotTokens(pair.full()))) throw Error('Source house changed')
    return lotRows(lotTokens(pair.bare),materials)
  }
  return {meta,cells,blocks}
}

export async function makeCamera (browser,preview,width,height,errors) {
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width,height}})
  page.on('pageerror',err=>errors.push(err.message))
  const url=new URL('/schematics/article-capture.html?graphics=beautiful',preview)
  await page.route(url.href,route=>route.fulfill({contentType:'text/html',body:
    '<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas tabindex="0"></canvas>'}))
  await page.goto(url.href)
  await page.evaluate(async ()=>{
    const {makeViewport,clearing}=await import('./viewport.js')
    window.clearing=clearing
    window.viewport=await makeViewport(document.querySelector('canvas'))
    viewport.light(10)
  })
  return async (blocks,bounds=blocks,zoom=-42,format='jpeg',land,view)=>{
    await page.evaluate(async ({blocks,bounds,zoom,land,view})=>{
      const {keyOf}=await import('./format.js')
      const canvas=document.querySelector('canvas')
      viewport.scenery(clearing(land,bounds))
      viewport.fit(bounds)
      if (view) viewport.reset(view)
      canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:zoom}))
      if (!view) canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight'}))
      viewport.show(new Map(blocks.map(row=>[keyOf(...row),row])),47)
      await viewport.photograph()
    },{blocks,bounds:bounds.map(row=>row.slice(0,3)),zoom,land,view})
    return page.locator('canvas').screenshot(format==='png' ? {type:'png'} : {type:'jpeg',quality:92})
  }
}
