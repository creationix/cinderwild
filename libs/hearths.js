import { stairRotation } from './orientation.js'
import { street } from './cities.js'
import { smooth } from './noise.js'

// The home a new world starts from. A star fell where the gate now stands, a
// fox dug it out, and the two of them made a home beside the crater. Each has
// ground of its own around the gate, a room, and one thing to do on the first
// morning. `u` and `v` run from the gate, and +V is the way out of the door.
export const gate = [11,18]
// A home in a city faces the lake. Its square lies this far from the gate.
export const square = [34,-5]
const { abs, max, min, hypot, sin, cos, round } = Math
// The home is a room under a hill, so the ground rises over it.
const hill = (u,v,half,back,front,tall = 6) => tall*(1-smooth(hypot(max(0,abs(u)-half),max(0,back-v,v-front))/5))+
  2.6*max(0,1-(u/half)**2-((v*2-back-front)/(front-back))**2)
const bowl = (u,v,r,deep) => -deep*max(0,1-(u*u+v*v)/(r*r))
const base = 8
// Every home in a city stands on the street.
const cavern = { up:street-base,half:4,back:-17,front:-10,lamps:2 }

// A box is [least U, most U, lowest, highest, least V, most V, block]. One with
// no such block is a hole. Later ones go over earlier ones.
function boxes (u,v,put,t,list) {
  for (const [a,b,low,high,c,d,name] of list) if (u>=a && u<=b && v>=c && v<=d) for (let y=low;y<=high;y++) put(y,t[name])
}
// A ball of leaves, half in the ground if it stands on it.
function ball (u,v,put,x,y,z,r,block) {
  const n = r*r-(u-x)**2-(v-z)**2
  for (let k=-r;k<=r;k++) if (k*k<n) put(y+k,block)
}
// A pitched roof over the whole room, `side` blocks to either side.
function gable (u,v,put,side,back,front,block) {
  const y = base+5+side-abs(u)
  if (y>=base+5 && v>=back && v<=front) for (let k=base+5;k<=y;k++) put(k,block)
}

// One room: a bed, a fire, a chest and a corner for the fox. `half` is how wide
// it is to either side, `back` and `front` where it begins and ends, and `exit`
// how far a way out runs on through whatever is in front.
function room ({ half:w,back:A,front:B,up = 0,wall,post,floor,roof,blanket,lamps = 0,exit = B+1,chair,extra = [] }) {
  const W = w+1, F = base+up, top = F+5
  const both = (a,b,...rest) => [[a,b,...rest],[-b,-a,...rest]]
  return [
    [-W,W,F,top,A-1,B+1,wall],[-w,w,F+1,top-1,A,B],[-W,W,F,F,A-1,B+1,floor],[-W,W,top,top,A-1,B+1,roof],
    ...both(W,W,F+1,top-1,A-1,A-1,post),...both(W,W,F+1,top-1,B+1,B+1,post),...both(2,2,F+1,top-1,B+1,B+1,post),
    ...both(w-1,w-1,F+2,F+3,B+1,B+1,'glass'),[-1,1,F+1,F+3,B+1,exit],[-1,1,F,F,B+1,exit,floor],
    [-w,-w,F+1,F+1,A,A,'quartz'],[-w,-w,F+1,F+1,A+1,A+1,blanket],[1-w,1-w,F+1,F+1,A,A,'treasure'],
    [w,w,F+1,top-1,A,A,'cobblestone'],[w,w,F+1,F+1,A,A,'hearth'],[w,w,F,F,A+1,A+1,'cobblestone'],[w-1,w-1,F+1,F+1,A,A,'craftingTable'],
    [w,w,F+1,F+1,B,B,'barrel'],[-w,-w,F+1,F+2,B,B,'bookshelf'],...both(lamps,lamps,top-1,top-1,A+2,A+2,'lantern'),
    // Where the fox sleeps.
    [1,2,F,F,A+2,A+2,'hay'],[1,1,F+1,F+1,A+2,A+2,chair],...extra
  ]
}
// Twelve old stones in a ring, and one of them has a star on it.
const stones = Array.from({ length:12 },(_,k) => [round(9*sin((k+.5)*Math.PI/6)),round(6-9*cos((k+.5)*Math.PI/6)),12+k%3])
const piles = [[6,5],[-7,3],[8,-4],[-4,10]], orchard = [[-10,-4],[10,-4],[-11,6],[11,6],[-6,13],[6,13]]
// The one dry way over the marsh, by how far it has come.
export const causeway = v => 4*sin(v/4)

// A roof in steps, over a room in a city.
const steps = (block,list) => list.map(([w,back,front],k) => [-w,w,street+6+k,street+6+k,back,front,block])

// `build` runs for every column within `reach` once its ground is there, and
// before the room is put in. `h` is the height of that ground, and `pool(y)`
// leaves water in a cell.
const homes = {
  meadow:{
    room:{ half:4,back:-17,front:-10,wall:'oakPlanks',post:'oakLog',floor:'spruce',roof:'oakPlanks',blanket:'ruby',
      extra:[[-2,-2,12,12,-8,-8,'lantern'],[2,2,12,12,-8,-8,'lantern'],[-5,-5,9,9,-7,-7,'pumpkin'],[5,5,9,9,-7,-7,'pumpkin']] },
    rise:(u,v) => v>-9 ? bowl(u,v,10,3) : hill(u,v,5,-18,-9)
  },
  giants:{
    // Burned hollow by the fall, and still the tallest tree about.
    room:{ half:3,back:-16,front:-10,wall:'strippedOak',post:'oakLog',floor:'oakPlanks',roof:'oakPlanks',blanket:'lime',exit:-5,
      extra:[[-1,1,9,10,-6,-6,'oakLog'],[-1,1,11,11,-6,-6,'fir']] },
    rise:(u,v) => bowl(u,v,8,2),
    build (u,v,put,t) {
      const d = hypot(u,v+13)
      for (let y=21;y<47;y++) if (d<(y%4 ? 10.5 : 6.5)*(47-y)/26) put(y,t.fir)
      for (let y=base;y<42;y++) if (d<7.6-(y-base)*.18) put(y,t.oakLog)
    }
  },
  amber:{
    room:{ half:4,back:-17,front:-10,wall:'birch',post:'oakLog',floor:'cherry',roof:'strippedOak',blanket:'tangerine' },
    rise:(u,v) => bowl(u,v,6,1),
    build (u,v,put,t,pool,h) {
      if (hypot(u,v)<11) put(h,t.goldGrass)
      // Fallen logs, leaned up against each other.
      if (abs(u)<7 && v>-20 && v<-7) for (let y=base+5;y<=base+8+u/2;y++) put(y,t.oakLog)
      piles.forEach(([x,z],k) => ball(u,v,put,x,base,z,3,k%2 ? t.scarletLeaves : t.amberLeaves))
      if (u===6 && v===5) put(base+1,t.barrel)
    }
  },
  blossom:{
    room:{ half:4,back:-17,front:-10,wall:'cherry',post:'spruce',floor:'parquet',roof:'cherry',blanket:'pink',chair:'spruce' },
    rise:(u,v) => bowl(u,v,7,2),
    build (u,v,put,t) {
      gable(u,v,put,6,-19,-8,t.clayTile)
      for (const [x,z] of orchard) {
        ball(u,v,put,x,base+6,z,3,t.blossom)
        boxes(u,v,put,t,[[x,x,base+1,base+5,z,z,'oakLog']])
      }
    }
  },
  moor:{
    room:{ half:4,back:-17,front:-10,wall:'cobblestone',post:'oakLog',floor:'spruce',roof:'oakPlanks',blanket:'violet' },
    rise:() => 0,
    build (u,v,put,t,pool,h) {
      gable(u,v,put,6,-19,-8,t.thatch)
      if (v>-6 && hypot(u,v)<16.5 && abs(u-causeway(v))>1.8 && sin(u*1.1)+sin(v*.9+u)>-.6) { put(h,0); pool(h) }
    }
  },
  pillars:{
    room:{ up:7,half:4,back:-17,front:-10,wall:'limestone',post:'stoneBrick',floor:'spruce',roof:'limestone',blanket:'jadeTile' },
    // A ledge in the cliff, with a way down in front of it.
    rise:(u,v) => v<=-9 ? hill(u,v,5,-18,-9,24) : abs(u)<3 ? max(0,min(7,-2-v)) : 0,
    build (u,v,put,t) {
      boxes(u,v,put,t,stones.map(([x,z,y]) => [x,x,base+1,y,z,z,'limestone']))
      boxes(u,v,put,t,[[stones[4][0],stones[4][0],base+3,base+3,stones[4][1],stones[4][1],'starTile']])
    }
  },
  steppe:{
    dry:true,
    room:{ half:4,back:-16,front:-9,wall:'hay',post:'strippedOak',floor:'parquet',roof:'hay',blanket:'lemon',exit:-4 },
    rise:() => 0,
    build (u,v,put,t,pool,h) {
      const d = hypot(u,v+12.5)
      for (let y=base+1;y<base+13;y++) if (d<8.3-max(0,y-base-4)) put(y,y%3 ? t.hay : t.thatch)
      // Nothing has grown here since, but for one green shoot.
      if (hypot(u,v)<12) put(h,sin(u*.9+v*.4)+sin(v*1.1-u*.5)>.2 ? t.ash : t.dirt)
      boxes(u,v,put,t,[[4,4,base,base,4,4,'grass'],[4,4,base+1,base+1,4,4,'leaves']])
    }
  },
  dunes:{
    dry:true,
    room:{ half:4,back:-19,front:-12,wall:'sandstone',post:'quartz',floor:'parquet',roof:'sandstone',blanket:'teal' },
    rise (u,v) {
      const d = hypot(u,v)
      if (abs(u-4)<3 && abs(v-3)<3) return -3
      return v<-10 && d>10 ? hill(u,v,5,-20,-11) : d<12 ? bowl(u,v,12,4) : 2.4*Math.exp(-(((d-16)/2.4)**2))
    },
    build (u,v,put,t,pool,h) {
      if (v>-10 && hypot(u,v)<10.5) boxes(u,v,put,t,[[u,u,h-2,h-2,v,v,'sandstone'],[u,u,h-1,h-1,v,v,'quartz'],[u,u,h,h,v,v,'glass']])
      // The dew ran out. There's more, two blocks down.
      if (max(abs(u-4),abs(v-3))<2) {
        boxes(u,v,put,t,[[u,u,1,2,v,v,'sandstone'],[u,u,3,3,v,v],[u,u,4,5,v,v,'sand']])
        pool(3)
      }
    }
  },
  mesas:{
    dry:true,
    room:{ half:4,back:-17,front:-10,wall:'redBrick',post:'stoneBrick',floor:'spruce',roof:'redBrick',blanket:'tangerine' },
    rise:(u,v) => v>-9 ? 5*(1-smooth(hypot(u-8,v-9)/7)) : hill(u,v,7,-18,-9,17),
    build (u,v,put,t) {
      // Other people lived here first, on three floors.
      boxes(u,v,put,t,[[-8,8,9,21,-9,-9,'redBrick'],[-8,8,14,14,-9,-9,'stoneBrick'],[-8,8,19,19,-9,-9,'stoneBrick'],
        ...[-6,-2,2,6].flatMap(x => [[x,x,16,17,-9,-9,'glass'],[x,x,21,21,-9,-9]]),[-7,7,14,14,-8,-8,'spruce'],[-7,-7,9,13,-8,-8,'oakLog'],[7,7,9,13,-8,-8,'oakLog']])
    }
  },
  snows:{
    room:{ half:5,back:-20,front:-12,wall:'snow',post:'ice',floor:'oakPlanks',roof:'spruce',blanket:'blue',lamps:3,exit:-5,
      // The storm filled the way out. The spring is as warm as a bath.
      extra:[[-1,1,9,11,-10,-9,'snow'],[3,4,8,8,-16,-14],[3,4,7,7,-16,-14,'magma'],[3,4,6,6,-16,-14,'stone']] },
    rise:(u,v) => hill(u,v,6,-21,-11,7)+bowl(u,v-2,9,2),
    build (u,v,put,t,pool,h) {
      const d = hypot(u,v)
      if (d<8.5) put(h,d<4.5 ? t.grass : (u*u+v*3)%5<2 ? t.snow : t.ice)
      if (u>2 && u<5 && v>-17 && v<-13) pool(base)
    }
  },
  cinder:{
    dry:true,
    room:{ half:4,back:-17,front:-10,wall:'basalt',post:'slateBrick',floor:'slateBrick',roof:'basalt',blanket:'ruby',exit:-4,
      extra:[[-1,1,9,11,-8,-7,'basalt']] },
    rise:(u,v) => hill(u,v,5,-18,-9)+bowl(u,v-4,8,3),
    build (u,v,put,t,pool,h) {
      const d = hypot(u,v-4)
      if (d<9 && (u*7+v*5&7)<3) put(h,d<6 ? t.basalt : t.magma)
    }
  },
  // Under the ground, one in each kind of city.
  lamps:{
    below:true,
    room:{ ...cavern,wall:'limestone',post:'slateBrick',floor:'oakPlanks',roof:'slateBrick',blanket:'teal',
      extra:steps('patina',[[5,-18,-9],[4,-17,-10],[2,-15,-12]]) }
  },
  roots:{
    below:true,
    room:{ ...cavern,wall:'strippedOak',post:'oakLog',floor:'mossBrick',roof:'oakPlanks',blanket:'lime',
      extra:[...steps('thatch',[[6,-19,-8],[5,-18,-9],[3,-16,-11],[1,-14,-13]]),[-5,-5,street+3,street+5,-9,-9,'leaves'],[5,5,street+3,street+5,-9,-9,'leaves']] }
  },
  kiln:{
    below:true,
    room:{ ...cavern,wall:'redBrick',post:'copper',floor:'slateBrick',roof:'gabbro',blanket:'tangerine',
      extra:[...steps('slateTile',[[5,-18,-9],[3,-16,-11]]),[3,4,street+6,street+12,-17,-16,'copper'],[3,3,street+13,street+13,-17,-17,'magma']] },
    // The ash heap where the glassmakers empty their ovens.
    build (u,v,put,t) { boxes(u,v,put,t,[[5,8,street,street,1,5,'ash'],[7,8,street+1,street+1,1,4,'ash'],[8,8,street+2,street+2,2,3,'ash']]) }
  },
  // Harrison's own.
  hollow:{
    below:true,
    room:{ ...cavern,wall:'slateBrick',post:'marble',floor:'slateBrick',roof:'basalt',blanket:'ruby',
      extra:[...steps('basalt',[[5,-18,-9],[3,-16,-11]]),...[-4,4].map(u => [u,u,street+7,street+10,-9,-9,'marble'])] }
  },
  // Jess's own.
  court:{
    below:true,
    room:{ ...cavern,wall:'basalt',post:'gold',floor:'checker',roof:'slateBrick',blanket:'ruby',
      extra:[...steps('roseTile',[[6,-19,-8],[4,-17,-10],[2,-15,-12],[1,-14,-13]]),[0,0,street+10,street+13,-13,-13,'gold']] }
  },
  rime:{
    below:true,
    room:{ ...cavern,wall:'marble',post:'spruce',floor:'spruce',roof:'spruce',blanket:'blue',
      extra:steps('snow',[[5,-18,-9],[4,-17,-10],[3,-16,-11],[2,-15,-12],[1,-14,-13]]) }
  }
}

export const hearths = Object.keys(homes)
// How far the ground around the gate belongs to the home.
export const reach = 25, fade = 30
export function hearth (id) {
  const { room:k,rise = () => 0,build,dry,below } = homes[id], [X,Z] = gate, F = base+(k.up ?? 0), parts = room(k)
  const at = (u,y,v) => [X+u,y,Z+v]
  return {
    id, x:X, z:Z, dry:dry || below, below, rise,
    // In the room: where people wake, where the fox sleeps and what's locked away.
    wake:at(0,F+1,k.front-1), nest:at(1,k.chair ? F+2 : F+1,k.back+2), chest:at(1-k.half,F+1,k.back), spring:id==='snows' && at(3,F+1,-15),
    middle:at(0,F+1,(k.back+k.front)/2), door:at(0,F+1,k.front+4),
    // Monsters keep away from here.
    safe:p => hypot(p[0]-X-.5,p[2]-Z-(k.back+k.front)/2)<10 && abs(p[1]-F)<9,
    inside:p => abs(p[0]-X-.5)<k.half+1.5 && p[2]>Z+k.back-1 && p[2]<Z+k.front+2 && p[1]>F && p[1]<F+6,
    // The hill is behind the gate, so the ground gives way sooner on the other sides.
    // One in a city takes up no ground at all.
    span:(x,z) => below ? Infinity : hypot((x-X)*1.45,max((z-Z)*1.45,Z-z))-reach,
    build (x,z,h,put,t,pool) {
      const u = x-X, v = z-Z
      if (hypot(u,v)>=reach) return
      build?.(u,v,put,t,pool,h)
      boxes(u,v,put,{ ...t,hearth:t.furnaceOn&~31|stairRotation(0,-1) },parts)
    }
  }
}
