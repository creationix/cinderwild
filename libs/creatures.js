// Who some names turn into. Each has a costume from the usual wardrobe and
// parts of its own: `head`, `body` for what hangs off the back, and `hand`.
import { special } from './profile.js'
const bone = 0xd9d3bd, black = 0x0b0910
const blue = 0x529bf7, purple = 0x7a35c9, orange = 0xff7a1c
const fur = 0xfff3f0, pink = 0xffa9cf, rose = 0xff6fae

// Rotate a box's local Y axis onto the segment between two joints.
export function limb (box, x,y,z, a,b,d, width, color) {
  const dx = a-x, dy = b-y, dz = d-z
  const horizontal = Math.hypot(dx,dz)
  box((x+a)/2,(y+b)/2,(z+d)/2,width,Math.hypot(horizontal,dy)+.037,width,color,
    Math.atan2(dx,dz),Math.atan2(horizontal,dy))
}

// The same box on the left and the right.
const pairs = (box,y) => (x,dy,z,...rest) => { for (const d of [-x,x]) box(d,y+dy,z,...rest) }

const norah = {
  look:{ coat:4,trim:2,outfit:5,pack:2 },skin:blue,dark:purple,
  head (box,y) {
    const pair = pairs(box,y)
    box(0,y,0,.51,.45,.47,blue)
    // A long snout, bright eyes, swept horns and a crest down the back.
    box(0,y-.07,.34,.37,.2,.3,blue)
    box(0,y-.19,.31,.32,.07,.3,purple)
    pair(.09,-.01,.48,.06,.05,.04,0x21344a)
    pair(.165,.09,.235,.13,.14,.03,0xffe26b)
    pair(.155,.09,.253,.045,.12,.02,0x201727)
    for (const d of [-1,1]) {
      limb(box,d*.17,y+.2,-.05,d*.24,y+.42,-.2,.1,orange)
      limb(box,d*.24,y+.42,-.2,d*.23,y+.57,-.24,.06,0xffc27a)
      box(d*.31,y+.02,-.1,.14,.2,.05,purple,d*.6)
    }
    for (let i=0;i<3;i++) box(0,y+.26-.1*i,.1-.17*i,.07,.16,.14,purple)
  },
  body (box,{ time,hip,shoulder,fly }) {
    // Wings beat slowly on the ground and hard in the air.
    const lift = .5+(.16+.4*fly)*Math.sin(time*(.003+.009*fly))
    for (const side of [-1,1]) {
      const reach = (r,z) => [side*r*Math.cos(lift),shoulder-.08+r*Math.sin(lift),z]
      limb(box,...reach(.1,-.2),...reach(1.08,-.36),.085,purple)
      for (let i=0;i<5;i++) {
        const [a,b,d] = reach(.24+.19*i,-.24-.03*i), long = .78-.13*i
        box(a,b-long/2,d,.19,long+(i%2)*.09,.045,i%2 ? orange : 0xff9d3c,side*.16)
      }
    }
    // The tail sways, thins out and ends in an orange spade.
    let from = [0,hip,-.12]
    for (let i=1;i<7;i++) {
      const to = [.05*i*Math.sin(time*.0025-i*.5),hip-.42*Math.sin(i*.5),-.12-.17*i]
      limb(box,...from,...to,.26-.032*i,i%2 ? blue : purple)
      box(to[0],to[1]+.15-.016*i,to[2]+.08,.05,.12,.09,orange)
      from = to
    }
    box(...from,.25,.09,.25,orange,Math.PI/4)
  }
}

// A long skull that jerks, with small lights deep in the sockets and a grin
// that every so often opens much too far.
function skull (box,y) {
  const t = performance.now()*.001, gape = .05+.26*Math.max(0,Math.sin(t*.55))**12
  const jerk = Math.sin(t*1.3)>.93 ? .035*Math.sin(t*71) : 0
  y += .04
  box(0,y-.4,-.06,.12,.5,.12,bone)
  box(jerk,y+.03,0,.43,.5,.43,bone)
  box(jerk,y-.23-gape,.02,.33,.1,.37,bone)
  box(jerk,y-.18-gape/2,.02,.37,gape+.05,.4,black)
  for (let i=-3;i<4;i++) {
    box(jerk+i*.052,y-.185,.225,.027,.07,.02,0xf4eed6)
    box(jerk+i*.052+.012,y-.175-gape,.225,.022,.06,.02,0xf4eed6)
  }
  for (const d of [-1,1]) {
    box(jerk+d*.105,y+.06,.206,.145,.19,.03,black)
    // Now and then the lights go out.
    if (Math.sin(t*.8)<.96) box(jerk+d*.105,y+.05,.226,.04,-.04,.02,0xff3b20)
    // Lank hair hangs down past the jaw.
    for (let i=0;i<4;i++) limb(box,jerk+d*.18,y+.27,.13-.11*i,d*(.25+.015*Math.sin(t+i)),y-.3-.07*(i%3),.12-.13*i,.075,black)
  }
  box(jerk,y+.29,-.02,.46,.07,.45,black)
  box(jerk,y,-.23,.44,.6,.05,black)
}

const harrison = {
  // Harrison does not walk. Harrison glides.
  look:{ coat:9,trim:9,outfit:4,pack:2 },skin:bone,dark:black,stride:0,reach:.86,head:skull,
  body (box,{ time,hip }) {
    // Shreds of the robe, and shadow that leaks upwards out of it.
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4, age = (time*.0003+i*.37)%1, sway = .03*Math.sin(time*.002+i*2)
      box(.27*Math.sin(a)+sway,.3+.05*(i%3),.23*Math.cos(a),.13,.5,.05,black,a)
      box(.42*Math.sin(i*2.4+age),.1+age*2.3,.42*Math.cos(i*2.4+age),.13*(1-age),.2*(1-age),.13*(1-age),black,time*.001+i)
    }
    // Other eyes open in the dark of it, a pair at a time, front and back.
    for (let i=0;i<6;i++) {
      const open = Math.max(0,Math.sin(time*.0011+i*1.9)-.45)
      if (open) for (const d of [-.05,.05]) box((i%3-1)*.13+d,hip-.12+.13*i,i%2 ? .27 : -.27,.045,-.09*open,.03,0xffd9a0)
    }
  },
  hand (box,ax,ay,az,time,side) {
    // Fingers far too long, that are never quite still.
    for (let i=-1;i<2;i++) {
      const curl = .05*Math.sin(time*.004+i*1.7+side)
      limb(box,ax+.05*i,ay-.05,az+.03,ax+.075*i,ay-.2,az+.09+curl,.035,bone)
      limb(box,ax+.075*i,ay-.2,az+.09+curl,ax+.06*i,ay-.36,az+.03+2*curl,.024,black)
    }
  }
}

// Three little boxes and a point make a heart.
function heart (box,x,y,z,s,color,turn) {
  for (const d of [-.3,.3]) box(x+d*s*Math.cos(turn),y+.3*s,z-d*s*Math.sin(turn),.5*s,.45*s,.4*s,color,turn)
  box(x,y,z,s,.4*s,.38*s,color,turn)
  box(x,y-.3*s,z,.5*s,.4*s,.36*s,color,turn)
}
// Molly is small, soft and mostly head, and hops instead of walking.
const molly = {
  look:{ coat:12,trim:19,outfit:1,pack:2 },skin:fur,dark:fur,boot:pink,stride:.4,hop:.24,
  head (box,y) {
    const t = performance.now()*.001, pair = pairs(box,y), perk = .03*Math.sin(t*2.2)
    const open = t%3.7<.14 ? .12 : 1
    box(0,y+.12,0,.74,.6,.6,fur)
    box(0,y+.12,0,.8,.44,.5,fur)
    // Eyes as big as they will go, full of light.
    pair(.19,.12,.3,.17,.25*open,.03,0x3a2140)
    pair(.19,.05,.312,.12,.08*open,.02,0x9a5bd0)
    for (const d of [-1,1]) {
      box(d*.19-.035,y+.18,.32,.07,.09*open,.02,0xffffff)
      box(d*.19+.04,y+.06,.325,.035,.04*open,.02,0xffffff)
    }
    pair(.3,-.03,.3,.12,.07,.03,pink)
    box(0,y+.005,.32,.065,.045,.03,rose)
    pair(.03,-.045,.305,.05,.022,.02,0x7a4a5c)
    // Long soft ears that flop, and a bow.
    for (const d of [-1,1]) {
      limb(box,d*.2,y+.4,-.02,d*.42,y+.5+perk,-.03,.17,fur)
      limb(box,d*.42,y+.5+perk,-.03,d*(.5+perk),y+.02+perk*2,.02,.18,fur)
      box(d*(.475+perk/2),y+.2,.095,.1,.3,.03,pink)
      box(.17+d*.1,y+.46,.2,.14,.15,.09,rose,0,d*.2)
    }
    box(.17,y+.46,.22,.07,.08,.1,0xffe26b)
    box(-.05,y+.46,.05,.16,.12,.16,fur,.6)
  },
  body (box,{ time,hip }) {
    // A round tail that wags, and more love than fits inside.
    const wag = .05*Math.sin(time*.009)
    box(wag,hip+.02,-.3,.24,.24,.22,fur)
    box(wag,hip+.02,-.3,.18,.3,.18,fur,.8)
    for (let i=0;i<4;i++) {
      const age = (time*.00028+i*.25)%1, a = i*2.4+age*1.5, s = .15*Math.sin(Math.PI*age)
      heart(box,.62*Math.sin(a),.35+age*1.35,.62*Math.cos(a),s,i%2 ? rose : pink,time*.0012+i)
    }
  }
}

export const creatures = { norah,harrison,molly }
export const dressed = look => ({ ...look,...creatures[special(look)]?.look })
