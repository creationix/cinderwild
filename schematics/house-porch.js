import { box, within } from './construction.js'

// A projecting entrance has its own roof plane or uses the next storey's
// floor as shelter. All three leave a three-block-wide path to the door.
export function porch (tools,p,{ x,z,radius,porch },upper=6,ceiling=12) {
  const { put,slab,post,roof }=tools
  const small=porch==='gable', balcony=porch==='balcony'
  const r=small ? 2 : Math.min(10,radius-1)
  const narrow=balcony && r<=5
  const depth=small ? 3 : 4, front=z+depth
  const deck=box(x-r,x+r,z+1,front)
  slab(deck,0,'oakPlanks')
  slab(box(x-1,x+1,z+1,front+3),0,'stoneBrick')
  for (let u=x-2;u<=x+2;u++) put(u,5,z,p.trim)
  for (const sign of [-1,1]) {
    const side=x+sign*2
    post(side,z,1,4,p.beam)
    for (const offset of small ? [2] : narrow ? [r] : [2,r]) {
      const u=x+sign*offset
      post(u,front,0,balcony ? upper+2 : 4,p.beam)
      put(u,0,front,p.base)
      put(u,1,front,p.base)
    }
    put(narrow ? x+sign*r : side,3,front+1,'lantern')
    for (let k=3;k<=Math.max(5,r);k++) {
      const u=x+sign*k
      if (small) post(u,front-1,0,1,'leaves')
      else if (k<r && !narrow) put(u,1,front,p.trim)
      put(u,0,small ? front : front+1,'leaves')
    }
    post(side+sign,front+1,0,1,p.plant)
    if (!small) for (let w=z+1;w<front;w++) put(x+sign*r,1,w,p.trim)
  }
  if (balcony) {
    slab(deck,upper,p.trim)
    for (let u=x-r;u<=x+r;u++) {
      const reach=Math.abs(u-x)
      if (!narrow || reach>=r-1) put(u,upper-1,front,p.beam)
      put(u,upper+1,front,narrow && reach<r ? p.trim : p.beam)
      if (Math.abs(u-x)<2) post(u,z,upper+1,ceiling-2,'glass')
      if (Math.abs(u-x)>2 && Math.abs(u-x)<r) put(u,upper+2,front,'leaves')
    }
    for (const sign of [-1,1]) {
      post(x+2*sign,z,upper+1,ceiling-1,p.beam)
      for (let w=z+1;w<front;w++) put(x+r*sign,upper+1,w,p.beam)
    }
    return
  }

  const bounds=box(x-r-1,x+r+1,z+1,front+1)
  const level=(u,w)=>within(bounds,u,w)
    ? 5+Math.round((small ? r+1-Math.abs(u-x) : front+1-w)/2) : 0
  roof(bounds,level,p.roof)
  for (let u=bounds.left;u<=bounds.right;u++) {
    if (small) {
      post(u,front,5,level(u,front)-1,p.trim)
      post(u,front+1,level(u,front)-1,level(u,front),p.beam)
    } else put(u,4,front,p.beam)
  }
}
