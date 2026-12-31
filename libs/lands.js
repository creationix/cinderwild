import { simplex2, clamp, smooth, remembered, grid, compass } from './noise.js'
import { blocks } from './blocks.js'

const ridge = (X,Z,s) => 1-Math.abs(simplex2(X/s,Z/s))
const t = Object.fromEntries(Object.entries(blocks).map(([k,b]) => [k,(b.index+1)<<5|24]))

// The lands of the fourth layout, each about 600 blocks across. `wet` is how
// readily brooks cross one, `bog` how readily it turns to marsh, and `bank`
// how far its rivers flatten the ground, so a small one makes a gorge. A tree
// stands where `woods` (added to a share of the local woodland) is high.
// Neighbors are one to four places apart in this list, so what must not touch
// stands five or six apart: no dune ever meets the snow.
export const lands = [
  { id:'dunes', name:'The long dunes', icon:'🏜️', wet:0, bog:0, bank:16, woods:[-2,0], bloom:0, top:t.sand, under:t.sand, deep:t.sandstone, dry:true,
    height (X,Z) {
      const f = (X*.83+Z*.55)/47+.55*simplex2(X/80,Z/80), k = f-Math.floor(f)
      return 9+3*simplex2(X/140,Z/140)+(k<.7 ? smooth(k/.7) : smooth((1-k)/.3))*(5+4*simplex2(X/70+9,Z/70))
    } },
  { id:'mesas', name:'The red mesas', icon:'🧱', wet:0, bog:0, bank:9, woods:[-2,0], bloom:0, top:t.redSand, under:t.redRock, deep:t.redRock, dry:true,
    height (X,Z) {
      // Flat steps nine blocks high with steep sides.
      const n = clamp((simplex2(X/120,Z/120)+.38*simplex2(X/41,Z/41)+.55)/1.3)*4, k = Math.floor(n)
      return 8+9*(k+smooth((n-k-.76)/.24))+simplex2(X/17,Z/17)
    } },
  { id:'steppe', name:'The golden steppe', icon:'🌾', wet:.45, bog:0, bank:30, woods:[-.19,.05], bloom:.03, top:t.goldGrass, under:t.dirt, deep:t.stone, dry:true, spread:true,
    height:(X,Z) => 10+3*simplex2(X/150,Z/150)+1.2*simplex2(X/33,Z/33)+15*smooth((simplex2(X/48,Z/48+7)-.8)/.1) },
  { id:'pillars', name:'The standing stones', icon:'🗿', wet:1, bog:.5, bank:8, woods:[.12,.3], bloom:.1, top:t.grass, under:t.limestone, deep:t.limestone, tall:62,
    height (X,Z) {
      const p = simplex2(X/29,Z/29)+.2*simplex2(X/9,Z/9)
      return 8+2*simplex2(X/50,Z/50)+(27+13*simplex2(X/90,Z/90))*smooth((p-.42)/.17)
    } },
  { id:'blossom', name:'The blossom hills', icon:'🌸', wet:1, bog:0, bank:26, woods:[.07,.25], bloom:.3, top:t.grass, under:t.dirt, deep:t.stone, tall:30, spread:true,
    height:(X,Z) => 12+6*simplex2(X/75,Z/75)+1.5*simplex2(X/25,Z/25) },
  { id:'snows', name:'The white reach', icon:'❄️', wet:.8, bog:0, bank:20, woods:[.12,.35], bloom:0, top:t.snow, under:t.stone, deep:t.stone, tall:32, cold:true,
    height (X,Z) {
      const r = ridge(X,Z,150)
      return 11+3*simplex2(X/60,Z/60)+smooth((simplex2(X/260+4,Z/260)+.35)/.6)*(36*r**4+5*r*ridge(X,Z,23))
    } },
  { id:'moor', name:'The heather moor', icon:'💜', wet:1, bog:1, bank:30, woods:[-.12,.05], bloom:.02, top:t.heather, under:t.dirt, deep:t.stone, tall:24,
    height:(X,Z) => 10+4*simplex2(X/95,Z/95)+1.5*ridge(X,Z,28)+12*smooth((simplex2(X/31,Z/31+40)-.8)/.12) },
  { id:'giants', name:'The old giants', icon:'🌲', wet:1, bog:.4, bank:22, woods:[.6,.15], bloom:.03, top:t.grass, under:t.dirt, deep:t.stone, tall:26,
    height:(X,Z) => 11+5*simplex2(X/65,Z/65)+simplex2(X/19,Z/19) },
  { id:'amber', name:'The amber woods', icon:'🍂', wet:1, bog:.3, bank:24, woods:[.26,.3], bloom:.04, top:t.grass, under:t.dirt, deep:t.stone, tall:30,
    height:(X,Z) => 13+8*simplex2(X/100,Z/100)+2*simplex2(X/27,Z/27) },
  { id:'cinder', name:'The cinder land', icon:'🌋', wet:0, bog:0, bank:16, woods:[-.05,0], bloom:0, top:t.ash, under:t.basalt, deep:t.basalt, tall:26, dry:true,
    height (X,Z,x,z,c) {
      const near = Math.hypot(x-c.x,z-c.z), d = near+7*simplex2(X/25,Z/25)*smooth((near-20)/20)
      const cone = 43*Math.max(0,1-Math.max(0,d-14)/112)**1.6
      const h = 9+2.5*simplex2(X/44,Z/44)+3*ridge(X,Z,31)**3+cone
      return near<crater ? craterFloor : near<crater+4 ? Math.max(craterFloor+2,h) : h
    } },
  { id:'meadow', name:'The home meadows', icon:'🌼', wet:1, bog:.6, bank:30, woods:[0,1], bloom:0, top:t.grass, under:t.dirt, deep:t.stone, tall:18 }
]
const at = id => lands.findIndex(l => l.id===id)
const dunes = at('dunes'), mesas = at('mesas'), steppe = at('steppe'), blossom = at('blossom'), snows = at('snows'), moor = at('moor')
const giants = at('giants'), amber = at('amber'), cinder = at('cinder'), meadow = at('meadow')
// A world's number says where it starts: a land by its place in the list, then a
// city or a lair under one, a round of lands for each kind. The lower numbers
// belonged to worlds that no longer exist. Those now start over in the same
// land, or in the meadow, on ground like everybody else's.
export const first = 5+2*lands.length
export const layoutOf = n => n>=first ? n : first+(n>=5 ? (n-5)%lands.length : lands.length-1)
export const crater = 11, craterFloor = 44
const size = 600, soft = 75

// Where several lands meet, each counts for more the nearer its middle is.
// `near` is a list of distances and middles, and `best` the shortest distance.
export function blend (near,best,soft,landOf,height) {
  let sum = 0, h = 0, wet = 0, bog = 0, bank = 0
  for (let k=0;k<near.length;k+=2) {
    const c = near[k+1], w = Math.max(0,1-(near[k]-best)/soft)**2
    if (!w) continue
    const land = landOf(c)
    sum += w
    h += w*height(c)
    wet += w*land.wet
    bog += w*land.bog
    bank += w*land.bank
  }
  return { h:h/sum,wet:wet/sum,bog:bog/sum,bank:bank/sum }
}

// `start` is the land around the start: the meadow, unless the world says otherwise.
export function makeLands (random,dx,dz,hills,start = meadow) {
  // Each seed turns the pattern its own way round.
  const turn = Math.floor(random(0,0,801)*8), centers = new Map()
  function center (i,j) {
    const id = i*65536+j
    let c = centers.get(id)
    if (c) return c
    if (centers.size>400) centers.clear()
    const a = turn&1 ? -i : i, b = turn&2 ? -j : j, home = !i && !j
    const n = (((start+(turn&4 ? a+3*b : 3*a+b))%lands.length)+lands.length)%lands.length
    // Next to the start, a volcano keeps its distance.
    const far = n===cinder && Math.max(Math.abs(i),Math.abs(j))<2 ? 1.3 : 1
    // A volcano that is home stands a walk away.
    centers.set(id,c = home ? { id,x:n===cinder ? 190 : 12,z:15,n,more:n===cinder ? 90 : 0 } :
      { id,x:Math.round((i+(random(i,j,802)-.5)*.62)*size*far),z:Math.round((j+(random(i,j,803)-.5)*.62)*size*far),n,more:random(i,j,805)*110-55 })
    return c
  }
  // Which land a place is in, and the height, water and trees where several meet.
  function find (x,z) {
    const X = x+dx, Z = z+dz
    const u = x+95*simplex2(X/330,Z/330)+26*simplex2(X/90,Z/90)+9*simplex2(X/31,Z/31)
    const v = z+95*simplex2(X/330+31,Z/330)+26*simplex2(X/90+31,Z/90)+9*simplex2(X/31+31,Z/31)
    const i = Math.round(u/size), j = Math.round(v/size), near = []
    let best = Infinity, second = Infinity, first, other, volcano = Infinity, fire
    for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) {
      const c = center(a,b)
      const d = Math.hypot(c.x-u,c.z-v)-c.more
      near.push(d,c)
      if (d<best) { second = best; other = first; best = d; first = c }
      else if (d<second) { second = d; other = c }
      if (c.n!==cinder) continue
      const far = Math.hypot(x-c.x,z-c.z)
      if (far<volcano) { volcano = far; fire = c }
    }
    const mix = blend(near,best,soft,c => lands[c.n],c => lands[c.n].height?.(X,Z,x,z,c) ?? hills(x,z))
    // The border is feathered block by block instead of a clean line.
    const { n } = second-best<11*random(x,z,804) ? other : first
    // `of` is the one patch of land that the place is in, and `edge` grows
    // towards the middle of it.
    // `volcano` is how far the middle of the nearest one is, and `fire` where.
    return { n,of:first,edge:second-best,volcano,fire,...mix,h:Math.max(4,Math.min(60,mix.h)) }
  }
  const land = remembered(find)
  const volcano = (x,z) => land(x,z).volcano
  // The top block, what lies right under it and the rock below, for ground
  // this high. Undefined leaves the meadow to its own rules.
  function soil (n,x,z) {
    if (n===meadow) return
    const { top,under,deep } = lands[n], patch = simplex2((x+dx)/23,(z+dz)/23)+.4*simplex2((x+dx)/7,(z+dz)/7)
    if (n===moor && patch<-.45) return [t.grass,under,deep]
    if (n===amber && patch>.35) return [t.goldGrass,under,deep]
    if (n===cinder) {
      // Rivers of magma run down from the crater and thin out on the plain.
      const { volcano:far,fire:c } = land(x,z), way = Math.atan2(x-c.x,z-c.z)
      const vein = Math.abs(simplex2(Math.sin(way)*2.6+c.x,Math.cos(way)*2.6+far/85))
      if (far<170 && vein<.13*(1-far/190)) return [t.magma,under,deep]
    }
    if (n===cinder && patch>.25) return [t.basalt,under,deep]
    if (n===steppe && patch>.85) return [t.grass,under,deep]
    return [top,under,deep]
  }
  // What grows here: a shape, its wood and its leaves.
  function species (n,x,z,wooded,nearWater) {
    const pick = random(x,z,85)
    if (n===dunes) return nearWater ? { shape:'palm',log:t.oakLog,leaf:t.leaves } : { shape:'cactus',log:t.cactus }
    if (n===mesas) return { shape:pick<.7 ? 'cactus' : 'snag',log:pick<.7 ? t.cactus : t.oakLog }
    if (n===cinder) return { shape:'snag',log:t.oakLog }
    if (n===steppe) return { shape:'umbrella',log:t.oakLog,leaf:t.leaves }
    if (n===blossom) return { shape:'dome',log:t.oakLog,leaf:pick<.8 ? t.blossom : t.leaves }
    if (n===amber) return pick<.3 ? { shape:'birch',log:t.birch,leaf:t.amberLeaves } : { shape:pick<.5 ? 'round' : 'dome',log:t.oakLog,leaf:pick<.62 ? t.scarletLeaves : t.amberLeaves }
    if (n===snows || n===giants) return { shape:'fir',log:t.oakLog,leaf:t.fir }
    return wooded>.28 && pick<.62 ? { shape:'fir',log:t.oakLog,leaf:t.fir } : { shape:'round',log:t.oakLog,leaf:t.leaves }
  }
  // Whether anything may be rooted here at all, beyond what `woods` says.
  const sparse = (n,rank,nearWater) => n===dunes ? rank<(nearWater ? .04 : .0016) : n===mesas ? rank<.0013 : n===cinder && rank<.002
  return { land,volcano,soil,species,sparse,isGiants:n => n===giants }
}

// Trees with a shape of their own, as `put(x,y,z,tile)`. None is wider than six.
export function plant (shape,{log,leaf},h,size,turn,put) {
  const [a,b] = compass[turn]
  const disc = (x,y,z,r,skip = 0) => {
    for (const [i,j] of grid(r)) if (i*i+j*j<=r*r+1 && i*i+j*j>=skip) put(x+i,y,z+j,leaf)
  }
  if (shape==='cactus') {
    const tall = 3+Math.floor(size*3)
    for (let k=1;k<=tall;k++) put(0,h+k,0,log)
    if (size>.3) { put(a,h+2,b,log); put(a*2,h+2,b*2,log); put(a*2,h+3,b*2,log) }
    if (size>.6) { put(-a,h+3,-b,log); put(-a*2,h+3,-b*2,log); put(-a*2,h+4,-b*2,log) }
  } else if (shape==='snag') {
    const tall = 3+Math.floor(size*4)
    for (let k=1;k<=tall;k++) put(0,h+k,0,log)
    put(a,h+tall-1,b,log)
    if (size>.5) { put(-b,h+tall-2,a,log); put(-b*2,h+tall-1,a*2,log) }
  } else if (shape==='palm') {
    const tall = 6+Math.floor(size*4), lean = k => Math.round(2*(k/tall)**2)
    for (let k=1;k<=tall;k++) put(lean(k)*a,h+k,lean(k)*b,log)
    const x = 2*a, z = 2*b, y = h+tall+1
    put(x,y,z,leaf)
    for (const [p,q] of [...compass,[1,1],[-1,-1],[1,-1],[-1,1]]) {
      const far = p && q ? 2 : 3
      for (let k=1;k<=far;k++) put(x+p*k,y-(k===far ? 1 : 0),z+q*k,leaf)
    }
  } else if (shape==='umbrella') {
    const tall = 5+Math.floor(size*3)
    for (let k=1;k<=tall;k++) put(k>tall-2 ? a : 0,h+k,k>tall-2 ? b : 0,log)
    disc(a,h+tall,b,4,5)
    disc(a,h+tall+1,b,3)
  } else if (shape==='birch') {
    const tall = 8+Math.floor(size*4)
    for (let y=4;y<=tall+1;y++) disc(0,h+y,0,y===4 || y>=tall ? 1 : 2,y<tall ? 1 : 0)
    for (let k=1;k<tall;k++) put(0,h+k,0,log)
  } else {
    // A broad, low dome.
    const tall = 4+Math.floor(size*3)
    disc(0,h+tall-1,0,3,2)
    disc(0,h+tall,0,4,1)
    disc(0,h+tall+1,0,3,1)
    disc(0,h+tall+2,0,2)
    for (let k=1;k<=tall+1;k++) put(0,h+k,0,log)
  }
}
export const shapeTop = { cactus:5,snag:6,palm:10,umbrella:8,birch:12,dome:8 }
