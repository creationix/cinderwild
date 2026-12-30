import { simplex2 } from './noise.js'
import { index } from './height.js'
import { smooth } from './relief.js'

// Four kinds of city under the ground, each in a cavern with a life of its own
// and beside a lake hall about 150 blocks across. `u` and `v` run from the
// middle of the square, and the lake lies on the +V side, level with the street.
export const street = -82
export const cities = [
  { id:'lamps',name:'The city of lamps',icon:'🏮' }, { id:'roots',name:'The city in the roots',icon:'🌿' },
  { id:'kiln',name:'The city of kilns',icon:'🏺' }, { id:'rime',name:'The city on the ice',icon:'🧊' }
]
// From the square to the middle of the whole cave, and how far that reaches.
export const middle = 55, span = 122
const { abs, hypot, floor, round, min, max, sqrt, sin } = Math
const size = 62, block = 15, hall = { v:92,a:78,b:80 }
const isles = [[-38,86,11],[40,104,13],[2,140,9]]
// Great pillars hold up the roof, clear of the streets. One stands on an island.
const pillars = [[-37,-30],[37,-30],[-46,6],[46,6],isles[0]]
const boats = [[-18,25],[6,25],[30,25],[-10,60],[20,72]]
// Where a new world's home stands, in place of a house.
export const homeLot = [-30,-8]

export function makeCities ({ random,t,cottage }) {
  const kit = (wall,trim,roof,low = trim) => ({ ...t,oakPlanks:t[wall],strippedOak:t[wall],oakLog:t[trim],spruce:t[trim],cobblestone:t[low],roof:t[roof],wall:t[wall],trim:t[trim] })
  // `ground` paves the streets, `wild` lies beyond them, `rock` lines the cave,
  // `spike` stands about in the wild parts, and `drip` hangs from the roof.
  const looks = {
    lamps:{ ground:[t.cobblestone,t.stoneBrick],wild:[t.shale,t.limestone],rock:[t.limestone,t.marble],vein:t.crystal,bed:t.sand,spike:t.crystal,tall:3,
      pillar:[t.granite,t.limestone,t.crystal],drip:[t.limestone,t.aquaLamp],lamp:t.lantern,plank:t.oakPlanks,post:t.oakLog,hull:t.spruce,trim:t.redBrick,sail:t.quartz,
      core:[t.slateBrick,t.crystal,t.aquaLamp],bridge:t.limestone,kits:[kit('stoneBrick','slateBrick','patina'),kit('limestone','stoneBrick','slateTile'),kit('marble','slateBrick','roseTile')] },
    roots:{ ground:[t.mossBrick,t.grass],wild:[t.grass,t.mossBrick],rock:[t.dirt,t.mossBrick],vein:t.oakLog,bed:t.dirt,spike:t.leaves,tall:2,
      pillar:[t.oakLog,t.oakLog,t.mossBrick],drip:[t.oakLog,t.lantern],lamp:t.lantern,plank:t.strippedOak,post:t.oakLog,hull:t.oakLog,trim:t.strippedOak,sail:t.thatch,
      core:[t.oakLog,t.leaves,t.lime],bridge:t.oakLog,kits:[kit('mossBrick','spruce','jadeTile'),kit('strippedOak','oakLog','thatch','mossBrick'),kit('birch','spruce','leaves','mossBrick')] },
    kiln:{ ground:[t.slateBrick,t.basalt],wild:[t.ash,t.basalt],rock:[t.basalt,t.gabbro],vein:t.magma,bed:t.gabbro,spike:t.basalt,tall:6,
      pillar:[t.basalt,t.gabbro,t.magma],drip:[t.basalt,t.magma],lamp:t.lantern,plank:t.slateBrick,post:t.copper,hull:t.spruce,trim:t.copper,sail:t.tangerine,
      core:[t.copper,t.magma,t.magma],bridge:t.basalt,kits:[kit('redBrick','copper','slateTile','gabbro'),kit('slateBrick','basalt','copper'),kit('redBrick','basalt','clayTile')] },
    rime:{ ground:[t.snow,t.marble],wild:[t.snow,t.ice],rock:[t.ice,t.marble],vein:t.crystal,bed:t.limestone,spike:t.ice,tall:7,
      pillar:[t.ice,t.marble,t.aquaLamp],drip:[t.ice,t.aquaLamp],lamp:t.aquaLamp,plank:t.spruce,post:t.spruce,hull:t.oakPlanks,trim:t.blue,sail:t.quartz,
      core:[t.marble,t.ice,t.aquaLamp],kits:[kit('marble','quartz','slateTile','limestone'),kit('limestone','spruce','snow'),kit('quartz','slateBrick','blue','limestone')] }
  }
  // Which lot a place is on: its middle, what stands there and which way it faces.
  function lot (c,u,v) {
    const a = round(u/block), b = round((v+8)/block), x = a*block, z = b*block-8
    if (b>0 || hypot(x,z)>47 || !a && !b || pillars.some(([p,q]) => hypot(x-p,z-q)<12) ||
      c.home && x===homeLot[0] && z===homeLot[1] || hypot(c.x+x-c.stair.x,c.z+z-c.stair.z)<15) return
    const pick = random(c.x+x,c.z+z,847), { kits } = looks[c.kind]
    return { x,z,tall:pick<.55 ? 2+floor(random(c.x+x,c.z+z,848)*4) : 0,turn:floor(random(c.x+x,c.z+z,849)*4),
      variant:floor(pick*97)%4,kit:kits[floor(pick*31)%kits.length] }
  }
  // The cottages and houses of a city, for its people.
  function lots (c) {
    const list = []
    for (let a=-3;a<=3;a++) for (let b=-3;b<=0;b++) {
      const s = lot(c,a*block,b*block-8)
      if (s) list.push({ x:c.x+s.x,y:street,z:c.z+s.z,turn:s.turn,type:0,village:true })
    }
    return list
  }

  // Dig one column of the cave out, under ground at `h`.
  function cavern (c,x,z,h,put,water,lava,still) {
    const u = x-c.x, v = z-c.z, rough = simplex2(x/19,z/19), look = looks[c.kind], { kind } = c
    const d = hypot(u,v)+4*rough, e = hypot(u/hall.a,(v-hall.v)/hall.b)+.04*rough
    // How far off the wall is.
    const edge = max(size-d,(1-e)*hall.a)
    if (edge<=-3) return
    const mix = ([p,q],y = 0) => simplex2(x/7+y/9,z/7-y/9)>.25 ? q : p
    const lining = y => random(x,z,y+900)<.035 ? look.vein : mix(look.rock,y)
    const dome = max(42*sqrt(max(0,1-(d/size)**2)),32*sqrt(max(0,1-e*e)))
    const roof = min(-36,h-8,street+7+round(dome+3*simplex2(x/9,z/9)))
    // The rock around it. It is thicker where the roof comes down steeply.
    const thick = edge<4 ? 13 : edge<11 ? 6 : 3
    for (let y=edge>0 ? roof+1 : street-2;y<=min(-34,h-6,roof+thick);y++) put(x,y,z,lining(y))
    if (edge<=0) return
    const stair = hypot(x-c.stair.x,z-c.stair.z), basin = kind==='kiln' && abs(u)<=7 && v>=-57 && v<=-45
    const wet = min((v-16-3*simplex2(u/17,c.x))/2.4,(edge-8)/1.5)
    let bed = wet>0 ? street-min(11,1+floor(wet)) : street+(stair<9 || basin ? 0 : round(7*smooth((13-edge)/12)))
    for (const [p,q,r] of isles) bed = max(bed,street+min(3,floor((r-hypot(u-p,v-q)+1.5*rough)*.7)))
    const lake = bed<street, town = !lake && v<16 && edge>=12
    for (let y=bed+1;y<=roof;y++) put(x,y,z,0)
    put(x,bed,z,lake ? random(x,z,855)<.05 ? t.crystal : look.bed : mix(town ? look.ground : look.wild))
    if (lake) {
      for (let y=bed+1;y<=street;y++) if (kind!=='rime' || y<street) still?.push(index(x,y,z))
      if (kind==='rime') put(x,street,z,t.ice)
    } else if (!town && stair>9 && !basin) wilds(x,z,bed,look,put)
    const pillar = min(...pillars.map(([p,q]) => hypot(u-p,v-q)))
    if (pillar<11) hold(c,u,v,bed,roof,look,(y,value) => put(x,y,z,value),x,z)
    // Lights hang from the roof like stars, some at the end of a long stem.
    const drip = random(x,z,854), long = 1+floor(drip*230)
    if (drip<.03 && roof>street+22 && pillar>8) {
      for (let y=roof;y>roof-long;y--) put(x,y,z,look.drip[0])
      put(x,roof-long,z,look.drip[drip<.016 ? 1 : 0])
    }
    if (kind==='rime') {
      // Falls that froze on their way down.
      if (stair>9 && (edge<6 && simplex2(u/9,v/9+c.x)>.35 || hypot(u-30,v-34)<2.5)) for (let y=bed+1;y<=roof;y++) put(x,y,z,random(x,z,y)<.03 ? t.aquaLamp : t.ice)
    } else if (roof<-36 && lake && (u===30 && v===38 || kind==='roots' && u===-26 && v===50)) { put(x,roof+1,z,0); water?.push(index(x,roof+1,z)) }
    if (basin) return fall(u,v,roof,(y,value) => put(x,y,z,value),y => lava?.(x,y,z))
    docks(u,v,bed,look,kind,(y,value) => put(x,y,z,value))
    if (isles.some(([p,q],i) => i && u===p && v===q)) put(x,bed+1,z,t.treasure)
    if (town && pillar>=8 && stair>=9) streets(c,u,v,look,(y,value) => put(x,street+y,z,value))
  }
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
    boats.forEach(([p,q],i) => boat(u-p,v-q,i,look,kind,place))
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
  function streets (c,u,v,look,place) {
    // The square, with a ring of light and what the city is proudest of.
    if (abs(u)<=7 && v>=-15 && v<=-1) {
      const r = hypot(u,v+8), [core,cap,glow] = look.core
      place(0,r<3.6 ? glow : (abs(u)+abs(v+8))%4 ? look.ground[0] : look.ground[1])
      if (r>=2.6 && r<3.6) place(1,look.kits[0].trim)
      if (r<1.5) for (let y=1;y<=(r<1 ? 8 : 4);y++) place(y,y>5 ? cap : core)
      if (abs(u)===6 && (v===-14 || v===-2)) post(look,place)
      return
    }
    const s = lot(c,u,v)
    if (!s) return
    const a = u-s.x, b = v-s.z
    if (a===7 && b===7) return post(look,place)
    const p = [a,-b,-a,b][s.turn], q = [b,a,-b,-a][s.turn]
    if (!s.tall) return cottage(p,q,place,s.kit,s.variant)
    house(p,q,s,look,place)
    top[c.kind](p,q,s.tall*5,s.kit,place)
  }
  function post (look,place) {
    for (let y=1;y<=3;y++) place(y,look.post)
    place(4,look.lamp)
  }
  // What each city puts on a tall house, so its outline shows from the lake.
  const pitch = (a,b,from,steep,tile,place) => {
    const n = max(abs(a),abs(b))
    if (n<=5) for (let y=1;y<=(6-n)*steep;y++) if (y>(5-n)*steep-1) place(from+y,tile)
  }
  const top = {
    lamps (a,b,y,kit,place) { if (max(abs(a),abs(b))===5) place(y+1,(a+b)%2 ? kit.trim : 0) },
    roots (a,b,y,kit,place) { pitch(a,b,y,1,kit.roof,place) },
    kiln (a,b,y,kit,place) {
      const r = max(abs(a-2),abs(b+1))
      if (r<2) for (let k=1;k<=7;k++) place(y+k,r ? kit.trim : k<7 ? t.magma : 0)
    },
    rime (a,b,y,kit,place) { pitch(a,b,y,2,kit.roof,place) }
  }
  // A town house: a room on every floor, with steps along the back wall.
  function house (u,v,{ tall,kit },look,place) {
    const a = abs(u), b = abs(v), top = tall*5
    if (a>5 || b>5) return
    const wall = a===5 || b===5
    for (let y=0;y<=top;y++) {
      const level = y%5===0, up = y%5
      if (wall) {
        const door = v===5 && !u && (y===1 || y===2), pane = (up===2 || up===3) && (a===5 ? b===2 : a===2)
        if (!door) place(y,a===5 && b===5 || level ? kit.trim : pane ? t.glass : kit.wall)
      } else if (level) {
        // Leave the way up open.
        if (!y || y===top || v!==-4 || u<-2) place(y,y===top ? kit.roof : look.plank)
        if (y && !u && !v) place(y-1,look.lamp)
      }
    }
    if (!wall && v===-4) for (let n=0;n<tall-1;n++) if (u>=-3 && u<=1) for (let y=1;y<=u+4;y++) if (n*5+y<=n*5+5) place(n*5+y,t.stoneBrick)
    if (!wall && a===4 && v===3) place(1,u>0 ? t.barrel : t.bookshelf)
  }
  return { cavern,lots,soil:kind => looks[kind].wild }
}
