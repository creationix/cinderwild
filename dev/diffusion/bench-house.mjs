// Warm JavaScript only. No network, game meshing or drawing inside the timer.
const [preview]=process.argv.slice(2)
if (!preview) throw Error('Usage: node dev/diffusion/bench-house.mjs <preview>')
const { chromium }=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({serviceWorkers:'block'})
  const url=new URL('/schematics/timing.html',preview)
  await page.route(url.href,route=>route.fulfill({contentType:'text/html',body:'<!doctype html>'}))
  await page.goto(url.href)
  console.log('Chrome',browser.version())
  const timings=await page.evaluate(async ()=>{
    const { designHouse }=await import('./house-geometry.js')
    const { houseSchematic }=await import('./build-house.js')
    const { houseExamples }=await import('./house-controls.js')
    const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
    const batch=24, plans=[], blocks=[], total=[]
    let count=0
    for (let i=-5;i<25;i++) {
      const specs=Array.from({length:batch},(_,j)=>houseExamples[j%houseExamples.length])
      const start=performance.now()
      const layouts=specs.map((row,j)=>designHouse(row[2],'time-'+i+'-'+j))
      const midpoint=performance.now()
      const houses=layouts.map((layout,j)=>houseSchematic(layout,specs[j][3]))
      const end=performance.now()
      if (i<0) continue
      count+=houses.reduce((n,h)=>n+h.blocks.length,0)
      plans.push((midpoint-start)/batch)
      blocks.push((end-midpoint)/batch)
      total.push((end-start)/batch)
    }
    return { houses:batch*total.length,blocks:count,medianPlanMs:median(plans),medianBlocksMs:median(blocks),
      medianTotalMs:median(total),fastestBatchPerHouseMs:total[0],slowestBatchPerHouseMs:total.at(-1) }
  })
  console.log(timings)
} finally { await browser.close() }
