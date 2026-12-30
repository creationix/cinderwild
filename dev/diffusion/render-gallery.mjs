import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [preview,gallery,out]=process.argv.slice(2)
if (!preview || !gallery || !out) throw Error('Usage: node dev/diffusion/render-gallery.mjs <workshop URL> <gallery.json> <image dir>')
const { chromium }=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const body=await readFile(gallery,'utf8'), samples=JSON.parse(body), index=[]
if (!samples.length || samples.some(sample=>!/^[a-z0-9-]+$/i.test(sample.id))) throw Error('Expected sample IDs suitable for filenames.')
const url=new URL('/schematics/',preview)
url.searchParams.set('graphics','classic')
url.searchParams.set('pilot',samples[0].id)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({ channel:'chrome',
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=1'] })
try {
  const page=await browser.newPage({ viewport:{ width:1100,height:745 },acceptDownloads:true,serviceWorkers:'block' })
  await page.route('**/schematics/pilot-samples.json',route=>route.fulfill({ body,contentType:'application/json' }))
  const response=await page.goto(url.href)
  if (!response.ok()) throw Error('Workshop responded with HTTP '+response.status())
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  const canvas=page.locator('canvas'), photo=page.locator('#photo')
  for (const sample of samples) {
    await page.locator('#pilot-sample').selectOption(sample.id)
    await page.locator('#open-draft').click()
    await page.waitForFunction(name=>document.querySelector('#build-name').textContent===name,sample.draft.name)
    await page.locator('#reset-view').click()
    const images=[]
    for (const angle of ['front','rear']) {
      if (angle==='rear') {
        await canvas.focus()
        for (let step=0;step<24;step++) await canvas.press('ArrowRight')
      }
      const next=page.waitForEvent('download')
      await photo.click()
      const file=sample.id+'-'+angle+'.png'
      await (await next).saveAs(join(out,file))
      images.push(file)
    }
    index.push({ id:sample.id,caption:sample.caption,provenance:sample.draft.provenance,images })
  }
  if (errors.length) throw Error(errors.join('\n'))
  await writeFile(join(out,'views.json'),JSON.stringify({ revision:response.headers()['x-revision-root'],samples:index },null,2)+'\n')
  console.log('Rendered',index.length,'schematics from two angles.')
} finally { await browser.close() }
