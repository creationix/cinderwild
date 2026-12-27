// Draw the VR page to a flat canvas through a stand-in headset, one eye on
// each half, and check that both eyes agree. It can't replace a real headset.
//   node dev/eyes.mjs <preview URL> <picture.jpg> [--query=graphics=beautiful]
import { chromium } from 'playwright-core'

const [url,file] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const query = process.argv.find(a => a.startsWith('--query='))?.slice(8) || ''
const browser = await chromium.launch({ channel:'chrome',args:['--use-angle=vulkan','--enable-features=Vulkan','--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport:{ width:1600,height:800 },serviceWorkers:'block' })
let failed = false
page.on('pageerror',e => { failed = true; console.log('error:',e.message) })
page.on('console',m => { if (m.type()==='error') console.log(m.text().slice(0,300)) })
await page.addInitScript(() => {
  localStorage.setItem('craft.layout.'+JSON.stringify(['valley',false]),'2')
  const near = .1, far = 1000, matrix = (x,y,z) => new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1])
  // A headset's eyes each see a little farther outward than inward.
  const project = out => {
    const l = -near*(out<0 ? 1.1 : .9), r = near*(out<0 ? .9 : 1.1), t = near
    return new Float32Array([2*near/(r-l),0,0,0,0,near/t,0,0,(r+l)/(r-l),0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0])
  }
  const place = (x,y,z) => ({ matrix:matrix(x,y,z),position:{ x,y,z },inverse:{ matrix:matrix(-x,-y,-z) } })
  class Session extends EventTarget {
    inputSources = []
    renderState = {}
    updateRenderState (s) { Object.assign(this.renderState,s) }
    async requestReferenceSpace () { return {} }
    end () { this.dispatchEvent(new Event('end')) }
    requestAnimationFrame (f) {
      return requestAnimationFrame(t => f(t,{ session:this,getPose:() => null,getViewerPose:() => ({ transform:place(0,1.6,0),
        views:[-.032,.032].map((x,i) => ({ eye:['left','right'][i],index:i,transform:place(x,1.6,0),projectionMatrix:project(x) })) }) }))
    }
  }
  window.XRWebGLLayer = class {
    framebuffer = null
    constructor (session,gl) {
      gl.canvas.width = 1600
      gl.canvas.height = 800
      gl.canvas.style.cssText = 'position:fixed;inset:0;z-index:999'
      document.body.append(gl.canvas)
    }
    getViewport ({ index }) { return { x:index*800,y:0,width:800,height:800 } }
  }
  Object.defineProperty(navigator,'xr',{ value:{ isSessionSupported:async () => true,requestSession:async () => new Session(),addEventListener () {} } })
  const get = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type,options) { return get.call(this,type,type==='webgl2' ? { ...options,preserveDrawingBuffer:true } : options) }
})
await page.goto(`${new URL(url).origin}/xr/?seed=valley&hour=17.3&weather=clear&${query}`)
await page.locator('#xr-button').click()
await page.waitForTimeout(14000)
await page.screenshot({ path:file,type:'jpeg',quality:88 })
// Matching halves differ only by the small step between the eyes.
const apart = await page.evaluate(async () => {
  const from = [...document.querySelectorAll('canvas')].at(-1), c = document.createElement('canvas')
  c.width = 80
  c.height = 40
  const g = c.getContext('2d')
  g.drawImage(from,0,0,80,40)
  const d = g.getImageData(0,0,80,40).data, mean = [0,0]
  for (let i=0;i<d.length;i++) if (i%4<3) mean[(i>>2)%80<40 ? 0 : 1] += d[i]/4800
  return mean.map(v => +v.toFixed(1))
})
console.log('mean brightness, left and right',apart)
if (Math.min(...apart)<8 || Math.abs(apart[0]-apart[1])>12) failed = true
await browser.close()
process.exit(failed ? 1 : 0)
