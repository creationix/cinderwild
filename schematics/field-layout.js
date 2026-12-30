// Convert the generated map to connected roof sections. The sampler has
// already decided the outline, heights and local direction of each plane.
// No assumption about a main building, wing count or family is needed.
import { box,tiles } from './construction.js'
import { volume } from './house-geometry.js'
import { storeys } from './storeys.js'

const size=24, cells=size*size
const index=(x,z)=>z*size+x
const block=u=>2*u-size
const sum=(a,b)=>a+b

function region (field) {
  const seen=new Uint8Array(cells)
  let largest=[]
  for (let p=0;p<cells;p++) {
    if (seen[p] || field[p*4]<=0) continue
    const queue=[p]
    seen[p]=1
    for (const i of queue) {
      for (const d of [-1,1,size,-size]) {
        const n=i+d
        if (n<0 || n>=cells || seen[n] || field[n*4]<=0 || Math.abs(n%size-i%size)>1) continue
        seen[n]=1
        queue.push(n)
      }
    }
    if (queue.length>largest.length) largest=queue
  }
  const mask=new Uint8Array(cells)
  for (const p of largest) mask[p]=1
  return mask
}

// Integral images make each candidate rectangle a four-corner lookup.
function integral (values) {
  const stride=size+1, table=new Float64Array(stride*stride)
  for (let z=0;z<size;z++) {
    let row=0
    for (let x=0;x<size;x++) {
      row+=values[index(x,z)]
      table[(z+1)*stride+x+1]=table[z*stride+x+1]+row
    }
  }
  return (l,r,b,f)=>table[(f+1)*stride+r+1]-table[b*stride+r+1]-table[(f+1)*stride+l]+table[b*stride+l]
}

// Cover as much of the predicted shape as possible. Overhangs are free
// later, but unsupported floor space outside the map is expensive here.
function cover (mask) {
  const filled=integral(mask), used=new Uint8Array(cells), list=[]
  while (true) {
    const already=integral(used)
    let score=0, best
    for (let b=0;b<=size-4;b++) for (let f=b+3;f<size;f++) {
      for (let l=0;l<=size-4;l++) for (let r=l+3;r<size;r++) {
        const width=r-l+1, depth=f-b+1, area=width*depth
        const hits=filled(l,r,b,f)
        const overlap=already(l,r,b,f)
        if (hits-overlap<10 || hits<area*.73) continue
        if (list.length && !overlap &&
            !(l && already(l-1,l-1,b,f)>=3 || r+1<size && already(r+1,r+1,b,f)>=3 ||
              b && already(l,r,b-1,b-1)>=3 || f+1<size && already(l,r,f+1,f+1)>=3)) continue
        if (list.length && overlap && overlap<3) continue
        const gain=hits-overlap*.93-3.1*(area-hits)+.4*Math.min(width,depth)
        if (gain>score) { score=gain; best=box(l,r,b,f) }
      }
    }
    if (!best || list.length && score<8) break
    list.push(best)
    for (const [x,z] of tiles(best)) used[index(x,z)]=1
  }
  return { list,used }
}

const profiles=[
  {shape:'flat',alongX:true,pitch:0},
  ...[true,false].flatMap(alongX=>['gable','clipped','hip'].flatMap(shape=>
    [.5,2/3,1,1.25].map(pitch=>({shape,alongX,pitch}))))
]

// Measure the discrepancy between the predicted slopes and each set of
// straight planes. Fit height at the same time. A noisy high spot only
// costs a few blocks and cannot pull the entire ridge up with it.
export const floors={survey:4,house:2,hall:3,keep:4,terrace:2,mesa:3,city:5,snow:2,shrine:3,forge:2,steppe:1,lodge:3}
const stairs=new Set(['terrace','mesa','city'])
function fit (rect,field,mask,building,levels) {
  const {left,right,back,front}=rect
  const walls=box(block(left),block(right+1),block(back),block(front+1))
  const w=right-left+1, d=front-back+1
  const samples=[]
  for (const [x,z] of tiles(rect)) {
    const p=index(x,z)
    if (!mask[p]) continue
    samples.push({
      u:2*Math.min(x-left,right-x)+2, v:2*Math.min(z-back,front-z)+2,
      sx:Math.sign(left+right-2*x),sz:Math.sign(back+front-2*z),
      h:14+24*field[p*4+1],dx:1.4*field[p*4+2],dz:1.4*field[p*4+3]
    })
  }
  let best
  for (const {shape,alongX,pitch} of profiles) {
    const half=(alongX ? d : w)+1
    // Fit only profiles a village carpenter can use. Keep the original
    // objective intact for old links and the measured-roof comparison.
    if (stairs.has(building)) {
      if (pitch) continue
    } else if (building!=='survey') {
      if (pitch && pitch<(building==='forge' || building==='steppe' ? .5 : 2/3)) continue
      if (!pitch && !(building==='keep' && Math.max(w,d)<=10)) continue
      if (building==='snow' && pitch<1.25 || building==='lodge' && pitch<1) continue
      if ((building==='shrine' || building==='steppe') && (shape!=='hip' || pitch>1)) continue
      if (building==='forge' && pitch>1) continue
    }
    const drop=shape==='gable' ? Infinity : shape==='clipped' ? Math.ceil(half*.55) : 0
    const errors=new Array(floors[building]).fill(0)
    let cost=0
    for (const {u,v,sx,sz,h,dx,dz} of samples) {
      const a=u+(alongX ? drop : 0), b=v+(alongX ? 0 : drop)
      const base=h-pitch*Math.min(a,b)
      const gx=a<b ? sx*pitch : a===b ? sx*pitch*.5 : 0
      const gz=b<a ? sz*pitch : b===a ? sz*pitch*.5 : 0
      cost+=Math.min(2.2,(gx-dx)**2+(gz-dz)**2)
      for (let i=0;i<errors.length;i++) {
        const distance=Math.abs(base-1-levels[i+1])
        // Still prefer the closest allowed height when every candidate
        // is more than a storey away from a very tall survey prediction.
        errors[i]+=Math.min(6,distance)*.18
        if (building!=='survey') errors[i]+=Math.max(0,distance-6)*.04
      }
    }
    if (building==='city') errors[0]=errors[1]=Infinity
    if (building!=='survey' || levels.some((y,i)=>y!==6*i))
      while (errors.length && 1+levels[errors.length]+Math.round(half*pitch)>41) errors.pop()
    if (!errors.length) continue
    const error=Math.min(...errors), eave=1+levels[errors.indexOf(error)+1]
    cost+=error
    if (shape==='hip' && (alongX ? w<d : d<w)) continue
    if (eave+Math.round(half*pitch)>41) continue
    // A wide span can be divided at a predicted valley instead of
    // building a single enormous attic. Either bearing can win the fit.
    if (building!=='survey' && pitch) {
      cost+=samples.length*(Math.max(0,half-12)*.09+(pitch===2/3 ? .095 : 0))
    }
    if (!best || cost<best.cost) best={ walls,alongX,eave,pitch,shape,cost }
  }
  return best
}

// Split across a change in ridge or storey height only when both parts
// fit noticeably better. This also handles neighbouring flat terraces.
function divide (rect,field,mask,building,levels) {
  const whole=fit(rect,field,mask,building,levels)
  let parts, budget=whole.cost*.91-6
  for (const [lo,hi] of [['left','right'],['back','front']]) {
    for (let k=rect[lo]+3;k<=rect[hi]-4;k++) {
      const first={ ...rect,[hi]:k }, second={ ...rect,[lo]:k+1 }
      const cost=fit(first,field,mask,building,levels).cost+fit(second,field,mask,building,levels).cost
      if (cost<budget) { budget=cost; parts=[first,second] }
    }
  }
  if (parts) return parts.flatMap(r=>divide(r,field,mask,building,levels))
  const {walls,alongX,eave,pitch,shape}=whole
  return [volume(walls,alongX,eave,pitch,shape)]
}

// Give a level roof an upper room on its largest section. Find the
// highest predicted patch with space for a surrounding terrace.
function terrace (volumes,field,levels) {
  if (volumes.some(v=>v.eave!==volumes[0].eave)) return
  const area=({walls:r})=>(r.right-r.left)*(r.front-r.back)
  const section=volumes.reduce((a,b)=>area(a)>=area(b) ? a : b), r=section.walls
  const w=(r.right-r.left)/2, d=(r.front-r.back)/2
  if (volumes.length===1 && Math.max(w,d)<6) return
  const span=n=>Math.max(4,Math.floor(.58*n))
  const a=span(w), b=span(d)
  let where, best=-Infinity
  for (let i=0;i<=w-a;i++) for (let j=0;j<=d-b;j++) {
    if (w-a>=3 && (!i || i+a===w) || d-b>=3 && (!j || j+b===d)) continue
    let sum=0
    for (let x=i;x<i+a;x++) for (let z=j;z<j+b;z++) {
      const p=index((r.left+size)/2+x,(r.back+size)/2+z)
      sum+=field[p*4+1]
    }
    if (sum<=best) continue
    best=sum
    where=box(r.left+2*i,r.left+2*(i+a),r.back+2*j,r.back+2*(j+b))
  }
  const y=Math.min(section.eave,1+levels.at(-2))
  if (y<section.eave) {
    for (let i=0;i<volumes.length;i++) volumes[i]=volume(volumes[i].walls,true,y,0,'flat')
  }
  volumes.push(volume(where,true,1+levels[levels.indexOf(y-1)+1],0,'flat'))
}

export function surfaceLayout (field,building='survey',land='',{seed,heights='fixed'}={}) {
  if (!Object.hasOwn(floors,building)) throw Error('Invalid building type.')
  if (field.length!==cells*4 || !field.every(Number.isFinite)) throw Error('Invalid generated map.')
  const levels=storeys(seed,floors[building],heights,building)
  const mask=region(field)
  const {list,used}=cover(mask)
  if (!list.length) return
  const volumes=list.flatMap(r=>divide(r,field,mask,building,levels))
  if (stairs.has(building)) terrace(volumes,field,levels)
  const intersection=mask.reduce((n,m,i)=>n+(m && used[i]),0)
  const union=mask.reduce(sum,0)+used.reduce(sum,0)-intersection
  const top=Math.max(...volumes.map(v=>v.eave))-1
  return { volumes,mask,used,overlap:intersection/union,building,land,levels:levels.filter(y=>y<=top) }
}

// Show the decline and rise of the raw roof, before fitting any planes.
// Colours indicate surface directions. The viewer uses ordinary blocks.
export function surfaceBlocks (field) {
  const rows=[]
  for (let i=0;i<cells;i++) if (field[i*4]>0) {
    const x=block(i%size), z=block(Math.floor(i/size))
    const y=Math.max(1,Math.round(14+24*field[i*4+1]))
    const dx=field[i*4+2], dz=field[i*4+3]
    const tile=Math.hypot(dx,dz)<.19 ? 'quartz' : Math.abs(dx)>Math.abs(dz)
      ? dx>0 ? 'clayTile' : 'redRock' : dz>0 ? 'jadeTile' : 'slateTile'
    for (let u=x;u<=x+1;u++) for (let v=z;v<=z+1;v++) rows.push([u,y,v,tile])
  }
  return rows
}
