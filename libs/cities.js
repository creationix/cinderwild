import { turned } from './orientation.js'
import { simplex2 } from './noise.js'
import { index } from './height.js'
import { smooth } from './noise.js'
import { placeTower } from './towers.js'
import { cityPlans } from '../schematics/city-plans.js'

// Four kinds of city under the ground, each in a cavern with a life of its own
// and beside a lake hall about 150 blocks across. `u` and `v` run from the
// middle of the square, and the lake lies on the +V side, level with the street.
export const street = -82
export const cities = [
  { id:'lamps',name:'The city of lamps',icon:'🏮' }, { id:'roots',name:'The city in the roots',icon:'🌿' },
  { id:'kiln',name:'The city of kilns',icon:'🏺' }, { id:'rime',name:'The city on the ice',icon:'🧊' }
]
// Where some names come from. They are laid out like cities, but nobody lives
// there, they lie under no other world, and the list of beginnings never
// mentions them. `land` is what lies on top, where it matters.
export const lairs = [{ id:'hollow',who:'harrison' },{ id:'court',who:'jess',land:'dunes' }]
export const empty = kind => lairs.some(l => l.id===kind)
export const underground = [...cities,...lairs]
// From the square to the middle of the whole cave, and how far that reaches.
export const middle = 55, span = 128
const { abs, hypot, floor, round, min, max, sqrt, sin, atan2 } = Math
const size = 68, block = 17, hall = { v:92,a:78,b:80 }
const isles = [[-38,86,11],[40,104,13],[2,140,9]]
// Great pillars hold up the roof, clear of the streets. One stands on an island.
const pillars = [[-39,-33],[39,-33],[-47,8],[47,8],isles[0]]
const boats = [[-18,25],[6,25],[30,25],[-10,60],[20,72]]
// Where a new world's home stands, in place of a house.
export const homeLot = [-34,-8]

export function makeCities ({ random,t }) {
  // `ground` paves the streets, `wild` lies beyond them, `rock` lines the cave,
  // `spike` stands about in the wild parts, and `drip` hangs from the roof.
  const looks = {
    lamps:{ ground:[t.cobblestone,t.stoneBrick],wild:[t.shale,t.limestone],rock:[t.limestone,t.marble],vein:t.crystal,bed:t.sand,spike:t.crystal,tall:3,
      pillar:[t.granite,t.limestone,t.crystal],drip:[t.limestone,t.aquaLamp],lamp:t.lantern,plank:t.oakPlanks,post:t.oakLog,hull:t.spruce,trim:t.redBrick,sail:t.quartz,
      core:[t.slateBrick,t.crystal,t.aquaLamp],bridge:t.limestone,rim:t.slateBrick },
    roots:{ ground:[t.mossBrick,t.grass],wild:[t.grass,t.mossBrick],rock:[t.dirt,t.mossBrick],vein:t.oakLog,bed:t.dirt,spike:t.leaves,tall:2,
      pillar:[t.oakLog,t.oakLog,t.mossBrick],drip:[t.oakLog,t.lantern],lamp:t.lantern,plank:t.strippedOak,post:t.oakLog,hull:t.oakLog,trim:t.strippedOak,sail:t.thatch,
      core:[t.oakLog,t.leaves,t.lime],bridge:t.oakLog,rim:t.spruce },
    kiln:{ ground:[t.slateBrick,t.basalt],wild:[t.ash,t.basalt],rock:[t.basalt,t.gabbro],vein:t.magma,bed:t.gabbro,spike:t.basalt,tall:6,
      pillar:[t.basalt,t.gabbro,t.magma],drip:[t.basalt,t.magma],lamp:t.lantern,plank:t.slateBrick,post:t.copper,hull:t.spruce,trim:t.copper,sail:t.tangerine,
      core:[t.copper,t.magma,t.magma],bridge:t.basalt,rim:t.copper },
    rime:{ ground:[t.snow,t.marble],wild:[t.snow,t.ice],rock:[t.ice,t.marble],vein:t.crystal,bed:t.limestone,spike:t.ice,tall:7,
      pillar:[t.ice,t.marble,t.aquaLamp],drip:[t.ice,t.aquaLamp],lamp:t.aquaLamp,plank:t.spruce,post:t.spruce,hull:t.oakPlanks,trim:t.blue,sail:t.quartz,
      core:[t.marble,t.ice,t.aquaLamp],rim:t.quartz },
    hollow:{ ground:[t.slateBrick,t.basalt],wild:[t.ash,t.basalt],rock:[t.basalt,t.slateBrick],vein:t.ruby,bed:t.gabbro,spike:0,tall:0,
      pillar:[t.marble,t.basalt,t.quartz],drip:[t.basalt,t.marble],lamp:t.lantern,plank:t.spruce,post:t.basalt,hull:t.spruce,trim:t.basalt,sail:t.ash,
      core:[],bridge:t.basalt },
    court:{ ground:[t.checker,t.marble],wild:[t.redSand,t.sand],rock:[t.redRock,t.sandstone],vein:t.gold,bed:t.redSand,spike:0,tall:0,
      pillar:[t.basalt,t.gold,t.ruby],drip:[t.basalt,t.lantern],lamp:t.lantern,plank:t.slateBrick,post:t.gold,hull:t.basalt,trim:t.gold,sail:t.ruby,
      core:[],bridge:t.marble }
  }
  // Plan each skyline in lot order, independent of which chunks load first.
  // Step down to the quay, leaving gaps through which to see the rear towers.
  const layouts = new WeakMap()
  function layout (c) {
    if (layouts.has(c)) return layouts.get(c)
    const map = new Map(), used = new Set()
    const side = random(c.x,c.z,850)<.5 ? -1 : 1
    for (let a=-3;a<=3;a++) for (let b=-2;b<=0;b++) {
      const x = a*block, z = b*block-8, X = c.x+x, Z = c.z+z
      const distance = (p,q) => hypot(max(0,abs(X-p)-8),max(0,abs(Z-q)-8))
      // Leave the square, the starter house and the lava basin clear.
      if (hypot(x,z)>52 || !a && (!b || c.kind==='kiln' && b===-2) ||
        c.home && x===homeLot[0] && z===homeLot[1] || distance(c.stair.x,c.stair.z)<8 ||
        pillars.some(([p,q]) => distance(c.x+p,c.z+q)<8) || c.kind==='hollow' && random(X,Z,846)<.45) continue
      const n = random(X,Z,847)
      const floors = b===-2 ? a===side ? 5 : 3+floor(n*3) :
        b===-1 ? (a===-side ? 4 : 2)+floor(n*2) :
        a===side ? 3+floor(n*3) : 1+floor(n*2)
      const group = (cityPlans[c.kind] ?? cityPlans.rime)[floors-1]
      const pool = group.filter(p => !used.has(p))
      // Break up repeated roof lines along a street.
      const near = [map.get(a-1+7*b),map.get(a+7*(b-1)),a===1 && map.get(-1+7*b)]
      const other = pool.filter(p => !near.some(s => s && s.plan.building===p.building))
      const pick = other.length ? other : pool
      const plan = pick[floor(random(X,Z,848)*pick.length)]
      // Face the lake or the square. On each side lane a few doors open
      // directly onto the lane, away from the pillars and stair shaft.
      const turn = a && (b ? random(X,Z,849)<.5 : a===-side) ? (a>0 ? 3 : 1) : 0
      const paint = (a+b+(a<0 ? 1 : 0)+(side>0 ? 1 : 0))&1
      used.add(plan)
      map.set(a+7*b,{ x,z,turn,plan,paint })
    }
    layouts.set(c,map)
    return map
  }
  // The cottages and houses of a city, for its people.
  function lots (c) {
    // Every lamp in a lair is lit, and nobody is home.
    return empty(c.kind) ? [] : Array.from(layout(c).values(),s => ({
      x:c.x+s.x,y:street,z:c.z+s.z,turn:s.turn,type:0,village:true,plan:s.plan,paint:s.paint
    }))
  }

  // Dig one column of the cave out, under ground at `h`.
  function cavern (c,x,z,h,put,water,lava,still) {
    const u = x-c.x, v = z-c.z, rough = simplex2(x/19,z/19), look = looks[c.kind], { kind } = c
    const d = hypot(u,v)+4*rough, e = hypot(u/hall.a,(v-hall.v)/hall.b)+.04*rough
    // How far off the wall is.
    const edge = max(size-d,(1-e)*hall.a)
    if (edge<=-3) return
    const mix = ([p,q],y = 0) => simplex2(x/7+y/9,z/7-y/9)>.25 ? q : p
    const lining = y => kind==='hollow' && edge<=1 && watched(u,v,y) ? t.lantern : random(x,z,y+900)<.012 ? look.vein : mix(look.rock,y)
    const dome = max(42*sqrt(max(0,1-(d/size)**2)),32*sqrt(max(0,1-e*e)))
    // Reserve the entire lot, including the eaves at the rim of the dome.
    const lot = lotAt(c,u,v)
    const clear = lot ? lot.plan.h+2 : 0
    const roof = min(-36,h-8,street+max(clear,7+round(dome+3*simplex2(x/9,z/9))))
    // The rock around it. It is thicker where the roof comes down steeply.
    const thick = edge<4 ? 13 : edge<11 ? 6 : 3
    for (let y=edge>0 ? roof+1 : street-2;y<=min(-34,h-6,roof+thick);y++) put(x,y,z,lining(y))
    if (edge<=0) return
    const stair = hypot(x-c.stair.x,z-c.stair.z), basin = kind==='kiln' && abs(u)<=7 && v>=-57 && v<=-45
    const wet = min((v-16-3*simplex2(u/17,c.x))/2.4,(edge-8)/1.5)
    let bed = wet>0 ? street-min(11,1+floor(wet)) : street+(stair<9 || basin ? 0 : round(7*smooth((13-edge)/12)))
    for (const [p,q,r] of isles) bed = max(bed,street+min(3,floor((r-hypot(u-p,v-q)+1.5*rough)*.7)))
    if (lot) bed = street
    const lake = bed<street, town = !lake && v<16 && (edge>=12 || lot)
    for (let y=bed+1;y<=roof;y++) put(x,y,z,0)
    put(x,bed,z,lake ? random(x,z,855)<.05 ? t.crystal : look.bed : mix(town ? look.ground : look.wild))
    if (lake) {
      for (let y=bed+1;y<=street;y++) if (kind!=='rime' || y<street) still?.push(index(x,y,z))
      if (kind==='rime') put(x,street,z,t.ice)
    } else if (!town && stair>9 && !basin) wilds(x,z,bed,look,put)
    const pillar = min(...pillars.map(([p,q]) => hypot(u-p,v-q)))
    if (pillar<11) hold(c,u,v,bed,roof,look,(y,value) => put(x,y,z,value),x,z)
    // Stems hang from the roof, and a few of the longest hold a light. The
    // streets light themselves, so the roof stays dim.
    const drip = random(x,z,854), long = 1+floor(drip*230)
    if (drip<.03 && roof>street+22 && roof-long>street+clear && pillar>8) {
      for (let y=roof;y>roof-long;y--) put(x,y,z,look.drip[0])
      put(x,roof-long,z,look.drip[drip>.0265 ? 1 : 0])
    }
    if (kind==='rime') {
      // Falls that froze on their way down.
      if (!lot && stair>9 && (edge<6 && simplex2(u/9,v/9+c.x)>.35 || hypot(u-30,v-34)<2.5)) for (let y=bed+1;y<=roof;y++) put(x,y,z,random(x,z,y)<.03 ? t.aquaLamp : t.ice)
    } else if (roof<-36 && lake && (u===30 && v===38 || kind==='roots' && u===-26 && v===50)) { put(x,roof+1,z,0); water?.push(index(x,roof+1,z)) }
    const set = { hollow:haunt,court:ball }[kind]
    set?.(c,u,v,bed,roof,(lot || stair<=9 || pillar<8),(y,value) => put(x,y,z,value))
    if (basin) return fall(u,v,roof,(y,value) => put(x,y,z,value),y => lava?.(x,y,z))
    docks(u,v,bed,look,kind,(y,value) => put(x,y,z,value))
    if (isles.some(([p,q],i) => i && u===p && v===q)) put(x,bed+1,z,t.treasure)
    if (town && (lot || pillar>=8 && stair>=9)) streets(c,u,v,look,lot,(y,value) => put(x,street+y,z,value))
  }
  // Pairs of eyes in the walls of the hollow, some of them very far apart.
  function watched (u,v,y) {
    const far = v>40, a = round(atan2(u,far ? v-hall.v : v)*(far ? hall.a : size)), i = floor(a/11), up = y-street
    return up>4 && up%7===3 && random(i,floor(up/7),far ? 881 : 882)<.3 && (a-i*11===3 || a-i*11===(random(i,up,883)<.3 ? 8 : 6))
  }
  // What stands about in the hollow. `taken` leaves room for houses and ways up.
  function haunt (c,u,v,bed,roof,taken,place) {
    // The ribs of something enormous close over the pier, and hang from its spine.
    if (v>=20 && v<=66) {
      const n = floor((v-20)/9), wide = 27-abs(n-2)*2, high = 25-abs(n-2)*2, y0 = street+27
      if ((v-20)%9<2) for (let y=bed+1;y<=y0;y++) {
        const r = hypot(u/wide,max(0,y-street)/high), t2 = y<=street ? abs(abs(u)-wide)<1.6 : abs(r-1)<1.7/wide
        if (t2) place(y,t.marble)
      }
      if (abs(u)<=1) for (let y=street+high-1;y<=y0+(v%3 ? 0 : 1);y++) place(y,v%3 ? t.quartz : t.marble)
      if (abs(u)<=3 && v%3===0) place(street+26,t.marble)
    }
    // Its skull stands in the water beyond, and looks back at the pier.
    const a = u, b = v-84
    if (abs(a)<=13 && abs(b)<=14) {
      for (let y=bed+1;y<=street+27;y++) {
        const up = y-street-14, shell = hypot(a/12.5,b/13,up/12.5), jaw = up<-5 && abs(a)<=8 && b<=3 && b>=-12
        const socket = hypot((abs(a)-5)/3.3,(up-1)/3.6)<1 && b<0, nose = abs(a)<=1.5+(-1-up)*.3 && up<-1 && up>-5 && b<-6
        const mouth = up<=-7 && up>=-10 && b<-2
        if (shell>1 && !jaw) { if (y<=street && hypot(a,b)<7) place(y,t.marble); continue }
        if (socket || nose) {
          // Far back in each socket, a light.
          if (socket && b>-6) place(y,hypot(abs(a)-5,up-1)<1.6 && b<-3 ? t.magma : t.gabbro)
          else if (b>-6) place(y,t.gabbro)
          continue
        }
        place(y,mouth ? b===-12 && abs(a)%2===0 || b===-11 && abs(a)%2===0 ? t.quartz : t.gabbro : t.marble)
      }
      return
    }
    if (bed<street || taken) return
    // A chair, much too large, in the middle of the square.
    const s = v+8
    if (abs(u)<=3 && s>=-5 && s<=2) {
      const spine = s===-4 && 9-abs(u)*(abs(u)%2 ? 2 : 1), arm = abs(u)===3 && s>-4 && s<2 ? 4 : 0
      const seat = abs(u)<3 && s>-4 && s<1 ? 2 : 0
      for (let y=1;y<=max(spine || 0,arm,seat);y++) place(street+y,y===2 && seat && !arm ? t.ruby : t.marble)
      return
    }
    if (crowded(u,v)) return
    dead(c,u,v,bed,place)
    // Pale figures, all standing perfectly still.
    if (random(u,v,884)<.013 && abs(u)%17!==0) {
      for (let y=1;y<=2;y++) place(bed+y,t.basalt)
      place(bed+3,t.quartz)
    }
  }
  // A ball was going on in the court when the desert came down on it.
  function ball (c,u,v,bed,roof,taken,place) {
    // A blood moon hangs over the lake on a chain.
    const far = hypot(u,v-84)
    if (far<10) for (let y=street+13;y<=roof;y++) {
      const d = hypot(far,y-street-23)
      if (d<=9.5) place(y,d>8 && simplex2(u/4+y/5,v/4-y/5)>.15 ? t.magma : t.ruby)
      else if (far<=1 && y>street+23) place(y,t.basalt)
    }
    // The sand is still coming in.
    if (min(hypot(u-44,v-104),hypot(u-6,v-140))<1.6) for (let y=bed+1;y<=roof;y++) place(y,t.sand)
    // Pointed arches over the pier, each with a lamp on a chain.
    const row = v-20
    if (row>=0 && row<=28 && row%9<2) for (let y=bed+1;y<=street+20;y++) {
      const up = y-street
      if (up<=0 ? abs(abs(u)-12)<=1 : abs(hypot(abs(u)+8,up)-20)<1.3) place(y,up>0 && up%5===0 ? t.gold : t.marble)
      else if (!u && !(row%9) && up>=12 && up<18) place(y,up===12 ? t.lantern : t.basalt)
    }
    if (bed<street || taken) return
    // An open coffin stands at the head of the dance floor, lined in red.
    const s = v+8, a = abs(u)
    if (a<=4 && s>=-6 && s<=-2) {
      place(street+1,t.slateBrick)
      if (a===4 && s===-3) { for (let y=2;y<4;y++) place(street+y,t.quartz); place(street+4,t.lantern) }
      for (let y=2;y<=11;y++) {
        const wide = y<=8 ? 1.3+y*.24 : 3.2-(y-8)*.6, rim = a>wide-1 || y===11
        if (a<=wide && (s===-5 || s===-4 && rim)) place(street+y,rim ? s===-5 ? t.basalt : t.gold : t.ruby)
      }
      return
    }
    // The guests never left. They turned to stone in each other's arms.
    for (const [p,q] of [[-6,0],[5,0],[-5,4],[4,4]]) if (s-q===u-p && (u===p || u===p+1)) {
      for (let y=1;y<4;y++) place(street+y,y===3 ? t.quartz : u===p ? t.gabbro : y===1 ? t.ruby : t.marble)
    }
    if (crowded(u,v)) return
    dead(c,u,v,bed,place)
    // The rose garden has done very well without any sun.
    if (random(u,v,886)<.06 && a%17!==0) { place(bed+1,t.fir); place(bed+2,t.scarletLeaves) }
  }
  // Too near the square, the player's home or the lake for anything to stand.
  const crowded = (u,v) => v>9 || hypot(u,v+8)<10 || hypot(u-homeLot[0],v-homeLot[1])<17
  // Trees that died a long time ago, each with one arm still up. All of a
  // tree needs room, or part of it would be left hanging.
  function dead (c,u,v,bed,place) {
    const i = round(u/13), j = round(v/13), n = random(i,j,885), p = i*13+floor(n*50)%3, q = j*13+floor(n*90)%3
    if (n>.6) return
    const way = n<.3 ? 1 : -1, [x,z] = floor(n*40)%2 ? [way,0] : [0,way], far = (u-p)*x+(v-q)*z
    if (far<0 || far>3 || hypot(u-p-far*x,v-q-far*z) || ![0,2,3].every(k => free(c,p+k*x,q+k*z))) return
    const tall = 5+floor(n*9)
    for (let y=far ? street+tall-5+far : bed+1;y<=street+tall-(far ? 4-far : 0);y++) place(y,t.spruce)
  }
  const lotAt = (c,u,v) => v<=0 && v>=-50 && abs(u)<=59 ? layout(c).get(round(u/block)+7*round((v+8)/block)) : undefined
  const free = (c,u,v) => !crowded(u,v) && hypot(u,v)<size-9 && !lotAt(c,u,v) &&
    pillars.every(([p,q]) => hypot(u-p,v-q)>9) && hypot(c.x+u-c.stair.x,c.z+v-c.stair.z)>10
  function wilds (x,z,bed,look,put) {
    const n = random(x,z,856)
    if (n<.05) for (let y=1;y<=1+n*20*look.tall;y++) put(x,bed+y,z,look.spike)
  }
  // Roots wind their way down. Stone stands straight.
  function hold ({ kind },u,v,bed,roof,look,place,x,z) {
    for (const [p,q] of pillars) for (let y=bed;y<=roof;y++) {
      const up = y-street, lean = kind==='roots' ? min(2.4,max(0,up)/8) : 0
      const flare = max(0,3-up*.6,4-(roof-y)*.5)
      if (hypot(u-p-lean*sin(up/6+p),v-q-lean*sin(up/7+q))<3.2+flare) place(y,random(x,z,y)<.06 ? look.pillar[2] : (y+p+99)%11<2 ? look.pillar[1] : look.pillar[0])
    }
  }
  // Lava comes down through the roof into a stone basin behind the houses.
  function fall (u,v,roof,place,lava) {
    if (abs(u)===7 || v===-57 || v===-45) return place(street+1,t.gabbro)
    place(street-2,t.magma)
    const down = abs(u)<=1 && (v===-52 || v===-51)
    for (let y=street-1;y<=(down ? roof : street);y++) { place(y,0); lava(y) }
  }
  function docks (u,v,bed,look,kind,place) {
    if (abs(u)<=38 && v>=12 && v<=14) return place(street,look.plank)
    const p = round(u/24)*24, a = abs(u-p)
    if (abs(p)<=24 && v>14) {
      if (a<=1 && v<=34 || a<=4 && v>=33 && v<=35) return place(street,look.plank)
      if (a===2 && v<=32 && v%6===2) {
        for (let y=bed+1;y<=street+1;y++) place(y,look.post)
        return place(street+2,look.lamp)
      }
    }
    // A long bridge to the nearest island. Nobody needs one on the ice.
    const t = (v-14)/64
    if (look.bridge && t>0 && t<=1 && abs(u+34+round(4*t))<=1) {
      const y = street+round(4*sin(t*Math.PI)), side = u+34+round(4*t)
      for (let k=side || v%8 ? y-1 : bed+1;k<=y;k++) place(k,look.bridge)
      if (side===1 && v%16===8) { place(y+1,look.post); place(y+2,look.lamp) }
      return
    }
    if (kind!=='hollow') boats.forEach(([p,q],i) => boat(u-p,v-q,i,look,kind,place))
  }
  // Every boat has its bow to the open water. Those on the ice stand on runners.
  function boat (b,l,i,look,kind,place) {
    const beam = l>3 ? 1 : 2, deck = street+(kind==='rime' ? 2 : 0)
    if (abs(b)>beam || abs(l)>5 || l===5 && b) return
    if (kind==='rime' && abs(b)===1 && abs(l)<4) place(street+1,t.copper)
    place(deck,look.hull)
    // The people of the roots only need a raft.
    if (kind!=='roots' && (abs(b)===beam || l===-5 || l>=4)) place(deck+1,i%2 ? look.trim : look.plank)
    if (!b && !l) for (let y=1;y<=7;y++) place(deck+y,look.post)
    if (!b && abs(l)===1) for (let y=4;y<=6;y++) place(deck+y,i%2 ? look.trim : look.sail)
    if (!b && l===-4) { place(deck+1,look.hull); place(deck+2,look.lamp) }
  }
  function streets (c,u,v,look,s,place) {
    // The square, with a ring of light and what the city is proudest of.
    if (abs(u)<=7 && v>=-15 && v<=-1) {
      const r = hypot(u,v+8), [core,cap,glow] = look.core
      if (empty(c.kind)) return place(0,floor(r)%3 ? look.ground[0] : t.marble)
      place(0,r<3.6 ? glow : (abs(u)+abs(v+8))%4 ? look.ground[0] : look.ground[1])
      if (r>=2.6 && r<3.6) place(1,look.rim)
      if (r<1.5) for (let y=1;y<=(r<1 ? 8 : 4);y++) place(y,y>5 ? cap : core)
      if (abs(u)===6 && (v===-14 || v===-2)) post(look,place)
      return
    }
    if (!s) return
    const a = u-s.x, b = v-s.z
    if (a===8 && b===8) return post(look,place)
    placeTower(c.kind,s,...turned(a,b,-s.turn),t,place)
  }
  function post (look,place) {
    for (let y=1;y<=3;y++) place(y,look.post)
    place(4,look.lamp)
  }
  return { cavern,lots,soil:kind => looks[kind].wild }
}
