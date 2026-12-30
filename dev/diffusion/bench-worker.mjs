// Run the browser's actual worker and message protocol without the renderer.
import assert from 'node:assert/strict'
const [base]=process.argv.slice(2)
if (!base) throw Error('Usage: node dev/diffusion/bench-worker.mjs <website>')
const { chromium }=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({ channel:'chrome' })
try {
  const page=await browser.newPage({ serviceWorkers:'block' })
  const url=new URL('/schematics/worker-test.html',base)
  await page.route(url.href,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  page.on('pageerror',e=>console.log(e.message))
  page.on('response',r=>{ if (r.status()>=400) console.log(r.url(),r.status()) })
  page.on('console',m=>console.log(m.text()))
  await page.goto(url.href)
  console.log('Chrome',browser.version())
  const data=await page.evaluate(async ()=>{
    const { modelWorker,planHouse,planLandmark }=await import('./model-client.js')
    const { designHouse }=await import('./house-geometry.js')
    const { houseExamples }=await import('./house-controls.js')
    const a=modelWorker(),b=modelWorker()
    try {
      for (const [seed,,prompt] of houseExamples) {
        const result=await planHouse(prompt,seed,1)
        if (JSON.stringify(result)!==JSON.stringify(designHouse(prompt,seed))) throw Error('Changed example '+seed)
      }
      const tower=await planLandmark('tall stone gatehouse with a steep roof','42',.7)
      const options={ family:'cottage',passes:32,temperature:.6,mode:'whole',finish:'raw' }
      let frames=0,passes=0
      function track (progress) {
        if (progress.blocks) frames++
        if (progress.step!==++passes) throw Error('Missing progress update')
      }
      const run=(worker,seed,onStep)=>worker.run('voxel',{...options,seed},onStep)
      const t=performance.now()
      const first=await run(a,'42',track)
      const cold=performance.now()-t
      await run(b,'43')
      const serial=[],parallel=[],single=[]
      for (let i=0;i<5;i++) {
        for (const pair of i%2 ? [true,false] : [false,true]) {
          const start=performance.now()
          const [x,y]=await Promise.all([run(a,'42'),run(pair ? b : a,'43')])
          ;(pair ? parallel : serial).push(performance.now()-start)
          if (!pair) single.push(x.elapsed)
          if (JSON.stringify(first.blocks)!==JSON.stringify(x.blocks) ||
              !x.blocks.length || !y.blocks.length) throw Error('Unstable sample')
        }
      }
      const median=times=>times.sort((a,b)=>a-b)[2]
      return { cold,frames,passes,houseExamples:houseExamples.length,landmark:tower.name,
        single:median(single),twoSerial:median(serial),twoParallel:median(parallel),
        blocks:first.blocks.length,step:first.trainingSteps }
    } finally { a.stop(); b.stop() }
  })
  console.log(data)
  assert.equal(data.passes,32)
  assert.ok(data.frames>0)
  assert.equal(data.landmark,'Gatehouse')
} finally { await browser.close() }
