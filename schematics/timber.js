// Finish a bay on an exposed stretch of wall. The local coordinate u
// runs along the facade and d points out into open air. All blocks are
// ordinary cubes. No facing or neighbour rotation is required.
import { box,within } from './construction.js'

export function timberBay ({col,random,p,building,line,base,rise,left,right,side}) {
  const width=right-left, stone=building==='keep'
  const centre=Math.floor((left+right)/2), cold=building==='snow'
  const ledge=base>0 && !stone
  const design=random(centre+side*73,line,481+base)
  const beam=stone ? p.base : p.beam
  const head=rise-1
  for (const u of [left,right]) {
    col(u,0,1,head,beam)
    if (ledge) {
      col(u,1,-1,0,p.trim)
      col(u,1,1,head,p.beam)
    }
  }
  if (ledge) for (let u=left+1;u<right;u++) col(u,1,0,0,p.trim)
  if (width<4) return

  // Narrow lights in the stone base. Leave some plaster panels blind
  // and brace them instead of glazing every bay of every storey.
  const blind=width>5 && design<(base ? .18 : .22)
  if (!blind) {
    const paired=!cold && !stone && width>=7 && (base || design>.45)
    const lights=paired ? [centre-1,centre+1] : !cold && !stone && width>=5 ? [centre,centre+1] : [centre]
    const lo=lights[0],hi=lights.at(-1)
    const high=head-1
    const start=Math.max(2,high-(cold || stone || !base && design<.5 ? 1 : rise>7 ? 3 : 2))
    for (const u of lights) col(u,0,start,high,'glass')
    for (let u=lo-1;u<=hi+1;u++) {
      col(u,0,head,head,p.trim)
      col(u,1,start-1,start-1,stone ? p.base : p.trim)
    }
    if (paired) col(centre,0,2,high,p.beam)
    if (width>=6 && design>.78 && !stone) {
      for (const u of [lo-1,hi+1]) col(u,1,start,high,'oakPlanks')
    }
  }
  if (ledge) {
    for (let i=1;i<=Math.min(head-1,3,Math.floor((width-1)/2));i++) {
      const y=blind ? i+1 : rise-i
      if (blind || i===1) {
        col(left+i,0,y,y,beam)
        col(right-i,0,y,y,beam)
      }
    }
    if (blind) col(centre,0,1,head,beam)
  }
}

// Set each dormer into one continuous slope. Refuse it at a valley,
// under an intersecting wing, above the ridge or across a roof joint.
export function dormers ({volumes,at,post,put,p,random}) {
  for (const v of volumes) {
    if (!v.pitch || v.ridge-v.eave<6) continue
    const {walls:r,alongX}=v
    const [l,h]=alongX ? [r.left,r.right] : [r.back,r.front]
    const w=h-l
    if (w<16 || random(l,h,843)<.28) continue
    const count=w>=31 ? 3 : w>=21 ? 2 : 1
    const line=alongX ? r.front : r.right
    const point=(u,d)=>alongX ? [u,line-d] : [line-d,u]
    window: for (let n=1;n<=count;n++) {
      const centre=l+Math.round(w*n/(count+1))
      const y=v.roof(...point(centre,1))
      if (y+4>v.ridge) continue
      const walls=[]
      for (let k=-2;k<=2;k++) for (let d=0;d<=6;d++) {
        const [x,z]=point(centre+k,d),c=at(x,z)
        const level=y+4-Math.abs(k)
        if (c?.v!==v || v.roof(...point(centre+k,1))!==y) continue window
        if (c.y>=level) {
          if (!d) continue window
          break
        }
        walls.push({x,z,k,d,bottom:c.y,level})
      }
      for (const {x,z,k,d,bottom,level} of walls) {
        if (d && Math.abs(k)<2) {
          const pane=d===1 && !k
          post(x,z,bottom,level-1,pane ? 'glass' : Math.abs(k)===1 ? p.beam : p.wall)
        }
        post(x,z,level-1,level,d ? k ? p.roof : p.cap : p.trim)
      }
    }
  }
}

// Exposed plaster triangles get a king post, tie beam and rafters.
// Test the actual outer column so a lower gable cannot pierce a wing.
export function gableFrame ({volumes,at,put,post,p,building}) {
  for (const v of volumes) {
    if (v.shape==='flat' || v.shape==='hip') continue
    const {walls:r,alongX:x,eave}=v
    const lo=x?r.back:r.left,hi=x?r.front:r.right, mid=(lo+hi)/2
    for (const face of x?[r.left,r.right]:[r.back,r.front]) {
      for (let u=lo;u<=hi;u++) {
        const a=x?face:u, b=x?u:face
        const c=at(a,b)
        if (c?.v!==v || !c.outer || c.y<=eave+1) continue
        const y=c.y-1,reach=Math.abs(u-mid)
        const beam=building==='keep' ? p.base : p.beam
        put(a,eave,b,beam)
        put(a,y,b,p.trim)
        if (!reach || reach%5===0) post(a,b,eave,y,beam)
        else if (reach===2 && y>=eave+4) post(a,b,eave+1,eave+2,'glass')
        if (y>=eave+6) put(a,eave+4,b,beam)
      }
    }
  }
}

export function gabledEntry ({put,post,slab,roof},p,{x,z,radius},building,random) {
  const hall=building==='hall',stone=building==='keep'
  const r=hall && radius>=5 ? 3 : 2
  const front=z+(hall ? 4 : 2+Math.floor(random(x,z,692)*2))
  const deck=box(x-r,x+r,z+1,front)
  slab(deck,0,stone ? p.base : 'oakPlanks')
  slab(box(x-1,x+1,z+1,z+7),0,'stoneBrick')
  for (const sign of [-1,1]) {
    const u=x+sign*r
    post(u,front,0,1,p.base)
    post(u,front,2,5,stone ? p.base : p.beam)
    post(x+sign*2,z,1,5,p.beam)
    put(u,3,front+1,'lantern')
    put(x+sign,4,z,p.trim)
    if (hall) {
      post(u,front-2,1,5,p.beam)
      for (let w=z+1;w<=front;w++) put(u,1,w,p.trim)
    }
    if (!stone) {
      post(u+sign,front-1,0,1,'leaves')
      put(u+sign,0,front,p.plant)
    }
  }
  const bounds=box(x-r-1,x+r+1,z+1,front+1)
  const level=(a,b)=>within(bounds,a,b) ? 5+r+1-Math.abs(a-x) : 0
  roof(bounds,level,p.roof)
  for (let a=bounds.left;a<=bounds.right;a++) {
    const y=level(a,front)
    post(a,front,5,y-1,a===x ? p.beam : p.wall)
    put(a,5,front,p.beam)
    post(a,front+1,y-1,y,p.trim)
  }
  for (let b=z+1;b<=front;b++) put(x,level(x,b),b,p.cap)
}
