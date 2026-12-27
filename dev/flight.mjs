// Fly one long line and back over a live preview. Reports frame times,
// pauses, memory and any ground that nothing covered, and saves pictures.
//   node dev/flight.mjs <preview URL> <output folder> [--query=graphics=classic] [--speed=30] [--plain]
// `--plain` measures a build from before the wide horizon.
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const flags = process.argv.slice(2).filter(a => a.startsWith('--'))
const [url,folder] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const flag = (name,other) => flags.find(f => f.startsWith('--'+name+'='))?.slice(name.length+3) ?? other
const plain = flags.includes('--plain'), speed = +flag('speed',40), query = flag('query','')
mkdirSync(folder,{ recursive:true })
const browser = await chromium.launch({ channel:'chrome', args:['--use-angle=vulkan','--enable-features=Vulkan','--ignore-gpu-blocklist',
  '--disable-gpu-vsync','--disable-frame-rate-limit','--enable-precise-memory-info'] })
const page = await browser.newPage({ viewport:{ width:1280,height:720 },serviceWorkers:'block' })
let failed = false
page.on('pageerror',e => { failed = true; console.log('error:',e.message) })
await page.addInitScript(() => {
  Object.defineProperty(navigator,'getGamepads',{ value:() => [] })
  localStorage.setItem('craft.layout.'+JSON.stringify(['valley',false]),'4')
  // Count what is on the graphics card.
  const { bufferData,deleteBuffer,bindBuffer } = WebGL2RenderingContext.prototype
  const held = new Map()
  let bound
  window.gpu = () => [...held.values()].reduce((a,b) => a+b,0)/1e6
  WebGL2RenderingContext.prototype.bindBuffer = function (t,b) { if (t===this.ARRAY_BUFFER) bound = b; return bindBuffer.call(this,t,b) }
  WebGL2RenderingContext.prototype.bufferData = function (t,d,...rest) { held.set(bound,d.byteLength ?? d); return bufferData.call(this,t,d,...rest) }
  WebGL2RenderingContext.prototype.deleteBuffer = function (b) { held.delete(b); return deleteBuffer.call(this,b) }
})
async function patch (file,...pairs) {
  await page.route('**/'+file,async route => {
    const response = await route.fetch()
    let body = await response.text()
    for (const [find,put] of pairs) {
      const next = body.replace(find,put)
      if (next===body) throw Error('Update the hook at '+find)
      body = next
    }
    await route.fulfill({ response,body })
  })
}
await patch('libs/scene.js',['solid: world.solid,','solid: world.solid, columns: world.columns, world,'])
await patch('fly/app.js',['makeScene(gl).then(scene => {',m => m+'window.scene=scene;'],
  ['  const T = vec3.create()\n',m => 'window.pilot={get player () {return player},move,set flying (v) {flying=v},set third (v) {third=v}};\n'+m])
if (!plain) await patch('libs/far.js',['  return { update,draw',"  window.farTiles = tiles\n  return { update,draw"])
await page.goto(`${new URL(url).origin}/fly/?seed=valley&hour=16.8&weather=clear&view=8&${query}`)
await page.waitForFunction(() => window.pilot && scene.blast.gear)
await page.addStyleTag({ content:'body > :not(canvas) { visibility:hidden !important }' })
await page.evaluate(() => {
  if (scene.blast.gear.survival) scene.blast.gear.toggleMode(0)
  window.wait = ms => new Promise(r => setTimeout(r,ms))
  window.put = at => { for (let i=0;i<3;i++) { pilot.player.feet[i] = at[i]; pilot.player.eye[i] = at[i]+(i===1 ? 1.62 : 0) } }
  window.settle = async () => {
    for (let last='',n=0,i=0;i<80 && n<5;i++) {
      await wait(250)
      const now = scene.columns.size+','+(window.farTiles?.size ?? 0)
      n = now===last ? n+1 : 0
      last = now
    }
  }
  // Ground inside the haze that neither a loaded column nor a distant tile draws.
  window.holes = () => {
    const [x,,z] = pilot.player.eye, r = scene.world.horizon*.9
    let n = 0
    for (let a=-r;a<r;a+=16) for (let b=-r;b<r;b+=16) {
      if (Math.hypot(a,b)>r) continue
      const i = Math.floor((x+a)/16), j = Math.floor((z+b)/16)
      if (!scene.columns.has(i+','+j) && !window.farTiles?.has((i>>2)+','+(j>>2))) n++
    }
    return n
  }
  window.fly = (from,to,speed) => new Promise(done => {
    const length = Math.hypot(...to.map((v,i) => v-from[i])), times = []
    let gaps = 0, worst = Infinity, start = performance.now(), last = start, checked = 0
    pilot.flying = true
    pilot.move.rotateY = Math.atan2(from[0]-to[0],from[2]-to[2])*180/Math.PI
    pilot.move.rotateX = -8
    requestAnimationFrame(function step () {
      const now = performance.now(), t = Math.min(1,(now-start)/1000*speed/length)
      times.push(now-last)
      last = now
      put(from.map((v,i) => v+(to[i]-v)*t))
      if (now-checked>100) { checked = now; gaps = Math.max(gaps,holes()); worst = Math.min(worst,scene.world.horizon) }
      if (t<1) return requestAnimationFrame(step)
      times.shift()
      const sorted = times.slice().sort((a,b) => a-b), at = p => +sorted[Math.floor(sorted.length*p)].toFixed(2)
      done({ frames:times.length,median:at(.5),p95:at(.95),p99:at(.99),longest:at(.9999),over33:times.filter(v => v>33).length,
        holes:gaps,nearestHaze:Math.round(worst),gpuMB:Math.round(gpu()),heapMB:Math.round(performance.memory.usedJSHeapSize/1e6) })
    })
  })
})
const home = [300,58,306], away = [300-420,58,306-560]
const picture = name => page.screenshot({ path:folder+'/'+name+'.jpg',type:'jpeg',quality:85 })
await page.evaluate(at => { pilot.flying = true; put(at) },home)
await page.evaluate(() => settle())
// Build a tall marker at home before leaving.
await page.evaluate(() => { for (let y=20;y<60;y++) for (const [a,b] of [[0,0],[1,0],[0,1],[1,1]]) scene.world.place(280+a,y,280+b,23) })
await page.waitForTimeout(1500)
console.log('out ',JSON.stringify(await page.evaluate(([a,b,s]) => fly(a,b,s),[home,away,speed])))
await picture('arrived')
await page.evaluate(() => settle())
await picture('settled')
// Look back at the marker from beyond the loaded ground.
await page.evaluate(() => { put([200,56,175]); pilot.move.rotateY = 217; pilot.move.rotateX = -4 })
await page.evaluate(() => settle())
await picture('back')
// A sudden jump must not show a gap either.
const jump = await page.evaluate(async at => { put(at); let worst = 0; for (let i=0;i<20;i++) { await wait(20); worst = Math.max(worst,holes()) } await settle(); return worst },away)
console.log('uncovered after a jump',jump)
if (jump) failed = true
console.log('home',JSON.stringify(await page.evaluate(([a,b,s]) => fly(a,b,s),[away,home,speed])))
await page.evaluate(() => settle())
const kept = await page.evaluate(() => scene.world.kindAt(280,50,280)===23)
await page.evaluate(() => { pilot.move.rotateY = 35 })
await page.waitForTimeout(400)
await picture('home')
console.log('marker kept',kept)
if (!kept) failed = true
const sheet = await browser.newPage({ viewport:{ width:1640,height:932 } })
await sheet.setContent('<style>body{margin:0;background:#222}img{width:816px;margin:2px;float:left}</style>'+['arrived','settled','back','home']
  .map(n => `<img src="data:image/jpeg;base64,${readFileSync(folder+'/'+n+'.jpg','base64')}">`).join(''))
await sheet.screenshot({ path:folder+'.jpg',type:'jpeg',quality:85 })
await browser.close()
process.exit(failed ? 1 : 0)
