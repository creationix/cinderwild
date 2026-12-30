// A red moon rises over the page, and a great many bats come out of it.
import { overlay } from './fireworks.js'
const lasts = 7200, many = 90

// One bat, `flap` from -1 to 1, drawn around where the canvas stands.
function bat (ctx,size,flap) {
  const tip = -size*flap*.9
  // Each side is filled alone, or the two would cut holes in one another.
  for (const d of [1,-1]) {
    ctx.beginPath()
    ctx.moveTo(0,-size*.2)
    ctx.quadraticCurveTo(d*size*.7,tip-size*.5,d*size*1.7,tip)
    ctx.quadraticCurveTo(d*size*1.2,tip*.5+size*.05,d*size*1.05,tip*.5+size*.42)
    ctx.quadraticCurveTo(d*size*.7,size*.05,d*size*.45,size*.42)
    ctx.quadraticCurveTo(d*size*.2,size*.1,0,size*.45)
    // An ear.
    ctx.moveTo(0,-size*.2)
    ctx.lineTo(d*size*.2,-size*.62)
    ctx.lineTo(d*size*.27,-size*.1)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.ellipse(0,0,size*.27,size*.42,0,0,7)
  ctx.fill()
}

export function bats (canvas = document.createElement('canvas')) {
  const ctx = overlay(canvas)
  if (!ctx) return
  const { width:w,height:h } = canvas, X = w/2, Y = h*.4, R = Math.min(w,h)*.24
  const flock = Array.from({ length:many },(_,i) => ({
    at:1500+3300*(i/many)**.7, a:Math.random()*7, far:.6+.8*Math.random(), size:R*(.05+.13*Math.random()**2),
    bend:Math.random()*2-1, beat:.016+.01*Math.random()
  }))
  const began = performance.now()
  function frame (now) {
    const t = now-began
    if (t>=lasts) return canvas.remove()
    ctx.clearRect(0,0,w,h)
    const shown = Math.min(1,t/1000,(lasts-t)/600), rise = Math.min(1,t/1700), y = Y+(1-rise)**3*h*.5
    ctx.globalAlpha = .9*shown
    ctx.fillStyle = '#0a0410'
    ctx.fillRect(0,0,w,h)
    ctx.globalAlpha = shown
    const glow = ctx.createRadialGradient(X,y,R*.8,X,y,R*2.4)
    glow.addColorStop(0,'rgba(200,20,40,.5)')
    glow.addColorStop(1,'rgba(200,20,40,0)')
    ctx.fillStyle = glow
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle = '#c81e34'
    ctx.beginPath()
    ctx.arc(X,y,R,0,7)
    ctx.fill()
    ctx.fillStyle = '#a01328'
    for (const [a,b,r] of [[-.4,-.3,.2],[.35,.1,.27],[-.15,.45,.15],[.2,-.55,.12]]) {
      ctx.beginPath()
      ctx.arc(X+a*R,y+b*R,r*R,0,7)
      ctx.fill()
    }
    // They start small, far off in front of the moon, and pass close by.
    ctx.fillStyle = '#0a0410'
    for (const b of flock) {
      const age = (t-b.at)/2300
      if (age<0 || age>1) continue
      const d = age*age*Math.max(w,h)*b.far, a = b.a+b.bend*age
      ctx.save()
      ctx.translate(X+d*Math.cos(a),y+d*.8*Math.sin(a))
      ctx.rotate(.3*Math.sin(t*.004+b.a))
      bat(ctx,b.size*(.3+6*age*age),Math.sin(t*b.beat+b.a))
      ctx.restore()
    }
    // One large one, that looks at you before it goes.
    const age = (t-4300)/2100
    if (age>0 && age<1) {
      const size = R*(.15+.75*Math.min(1,age*2.2)), top = y-Math.max(0,age-.75)*h*4
      ctx.save()
      ctx.translate(X,top)
      ctx.fillStyle = '#050208'
      bat(ctx,size,Math.sin(t*.011))
      ctx.fillStyle = '#ff2338'
      for (const d of [-1,1]) {
        ctx.beginPath()
        ctx.ellipse(d*size*.11,-size*.17,size*.07,size*.04,d*-.4,0,7)
        ctx.fill()
      }
      ctx.restore()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
