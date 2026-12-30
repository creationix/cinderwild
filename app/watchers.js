// The page goes dark, and it turns out something was in there all along.
import { overlay } from './fireworks.js'
const lasts = 7600, pairs = 34

export function watchers (canvas = document.createElement('canvas')) {
  const ctx = overlay(canvas)
  if (!ctx) return
  const { width:w,height:h } = canvas
  // They open one by one, then many at once. The last and largest is in the middle.
  const eyes = Array.from({ length:pairs },(_,i) => ({
    at:900+3300*Math.sqrt(i/pairs), x:w*(.05+.9*Math.random()), y:h*(.06+.88*Math.random()),
    size:7+15*Math.random()**2, blink:1500+Math.random()*2500
  }))
  eyes.push({ at:4700,x:w/2,y:h*.45,size:Math.min(w,h)*.13,blink:1e9 })
  // Every one of them follows the pointer.
  let look = [w/2,h/2]
  const follow = e => { look = [e.clientX,e.clientY] }
  globalThis.addEventListener?.('pointermove',follow)
  const began = performance.now()
  function frame (now) {
    const t = now-began
    if (t>=lasts) {
      globalThis.removeEventListener?.('pointermove',follow)
      return canvas.remove()
    }
    ctx.clearRect(0,0,w,h)
    // All of them shut together, a moment before the light comes back.
    const shut = Math.max(0,Math.min(1,(lasts-900-t)/90))
    ctx.globalAlpha = .93*Math.min(1,t/1100,(lasts-t)/500)
    ctx.fillStyle = '#050308'
    ctx.fillRect(0,0,w,h)
    ctx.globalAlpha = 1
    for (const { at,x,y,size,blink } of eyes) {
      const age = t-at
      if (age<0) continue
      const lid = Math.min(1,age/260)*shut*Math.min(1,Math.abs(age%blink-blink/2)/90)
      if (lid<.03) continue
      const dx = look[0]-x, dy = look[1]-y, d = Math.hypot(dx,dy) || 1, far = Math.min(1,d/200)*size*.4
      for (const side of [-1,1]) {
        const X = x+side*size*1.5
        ctx.fillStyle = '#ffd9a0'
        ctx.beginPath()
        ctx.ellipse(X,y,size,size*.62*lid,side*.22,0,7)
        ctx.fill()
        ctx.fillStyle = '#120506'
        ctx.beginPath()
        ctx.ellipse(X+dx/d*far,y+dy/d*far*.5*lid,size*.2,size*.5*lid,0,0,7)
        ctx.fill()
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
