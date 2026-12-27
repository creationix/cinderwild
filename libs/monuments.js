import { spiral } from './landmarks.js'

// Great buildings, each at home in its own lands. As with the others, `u` and
// `v` run from the middle, +V points out of the entrance, and `put(y,block)`
// fills the column. All of them can be walked into, stand on the ground, and
// stay well under the number of blocks that can fall at once.
const { abs, max, min, floor, round, hypot, PI } = Math
const odd = (u,v,k = 0) => abs(Math.sin(u*12.9898+v*78.233+k*37.719)*43758.5453)%1
const fill = (put,from,to,block) => { for (let y=from;y<=to;y++) put(y,typeof block==='function' ? block(y) : block) }
// Two courses deep, so that every step shares a face with the next.
const pitch = (put,y,roof) => { put(y,roof); put(y-1,roof) }

// A winding stair around a lit post, five blocks wide.
function winding (u,v,from,to,put,t) {
  if (!u && !v) return fill(put,from,to,y => y%4===2 ? t.lantern : t.spruce)
  if (max(abs(u),abs(v))!==2) return
  for (let y=from;y<=to;y++) {
    const [x,z] = spiral[(y-from)%16], [i,j] = spiral[(y-from+15)%16]
    if (x!==u || z!==v) continue
    // The tread below carries this one.
    if (y>from) put(y-1,t.spruce)
    put(y,t.stair,x-i,z-j)
  }
}

// A stepped tomb. A passage leads to a hall with a gilded coffin, and another
// chamber lies hidden above it.
const tomb = (stone,band) => (u,v,put,t) => {
  const a = abs(u), b = abs(v), r = max(a,b)
  if (r<=16) {
    const passage = a<=1 && v>5, top = floor((16-r)*1.25)
    for (let y=0;y<=top;y++) {
      const hall = y && y<8 && r<=5-max(0,y-5), hidden = y>=11 && y<=13 && r<=2
      if (hall || hidden || passage && y && y<=4) continue
      put(y,!y && (r<=5 || passage) ? t.checker : y>=18 ? t.gold : y%4===3 ? t[band] : t[stone])
    }
    if (a===4 && b===4) fill(put,1,6,y => y===4 ? t.lantern : t.quartz)
    if (!u && (v===-3 || v===-2)) { put(1,t.blue); put(2,t.gold) }
    if (a===3 && v===-4) put(1,t.treasure)
    if (!u && !v) put(11,t.treasure)
    if (a===2 && b===2) put(11,t.aquaLamp)
  }
  // The doorway stands out from the steps, between two needles of stone.
  if (v>=13 && v<=16 && a<=3) {
    if (a>1) fill(put,1,6,y => y===5 ? t.blue : t.quartz)
    fill(put,5,6,y => a ? t.quartz : t.gold)
    put(7,t.quartz)
  }
  if (a===7 && v===17) fill(put,1,10,y => y>8 ? t.gold : y%3 ? t.quartz : t.blue)
}

// Five storeys under wide eaves, around one winding stair.
function pagoda (u,v,put,t) {
  const a = abs(u), b = abs(v), r = max(a,b), roof = t.roof ?? t.jadeTile
  if (r<=11) { put(0,t.stoneBrick); if (r<=10) put(1,(a+b)%2 ? t.stoneBrick : t.cobblestone) }
  if (v===11 && a<=2) put(1,t.stair)
  for (let k=0;k<5;k++) {
    const F = 1+7*k, w = 8-k
    if (r<=w && r>2) put(F,t.parquet)
    if (r===w) fill(put,F+1,F+6,y => {
      if (v===w && a<=1 && y<=F+3 && !k) return 0
      return a===b || min(a,b)%3===0 && y!==F+3 ? t.ruby : y===F+1 || y===F+5 ? t.cherry : y<=F+4 ? min(a,b)%3===1 ? t.glass : t.quartz : t.quartz
    })
    if (r>=w-(k<4) && r<=w+3) {
      pitch(put,F+6-max(0,min(2,r-w)),roof)
      if (a===b && r===w+3) { put(F+5,t.gold); put(F+2,t.lantern) }
    }
    if (k===4 && r<w) pitch(put,F+6+w-r,roof)
  }
  winding(u,v,2,29,put,t)
  if (!u && !v) fill(put,40,44,t.gold)
  if (u===3 && !v) put(30,t.treasure)
  if (a===7 && v===13) { fill(put,1,2,t.mossBrick); put(3,t.lantern) }
  // A red gate over the path.
  if (v>11 && a<=2) put(0,a===2 ? t.cobblestone : t.stoneBrick)
  if (v===16 && a<=6) {
    if (a===4) fill(put,1,8,t.ruby)
    if (a<=4) put(6,t.ruby)
    if (!u) put(7,t.gold)
    if (a<=5) put(8,t.ruby)
    put(9,t.slateTile)
  }
}

// One huge trunk with a stair winding round it, up to three huts in the crown.
const huts = [9,19,29].map(y => { const turn = (y-1)/16*2*PI; return [y,round(8*Math.cos(turn)),round(8*Math.sin(turn))] })
function treehouse (u,v,put,t) {
  const r = hypot(u,v), turn = (Math.atan2(v,u)/(2*PI)+1)%1, roof = t.roof ?? t.thatch
  for (let y=35;y<=46;y++) {
    const e = (r/(14+1.6*Math.sin(turn*10*PI+y*.5)))**2+((y-38)/(8+Math.sin(turn*6*PI)))**2
    if (e<=1 && e>.5) put(y,y>41 && odd(u,v,y)>.6 ? t.fir : t.leaves)
  }
  if (min(abs(u),abs(v))<=1 && r<=12) put(36,t.oakLog)
  for (let y=0;y<=40;y++) if (r<=(y>30 ? 2.6 : 3.6)+max(0,3-y)*.9) put(y,t.oakLog)
  const steps = [0,1].map(n => floor((turn+n)*16)+1).filter(y => y<=29)
  for (const [Y,x,z] of huts) {
    const d = hypot(u-x,v-z)
    if (d>5.6 || r<=3.6) continue
    if (steps.some(y => y<Y && y>=Y-3 && r>3.6 && r<=6.2)) continue
    put(Y,t.parquet)
    const rim = d>4.7
    if (rim && r>6.2) put(Y+1,(u+v)%2 ? t.spruce : t.oakLog)
    if (rim && (u===x || v===z)) put(Y-1,t.lantern)
    const w = round(d)
    // Open toward the trunk, so the stair can pass.
    if (w>2 && r<=6.2) continue
    if (w===3) fill(put,Y+1,Y+4,y => (u===x || v===z) && y===Y+2 ? t.glass : y===Y+4 ? t.oakLog : t.oakPlanks)
    if (w<=4) pitch(put,Y+8-w,roof)
    if (u===x && v===z) put(Y+1,Y===29 ? t.treasure : t.craftingTable)
  }
  if (r>3.6 && r<=6.2) for (const y of steps) put(y,t.spruce)
}

// A long timber hall with a fire down the middle and beasts on the gables.
function feast (u,v,put,t) {
  const a = abs(u), b = abs(v), roof = t.roof ?? t.slateTile
  if (a<=7 && b<=15) {
    put(0,!a && b<=7 ? t.magma : a<=1 && b<=8 ? t.slateBrick : t.parquet)
    const wall = b===15 ? 11-a+1 : a===7 ? 5 : 0
    for (let y=1;y<=wall;y++) {
      if (v===15 && a<=1 && y<=4) continue
      const post = a===7 ? b%5===0 : a===3
      put(y,y===1 ? t.cobblestone : post ? t.oakLog : b===15 && y===8 && a<=1 ? t.glass : a===7 && y===3 && b%5===2 ? t.glass :
        a===7 && y===4 ? (v+15)%4<2 ? t.ruby : t.gold : t.oakPlanks)
    }
    if (a===4 && b%5===0 && b<15) fill(put,1,9,y => y===5 ? t.lantern : t.oakLog)
    if (a===5 && b%5 && b<13) put(1,t.oakPlanks)
    if (v===-13 && a<=2) { put(1,t.gold); if (!a) put(2,t.ruby) }
    if (v===-13 && a===4) put(1,t.treasure)
    if (v===-14 && a<=1) fill(put,1,5,a ? t.ruby : t.gold)
  }
  if (a<=9 && b<=16) pitch(put,13-a,roof)
  // The gable closes against the slope.
  if (b===15 && a<7) put(12-a,t.oakPlanks)
  // Carved heads reach out from the ridge.
  if (!a && b>=16 && b<=18) fill(put,b===16 ? 11 : b===17 ? 14 : 16,b===18 ? 17 : 17,y => b===17 && y===16 ? t.gold : t.oakLog)
  if (v>15 && a<=1) put(0,t.cobblestone)
  if (v===17 && a===3) { fill(put,1,3,t.oakLog); put(4,t.lantern) }
}

// Rows of seats around sand, inside two rings of arches. One side has fallen.
function arena (u,v,put,t) {
  const r = hypot(u,v), a = abs(u), b = abs(v)
  if (r>18) return
  const turn = Math.atan2(v,u), gate = min(a,b)<=1 && r>7
  const fallen = max(0,1-abs(turn-.8)/.8), high = round(14-9*min(1,fallen*1.6)-(fallen ? odd(u,v)*3 : 0))
  put(0,r<8 ? t.sand : t.quartz)
  if (r>=8 && r<15) fill(put,1,floor(r)-6,y => gate && y<=4 ? 0 : (y+floor(r))%2 ? t.quartz : t.stoneBrick)
  if (r>=15) {
    const bay = ((turn/PI*12)%1+1)%1, open = bay>.22 && bay<.78
    for (let y=1;y<=high;y++) {
      const rise = y>7 ? y-7 : y
      if (gate && y<=4 || r>=16 && open && rise<=4 && (y<7 || high>12) && !(rise===4 && abs(bay-.5)>.16)) continue
      put(y,y===7 || y===14 ? t.redBrick : r<16 && y<7 ? t.quartz : y===13 ? t.stoneBrick : t.quartz)
    }
  }
  if (r<1.5) put(1,t.stoneBrick)
  if (!u && !v) { put(1,t.gold); put(2,t.treasure) }
  // The ruler's box, across from the gate.
  if (v<=-11 && v>=-13 && a<=3 && a>1) fill(put,5,9,y => y===9 ? t.lantern : t.stoneBrick)
  if (v===-13 && a<=1) fill(put,5,8,a ? t.ruby : t.gold)
  if (r>=5.5 && r<6.5 && a===b) { fill(put,1,2,t.redBrick); put(3,t.lantern) }
}

// The shell of an abbey, open to the sky, with its bell tower still up.
function abbey (u,v,put,t) {
  const a = abs(u), b = abs(v), bay = ((v%4)+4)%4, worn = y => odd(u,v,y)<.35 ? t.mossBrick : t.stoneBrick
  const left = 12-floor(5*odd(floor(v/3),u>0 ? 1 : 2))-(v>4 ? 3 : 0)
  if (a<=6 && b<=16 && odd(u,v,9)<.8) put(0,odd(u,v,3)<.3 ? t.mossBrick : a<=1 ? t.checker : t.stoneBrick)
  if (a===6 && b<16) for (let y=1;y<=left;y++) {
    if (bay!==2 && y>=3 && y<=(left<10 ? left : bay ? 7 : 8)) continue
    put(y,worn(y))
  }
  // Props lean in between the windows.
  if (bay===2 && b<16 && left>=9) {
    if (a===9) fill(put,0,7,worn)
    if (a===8) fill(put,7,8,worn)
    if (a===7) fill(put,8,9,worn)
  }
  if (b===16 && a<=6) for (let y=1;y<=(v>0 ? 11-floor(3*odd(u,1)) : 18-a);y++) {
    const from = hypot(u,y-11)
    if (v>0 && a<=2 && y<=6-max(0,a-1)) continue
    put(y,v<0 && from<3.4 ? from<1 ? t.gold : t.roseTile : v<0 && a>=3 && a<=4 && y>=3 && y<=6 ? t.glass : worn(y))
  }
  if (a===3 && bay===2 && b<13) fill(put,1,3+floor(7*odd(u,v)),t.mossBrick)
  if (v===-13 && a<=1) { put(1,t.marble); put(2,a ? t.lantern : t.treasure) }
  const x = u-11, z = v+11, d = max(abs(x),abs(z))
  if (d<=4) {
    if (d<=3) put(0,t.stoneBrick)
    if (d===3) fill(put,1,24,y => z===3 && !x && y<=3 || y>=20 && y<=22 && min(abs(x),abs(z))<=1 ? 0 : y===24 || y===18 ? t.slateBrick : worn(y))
    winding(x,z,1,18,put,t)
    if (d===3 || d<3 && d>0 && !(d===2)) put(18,t.parquet)
    fill(put,25+(4-d)*2-(d<4 ? 2 : 0),26+(4-d)*2,t.slateTile)
    if (!d) fill(put,35,36,t.gold)
    if (!d) fill(put,19,33,y => y===22 ? t.gold : t.oakLog)
  }
}

// Black walls around a furnace that never goes out.
function forge (u,v,put,t) {
  const a = abs(u), b = abs(v), r = hypot(u,v), wall = max(a,b,(a+b)*.72)
  if (wall<=13) put(0,min(a,b)<=1 ? t.copper : wall>12 ? t.slateBrick : (u+v)%3 ? t.slateBrick : t.basalt)
  if (wall>12 && wall<=13) {
    const top = v>0 && a<=5 ? 14 : 10
    fill(put,1,top,y => v>0 && a<=2 && y<=6-max(0,a-1) ? 0 : y===top-1 ? t.copper : y%5===3 && (u+v)%4===0 ? t.magma : t.slateBrick)
    if ((u+v)%2===0) put(top+1,t.slateBrick)
  }
  // The furnace glows through its slits and out of its mouth.
  for (let y=0;y<=20;y++) {
    const R = 5.4-y*.13
    if (r>R) continue
    if (r<R-1.2) { if (y<=17) put(y,y===17 || y<2 ? t.magma : t.basalt) }
    else put(y,y%6===5 ? t.copper : y%6>1 && y%6<5 && min(a,b)<1 ? t.magma : t.basalt)
  }
  // Chimneys at the corners, fed by copper pipes.
  const c = hypot(a-9,b-9)
  for (let y=0;y<=24;y++) if (c<=2.9-y*.045) put(y,y===24 && c<1 ? t.magma : y%6===4 ? t.copper : t.slateBrick)
  if ((a===b || a===b+1) && a>=3 && a<=9) fill(put,13,14,t.patina)
  if (hypot(a,b-8.5)<1.6 && v<0 || hypot(a-8.5,b)<1.6) { put(1,t.patina); if (min(a,b)<1 && max(a,b)===8) put(1,t.magma) }
  if (v===-10 && a===2) put(1,t.treasure)
  if (v>12 && a<=2) put(0,t.slateBrick)
  if (v===15 && a===3) { fill(put,1,3,t.slateBrick); put(4,t.lantern) }
}

export const monuments = {
  dunes:tomb('sandstone','limestone'), mesas:tomb('redRock','sandstone'), blossom:pagoda, amber:pagoda, giants:treehouse, meadow:treehouse,
  snows:feast, steppe:arena, pillars:arena, moor:abbey, cinder:forge
}
