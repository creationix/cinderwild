import { snowLine } from './weather.js'
import { funnel, radius, sway, tall } from './twister.js'

// Drawn with the animals' batch: drops around the viewer, a bolt or two and
// what a tornado carries. Each drop keeps its place in the world as the viewer moves.
export const drops = 360
const pieces = 84, trees = 4, litter = 54
export const weatherBoxes = drops*2+pieces+trees*4+litter+4*18
const wrap = (n,size) => ((n%size)+size)%size-size/2

export function weatherView (box,weather,eye,now) {
  const { power,kind,bolts } = weather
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
  wreckage(box,funnel(weather,now),now*.001,eye)
}

const part = (i,k) => { const n = Math.sin(i*127.1+k*311.7)*43758.5; return n-Math.floor(n) }
// What the wind has picked up: planks, earth and leaves climbing the funnel,
// whole trees going round it, and litter racing in along the ground.
function wreckage (put,f,t,eye) {
  if (!f) return
  // Nothing passes right in front of the eyes.
  const box = (x,y,z,w,...rest) => { if (Math.hypot(x-eye[0],y-eye[1],z-eye[2])>2.5+w) put(x,y,z,w,...rest) }
  const [x,y,z] = f.p, size = f.grow*f.fade
  if (size<=0) return
  for (let i=0;i<pieces;i++) {
    const seed = part(i,1), climb = (seed+t*(.055+.05*part(i,2)))%1
    const up = Math.pow(climb,1.25)*38, h = up/tall, [sx,sz] = sway(h,t)
    const r = radius(h)*(1.02+.75*part(i,3))+(1-climb)*2.2*part(i,4)
    const a = part(i,5)*6.283+t*(4.4-2*part(i,3)), s = size*Math.min(1,climb*9,(1-climb)*5)*(.7+.8*part(i,6))
    const kind = i%5
    box(x+sx+Math.sin(a)*r,y+up+.3,z+sz+Math.cos(a)*r,s*[1.5,.42,.46,.3,.95][kind],s*[.12,.38,.1,.3,.1][kind],s*[.3,.42,.4,.3,.6][kind],
      [0xb9834f,0x6d4630,0x5e9440,0x8b8b98,0x8a4a34][kind],a+t*2,t*(3+3*part(i,7))+i)
  }
  for (let i=0;i<trees;i++) {
    const rise = (t*.045+i/trees)%1, up = 5+rise*24, h = up/tall, [sx,sz] = sway(h,t)
    const a = i*2.4+t*(1.9-.3*i), r = radius(h)+3.2+i, s = size*Math.min(1,rise*7,(1-rise)*7)
    const yaw = a+1.2, tilt = t*(1.1+.3*i)+i
    // The way its trunk points, so the crown stays on the end.
    const way = [Math.sin(yaw)*Math.sin(tilt),Math.cos(tilt),Math.cos(yaw)*Math.sin(tilt)]
    const limb = (along,w,tall,color) => box(x+sx+Math.sin(a)*r+way[0]*along*s,y+up+way[1]*along*s,z+sz+Math.cos(a)*r+way[2]*along*s,w*s,tall*s,w*s,color,yaw,tilt)
    limb(0,.5,3.4,0x6b4632)
    limb(-1.8,1.1,.5,0x583a2c)
    limb(1.7,2.7,1.5,0x3f7a3a)
    limb(2.8,1.7,1.1,0x5b9a42)
  }
  for (let i=0;i<litter;i++) {
    const near = (part(i,1)+t*(.28+.2*part(i,2)))%1, r = 14-11.5*near
    const a = part(i,3)*6.283+t*.9+near*near*5, s = size*Math.min(1,near*5,(1-near)*8)
    box(x+Math.sin(a)*r,y+.25+near*near*2.4+.3*part(i,4),z+Math.cos(a)*r,s*.09,s*.07,s*(.45+.6*near),
      [0x7fae49,0xc89a5c,0x9b7350][i%3],a+1.35,.1)
  }
}
