// Capture the real workshop canvas for the example chooser. Run on ryze
// after changing the model, examples or block compiler.
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [preview,out]=process.argv.slice(2)
if (!preview || !out) throw Error('Usage: node dev/diffusion/house-gallery.mjs <preview URL> <image dir>')
const { chromium }=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({ channel:'chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1'] })
try {
  const page=await browser.newPage({ viewport:{width:1150,height:732}, deviceScaleFactor:.65,
    acceptDownloads:true,serviceWorkers:'block' })
  const errors=[], designs=[]
  page.on('pageerror',error=>errors.push(error.message))
  const url=new URL('/schematics/?geometry=june&graphics=beautiful',preview)
  const response=await page.goto(url.href)
  const menu=page.locator('#house-example')
  await page.waitForSelector('#house-submit:enabled')
  const ids=await menu.locator('option').evaluateAll(list=>list.map(option=>option.value))
  if (!ids.length || ids.some(id=>!/^[a-z0-9-]+$/.test(id))) throw Error('Invalid example list.')
  for (const id of ids) {
    await menu.selectOption(id)
    // Photograph waits for all meshes to settle, including the later
    // lighting pass. Take the thumbnail at the same angle as Reset view.
    const next=page.waitForEvent('download')
    await page.locator('#photo').click()
    await (await next).delete()
    await page.locator('canvas').screenshot({path:join(out,id+'.jpg'),quality:88,type:'jpeg'})
    const file=page.waitForEvent('download')
    await page.locator('#save').click()
    await (await file).saveAs(join(out,id+'.json'))
    designs.push({
      seed:id, name:await menu.locator('option:checked').textContent(),
      prompt:await page.locator('#house-text').inputValue(),
      materials:await page.locator('#house-style').inputValue(),
      geometry:await page.locator('#house-dimensions').textContent(),
      url:await page.locator('#house-link').getAttribute('href'),
      schematic:id+'.json', image:id+'.jpg'
    })
    console.log(id,await page.locator('#block-count').textContent())
  }
  if (errors.length) throw Error(errors.join('\n'))
  const revision=response.headers()['x-revision-root']
  await writeFile(join(out,'index.json'),JSON.stringify({revision,designs},null,2)+'\n')
  console.log('Revision',revision)
} finally { await browser.close() }
