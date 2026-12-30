// A few seconds of fireworks over the whole page, for somebody special.
const festive = ['#ffe26b','#ffa526','#ff5a14','#ff6fae','#7dffe0','#a99bff']
const lasts = 5200, rockets = 13

// A canvas over the whole page that lets every touch through.
export function overlay (canvas) {
  // Nobody who asked for less motion gets a flashing screen.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;background:none;pointer-events:none;z-index:99'
  canvas.setAttribute('aria-hidden','true')
  document.body.append(canvas)
  // As a popover it shows above an open dialog.
  if (canvas.showPopover) {
    canvas.popover = 'manual'
    canvas.showPopover()
  }
  canvas.width = innerWidth
  canvas.height = innerHeight
  return canvas.getContext('2d')
}

// One spark of a burst, as a direction and how far it goes.
const round = k => { const r = .35+.65*Math.sqrt(Math.random()); return [Math.sin(k*2.4)*r,Math.cos(k*2.4)*r] }
const heart = k => {
  const a = k/46*Math.PI*2, r = (k%4 ? 1 : .6)/15
  return [16*Math.sin(a)**3*r,-(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))*r]
}
const flower = k => {
  const a = k/46*Math.PI*2, r = (.3+.7*Math.abs(Math.sin(2.5*a)))*(k%3 ? 1 : .7)
  return [Math.sin(a)*r,-Math.cos(a)*r]
}
export const petals = canvas => fireworks(canvas,['#b58cff','#dcc4ff','#8a4fe8','#ff9df0','#ffe26b'],flower)
export const hearts = canvas => fireworks(canvas,['#4fd07a','#2fd0c4','#a6ec7a','#5cc8ff','#9ff0e6'],heart)

export function fireworks (canvas = document.createElement('canvas'),colors = festive,spark = round) {
  const ctx = overlay(canvas)
  if (!ctx) return
  const { width:w,height:h } = canvas
  const shells = Array.from({ length:rockets },(_,i) => ({
    at:i<3 ? i*140 : 300+Math.random()*(lasts-2300), x:w*(.12+.76*Math.random()), top:h*(.14+.36*Math.random()),
    size:Math.min(w,h)*(.2+.16*Math.random()), color:colors[i%colors.length],
    sparks:Array.from({ length:46 },(_,k) => spark(k))
  }))
  const began = performance.now()
  function frame (now) {
    const t = now-began
    if (t>=lasts) return canvas.remove()
    ctx.clearRect(0,0,w,h)
    ctx.globalCompositeOperation = 'lighter'
    for (const { at,x,top,size,color,sparks } of shells) {
      const up = (t-at)/650, out = (t-at-650)/1500
      if (up<0 || out>=1) continue
      if (out<0) {
        ctx.fillStyle = '#ffe9b0'
        for (let k=0;k<6;k++) {
          const p = Math.max(0,up-k*.03)
          ctx.globalAlpha = 1-k/6
          ctx.fillRect(x-2,h+(top-h)*p*(2-p),4,9)
        }
        continue
      }
      const far = size*(1-(1-out)**3), s = 3+7*(1-out)
      sparks.forEach(([across,down],k) => {
        ctx.fillStyle = k%5 ? color : '#fff'
        ctx.globalAlpha = (1-out)*(out>.55 && (k+Math.floor(t/60))%2 ? .3 : 1)
        ctx.fillRect(x+across*far-s/2,top+down*far+size*.45*out*out-s/2,s,s)
      })
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
