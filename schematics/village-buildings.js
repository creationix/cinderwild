import { stairRotation } from '../libs/orientation.js'
import { box, construction, disc, gable, grow, rim, tiles, within } from './construction.js'

export function * longhouse (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const w=pick(4,6,2), l=pick(9,14,3), pitch=pick(9,14,4)/10, raised=explore && pick(0,1,5)
  const walls=box(-w,w,-l,l), eaves=grow(walls), level=gable(eaves,4+raised,pitch)
  const bay=pick(3,5,6), door=pick(0,1,7)
  slab(walls,0,p.floor)
  slab(box(-2,2,l+1,l+2),0,p.base)
  yield stage('Long hearth and footings')
  for (const [x,z] of tiles(walls)) {
    const side=Math.abs(x)===w, end=Math.abs(z)===l
    if (!side && !end) continue
    const timber=side && (z+l)%bay===0 || end && (Math.abs(x)===w || Math.abs(x-door)===2)
    for (let y=1;y<level(x,z);y++) {
      if (z===l && Math.abs(x-door)<=1 && y<=3) continue
      const glass=!timber && (side && (z+l)%bay===1 && y===2 || end && x===door && y>=4 && y<=5)
      put(x,y,z,glass ? 'glass' : timber || y===3 ? p.beam : y===1 ? p.base : p.wall)
    }
  }
  for (let z=-l+bay;z<l;z+=bay) {
    for (const x of [-w+1,w-1]) post(x,z,1,4+raised,p.beam)
    for (let x=-w+1;x<w;x++) put(x,4+raised,z,p.beam)
  }
  yield stage('Timber bays')
  roof(eaves,level,p.roof)
  for (const z of [-l-1,l+1]) for (let x=-w-1;x<=w+1;x++) put(x,level(x,z),z,p.trim)
  yield stage('Steep roof and verge boards')
  const hearth=pick(-l+3,0,8)
  for (let z=hearth-1;z<=hearth+1;z++) put(0,1,z,z===hearth ? 'furnaceOn' : p.trim)
  post(0,hearth,2,level(0,hearth)+2,p.base)
  for (let z=-l+2;z<l-2;z+=bay) for (const x of [-w+1,w-1]) put(x,1,z,'barrel')
  put(door,3,l+1,'lantern')
  yield stage('Hearth and furnishings')
}

export function * barn (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const w=pick(5,8,2), l=pick(7,11,3), hitch=pick(0,1,4) ? 1 : -1
  const walls=box(-w,w,-l,l), eaves=grow(walls), siding=pick(0,1,5) ? 'redBrick' : p.wall
  const level=(x,z) => {
    if (!within(eaves,x,z)) return 0
    const inset=w+1-Math.abs(x)
    return 6+Math.min(inset,3)*2+Math.floor(Math.max(0,inset-3)*.6)
  }
  slab(walls,0,p.base)
  slab(box(-2,2,l+1,l+2),0,p.trim)
  yield stage('Barn floor and approach')
  for (const [x,z] of tiles(walls)) {
    const face=Math.abs(z)===l, side=Math.abs(x)===w
    if (!face && !side) continue
    for (let y=1;y<level(x,z);y++) {
      if (z===l && Math.abs(x)<=2 && y<=4) continue
      const window=face && Math.abs(x)<=1 && y>=7 && y<=8 || side && Math.abs(z%5)===2 && y===4
      put(x,y,z,window ? 'glass' : side && face || y===5 ? p.beam : siding)
    }
  }
  for (let z=-l+1;z<=-l+4;z++) for (let x=-w+1;x<w;x++) put(x,4,z,p.floor)
  for (let n=0;n<4;n++) put(w-1,n+1,-l+8-n,'stair',stairRotation(0,-1))
  yield stage('Siding and hayloft')
  roof(eaves,level,p.roof)
  yield stage('Gambrel roof')
  const silo=explore && pick(0,1,6), sx=hitch*(w+5), sz=pick(-l+2,-2,7), cap=pick(8,12,8), r=pick(2,3,9)
  if (silo) {
    for (let z=-r;z<=r;z++) for (let x=-r;x<=r;x++) if (disc(x,z,r)) {
      put(sx+x,0,sz+z,p.base)
      if (rim((a,b)=>disc(a,b,r),x,z)) post(sx+x,sz+z,1,cap,'stoneBrick')
    }
    const lid=(x,z)=>disc(x-sx,z-sz,r+1) ? cap+1+Math.max(0,r-Math.floor(Math.hypot(x-sx,z-sz))) : 0
    roof(box(sx-r-1,sx+r+1,sz-r-1,sz+r+1),lid,'copper')
  } else {
    for (let z=-l;z<=2;z++) for (let n=1;n<=4;n++) {
      const x=hitch*(w+n)
      put(x,0,z,p.floor)
      put(x,6-Math.floor(n/2),z,p.roof)
      if (n===4 && (z+l)%4===0) post(x,z,1,3,p.beam)
    }
  }
  for (let x=-w+1;x<=-w+3;x++) for (let z=-l+1;z<=-l+3;z++) post(x,z,1,2+(x+z&1),'hay')
  put(0,4,l+1,'lantern')
  yield stage(silo ? 'Silo and hay bales' : 'Lean-to and hay bales')
}

export function * smithy (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const w=pick(4,6,2), l=pick(3,5,3), yard=pick(5,8,4), raised=explore && pick(0,1,5)
  const house=box(-w,0,-l,l), canopy=box(1,yard,-l+1,l+2), eaves=grow(house)
  const level=gable(eaves,4+raised,pick(8,13,6)/10,true), hearth=pick(2,yard-2,7)
  slab(house,0,p.floor)
  slab(canopy,0,p.base)
  yield stage('House and forge paving')
  for (const [x,z] of tiles(house)) {
    if (x!==-w && x!==0 && Math.abs(z)!==l) continue
    for (let y=1;y<level(x,z);y++) {
      if (y<=2 && (z===l && x===-2 || x===0 && z===1)) continue
      const window=(x===-w && Math.abs(z)<=1 || z===l && x===-w+1) && y===2
      put(x,y,z,window ? 'glass' : y===1 ? p.base : Math.abs(z)===l && (x===-w || x===0) ? p.beam : p.wall)
    }
  }
  for (const z of [canopy.back,canopy.front]) post(yard,z,1,3,p.beam)
  for (let x=0;x<=yard+1;x++) for (let z=canopy.back-1;z<=canopy.front+1;z++) {
    put(x,x<yard/2 ? 4 : 3,z,p.roof)
  }
  roof(eaves,level,p.roof)
  yield stage('Workshop and open canopy')
  const back=canopy.back
  for (const x of [hearth-1,hearth+1]) post(x,back,1,3,p.trim)
  put(hearth,1,back,'furnaceOn')
  post(hearth,back,2,6+raised,'redBrick')
  put(hearth,7+raised,back,p.trim)
  put(yard-2,1,back+2,'basalt')
  put(yard-2,2,back+2,'slateBrick')
  put(yard-1,1,0,'barrel')
  put(-w+1,1,0,'craftingTable')
  put(yard-1,2,canopy.front,'lantern')
  yield stage('Forge, chimney and tools')
}

export function * stiltLodge (pick,p,explore) {
  const { put,slab,post,roof,stage } = construction()
  const w=pick(4,7,2), l=pick(4,7,3), deckY=pick(3,explore ? 8 : 5,4), wide=pick(1,3,5)
  const house=box(-w,w,-l,l), deck=box(-w-wide,w+1,-l-1,l+4), eaves=grow(house)
  const level=gable(eaves,deckY+5,pick(6,12,6)/10,!!pick(0,1,7))
  for (const x of [-w-1,0,w]) for (const z of [-l,0,l+3]) {
    put(x,0,z,p.base)
    post(x,z,1,deckY-1,p.beam)
    put(x,z===0 ? deckY-1 : deckY-2,z+1,p.beam)
  }
  slab(deck,deckY,p.floor)
  for (let n=0;n<deckY;n++) for (const x of [-1,0]) {
    put(x,n,deck.front+deckY-n,'stair',stairRotation(0,-1))
    if (n>0) post(x,deck.front+deckY-n,0,n-1,p.base)
  }
  yield stage('Stilts, deck and stairs')
  for (const [x,z] of tiles(house)) {
    const side=Math.abs(x)===w, end=Math.abs(z)===l
    if (!side && !end) continue
    for (let y=deckY+1;y<level(x,z);y++) {
      if (z===l && x===0 && y<=deckY+2) continue
      const window=side && z%4===0 || end && Math.abs(x)===2
      put(x,y,z,side && end ? p.beam : window && y>=deckY+2 && y<=deckY+3 ? 'glass' : p.wall)
    }
  }
  roof(eaves,level,p.roof)
  yield stage('Lodge and roof')
  for (const [x,z] of tiles(deck)) {
    const edge=x===deck.left || x===deck.right || z===deck.back || z===deck.front && (x<-1 || x>0)
    if (edge) put(x,deckY+1,z,(x+z)%3===0 ? p.beam : p.trim)
  }
  for (const x of [deck.left+1,deck.right-1]) {
    post(x,deck.front-1,deckY+1,deckY+3,p.beam)
    put(x,deckY+4,deck.front-1,'lantern')
  }
  put(1,deckY+1,l+1,'barrel')
  put(-w+1,deckY+1,-l+1,'craftingTable')
  yield stage('Veranda and lanterns')
}

export function * courtyard (pick,p,explore) {
  const { put,post,roof,stage } = construction()
  const w=pick(8,11,2), l=pick(6,9,3), hall=pick(3,5,4), upper=explore && pick(0,1,5)
  const wings=[box(-w,-w+hall,-l,l),box(w-hall,w,-l,l),box(-w,w,-l,-l+hall)]
  const ground=box(-w,w,-l,l), inside=(x,z)=>wings.some(r=>within(r,x,z))
  const ridges=wings.map((wing,i)=>gable(grow(wing),5+(i===2 ? upper*3 : 0),pick(8,12,9+i)/10,i===2))
  const level=(x,z)=>Math.max(...ridges.map(ridge=>ridge(x,z)))
  for (const [x,z] of tiles(ground)) if (inside(x,z) || Math.abs(x)<=1 || z===0) put(x,0,z,inside(x,z) ? p.floor : p.base)
  yield stage('Three wings around the court')
  for (const [x,z] of tiles(ground)) {
    if (!inside(x,z) || !rim(inside,x,z)) continue
    const arch=(x===-w+hall || x===w-hall) && z>=-l+hall+1 && z%4===0 || z===-l+hall && Math.abs(x)<=1
    for (let y=1;y<level(x,z);y++) {
      if (arch && y<=2) continue
      const window=(x+z+32)%4===0 && (y===2 || y===3 || upper && y===6)
      put(x,y,z,window ? 'glass' : arch || y%4===0 ? p.beam : p.wall)
    }
  }
  yield stage('Arcades and guest rooms')
  roof(grow(ground),level,p.roof)
  for (const x of [-w+hall,w-hall]) {
    post(x,l,1,3,p.beam)
    put(x,3,l+1,'lantern')
  }
  yield stage('Rooflines and courtyard lamps')
  const wellX=pick(-2,2,6)
  for (const [x,z] of tiles(box(wellX-1,wellX+1,1,3))) if (x!==wellX || z!==2) put(x,1,z,p.trim)
  for (const x of [wellX-1,wellX+1]) post(x,2,2,3,p.beam)
  for (const [x,z] of tiles(box(wellX-2,wellX+2,1,3))) put(x,4,z,p.roof)
  for (const x of [-w+1,w-1]) put(x,1,-l+1,'barrel')
  yield stage('Courtyard well and supplies')
}
