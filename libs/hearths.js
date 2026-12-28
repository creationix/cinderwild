import { stairRotation } from './orientation.js'

// The home a new world starts from. A star fell where the gate now stands, a
// fox dug it out, and the two of them made a home beside the crater. Each has
// ground of its own around the gate, a room, and one thing to do on the first
// morning. `u` and `v` run from the gate, and +V is the way out of the door.
export const gate = [11,18]
const { abs, max, min, hypot } = Math
const smooth = t => { const n = max(0,min(1,t)); return n*n*(3-2*n) }
// The home is a room under a hill, so the ground rises over it.
const hill = (u,v,half,back,front,tall = 6) => tall*(1-smooth(hypot(max(0,abs(u)-half),max(0,back-v,v-front))/5))+
  2.6*max(0,1-(u/half)**2-((v*2-back-front)/(front-back))**2)
const bowl = (u,v,r,deep) => -deep*max(0,1-(u*u+v*v)/(r*r))
const floor = 8

// One room: a bed, a fire, a chest and a corner for the fox. `k` says how wide
// it is to either side, where it begins and ends, and what it's made of.
function room (u,v,put,t,k) {
  const { half:w,back:A,front:B } = k, a = abs(u), top = floor+5
  if (a>w+1 || v<A-1 || v>B+1) return
  const side = a===w+1, end = v===A-1 || v===B+1
  put(floor,t[k.floor])
  put(top,t[k.roof])
  for (let y=floor+1;y<top;y++) {
    const glass = v===B+1 && a===w-1 && (y===floor+2 || y===floor+3)
    put(y,v===B+1 && a<2 && y<floor+4 ? 0 : side && end || v===B+1 && a===2 ? t[k.post] : glass ? t.glass : side || end ? t[k.wall] : 0)
  }
  if (side || end) return
  if (u===-w && v<A+2) put(floor+1,v===A ? t.quartz : t[k.blanket])
  if (u===w && v===A) for (let y=floor+1;y<top;y++) put(y,y===floor+1 ? t.furnaceOn&~31|stairRotation(0,-1) : t.cobblestone)
  if (u===w && v===A+1) put(floor,t.cobblestone)
  if (u===1-w && v===A) put(floor+1,t.treasure)
  if (u===w-1 && v===A) put(floor+1,t.craftingTable)
  if (u===w && v===B) put(floor+1,t.barrel)
  if (u===-w && v===B) { put(floor+1,t.bookshelf); put(floor+2,t.bookshelf) }
  if (k.lamps ? a===k.lamps && v===B-3 : !u && v===A+2) put(top-1,t.lantern)
  // Where the fox sleeps.
  if (u>0 && u<3 && v===A+2) put(floor,t.hay)
}

// `build` runs for every column within `r` once its ground is there: `h` is
// the height of that ground, and `pool(y)` leaves water in a cell.
const homes = {
  meadow:{
    room:{ half:4,back:-17,front:-10,wall:'oakPlanks',post:'oakLog',floor:'spruce',roof:'oakPlanks',blanket:'ruby' },
    rise:(u,v) => v>-9 ? bowl(u,v,10,3) : hill(u,v,5,-18,-9),
    build (u,v,put,t) {
      if (abs(u)===2 && v===-8) put(floor+4,t.lantern)
      if (abs(u)===5 && v===-7) put(floor+1,t.pumpkin)
    }
  },
  snows:{
    room:{ half:5,back:-20,front:-12,wall:'snow',post:'ice',floor:'oakPlanks',roof:'spruce',blanket:'blue',lamps:3 },
    rise:(u,v) => max(hill(u,v,6,-21,-11,7),0)+bowl(u,v,10,2),
    build (u,v,put,t,pool,h) {
      const d = hypot(u,v), a = abs(u)
      if (d<8.5) put(h,d<4.5 ? t.grass : (u*u+v*3)%5<2 ? t.snow : t.ice)
      // The way out runs through the hill, and the storm filled it in.
      if (a<2 && v>-11 && v<-4) for (let y=floor+1;y<floor+4;y++) put(y,v<-8 ? t.snow : 0)
      if (a<2 && v>-11 && v<-5) put(floor,t.snow)
      // A spring as warm as a bath, over glowing rock.
      if (u>2 && u<5 && v>-17 && v<-13) { put(floor,0); pool(floor); put(floor-1,t.magma); put(floor-2,t.stone) }
    }
  },
  dunes:{
    dry:true,
    room:{ half:4,back:-19,front:-12,wall:'sandstone',post:'quartz',floor:'parquet',roof:'sandstone',blanket:'teal' },
    rise (u,v) {
      const d = hypot(u,v)
      if (abs(u-4)<3 && abs(v-3)<3) return -3
      return v<-10 && d>10 ? max(hill(u,v,5,-20,-11),0) : d<12 ? bowl(u,v,12,4) : 2.4*Math.exp(-(((d-16)/2.4)**2))
    },
    build (u,v,put,t,pool,h) {
      const d = hypot(u,v), a = max(abs(u-4),abs(v-3))
      if (a<2) {
        // The dew ran out. There's more, two blocks down.
        put(4,t.sand); put(3,0); pool(3); put(2,t.sandstone); put(1,t.sandstone)
      } else if (a===2) for (let y=2;y<6;y++) put(y,y===5 ? t.glass : y===4 ? t.quartz : t.sandstone)
      else if (d<10.5 && v>-10) { put(h,t.glass); put(h-1,t.quartz); put(h-2,t.sandstone) }
    }
  }
}

export const hearths = Object.keys(homes)
// How far the ground around the gate belongs to the home.
export const reach = 25, fade = 30
export function hearth (id) {
  const home = homes[id]
  if (!home) return
  const { room:k } = home, [X,Z] = gate, at = (u,y,v) => [X+u,y,Z+v]
  return {
    id, x:X, z:Z, dry:!!home.dry,
    // In the room: where people wake, where the fox sleeps and what's locked away.
    wake:at(0,floor+1,k.front-1), nest:at(1,floor+1,k.back+2), chest:at(1-k.half,floor+1,k.back), spring:id==='snows' && at(3,floor+1,-15),
    middle:at(0,floor+1,(k.back+k.front)/2), door:at(0,floor+1,k.front+4),
    // Monsters keep away from here.
    safe:p => hypot(p[0]-X-.5,p[2]-Z-(k.back+k.front)/2)<10 && p[1]>floor-3 && p[1]<floor+9,
    inside:p => abs(p[0]-X-.5)<k.half+1.5 && p[2]>Z+k.back-1 && p[2]<Z+k.front+2 && p[1]>floor && p[1]<floor+6,
    rise:home.rise,
    // The hill is behind the gate, so the ground gives way sooner on the other sides.
    span:(x,z) => hypot((x-X)*1.45,max((z-Z)*1.45,Z-z))-reach,
    build (x,z,h,put,t,pool) {
      const u = x-X, v = z-Z
      if (hypot(u,v)>=reach) return
      room(u,v,put,t,k)
      home.build(u,v,put,t,pool,h)
    }
  }
}
