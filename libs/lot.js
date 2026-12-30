import { blocks } from './blocks.js'
import { lands, plant } from './lands.js'
import { seededRandom, simplex2 } from './noise.js'
import { landscape } from './landscape.js'
import { index, layers } from './height.js'

export const lotFloor = 8
const ground = [blocks.stoneBrick,blocks.dirt,blocks.grass].map(block => ((block.index+1)<<5)|24)

// A bounded display lot for the schematic viewer's world worker.
export function lotColumn (cx,cz) {
  const data = new Uint16Array(layers*256)
  for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
    const a=Math.abs(cx*16+x+.5), b=Math.abs(cz*16+z+.5)
    if (Math.max(a,b)>32) continue
    ground.forEach((value,i) => { data[index(x,lotFloor-ground.length+i,z)]=value })
  }
  return data
}

// The two sides of a vote receive identical scenery, including the
// clearing for the larger of the two footprints. Scenery exists only
// in the terrain worker. No landscape block enters a schematic.
const tiles = Object.fromEntries(Object.entries(blocks).map(([k,b]) => [k,((b.index+1)<<5)|24]))
export function landLot ({land,left,right,back,front}) {
  const n=lands.findIndex(l=>l.id===land), cave=land==='underground'
  if (n===-1 && !cave) throw Error('Unknown preview land')
  const random=seededRandom('Cinderwild scenery · '+land)
  const dx=random(0,0,73)*10000, dz=random(0,0,91)*10000
  // Use the game's hills, soil, flower, woodland and tree rules. Grade
  // the centre for the house and shelter the camera from foreground hills.
  const world=cave ? null : landscape(random,dx,dz,4,()=>[],n)
  const natural=world?.lands, datum=natural?.land(0,0).h
  const room=(x,z)=>Math.max(0,left-x,x-right,back-z,z-front)
  const t=tiles, soil=[t.grass,t.dirt,t.stone]
  const heights=new Map()
  function ground (x,z) {
    const key=x+256*z
    if (heights.has(key)) return heights.get(key)
    const distance=room(x,z), r=Math.hypot(x,z)
    let rise=0
    if (cave) {
      rise=distance<9 ? 0 : Math.max(0,r-43)*.32+2*simplex2(x/10,z/10)
    } else if (distance>1) {
      const h=natural.land(x,z).h
      rise=(h-datum)*.60+1.5*simplex2(x/13,z/13)
      if (land==='mesas') rise+=Math.floor(Math.max(0,distance-6)/12)*3
      if (land==='pillars') rise+=Math.max(0,simplex2(x/14,z/14)-.50)*40
      if (land==='cinder') rise+=Math.max(0,16-Math.hypot(x+19,z+47)*.7)
      if (land==='snows') rise+=Math.max(0,distance-8)*.32
    }
    const high=x+z>0 ? Math.max(2,r*.15) : Math.max(4,r*.4)
    const y=lotFloor-1+Math.round(Math.min(high,Math.max(-5,rise))*Math.min(1,distance/12))
    heights.set(key,y)
    return y
  }
  // Choose trees in world space once so crowns meet across chunk seams.
  const props=new Map()
  function put (x,y,z,material) {
    if (y<1 || y>62 || !room(x,z) || y<=ground(x,z)) return
    const key=(x>>4)*32+(z>>4)
    if (!props.has(key)) props.set(key,[])
    props.get(key).push([index(x,y,z),material])
  }
  const spacing=land==='giants' ? 11 : 8
  for (let a=-66;a<=66;a+=spacing) for (let b=-66;b<=66;b+=spacing) {
    const x=a+Math.floor(random(a,b,71)*4),z=b+Math.floor(random(a,b,72)*4)
    if (Math.hypot(x,z)>68 || room(x,z)<6 || z>0 && Math.abs(x)<12) continue
    const rank=random(x,z,5),size=random(x,z,7),h=ground(x,z)
    if (cave) {
      if (rank>.58) continue
      const tall=room(x,z)>15 && x+z<0 ? 15+Math.floor(size*18) : 2+Math.floor(5*size)
      for (let k=1;k<=tall;k++) {
        const r=Math.floor(Math.min(4,(tall-k)*.19))
        for (let i=-r;i<=r;i++) for (let j=-r;j<=r;j++) if (i*i+j*j<=r*r+1)
          put(x+i,h+k,z+j,k>tall-3 ? t.crystal : k%6===1 ? t.gabbro : t.slateBrick)
      }
      continue
    }
    const density=world.woodland(x,z)
    const rate={dunes:.14,mesas:.17,steppe:.18,cinder:.12,moor:.20,giants:.92,snows:.62,blossom:.68,amber:.78}[land]??.38
    if (rank>rate || x+z>10 && room(x,z)<12 && rank>.06) continue
    const tree=natural.species(n,x,z,density,false)
    if (tree.shape==='fir') {
      const tall=land==='giants' && x+z<0 ? 22+Math.floor(size*9) : 7+Math.floor(size*5)
      for (let k=1;k<=tall;k++) {
        const ring=k<3 ? 0 : Math.max(0,Math.ceil((tall-k)/5)-(tall-k)%2)
        for (let i=-ring;i<=ring;i++) for (let j=-ring;j<=ring;j++) if (i*i+j*j<=ring*ring)
          put(x+i,h+k,z+j,!i&&!j&&k<tall ? tree.log : tree.leaf)
      }
      if (land==='snows') put(x,h+tall+1,z,t.snow)
    } else {
      plant(tree.shape,tree,h,size,Math.floor(random(x,z,94)*4),(i,y,j,value)=>put(x+i,y,z+j,value))
    }
  }
  return (cx,cz,pond,flowers)=>{
    const data=new Uint16Array(layers*256)
    for (let x=cx*16;x<cx*16+16;x++) for (let z=cz*16;z<cz*16+16;z++) {
      const h=ground(x,z)
      let [top,under,rock]=cave ? [t.slateBrick,t.gabbro,t.stone] : natural.soil(n,x,z) || soil
      if (cave && !((x+z+128)%11)) top=t.stoneBrick
      if (land==='cinder' && room(x,z)>3 && Math.abs(simplex2(x/21,z/21))<.055) top=t.magma
      if (land==='mesas' && h>10) under=t.sandstone
      for (let y=0;y<=h;y++) data[index(x,y,z)]=y===h ? top : y>=h-2 ? under : rock
      if (!cave && room(x,z)>1 && flowers) {
        const kind=world.flower(x,z)
        if (kind>=0) flowers.push(index(x,h,z),kind)
      }
    }
    for (const [id,material] of props.get(cx*32+cz) || []) data[id]=material
    return data
  }
}
