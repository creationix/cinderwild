import { simplex2 } from './noise.js'
import { ceiling, floorY, index, layers } from './height.js'
import { realmBiomes } from './realm-biomes.js'
import { geology } from './geology.js'
import { cavePlanner, carve } from './caves.js'
import { entranceDistance } from './landscape.js'

// Five lands under one long night, over caves as deep as those at home.
// Everything is decided from the seed and the position alone, so a feature
// can cross a chunk border without its neighbor being built.
const reach = 6
const forest = 0, spires = 1, ember = 2, frost = 3
export function realmTerrain (random,tile,dx,dz) {
  const caps = [tile.blueCap,tile.pinkCap,tile.goldCap]
  const corals = [tile.pink,tile.tangerine,tile.violet,tile.lemon,tile.teal,tile.ruby]
  const { at,biome } = realmBiomes(random,dx,dz)
  // The same folded rock as at home, and the same caves, timbered in moonwood.
  const strata = geology(tile,dx,dz)
  const wood = { ...tile,oakLog:tile.moonwood,oakPlanks:tile.moonwood }
  const cavesNear = cavePlanner((i,j,n)=>random(i,j,n+9000),(x,z) =>
    at(x,z).h<=24 && !pools(x-8,z-8).some(p=>Math.hypot(x-p.x,z-p.z)<24))
  // What grows on a cave floor and hangs from its roof, by the land above.
  const lush = [[caps,tile.glowLeaves],[[tile.violet,tile.quartz],tile.quartz],[[tile.ruby,tile.basalt],tile.basalt],[[tile.ice],tile.ice],[corals,tile.lime]]
  // At most one pool in each 48-block square, and at most one hidden chest.
  function spread (x,z,margin,salt,chance,visit) {
    for (let i=Math.floor((x-margin)/48);i<=Math.floor((x+15+margin)/48);i++) {
      for (let j=Math.floor((z-margin)/48);j<=Math.floor((z+15+margin)/48);j++) {
        if (random(i,j,salt)<chance) visit(i*48+8+Math.floor(random(i,j,salt+1)*32),j*48+8+Math.floor(random(i,j,salt+2)*32),random(i,j,salt+3))
      }
    }
  }
  // Most pools in the cinder waste hold lava. Those neither glow nor lead home.
  function pools (left,back) {
    const list = []
    spread(left,back,13,700,.6,(x,z,n)=>{
      const { h,n:land } = at(x,z), hot = land===ember && n<.7
      list.push({x,z,y:h,r:3.4+n*1.9,stretch:.82+n*.17,glow:!hot,hot})
    })
    return list
  }
  function ground (x,z,ponds,caves=cavesNear(x,z)) {
    const { n,h:high } = at(x,z)
    let h = high, depth = 0, shore = false, hot = false
    for (const p of ponds) {
      const d = Math.hypot((x-p.x)*p.stretch,z-p.z)
      if (d>=11) continue
      const t = Math.max(0,(d-6.5)/4.5)
      if (d<p.r+2) { shore = true; hot = p.hot }
      depth = Math.min(4,Math.max(0,Math.ceil(p.r-d)))
      h = Math.round(p.y+(h-p.y)*t*t*(3-2*t))-depth
    }
    // The land dips to the mouth of a cave.
    const mouth = caves ? entranceDistance(caves,x,z) : Infinity
    if (mouth<18) {
      const t = Math.max(0,(mouth-4)/14)
      h = Math.round(8+(h-8)*t*t*(3-2*t))
    }
    return {n,h,depth,shore,hot,mouth}
  }
  // The one large feature rooted here, if any: its field value is the lowest around.
  function plant (x,z) {
    const rank = random(x,z,5)
    if (rank>.024 || rank>biome(x,z).rank) return
    for (let a=-4;a<=4;a++) for (let b=-4;b<=4;b++) if ((a || b) && random(x+a,z+b,5)<=rank) return
    return random(x,z,710)
  }
  // The top block, and what lies under it.
  function soil (n,x,z,h) {
    const patch = simplex2((x+dx)/13,(z+dz)/13)
    if (n===spires) return [patch>.35 ? tile.quartz : tile.marble,tile.limestone]
    if (n===ember) return [Math.abs(patch)<.055 ? tile.ruby : patch>0 ? tile.basalt : tile.gabbro,tile.basalt]
    if (n===frost) return [h>30 && patch>.3 ? tile.ice : tile.snow,h>26 ? tile.ice : tile.snow]
    if (n===forest) return [tile.moonGrass,tile.dirt]
    return [tile.sand,tile.sandstone]
  }

  function build (cx,cz,water,lava) {
    const data = new Uint16Array(layers*256)
    const left = cx*16, back = cz*16
    const ponds = pools(left,back), caves = cavesNear(left,back)
    const put = (x,y,z,value,over) => {
      if (x<left || x>=left+16 || z<back || z>=back+16 || y<1 || y>62) return
      const at = index(x,y,z)
      if (over || !data[at]) data[at] = value
    }
    const dig = (x,y,z,value) => {
      if (x>=left && x<left+16 && z>=back && z<back+16 && y>=floorY && y<ceiling) data[index(x,y,z)] = value
    }
    const pour = lava && ((x,y,z) => lava.push(index(x,y,z)))
    for (let z=back;z<back+16;z++) for (let x=left;x<left+16;x++) {
      strata(data,x,z)
      const {n,h,depth,shore,hot,mouth} = ground(x,z,ponds,caves)
      const [top,under] = soil(n,x,z,h)
      const beach = hot ? tile.basalt : tile.sand
      for (let y=0;y<=h;y++) data[index(x,y,z)] = y===h ? depth ? beach : top : y<h-2 ? tile.stone : under
      if (depth) {
        const into = hot ? lava : water
        if (into) for (let y=h+1;y<=h+depth;y++) into.push(index(x,y,z))
      } else if (!shore && mouth>6) sprig(n,x,h,z)
      if (!caves) continue
      carve(x,z,caves,dig,wood,pour,water)
      const s = caves.slot(x,z), high = caves.clearance[s]
      if (high<5 || caves.kind[s] || caves.vault || mouth<14) continue
      const [floors,roof] = lush[n], pick = random(x,z,750)
      if (pick<.05) dig(x,caves.floor[s]+1,z,floors[Math.floor(random(x,z,751)*floors.length)])
      else if (pick>.86) for (let k=0;k<1+Math.floor(random(x,z,752)*(high-3));k++) dig(x,caves.floor[s]+high-k,z,roof)
    }
    for (let x=left-reach;x<left+16+reach;x++) for (let z=back-reach;z<back+16+reach;z++) {
      const kind = plant(x,z)
      if (kind===undefined) continue
      const {n,h,depth,shore,mouth} = ground(x,z,pools(x-8,z-8))
      if (depth || shore || mouth<13) continue
      const size = random(x,z,713)
      if (n===spires) spire(x,h,z,size,kind)
      else if (n===ember) kind<.3 ? vent(x,h,z,size) : kind<.7 ? columns(x,h,z,size) : snag(x,h,z,size)
      else if (n===frost) kind<.55 ? icicle(x,h,z,size) : pine(x,h,z,size)
      else if (n!==forest) kind<.4 ? branch(x,h,z,size) : kind<.75 ? brain(x,h,z,size) : fan(x,h,z,size)
      else if (kind<.5) mushroom(x,h,z,5+Math.floor(size*9),2.4+size*2.4,caps[Math.floor(random(x,z,714)*3)])
      else if (kind<.88) tree(x,h,z,7+Math.floor(size*8))
      else crystals(x,h,z,size)
    }
    // A chest inside a ring of crystals is worth the trip.
    spread(left,back,3,720,.45,(x,z)=>{
      const near = pools(x-8,z-8), {h,depth,shore,mouth} = ground(x,z,near)
      if (depth || shore || mouth<20) return
      for (let y=h+1;y<h+5;y++) put(x,y,z,0,true)
      put(x,h+1,z,tile.treasure,true)
      for (const [a,b] of [[2,2],[2,-2],[-2,2],[-2,-2]]) {
        const top = ground(x+a,z+b,near).h
        put(x+a,top+1,z+b,tile.crystal,true)
        put(x+a,top+2,z+b,tile.crystal,true)
      }
    })
    return data

    // Ankle-high growth between the big features.
    function sprig (n,x,h,z) {
      const roll = random(x,z,711)
      if (n===forest && roll<.011) put(x,h+1,z,caps[Math.floor(random(x,z,712)*3)])
      if (n===spires && roll<.009) for (let k=1;k<=1+Math.floor(random(x,z,712)*3);k++) put(x,h+k,z,tile.violet)
      if (n===ember && roll<.008) put(x,h+1,z,tile.basalt)
      if (n>frost && roll<.028) put(x,h+1,z,corals[Math.floor(random(x,z,712)*corals.length)])
    }
    // A leaning needle of quartz and violet glass, crystal at the tip.
    function spire (x,h,z,size,way) {
      const tall = 9+Math.floor(size*15), wide = 1.6+size*1.5, turn = way*Math.PI*2, lean = 1+size*2
      for (let k=-1;k<=tall;k++) {
        const t = Math.max(0,k)/tall, r = wide*(1-t)+.3
        const ox = Math.sin(turn)*lean*t*t, oz = Math.cos(turn)*lean*t*t
        for (let a=-6;a<=6;a++) for (let b=-6;b<=6;b++) {
          if (Math.hypot(a-ox,b-oz)>r) continue
          put(x+a,h+k,z+b,tall-k<3 ? tile.crystal : (k+a+2*b)%5===0 || Math.hypot(a-ox,b-oz)<r-1.4 ? tile.quartz : tile.violet)
        }
      }
    }
    // A small cone with lava in its throat.
    function vent (x,h,z,size) {
      const tall = 3+Math.floor(size*3)
      for (let a=-4;a<=4;a++) for (let b=-4;b<=4;b++) {
        const d = Math.hypot(a,b), top = Math.min(tall,Math.round((4.6-d)*tall/3.4))
        for (let k=-3;k<=top;k++) if (a || b || k<tall) put(x+a,h+k,z+b,(a*3+b*5+k)%7===0 ? tile.ruby : tile.basalt)
      }
      if (x>=left && x<left+16 && z>=back && z<back+16) {
        const at = index(x,h+tall,z)
        data[at] = 0
        lava?.push(at)
      }
    }
    function columns (x,h,z,size) {
      for (let a=-3;a<=3;a++) for (let b=-3;b<=3;b++) {
        if (Math.hypot(a,b)>3.2) continue
        const tall = Math.round((3.4-Math.hypot(a,b))*(1+size*2.4)*(.5+random(x+a,z+b,733)))
        for (let k=-2;k<=tall;k++) put(x+a,h+k,z+b,k===tall && tall>4 ? tile.gabbro : tile.basalt)
      }
    }
    // A burnt trunk with a few arms left.
    function snag (x,h,z,size) {
      const tall = 5+Math.floor(size*6)
      for (let k=1;k<=tall;k++) put(x,h+k,z,tile.spruce,true)
      for (let i=0;i<3;i++) {
        const [a,b] = [[1,0],[0,1],[-1,0],[0,-1]][Math.floor(random(x,z,734+i)*4)], y = h+tall-1-i*2
        for (let k=1;k<=2;k++) put(x+a*k,y,z+b*k,tile.spruce)
        put(x+a*2,y+1,z+b*2,i ? tile.spruce : tile.ruby)
      }
    }
    function icicle (x,h,z,size) {
      const tall = 6+Math.floor(size*14), wide = 1.4+size*2
      for (let k=-2;k<=tall;k++) for (let a=-4;a<=4;a++) for (let b=-4;b<=4;b++) {
        if (Math.hypot(a,b)<=wide*(1-Math.max(0,k)/tall)+.2) put(x+a,h+k,z+b,k<2 && Math.hypot(a,b)>1 ? tile.snow : tile.ice)
      }
    }
    function pine (x,h,z,size) {
      const tall = 7+Math.floor(size*6)
      for (let k=1;k<=tall+1;k++) {
        const r = k<3 ? 0 : (tall+1-k)*.42+(k%2)*.7
        for (let a=-4;a<=4;a++) for (let b=-4;b<=4;b++) {
          if ((!a && !b && k<tall) || !r || Math.hypot(a,b)>Math.min(3.6,r)) continue
          put(x+a,h+k,z+b,tile.fir)
          // Snow lies on whatever the row above leaves open.
          if (Math.hypot(a,b)>r-1) put(x+a,h+k+1,z+b,tile.snow)
        }
        if (k<tall) put(x,h+k,z,tile.moonwood,true)
      }
      put(x,h+tall+2,z,tile.snow)
    }
    function branch (x,h,z,size) {
      const color = corals[Math.floor(random(x,z,714)*corals.length)], tall = 4+Math.floor(size*6)
      for (let k=0;k<=tall;k++) put(x,h+k,z,color)
      for (let i=0;i<5;i++) {
        const [a,b] = [[1,0],[0,1],[-1,0],[0,-1],[1,1]][i], from = 1+Math.floor(random(x,z,734+i)*(tall-1)), up = 1+Math.floor(random(x,z,744+i)*4)
        put(x+a,h+from,z+b,color)
        if (a && b) put(x+a,h+from,z,color)
        put(x+a*2,h+from,z+b*(a ? 1 : 2),color)
        for (let k=1;k<=up;k++) put(x+a*2,h+from+k,z+b*(a ? 1 : 2),color)
      }
    }
    function brain (x,h,z,size) {
      const r = 1.8+size*2.6, one = corals[Math.floor(random(x,z,714)*corals.length)], two = corals[Math.floor(random(x,z,715)*corals.length)]
      for (let a=-5;a<=5;a++) for (let b=-5;b<=5;b++) for (let k=-1;k<=r;k++) {
        if (Math.hypot(a,b,k*1.25)<=r) put(x+a,h+k,z+b,Math.sin(a*1.3+k)+Math.cos(b*1.3-k)>.3 ? one : two)
      }
    }
    // One thin wall, shaped like a hand of lace.
    function fan (x,h,z,size) {
      const r = 3+Math.floor(size*3), across = random(x,z,715)<.5, color = corals[Math.floor(random(x,z,714)*corals.length)]
      for (let k=0;k<=r+2;k++) for (let a=-r;a<=r;a++) {
        if (Math.hypot(a,k-2)>r || (k<2 && a)) continue
        if (k>2 && (a+k)%3===0 && Math.abs(a)>0 && Math.hypot(a,k-2)<r-1) continue
        put(across ? x+a : x,h+k,across ? z : z+a,color)
      }
    }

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
      const {h,shore,mouth} = ground(a,b,pools(a-8,b-8))
      if (shore || mouth<20 || random(a,b,711)<.028) continue
      let clear = true
      for (let u=-6;u<=6 && clear;u++) for (let v=-6;v<=6 && clear;v++) clear = plant(a+u,b+v)===undefined
      spread(a-8,b-8,4,720,.45,(u,v)=>{ if (Math.hypot(u-a,v-b)<4) clear = false })
      if (clear) return [a,h+1,b]
    }
    return [Math.floor(x),50,Math.floor(z)]
  }
  return {build,pools,arrive,biome,caves:cavesNear,level:(x,z)=>at(x,z).h}
}
