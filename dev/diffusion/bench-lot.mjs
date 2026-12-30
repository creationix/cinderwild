// Time the same local file and worker used by the workshop. Exclude
// lighting, meshing and rendering. Measure cold file loading separately.
import {stat} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [base,file,...budgets]=process.argv.slice(2)
if (!file) throw Error('Usage: node dev/diffusion/bench-lot.mjs <site> <weights.bin> [passes ...]')
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome'})
try {
  const p=await browser.newPage({serviceWorkers:'block'})
  const url=new URL('/schematics/worker-test.html',base)
  await p.route(url.href,r=>r.fulfill({contentType:'text/html',body:'<input type="file">'}))
  await p.goto(url.href)
  await p.locator('input').setInputFiles(file)
  console.log(browser.version(),file,(await stat(file)).size,'bytes')
  await p.evaluate(async()=>{
    const {modelWorker}=await import('./model-client.js')
    window.bench=modelWorker()
  })
  const times={}
  for (const n of [8,...(budgets.length ? budgets.map(Number) : [8,16,32,32,16,8,16,32,8])]) {
    const result=await p.evaluate(async passes=>{
      const weights=document.querySelector('input').files[0]
      const options={seed:'bramble',style:'slate',mode:'details',temperature:.55,
        weightId:'trial',weights,passes,protect:true,airBias:1.4,sampler:'posterior'}
      let count=0,first=0,final=0
      const start=performance.now()
      const output=await window.bench.run('lot',options,info=>{
        if (!count) first=performance.now()-start
        if (info.step!==++count) throw Error('Pass count mismatch.')
        final=info.elapsed
      })
      return {count,total:Math.round(performance.now()-start),first:Math.round(first),
        passes:Math.round(final),sample:Math.round(output.elapsed),blocks:output.blocks.length,model:output.caption}
    },n)
    assert.equal(result.count,n)
    console.log(Object.keys(times).length ? 'warm' : 'cold',JSON.stringify(result))
    if (Object.keys(times).length) (times[n]??=[]).push(result.total)
    else times.cold=result.total
  }
  delete times.cold
  for (const [n,samples] of Object.entries(times)) {
    samples.sort((a,b)=>a-b)
    console.log(n,'passes, median ms',samples[Math.floor(samples.length/2)],samples)
  }
  await p.evaluate(()=>window.bench.stop())
} finally { await browser.close() }
