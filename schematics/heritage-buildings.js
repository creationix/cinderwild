import { stairRotation } from '../libs/orientation.js'
import { box, construction, disc, gable, grow, rim, sides, tiles, within } from './construction.js'

export function * coveredBridge (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const span=pick(10,explore ? 19 : 15,2), w=pick(2,4,3), deck=pick(3,5,4), height=pick(4,6,5)
  const bay=pick(4,6,6), clad=pick(0,1,7), arch=pick(0,1,8)
  const stone=pick(0,1,9) ? 'stoneBrick' : p.base
  slab(box(-span,span,-w,w),deck,p.floor)
  for (const end of [-1,1]) {
    for (let x=span-2;x<=span+1;x++) for (let z=-w-1;z<=w+1;z++) post(x*end,z,0,deck-1,stone)
    for (let y=0;y<deck;y++) for (let z=-w+1;z<w;z++) {
      const x=end*(span+deck-y)
      post(x,z,0,y-1,stone)
      put(x,y,z,'stair',stairRotation(-end,0))
    }
  }
  if (explore && pick(0,1,10)) for (const [x,z] of tiles(box(-1,1,-w,w))) post(x,z,0,deck-1,p.trim)
  yield stage('Deck, approach stairs and stone abutments')

  for (const z of [-w,w]) for (let x=-span;x<=span;x++) {
    put(x,deck+1,z,p.beam)
    put(x,deck+height,z,p.beam)
    const start=-span+Math.floor((x+span)/bay)*bay, end=Math.min(span,start+bay)
    const rise=Math.round((x-start)/Math.max(1,end-start)*(height-2))
    if (clad) post(x,z,deck+2,deck+3,p.wall)
    if (x===span || x===start) post(x,z,deck+1,deck+height,p.beam)
    else {
      put(x,deck+1+rise,z,p.beam)
      if (arch) put(x,deck+height-1-rise,z,p.beam)
    }
    if (arch) put(x,deck+1+Math.floor((height-2)*(1-(x/span)**2)),z,p.trim)
  }
  for (const x of [-span,span]) {
    for (let z=-w;z<=w;z++) put(x,deck+height,z,p.beam)
    put(x,deck+height-1,0,'lantern')
  }
  yield stage('Trusses and clear portals')
  const eaves=grow(box(-span,span,-w,w)), level=gable(eaves,deck+height+1,pick(7,12,11)/10,true)
  roof(eaves,level,p.roof)
  for (const x of [eaves.left,eaves.right]) for (let z=eaves.back;z<=eaves.front;z++) put(x,level(x,z),z,p.trim)
  yield stage('Gabled canopy')
}

export function * watermill (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const length=pick(4,7,2), radius=pick(3,5,3), w=pick(5,8,4), wheelZ=pick(-2,1,5), wheelX=4
  const hub=radius+1, floor=1, walls=box(-w,1,-length,length), eaves=grow(walls)
  const high=explore && pick(0,1,6), level=gable(eaves,hub+2,pick(7,12,7)/10,true)
  slab(walls,0,p.base)
  slab(walls,floor,p.floor)
  for (let z=length+1;z<=length+3;z++) put(-2,0,z,p.trim)
  put(-2,0,length+1,'stair',stairRotation(0,-1))
  for (let z=-length-3;z<=length+2;z++) for (const x of [2,6]) put(x,0,z,p.trim)
  yield stage('Mill foundation and stone channel')

  for (const [x,z] of tiles(walls)) {
    if (x!==walls.left && x!==walls.right && z!==walls.back && z!==walls.front) continue
    const corner=(x===walls.left || x===walls.right) && Math.abs(z)===length
    for (let y=floor+1;y<level(x,z);y++) {
      if (z===length && x===-2 && y<=floor+2) continue
      const window=(z===length && x<=-4 || x===walls.left && z%4===0) && y===floor+2
      put(x,y,z,window ? 'glass' : y===floor+1 ? p.base : corner || y===floor+3 ? p.beam : p.wall)
    }
  }
  roof(eaves,level,p.roof)
  put(-w+1,floor+1,-length+1,'hay')
  put(-w+2,floor+1,-length+1,'barrel')
  put(-w+1,floor+1,-length+2,'craftingTable')
  put(-2,floor+3,length+1,'lantern')
  yield stage('Millhouse and work floor')

  for (const [a,b] of tiles(box(-radius,radius,-radius,radius))) {
    if (!disc(a,b,radius)) continue
    const ring=!disc(a,b,radius-1), spoke=a===0 || b===0 || high && Math.abs(a)===Math.abs(b)
    if (ring || spoke) put(wheelX,hub+a,wheelZ+b,ring ? p.beam : p.floor)
    if (ring && (Math.abs(a)===radius || Math.abs(b)===radius)) put(wheelX+1,hub+a,wheelZ+b,p.wall)
  }
  for (let x=1;x<=wheelX+1;x++) put(x,hub,wheelZ,p.beam)
  const inlet=high ? hub+radius+1 : 2, tip=high ? wheelZ-1 : wheelZ-radius-1
  for (let z=-length-5;z<=tip;z++) {
    for (const x of [wheelX-1,wheelX,wheelX+1]) put(x,inlet,z,p.floor)
    for (const x of [wheelX-1,wheelX+1]) put(x,inlet+1,z,p.beam)
    if ((z+length+5)%4===0) for (const x of [wheelX-1,wheelX+1]) post(x,z,0,inlet-1,p.beam)
  }
  yield stage(high ? 'Overshot wheel and raised flume' : 'Wheel and low feed race')
}

export function * glasshouse (pick,p,explore) {
  const { put,slab,post,stage } = construction()
  const w=pick(4,7,2), l=pick(5,9,3), bay=pick(3,5,4), height=pick(6,10,5), annex=explore && pick(0,1,6)
  const frame=pick(0,1,7) ? 'patina' : p.beam, skirt=pick(0,1,8) ? 'redBrick' : p.base
  const main=box(-w,w,-l,l), wings=annex ? [box(-w-5,-w+2,-3,3),box(w-2,w+5,-3,3)] : []
  const wingRoofs=wings.map(side=>gable(grow(side),4,.55,true))
  const bounds=grow(box(main.left-(annex ? 5 : 0),main.right+(annex ? 5 : 0),-l,l))
  const cap=grow(main), radius=w+1
  const level=(x,z)=>{
    const vault=within(cap,x,z) ? 4+Math.floor(height*Math.sqrt(1-(x/radius)**2)) : 0
    return Math.max(vault,...wingRoofs.map(roof=>roof(x,z)))
  }
  const inside=(x,z)=>within(main,x,z) || wings.some(side=>within(side,x,z))
  const rib=z=>z===bounds.back || z===bounds.front || (z+l)%bay===0
  for (const [x,z] of tiles(bounds)) if (inside(x,z)) put(x,0,z,Math.abs(x)<=1 ? p.trim : p.floor)
  slab(box(-1,1,l+1,l+2),0,p.trim)
  yield stage('Plinth and central aisle')
  for (const [x,z] of tiles(bounds)) {
    if (!inside(x,z) || !rim(inside,x,z)) continue
    const front=Math.abs(z)===l, frameBay=front ? Math.abs(x)%bay===0 : rib(z)
    for (let y=1;y<level(x,z);y++) {
      if (z===l && Math.abs(x)<=1 && y<=3) continue
      put(x,y,z,y===1 ? skirt : frameBay || y===3 ? frame : 'glass')
    }
  }
  yield stage('Tall panes and end frames')
  for (const [x,z] of tiles(bounds)) {
    const top=level(x,z)
    if (!top) continue
    const bottom=Math.min(top,...sides.map(([dx,dz])=>level(x+dx,z+dz) || top))
    post(x,z,bottom,top,rib(z) || x===0 ? frame : 'glass')
  }
  yield stage('Ribbed glass vault')
  const plants=['leaves','blossom','cactus','amberLeaves']
  for (const x of [-w+2,w-2]) for (let z=-l+2;z<l-2;z++) {
    put(x,1,z,skirt)
    if ((z+l)%2===0) post(x,z,2,pick(2,3,50+z*x+90),plants[pick(0,3,100+x*x+z)])
  }
  for (let z=-l+2;z<l;z+=bay) {
    const top=level(0,z)
    put(0,top-1,z,frame)
    put(0,top-2,z,'lantern')
  }
  yield stage('Raised planting beds')
}

export function * lighthouse (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const r=pick(4,6,2), gallery=pick(14,explore ? 24 : 19,3), towerX=3, stripes=pick(0,2,4), cap=pick(0,1,5)
  const taper=y=>r-Math.floor(y*2/gallery), base=box(-r,r,-r,r)
  const stone=pick(0,1,6) ? 'limestone' : 'quartz', stripe=pick(0,1,7) ? 'redBrick' : 'slateBrick'
  const home=box(towerX-r-pick(7,10,8),towerX-r+1,-3,pick(3,5,9))
  const level=gable(grow(home),5,pick(7,13,10)/10,true)
  for (const [x,z] of tiles(base)) if (disc(x,z,r)) put(towerX+x,0,z,p.base)
  slab(home,0,p.floor)
  for (let z=r+1;z<=r+3;z++) put(towerX,0,z,p.trim)
  yield stage('Keeper’s dwelling and tower foundation')

  for (let y=1;y<gallery;y++) {
    const radius=taper(y), inside=(x,z)=>disc(x,z,radius)
    for (const [x,z] of tiles(base)) {
      if (!inside(x,z) || !rim(inside,x,z)) continue
      if (y<=3 && (x===0 && z===radius || z===0 && x===-radius)) continue
      const glass=z===radius && x===0 && y>5 && y%7<2
      const band=stripes===1 ? y%7<2 : stripes===2 && ((y+z*2)%9+9)%9<2 && x>=0
      put(towerX+x,y,z,glass ? 'glass' : band ? stripe : stone)
    }
  }
  const steps=[[-1,1],[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0]]
  for (let y=1;y<gallery;y++) {
    const i=(y-1)%steps.length,[x,z]=steps[i],[nextX,nextZ]=steps[(i+1)%steps.length]
    put(towerX+x,y,z,'stair',stairRotation(nextX-x,nextZ-z))
  }
  for (const [x,z] of tiles(home)) {
    if (!rim((a,b)=>within(home,a,b),x,z)) continue
    for (let y=1;y<level(x,z);y++) {
      if (y<=2 && (x===home.right && z===0 || z===home.front && x===home.left+2)) continue
      const window=z===home.front && (x===home.left+1 || x===home.right-2) && y===2
      put(x,y,z,window ? 'glass' : y===1 ? p.base : p.wall)
    }
  }
  roof(grow(home),level,p.roof)
  put(home.left+2,3,home.front+1,'lantern')
  yield stage('Tapered tower, stair and keeper’s quarters')

  const radius=taper(gallery-1)+2, roomRadius=radius-1, capSize=radius+1
  for (const [x,z] of tiles(box(-radius,radius,-radius,radius))) {
    if (!disc(x,z,radius)) continue
    if (Math.abs(x)>1 || Math.abs(z)>1) put(towerX+x,gallery,z,p.trim)
    if (rim((a,b)=>disc(a,b,radius),x,z) && (x+z)%2===0) put(towerX+x,gallery+1,z,'copper')
    if (disc(x,z,roomRadius) && rim((a,b)=>disc(a,b,roomRadius),x,z)) {
      const jamb=Math.abs(x)===roomRadius && z===0 || Math.abs(z)===roomRadius && x===0
      post(towerX+x,z,gallery+1,gallery+3,jamb ? 'copper' : 'glass')
    }
  }
  put(towerX,gallery+1,0,'gold')
  put(towerX,gallery+2,0,'aquaLamp')
  const lid=(x,z)=>{
    const side=x-towerX
    return disc(side,z,roomRadius+1) ? gallery+4+(cap ? Math.max(0,roomRadius-Math.floor(Math.hypot(side,z))) : 0) : 0
  }
  roof(box(towerX-capSize,towerX+capSize,-capSize,capSize),lid,'patina')
  yield stage('Lantern room and walkaround gallery')
}
