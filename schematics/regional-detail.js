// Local building crafts. Keep the learned footprints clear of scenery.
// Treatments use the highest exposed column so an annex cannot decorate
// the middle of an adjoining wall.
import {box,tiles} from './construction.js'

// Stone piers in the lamp city, copper pipes at the kilns. Alternate a tall
// arched opening with paired lights or a deep gallery, measured from the
// real floor. Glass admits the lamplight from the rooms behind it.
export function towerBay ({left,right,col,p,base,rise,line,random,side,land}) {
  const width=right-left, centre=Math.floor((left+right)/2), head=rise-1
  const pick=random(centre+side*73,line,621+base)
  const kiln=land==='kiln'
  const gallery=base && width>=5 && pick<.38
  for (const u of [left,right]) {
    col(u,0,1,head,p.beam)
    col(u,1,0,kiln || !base ? head : 0,p.base)
    col(u,1,head,head,p.trim)
    if (kiln) {
      col(u,1,1,head-1,'copper')
      if (head>=5) col(u,1,3,3,p.beam)
    }
  }
  if (width<3) return
  for (let u=left+1;u<right;u++) {
    const edge=Math.min(u-left,right-u)
    if (!base || gallery) col(u,1,head-(edge===1?1:0),head,p.beam)
    if (gallery) {
      col(u,1,0,0,p.trim)
      col(u,2,0,0,p.beam)
      if (edge===1 || u===centre) col(u,2,1,1,edge===1?p.cap:p.trim)
    }
  }
  const pair=width>=6 && pick>(kiln ? .25 : .52)
  for (const a of pair?[left+2,right-2]:[centre]) {
    const wide=!pair && width>=5 && rise>=5 ? 1 : 0
    const sill=kiln && base ? 0 : 1
    for (let u=a-wide;u<=a+wide;u++) {
      const lintel=head-Math.abs(u-a)
      col(u,0,sill+1,lintel-1,'glass')
      col(u,0,lintel,lintel,p.trim)
      col(u,1,sill,sill,p.beam)
      if (kiln && !base && pick<.5 && u===a) col(u,0,2,2,'magma')
    }
    if (width>=5 && !pair) col(a,1,head,head,p.cap)
  }
}

export function masonryBay ({left,right,base,rise,floor,col,p,random,line,side,building}) {
  const city=building==='city', tower=building==='keep'
  const desert=building==='mesa' || building==='terrace'
  const span=right-left, centre=Math.floor((left+right)/2)
  const pick=random(centre+side*73,line,621+base)
  const gallery=desert && !base && span>=5 && (side===2 || random(side,line,640)<.45)
  const head=rise-1,sill=rise>=8 ? 2 : 1
  for (const u of [left,right]) {
    col(u,0,1,head,p.beam)
    if (tower || city || !base) {
      col(u,1,0,tower || city ? head : 2,p.base)
      if (city && floor%2===0) col(u,1,3,3,'aquaLamp')
    }
  }
  if (span<4) return
  const wide=!tower && rise>4 && span>=6 && pick>.37
  const offset=wide ? 1 : 0
  if (pick>.18 || !base) {
    for (let u=centre-offset;u<=centre+offset;u++) {
      col(u,0,sill+1,head-1-Math.abs(u-centre),city && pick>.6 ? 'aquaLamp' : 'glass')
      col(u,1,sill,sill,p.cap)
    }
    if (desert && !gallery && span>=5 && pick>.56) {
      for (let u=centre-offset-1;u<=centre+offset+1;u++) {
        col(u,1,head,head,p.beam)
        col(u,2,head,head,p.trim)
      }
    }
  }
  // A continuous shaded walk on the street. The roof rests on beams
  // across the whole bay. Step the spring of each arch out from the post.
  if (gallery) {
    const clay=building==='mesa'
    for (let u=left;u<=right;u++) {
      const edge=Math.min(u-left,right-u)
      for (let d=1;d<=3;d++) {
        col(u,d,0,0,p.base)
        col(u,d,head,head,clay ? p.beam : p.wall)
      }
      col(u,3,rise,rise,p.trim)
      if (!edge) {
        col(u,3,1,head-1,clay ? p.beam : p.wall)
        col(u,3,1,1,p.base)
      } else if (edge===1) col(u,3,head-1,head-1,clay ? p.beam : p.wall)
    }
    if (pick>.45) col(centre,2,head-1,head-1,'lantern')
    if (pick<.25) col(right-1,1,1,1,'barrel')
  }
  if (city && base && (floor+line)%2===0 || building==='mesa' && base && pick>.5) {
    for (let u=left;u<=right;u++) {
      col(u,1,0,0,p.cap)
      col(u,2,0,0,p.beam)
      if ((u-left)%3===0) col(u,2,1,1,p.trim)
    }
  }
}

export function portico ({p,entry,put,post,slab,building,rise}) {
  const {x,z,radius}=entry
  const city=building==='city', forge=building==='forge'
  const r=Math.min(radius-1,building==='mesa' ? 6 : 4)
  const deck=box(x-r,x+r,z+1,z+3)
  slab(deck,0,p.base)
  slab(box(x-1,x+1,z+1,z+7),0,p.base)
  const head=Math.max(5,rise-1)
  slab(deck,head,p.beam)
  for (let u=x-r;u<=x+r;u++) {
    put(u,head,z+4,Math.abs(x-u)%3 ? p.trim : p.cap)
    if (city || forge) put(u,head+1,z+3,p.trim)
  }
  for (const sign of [-1,1]) {
    const a=x+r*sign
    post(a,z+3,1,head-1,p.beam)
    post(x+sign*2,z,1,head,p.base)
    put(a,3,z+4,city ? 'aquaLamp' : 'lantern')
    put(a,1,z+3,p.cap)
    if (forge) {
      for (let u=0;u<=2;u++) {
        const w=a+sign*(1+u)
        post(w,z+2,0,3,'basalt')
        post(w,z+3,0,3,'basalt')
        put(w,4,z+3,'copper')
        if (u===1) {
          put(w,1,z+3,'magma')
          put(w,2,z+3,'furnaceOn')
        }
      }
    }
  }
}

export function localFeatures ({volumes,columns,at,height,put,post,p,entry,land,building,random,levels}) {
  if (building==='keep') {
    // Reinforce projecting corners. Heraldic bands break up the long
    // vertical runs of limestone without covering the arrow slits.
    const cloth=random(0,0,874)<.5 ? 'ruby' : 'blue'
    for (const {x,z,y,corner,v} of columns.values()) {
      if (!corner) continue
      const a=at(x+1,z) ? -1 : 1,b=at(x,z+1) ? -1 : 1
      const h=Math.min(y,v.eave)
      post(x+a,z+b,0,h,p.base)
      for (const [u,w] of [[x+2*a,z+b],[x+a,z+2*b]]) {
        if (height(u,w)) continue
        post(u,w,0,3,p.beam)
        post(u,w,4,h-2,p.base)
        put(u,h-1,w,p.trim)
      }
      if (b===1 && h>=12) {
        post(x+a,z+2*b,h-7,h-3,cloth)
        put(x+a,h-5,z+2*b,'gold')
      }
      if (v.shape==='flat') {
        post(x+a,z+b,h,h+3,p.base)
        for (const [u,w] of [[x+a,z],[x,z+b]]) post(u,w,h,h+2,p.base)
      }
    }
  }
  if (building==='shrine' || building==='lodge') {
    const temple=building==='shrine'
    // A lower roof at every storey. Bend the outside corners upward
    // along both edges and hang a light below the tip.
    for (const c of columns.values()) {
      if (!c.outer) continue
      const {x,z,v}=c
      for (let k=1;levels[k]<v.eave-1;k++) {
        const y=levels[k]+1
        for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          if (at(x+a,z+b)) continue
          for (let i=1;i<=3;i++) {
            const u=x+a*i,w=z+b*i
            if (height(u,w)>=y-2) break
            const h=y+2-Math.floor(i/2)
            post(u,w,h-1,h,i===3 ? p.cap : p.roof)
          }
        }
      }
      if (c.corner) post(x,z,0,v.eave,p.beam)
    }
    if (temple) for (const v of volumes) {
      const r=v.walls
      for (const a of [-1,1]) for (const b of [-1,1]) {
        const x=a>0 ? r.right : r.left, z=b>0 ? r.front : r.back
        if (at(x,z)?.v!==v || !at(x,z).corner) continue
        for (let k=levels.indexOf(v.eave-1);k>0;k--) {
          const y=levels[k]+1
          for (let i=0;i<=3;i++) for (let j=0;j<=3;j++) {
            const u=x+a*i,w=z+b*j
            if (i+j<2 || height(u,w)>=y-1) continue
            const h=y+(i+j>=5 ? 2 : 1)
            post(u,w,h-1,h,i+j===6 ? p.cap : p.roof)
          }
          put(x+3*a,y,z+3*b,'lantern')
        }
      }
    }
  }
  if (building==='terrace' || building==='mesa' || building==='city') {
    // One shaded roof garden or beacon on the highest uninterrupted
    // terrace. Use a patch fully supported by that terrace.
    const v=volumes.reduce((a,b)=>a.eave>=b.eave ? a : b)
    const top=v.eave
    const patches=[]
    for (const [x,z] of tiles(v.walls)) {
      if (x%3 || z%3) continue
      const deck=box(x-2,x+2,z-2,z+2)
      if ([...tiles(deck)].every(([u,w])=>height(u,w)===top)) patches.push([x,z])
    }
    if (patches.length) {
      const [x,z]=patches[Math.floor(random(31,66,712)*patches.length)]
      const city=building==='city'
      if (land==='kiln') {
        // The flue of a stepped kiln has an open throat and copper hoops.
        const high=top+(random(x,z,719)<.5 ? 5 : 7)
        for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++) {
          if (!a && !b) continue
          post(x+a,z+b,top+1,high,'basalt')
          for (const h of [top+2,high-1]) put(x+a,h,z+b,'copper')
        }
        post(x,z,top+1,high-1,'magma')
        for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) put(x+a,high-2,z+b,'magma')
        return
      }
      if (city && land==='lamps') {
        // Some roofs keep the old battlements. The others end in a
        // stepped spire or a lantern house. Light the cage just once.
        const tall=top>=16, pick=random(x,z,715)
        if (pick<.3) {
          for (const a of [-2,2]) for (const b of [-2,2]) {
            post(x+a,z+b,top+1,top+2,p.beam)
            put(x+a,top+3,z+b,p.cap)
          }
          post(x,z,top+1,top+2,p.trim)
          put(x,top+3,z,'aquaLamp')
          if (tall) post(x,z,top+4,top+5,'crystal')
          return
        }
        const h=top+(tall ? 4 : 2)
        for (const a of [-1,1]) for (const b of [-1,1]) post(x+a,z+b,top+1,h,p.beam)
        for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) post(x+a,z+b,top+1,h,'glass')
        post(x,z,top+1,h-1,p.trim)
        put(x,h,z,'aquaLamp')
        const hip=pick<.68
        for (let u=-2;u<=2;u++) for (let w=-2;w<=2;w++) {
          const step=hip ? Math.max(Math.abs(u),Math.abs(w)) : Math.abs(u)
          post(x+u,z+w,h+1,h+3-step,step ? p.roof : p.cap)
        }
        if (tall && hip) {
          put(x,h+4,z,p.cap)
          put(x,h+5,z,'crystal')
        }
        return
      }
      for (const i of [-2,2]) for (const j of [-2,2]) post(x+i,z+j,top+1,top+4,p.beam)
      for (const [u,w] of tiles(box(x-2,x+2,z-2,z+2))) put(u,top+5,w,(u-x)%2?p.trim:p.cap)
      if (city) {
        post(x, z,top+1,top+4,'aquaLamp')
        post(x, z,top+6,top+9,'crystal')
      } else {
        put(x,top+4,z,'lantern')
        put(x-1,top+1,z-1,'barrel')
      }
    }
  }
  if (land==='steppe' || land==='giants') {
    for (const sign of [-1,1]) {
      const x=entry.x+sign*4,z=entry.z+1
      const y=land==='steppe' ? 11 : 8
      post(x,z,0,y,p.beam)
      if (land==='steppe') {
        post(x+sign,z,y-3,y-1,sign<0 ? 'ruby' : 'blue')
        put(x,y,z,'gold')
      } else {
        put(x,4,z+1,'lantern')
        post(x,z+1,0,2,p.base)
      }
    }
  }
}

export function chimney ({flues,put,post,building,random}) {
  if (!flues.length) return
  const primary=flues[Math.floor(random(0,1,178)*flues.length)]
  const forge=building==='forge', cold=building==='snow'
  if (!forge && !cold) {
    const {x,z,y}=primary
    post(x,z,y-1,y+3,'stoneBrick')
    put(x,y+4,z,'slateBrick')
    return
  }
  const stacks=[primary]
  if (forge) {
    const second=flues.find(c=>Math.hypot(c.x-primary.x,c.z-primary.z)>=8)
    if (second) stacks.push(second)
  }
  for (const [i,{x,z,y}] of stacks.entries()) {
    const cap=Math.min(46,y+(cold ? 6 : i ? 9 : 14))
    for (let u=x;u<=x+1;u++) for (let w=z;w<=z+1;w++) {
      post(u,w,y-2,cap,forge ? 'basalt' : 'stoneBrick')
      if (forge) for (let h=cap-2;h>=y+2;h-=4) put(u,h,w,'copper')
      put(u,cap,w,forge ? 'redBrick' : 'slateBrick')
    }
  }
}
