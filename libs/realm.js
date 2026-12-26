import { simplex2 } from './noise.js'
import { index, layers } from './height.js'

// Glowing mushrooms, moonwood trees and crystals over rolling teal moss.
// Everything is decided from the seed and the position alone, so a feature
// can cross a chunk border without its neighbor being built.
const reach = 6
export function realmTerrain (random,tile,strata,dx,dz) {
  const caps = [tile.blueCap,tile.pinkCap,tile.goldCap]
  const roll = (x,z) => Math.round(17+5*simplex2((x+dx)/61,(z+dz)/61)+2*simplex2((x+dx)/19,(z+dz)/19))
  // At most one pool in each 48-block square, and at most one hidden chest.
  function spread (x,z,margin,salt,chance,visit) {
    for (let i=Math.floor((x-margin)/48);i<=Math.floor((x+15+margin)/48);i++) {
      for (let j=Math.floor((z-margin)/48);j<=Math.floor((z+15+margin)/48);j++) {
        if (random(i,j,salt)<chance) visit(i*48+8+Math.floor(random(i,j,salt+1)*32),j*48+8+Math.floor(random(i,j,salt+2)*32),random(i,j,salt+3))
      }
    }
  }
  function pools (left,back) {
    const list = []
    spread(left,back,13,700,.6,(x,z,n)=>list.push({x,z,y:roll(x,z),r:3.4+n*1.9,stretch:.82+n*.17,glow:true}))
    return list
  }
  function ground (x,z,ponds) {
    let h = roll(x,z), depth = 0, shore = false
    for (const p of ponds) {
      const d = Math.hypot((x-p.x)*p.stretch,z-p.z)
      if (d>=11) continue
      const t = Math.max(0,(d-6.5)/4.5)
      shore ||= d<p.r+2
      depth = Math.min(4,Math.max(0,Math.ceil(p.r-d)))
      h = Math.round(p.y+(h-p.y)*t*t*(3-2*t))-depth
    }
    return {h,depth,shore}
  }
  // The one large plant rooted here, if any: its field value is the lowest around.
  function plant (x,z) {
    const rank = random(x,z,5)
    if (rank>.024) return
    for (let a=-4;a<=4;a++) for (let b=-4;b<=4;b++) if ((a || b) && random(x+a,z+b,5)<=rank) return
    return random(x,z,710)
  }

  function build (cx,cz,water) {
    const data = new Uint16Array(layers*256)
    const left = cx*16, back = cz*16
    const ponds = pools(left,back)
    const put = (x,y,z,value,over) => {
      if (x<left || x>=left+16 || z<back || z>=back+16 || y<1 || y>62) return
      const at = index(x,y,z)
      if (over || !data[at]) data[at] = value
    }
    for (let z=back;z<back+16;z++) for (let x=left;x<left+16;x++) {
      strata(data,x,z)
      const {h,depth,shore} = ground(x,z,ponds)
      for (let y=0;y<=h;y++) data[index(x,y,z)] = y===h ? depth ? tile.sand : tile.moonGrass : y<h-2 ? tile.stone : tile.dirt
      if (depth) {
        if (water) for (let y=h+1;y<=h+depth;y++) water.push(index(x,y,z))
      } else if (!shore && random(x,z,711)<.011) {
        // Ankle-high mushrooms between the big ones.
        put(x,h+1,z,caps[Math.floor(random(x,z,712)*3)])
      }
    }
    for (let x=left-reach;x<left+16+reach;x++) for (let z=back-reach;z<back+16+reach;z++) {
      const kind = plant(x,z)
      if (kind===undefined) continue
      const {h,depth,shore} = ground(x,z,pools(x-8,z-8))
      if (depth || shore) continue
      const size = random(x,z,713)
      if (kind<.5) mushroom(x,h,z,5+Math.floor(size*9),2.4+size*2.4,caps[Math.floor(random(x,z,714)*3)])
      else if (kind<.88) tree(x,h,z,7+Math.floor(size*8))
      else crystals(x,h,z,size)
    }
    // A chest inside a ring of crystals is worth the trip.
    spread(left,back,3,720,.45,(x,z)=>{
      const {h,depth,shore} = ground(x,z,pools(x-8,z-8))
      if (depth || shore) return
      for (let y=h+1;y<h+5;y++) put(x,y,z,0,true)
      put(x,h+1,z,tile.treasure,true)
      for (const [a,b] of [[2,2],[2,-2],[-2,2],[-2,-2]]) {
        const top = ground(x+a,z+b,pools(x-8,z-8)).h
        put(x+a,top+1,z+b,tile.crystal,true)
        put(x+a,top+2,z+b,tile.crystal,true)
      }
    })
    return data

    function mushroom (x,h,z,tall,r,cap) {
      const top = h+tall
      for (let y=h+1;y<top;y++) put(x,y,z,tile.moonwood,true)
      const n = Math.ceil(r)
      for (let a=-n;a<=n;a++) for (let b=-n;b<=n;b++) {
        const d = Math.hypot(a,b)
        if (d>r) continue
        // A dome one block thick, with a lip that hangs around the edge.
        const y = top+Math.round((1-(d/r)**2)*r*.62)
        put(x+a,y,z+b,cap)
        put(x+a,y-1,z+b,cap)
        if (d>r-1) put(x+a,y-2,z+b,cap)
      }
    }
    function tree (x,h,z,tall) {
      const top = h+tall
      for (let y=h+1;y<top;y++) put(x,y,z,tile.moonwood,true)
      for (let y=top-3;y<=top+1;y++) {
        const r = y>top ? 1.5 : y===top-3 ? 2.5 : 3.6
        for (let a=-4;a<=4;a++) for (let b=-4;b<=4;b++) {
          const d = Math.hypot(a,b)
          if (d>r || (d>r-1 && random(x+a,z+b,730+y)<.3)) continue
          put(x+a,y,z+b,tile.glowLeaves)
          // Strands hang from the edge like a willow's.
          if (y===top-2 && d>2.4 && random(x+a,z+b,731)<.34) {
            const long = 1+Math.floor(random(x+a,z+b,732)*4)
            for (let k=1;k<=long && y-k>h+3;k++) put(x+a,y-k,z+b,tile.glowLeaves)
          }
        }
      }
    }
    function crystals (x,h,z,size) {
      for (let a=-2;a<=2;a++) for (let b=-2;b<=2;b++) {
        const tall = Math.round((2.5-Math.hypot(a,b))*(1.2+size*1.3)+random(x+a,z+b,733)*1.6-.6)
        for (let y=h-1;y<=h+tall;y++) if (tall>0) put(x+a,y,z+b,tile.crystal,y>h)
      }
    }
  }

  // The nearest open ground to a point: dry, with nothing growing on it.
  function arrive (x,z) {
    for (let ring=0;ring<40;ring++) for (let k=0;k<Math.max(1,ring*4);k++) {
      const angle = k*Math.PI*2/Math.max(1,ring*4)
      const a = Math.floor(x+Math.sin(angle)*ring*1.5), b = Math.floor(z+Math.cos(angle)*ring*1.5)
      const {h,shore} = ground(a,b,pools(a-8,b-8))
      if (shore || random(a,b,711)<.011) continue
      let clear = true
      for (let u=-3;u<=3 && clear;u++) for (let v=-3;v<=3 && clear;v++) clear = plant(a+u,b+v)===undefined
      spread(a-8,b-8,4,720,.45,(u,v)=>{ if (Math.hypot(u-a,v-b)<4) clear = false })
      if (clear) return [a,h+1,b]
    }
    return [Math.floor(x),40,Math.floor(z)]
  }
  return {build,pools,arrive}
}
