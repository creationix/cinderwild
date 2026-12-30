import { stairRotation } from '../libs/orientation.js'
import { box, construction, disc, gable, grow, rim, tiles, within } from './construction.js'

export function * windmill (pick,p,explore) {
  const { put,post,roof,stage } = construction()
  const base=pick(4,6,2), height=pick(10,16,3), hub=height
  const radius=y=>base-Math.floor(y/6)
  const bounds=box(-base,base,-base,base)
  for (const [x,z] of tiles(bounds)) if (disc(x,z,base)) put(x,0,z,p.base)
  for (let z=base;z<=base+3;z++) put(0,0,z,p.trim)
  yield stage('Circular mill foundation')
  for (let y=1;y<=height;y++) {
    const r=radius(y), inside=(x,z)=>disc(x,z,r)
    for (const [x,z] of tiles(bounds)) {
      if (!inside(x,z) || !rim(inside,x,z) || x===0 && z===base && y<=3) continue
      const window=(x===-r && z===0 || z===-r && Math.abs(x)<=1) && (y===4 || y===5 || y===9)
      put(x,y,z,window ? 'glass' : y%6===0 ? p.trim : y<=2 ? p.base : p.wall)
    }
  }
  put(1,1,1,'barrel')
  put(-1,1,0,'loom')
  put(0,3,base+1,'lantern')
  yield stage('Tapered mill body')
  const cap=radius(height)+1, slope=pick(9,17,4)/10
  const level=(x,z)=>disc(x,z,cap) ? height+1+Math.max(0,Math.floor((cap-Math.hypot(x,z))*slope)) : 0
  roof(box(-cap,cap,-cap,cap),level,p.roof)
  yield stage('Conical mill roof')

  const reach=pick(6,explore ? 9 : 7,5), sailZ=base+3, slant=pick(0,1,6), cloth=pick(0,1,7) ? 'limestone' : 'quartz'
  const arms=slant ? [[1,1],[-1,1],[-1,-1],[1,-1]] : [[1,0],[0,1],[-1,0],[0,-1]]
  for (let z=radius(hub);z<=sailZ;z++) put(0,hub,z,p.beam)
  for (const [dx,dy] of arms) for (let n=1;n<=reach;n++) {
    const x=dx*n, y=hub+dy*n
    put(x,y,sailZ,p.beam)
    const width=n>=reach-1 ? 1 : slant ? 1 : 2
    if (n>=3) for (let i=1;i<=width;i++) put(x-dy*i,y+dx*i,sailZ,cloth)
  }
  put(0,hub,sailZ+1,p.trim)
  yield stage('Axle and four sails')
}

export function * shrine (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const w=pick(5,8,2), l=pick(4,7,3), stories=pick(1,explore ? 3 : 2,4), roofKind=pick(0,1,5) ? 'jadeTile' : 'clayTile'
  const terrace=box(-w,w,-l,l), stone=pick(0,1,6) ? 'limestone' : 'stoneBrick'
  slab(grow(terrace),0,stone)
  slab(terrace,1,p.trim)
  slab(box(-w+1,w-1,-l+1,l-1),2,stone)
  for (let i=-2;i<=2;i++) for (let n=0;n<=2;n++) {
    put(i,n,l+3-n,'stair',stairRotation(0,-1))
    post(i,l+3-n,0,n-1,p.base)
  }
  yield stage('Raised terraces and entry stair')
  for (const x of [-w+2,w-2]) for (const z of [-l+2,0,l-2]) {
    post(x,z,3,7,p.beam)
    put(x,3,z,p.trim)
    put(x,7,z,p.trim)
  }
  for (const z of [-l+2,l-2]) for (let x=-w+2;x<=w-2;x++) put(x,7,z,p.beam)
  for (const x of [-w+2,w-2]) for (let z=-l+2;z<=l-2;z++) put(x,7,z,p.beam)
  for (let x=-2;x<=2;x++) put(x,3,-l+2,p.trim)
  put(0,4,-l+2,'crystal')
  yield stage('Columned sanctuary')
  for (let tier=0;tier<stories;tier++) {
    const a=Math.max(2,w-2*tier), b=Math.max(2,l-2*tier), floor=8+tier*4
    const bounds=box(-a,a,-b,b)
    const level=(x,z)=>{
      if (!within(bounds,x,z)) return 0
      const inset=Math.min(a-Math.abs(x),b-Math.abs(z))
      const corner=Math.abs(x)===a && Math.abs(z)===b
      return floor+(corner ? 1 : Math.min(2,inset))
    }
    if (tier) for (const x of [-a+1,a-1]) for (const z of [-b+1,b-1]) post(x,z,floor-3,floor-1,p.beam)
    roof(bounds,level,roofKind)
    yield stage(tier ? 'Upper shrine roof' : 'Curved eaves')
  }
  const top=8+(stories-1)*4+3
  put(0,top,0,'copper')
  put(0,top+1,0,'lantern')
  for (const x of [-w+2,w-2]) put(x,6,l-1,'lantern')
  yield stage('Finial and lanterns')
}

export function * market (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const bays=pick(3,explore ? 6 : 4,2), width=pick(3,4,3), depth=pick(3,5,4), joined=!!pick(0,1,5)
  const length=Math.floor(bays*width/2), span=box(-length,bays*width-length,-depth-3,depth+3)
  const colors=['redBrick','clayTile','jadeTile','slateTile','quartz','hay']
  for (const [x,z] of tiles(span)) put(x,0,z,Math.abs(z)<=2 ? p.trim : p.floor)
  yield stage('Market square and center aisle')
  for (const sign of [-1,1]) for (let bay=0;bay<=bays;bay++) {
    const x=-length+bay*width
    for (const z of [sign*3,sign*(depth+2)]) post(x,z,1,4,p.beam)
    for (let z=3;z<=depth+2;z++) put(x,4,sign*z,p.beam)
  }
  yield stage('Open timber arcades')
  if (joined) roof(grow(span),gable(grow(span),5,.65,true),p.roof)
  for (const sign of [-1,1]) for (let bay=0;bay<bays;bay++) {
    const x=-length+bay*width, shade=colors[(pick(0,colors.length-1,6)+bay+(sign>0 ? 2 : 0))%colors.length]
    for (let n=0;n<width;n++) {
      if (!joined) for (let z=2;z<=depth+3;z++) put(x+n,z>3 && z<depth+2 ? 5 : 4,sign*z,shade)
      if (n>0) put(x+n,1,sign*4,p.wall)
    }
    put(x+1,2,sign*4,bay%2===0 ? 'pumpkin' : 'barrelOpen')
    put(x+2,3,sign*3,'lantern')
  }
  if (joined) {
    const gables=grow(span)
    for (const [x,z] of tiles(gables)) if (Math.abs(z)===gables.front && (x+length)%2===0) put(x,5,z,p.trim)
  }
  yield stage(joined ? 'Covered market and stalls' : 'Striped stall awnings')
}

export function * gatehouse (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const g=pick(2,3,2), r=pick(3,4,3), height=pick(10,15,4), offset=g+r+1, round=!!pick(0,1,5), cap=explore && pick(0,1,6)
  const stone=pick(0,1,7) ? 'stoneBrick' : p.base
  slab(box(-g,g,-r-3,r+4),0,p.trim)
  for (const center of [-offset,offset]) for (const [x,z] of tiles(box(-r,r,-r,r))) {
    if (!round || disc(x,z,r)) put(center+x,0,z,stone)
  }
  yield stage('Road and tower footings')
  const inner=offset-r
  for (let z=-2;z<=2;z++) for (let x=-inner;x<=inner;x++) {
    const arch=6-Math.max(0,Math.abs(x)-1)
    for (let y=1;y<=8;y++) if (Math.abs(x)>g || y>=arch) put(x,y,z,y===arch ? p.trim : stone)
  }
  for (const center of [-offset,offset]) {
    const inside=(x,z)=>round ? disc(x,z,r) : Math.max(Math.abs(x),Math.abs(z))<=r
    for (const [x,z] of tiles(box(-r,r,-r,r))) {
      if (!inside(x,z) || !rim(inside,x,z)) continue
      for (let y=1;y<height;y++) {
        if (z===r && x===0 && y<=2 || z===0 && x===-Math.sign(center)*r && y>=9 && y<=10) continue
        const slit=(x===0 || z===0) && y>=6 && y%5<2
        put(center+x,y,z,slit ? 'glass' : y===4 || y===height-2 ? p.trim : stone)
      }
    }
  }
  yield stage('Arched gate and flanking towers')
  for (let x=-inner;x<=inner;x++) for (const z of [-2,2]) if (x%2===0) post(x,z,9,10,stone)
  for (const center of [-offset,offset]) {
    const a=r+1
    const bounds=box(center-a,center+a,-a,a), inside=(x,z)=>round ? disc(x-center,z,a) : within(bounds,x,z)
    for (const [x,z] of tiles(bounds)) {
      if (!inside(x,z) || x===center && z===0) continue
      put(x,height,z,stone)
      if (rim(inside,x,z) && (cap || (x+z)%2===0)) post(x,z,height+1,height+2,cap ? p.beam : p.trim)
    }
    if (cap) roof(bounds,gable(bounds,height+3,1.3),p.roof)
    put(center,3,r+1,'lantern')
  }
  yield stage(cap ? 'Roofed guard towers' : 'Parapets and gate lamps')
}

export function * roundhouse (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const r=pick(4,8,2), tall=pick(3,5,3), lean=pick(0,1,4) ? 1 : -1
  const porch=pick(2,4,5), steep=pick(5,explore ? 14 : 10,6)/10, bulb=explore && pick(0,1,7)
  const bounds=box(-r,r,-r,r), inside=(x,z)=>disc(x,z,r)
  for (const [x,z] of tiles(bounds)) if (inside(x,z)) put(x,0,z,rim(inside,x,z) ? p.base : p.floor)
  slab(box(-1,1,r,r+porch),0,p.base)
  yield stage('Round footing and threshold')
  for (const [x,z] of tiles(bounds)) {
    if (!inside(x,z) || !rim(inside,x,z)) continue
    const front=z>0 && Math.abs(x)<=1, timber=(x+z)%4===0 || front
    for (let y=1;y<=tall;y++) {
      if (front && y<=2) continue
      const window=!timber && y===2 && (z===-r || x===-r || x===r)
      put(x,y,z,window ? 'glass' : timber ? p.beam : y===1 ? p.trim : p.wall)
    }
  }
  for (const x of [-2,2]) post(x,r+porch,0,2,p.beam)
  yield stage('Curved walls and porch posts')
  const eaves=r+(bulb ? 2 : 1)
  const level=(x,z)=>{
    if (!disc(x,z,eaves)) return 0
    const inset=Math.max(0,eaves-Math.floor(Math.hypot(x,z)))
    return tall+1+Math.floor(inset*steep*(bulb ? .65+inset/eaves*.45 : 1))
  }
  roof(box(-eaves,eaves,-eaves,eaves),level,p.roof)
  slab(box(-2,2,r+1,r+porch),3,p.roof)
  yield stage(bulb ? 'Swept roof and porch' : 'Conical roof and porch')
  const x=lean*2, z=-1
  put(x,1,z,'furnaceOn')
  post(x,z,2,level(x,z)+1,p.base)
  put(x,level(x,z)+2,z,p.trim)
  put(1,2,r+porch,'lantern')
  yield stage('Chimney and entry lamp')
}
