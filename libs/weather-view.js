import { snowLine } from './weather.js'

// Drawn with the animals' batch: drops around the viewer, a bolt or two and
// the funnel. Each drop keeps its place in the world as the viewer moves.
export const drops = 360, funnel = 170
export const weatherBoxes = drops*2+funnel+4*18
const wrap = (n,size) => ((n%size)+size)%size-size/2

export function weatherView (box,weather,eye,now) {
  const { power,kind,bolts,twister } = weather
  const storm = kind==='storm', slant = storm ? .28 : .08
  const count = Math.round(drops*Math.min(1,power)*(storm ? 1 : .75))
  for (let i=0;i<count;i++) {
    const size = i%3 ? 26 : 13
    const px = eye[0]+wrap(i*7.31+(i%7)*3.7-eye[0],size), pz = eye[2]+wrap(i*11.17+(i%5)*2.3-eye[2],size)
    const roof = weather.roof(Math.floor(px),Math.floor(pz))
    const cold = roof>=snowLine
    const speed = cold ? 2.6+i%4*.3 : 17+i%5
    const y = eye[1]+wrap(i*5.77-now*.001*speed-eye[1],18)
    if (y<roof || Math.hypot(px-eye[0],pz-eye[2])<1.6) continue
    if (cold) {
      const sway = Math.sin(now*.0011+i)*.5
      box(px+sway,y,pz+Math.cos(now*.0009+i)*.5,.09,.09,.09,0xf4faff,i,now*.0006+i)
    } else {
      box(px+(y-roof)*slant*.2,y,pz,.022,.72,.022,0xa9c4e2,0,slant)
      if (y-roof<1.1) box(px,roof+.03,pz,.2,.02,.2,0xcfe2f4,i)
    }
  }
  for (const { p,at,seed } of bolts) {
    const age = now-at
    if (age<0 || age>380) continue
    const w = .34*(1-age/480)
    let x = p[0], z = p[2]
    for (let i=0;i<16;i++) {
      const step = 3
      const nx = p[0]+Math.sin(seed+i*2.7)*(1+i*.16), nz = p[2]+Math.cos(seed*1.7+i*3.1)*(1+i*.16)
      const mx = (x+nx)/2, mz = (z+nz)/2, flat = Math.hypot(nx-x,nz-z)
      box(mx,p[1]+i*step+step/2,mz,w,-Math.hypot(step,flat),w,i%2 ? 0xf5f8ff : 0xcfe0ff,Math.atan2(nx-x,nz-z),Math.atan2(flat,step))
      x = nx
      z = nz
    }
    box(p[0],p[1]+.3,p[2],1.5*(1-age/400),-.5,1.5*(1-age/400),0xe9f1ff,seed)
  }
  if (!twister) return
  const grow = Math.min(1,(now-twister.born)/1500), t = now*.001
  for (let i=0;i<funnel;i++) {
    const h = (i+.5)/funnel, y = Math.pow(h,1.5)*30
    const r = (.7+h*h*8.5)*grow
    // Scatter the pieces, or equal steps line up into stripes.
    const spot = Math.sin(i*127.1)*43758.5, a = (spot-Math.floor(spot))*6.283+t*(6-3.4*h)
    const bend = Math.sin(t*1.3+h*4)*h*2.4, lean = Math.cos(t*1.1+h*3)*h*2.4
    const debris = i%6===0
    const s = debris ? .42 : (.55+h*2.1)*grow
    box(twister.p[0]+bend+Math.sin(a)*r,twister.p[1]+y+.3,twister.p[2]+lean+Math.cos(a)*r,s,debris ? s : s*.55,debris ? s : s*1.6,
      debris ? [0x7d5a35,0x4f7f3a,0x8b8b8f][i%3] : [0x767c88,0x656b78,0x888e99][i%3],a,debris ? t*5+i : 0)
  }
}
