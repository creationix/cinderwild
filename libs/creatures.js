// Who some names turn into. Each has a costume from the usual wardrobe and
// parts of its own: `head`, `body` for what hangs off the back, and `hand`.
import { special } from './profile.js'
const bone = 0xd9d3bd, black = 0x0b0910
const blue = 0x529bf7, purple = 0x7a35c9, orange = 0xff7a1c

// Rotate a box's local Y axis onto the segment between two joints.
export function limb (box, x,y,z, a,b,d, width, color) {
  const dx = a-x, dy = b-y, dz = d-z
  const horizontal = Math.hypot(dx,dz)
  box((x+a)/2,(y+b)/2,(z+d)/2,width,Math.hypot(horizontal,dy)+.037,width,color,
    Math.atan2(dx,dz),Math.atan2(horizontal,dy))
}

// The same box on the left and the right.
const pairs = (box,y) => (x,dy,z,...rest) => { for (const d of [-x,x]) box(d,y+dy,z,...rest) }

// Ben is a lumberjack: a head taller than anyone, twice as broad, with red
// hair, a beard to match and the sleeves rolled up.
const tan = 0xf2b48c, flannel = 0xc62f2f, soot = 0x2a1518, ginger = 0xd2491c, flame = 0xe8682a
const ben = {
  look:{ coat:10,trim:18,outfit:3,pack:2 },skin:tan,forearm:tan,thick:1.6,wide:.13,
  head (box,y) {
    const pair = pairs(box,y), t = performance.now()*.001, open = t%4.7<.13 ? .15 : 1
    box(0,y-.25,-.01,.34,.2,.32,tan)
    box(0,y,0,.51,.45,.47,tan)
    pair(.115,.03,.24,.075,.08*open,.02,0x24445c)
    pair(.115,.11,.25,.14,.045,.035,ginger)
    box(0,y-.02,.265,.09,.12,.07,0xe59d76)
    // A thick head of hair, swept back and to one side.
    box(0,y+.21,-.02,.57,.17,.54,ginger)
    box(-.05,y+.32,.02,.44,.1,.4,flame)
    box(-.13,y+.24,.23,.3,.13,.12,flame,.2)
    box(0,y+.03,-.22,.57,.36,.13,ginger)
    pair(.265,-.02,.02,.06,.32,.2,ginger)
    // The beard, wider than it is long, under a big moustache.
    box(0,y-.2,.12,.55,.2,.34,ginger)
    box(0,y-.33,.14,.42,.16,.27,ginger)
    box(0,y-.43,.15,.24,.1,.18,flame)
    pair(.085,-.105,.275,.17,.07,.08,flame)
    box(0,y-.165,.295,.12,.03,.02,0x7c2a22)
  },
  body (box,{ hip,shoulder }) {
    // A chest like a barrel, in checked flannel, with braces over it.
    const tall = shoulder-hip, chest = shoulder-tall*.3
    box(0,chest,.01,.76,tall*.62,.46,flannel)
    box(0,hip+tall*.22,0,.6,tall*.4,.38,flannel)
    for (const d of [-1,1]) {
      box(d*.18,chest+.03,.235,.31,tall*.36,.05,0xd23a38)
      box(d*.46,shoulder-.01,0,.3,.28,.36,flannel)
      box(d*.46,shoulder-.01,0,.07,.29,.37,soot)
      box(d*.21,chest-.05,.02,.075,tall*.85,.53,0x183060)
      box(d*.31,chest,.01,.045,tall*.63,.485,soot)
    }
    for (const up of [-.15,.08]) box(0,chest+up,.01,.775,.045,.5,soot)
    box(0,hip+.2,.21,.44,.24,.06,0x183060)
    // The axe rides on the back.
    limb(box,-.26,hip-.08,-.3,.24,shoulder+.24,-.3,.07,0x8a5a34)
    box(.27,shoulder+.16,-.3,.34,.2,.07,0xb9c4cf,0,0)
    box(.45,shoulder+.16,-.3,.06,.28,.05,0xeef4f8)
  },
  hand (box,x,y,z) { box(x,y+.03,z,.21,.2,.23,tan) }
}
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

// Molly is a very small sea turtle, mostly head, with a tree growing on her
// shell. She hops instead of walking, and a fish goes with her everywhere.
const jade = 0x8be08f, moss = 0x4fae62, shell = 0x1f8f86, foam = 0x9ff0e6, cream = 0xf6f3cf
const molly = {
  look:{ outfit:5,pack:2 },coat:jade,trim:jade,skin:jade,dark:jade,boot:moss,stride:.4,hop:.24,
  head (box,y) {
    const t = performance.now()*.001, pair = pairs(box,y), open = t%3.7<.14 ? .12 : 1
    box(0,y+.12,0,.74,.58,.6,jade)
    box(0,y+.12,0,.8,.42,.5,jade)
    box(0,y+.12,0,.6,.66,.48,jade)
    // Eyes as big as they will go, with the sea in them.
    pair(.2,.12,.3,.18,.26*open,.03,0x123a46)
    pair(.2,.05,.312,.13,.09*open,.02,0x2fb6b0)
    for (const d of [-1,1]) {
      box(d*.2-.035,y+.185,.32,.075,.095*open,.02,0xffffff)
      box(d*.2+.045,y+.06,.325,.035,.04*open,.02,0xffffff)
      // Freckles.
      box(d*.27,y+.33,.24,.07,.06,.05,moss)
      box(d*.36,y+.24,.05,.07,.08,.09,moss)
    }
    pair(.31,-.03,.29,.12,.07,.03,0xffa58f)
    box(0,y-.045,.305,.1,.022,.02,0x2c6b4a)
    pair(.06,-.03,.305,.025,.03,.02,0x2c6b4a)
    // Two leaves sprout from the top, and a starfish holds on beside them.
    const sway = .03*Math.sin(t*2)
    limb(box,0,y+.4,0,sway,y+.55,0,.04,moss)
    for (const d of [-1,1]) {
      limb(box,sway,y+.54,0,d*.13+sway,y+.62,0,.09,0x6fd05f)
      limb(box,d*.12+sway,y+.61,0,d*.23+sway,y+.58,0,.06,0xa6ec7a)
    }
    for (let i=0;i<5;i++) {
      const a = i*Math.PI*.4
      limb(box,.27,y+.36,.27,.27+.1*Math.sin(a),y+.36+.1*Math.cos(a),.26,.055,0xff9a5c)
    }
  },
  body (box,{ time,hip,shoulder }) {
    // The shell, and a pale tummy.
    const mid = (hip+shoulder)/2-.02, sway = .025*Math.sin(time*.0018)
    box(0,mid,.165,.4,.42,.05,cream)
    for (const up of [-.09,.06]) box(0,mid+up,.19,.38,.02,.02,0xd8d6a0)
    box(0,mid,-.25,.7,.62,.2,shell)
    box(0,mid,-.36,.54,.48,.12,0x2bb09c)
    box(0,mid,-.21,.76,.68,.08,foam)
    for (const [a,b] of [[0,0],[-.17,.14],[.17,.14],[-.17,-.14],[.17,-.14]]) box(a,mid+b,-.42,.13,.12,.04,moss)
    // The tree on it, in leaf and in fruit.
    limb(box,0,shoulder+.08,-.3,sway,shoulder+.5,-.38,.09,0x8a5a34)
    for (const [a,b,d,w] of [[0,.62,0,.4],[-.19,.52,.02,.26],[.19,.54,-.02,.26],[0,.82,0,.26],[.02,.58,-.18,.26]])
      box(a+sway,shoulder+b,-.4+d,w,w*.75,w,w>.3 ? 0x3f9d4b : 0x62c65a)
    for (const [a,b] of [[-.17,.62],[.13,.72],[.24,.5]]) box(a+sway,shoulder+b,-.27,.06,.06,.06,0xff7f6b)
    box(0,hip-.06,-.3,.1,.09,.16,jade)
    // Bubbles and leaves drift up around her.
    for (let i=0;i<8;i++) {
      const age = (time*.00025+i*.381)%1, a = i*2.4+age*2, r = .55+.12*Math.sin(age*9), s = .085*Math.sin(Math.PI*age)
      box(r*Math.sin(a),.2+age*1.3,r*Math.cos(a),s,i%2 ? s : s*.4,s,i%2 ? foam : 0x7ddc62,time*.002+i)
    }
    // One small fish, forever swimming round and round.
    const a = time*.0014, turn = a+Math.PI/2, x = .72*Math.sin(a), z = .72*Math.cos(a), up = .62+.07*Math.sin(time*.003)
    const c = Math.sin(turn), d = Math.cos(turn)
    box(x,up,z,.075,.12,.2,0x35b9e8,turn)
    box(x-c*.14,up,z-d*.14,.03,.15,.08,0xffc94d,turn+.4*Math.sin(time*.02))
    for (const e of [-1,1]) box(x+c*.06+e*d*.04,up+.02,z+d*.06-e*c*.04,.02,.035,.03,0x123a46,turn)
  }
}

// Lily is a purple fairy who never quite touches the ground.
const lilac = 0xb58cff, pale = 0xdcc4ff, violet = 0x6a3fd0, gold = 0xffe26b
const lily = {
  look:{ coat:2,trim:12,outfit:1,pack:2 },skin:0xffdcc8,dark:pale,boot:violet,stride:.25,hover:.2,
  head (box,y) {
    const t = performance.now()*.001, pair = pairs(box,y), open = t%4.3<.13 ? .12 : 1
    box(0,y,0,.5,.45,.46,0xffdcc8)
    pair(.115,.005,.235,.1,.15*open,.02,0x4a2a86)
    pair(.1,.04,.248,.035,.05*open,.02,0xffffff)
    pair(.18,-.085,.235,.075,.045,.02,0xffa9cf)
    box(0,y-.12,.235,.08,.025,.02,0xd0567f)
    // Pointed ears, and long hair in two purples that drifts behind.
    for (const d of [-1,1]) limb(box,d*.25,y,-.01,d*.42,y+.13,-.06,.075,0xffdcc8)
    box(0,y+.2,-.01,.56,.14,.52,violet)
    box(0,y+.02,-.22,.56,.44,.13,violet)
    pair(.255,.02,.03,.075,.34,.34,violet)
    box(-.12,y+.13,.245,.24,.09,.05,violet)
    for (let i=-2;i<3;i++) limb(box,i*.11,y-.1,-.25,i*.14+.03*Math.sin(t*1.7+i),y-.68+.05*Math.abs(i),-.33+.04*Math.sin(t*1.3+i),.12,i%2 ? lilac : violet)
    // A crown of lilies, each with a golden heart.
    for (let i=0;i<7;i++) {
      const a = i*Math.PI*2/7, x = .27*Math.sin(a), z = .25*Math.cos(a)
      box(x,y+.28,z,.16,.07,.06,i%2 ? 0xffffff : pale,a)
      box(x,y+.28,z,.06,.16,.06,i%2 ? 0xffffff : pale,a)
      box(x*1.12,y+.28,z*1.12,.05,-.05,.05,gold,a)
    }
  },
  body (box,{ time,shoulder }) {
    // Two pairs of butterfly wings, quick and light.
    const open = .5+.32*Math.sin(time*.013)
    for (const side of [-1,1]) for (let i=0;i<6;i++) {
      const r = .12+.17*i, x = side*r*Math.cos(open), z = -.22-r*Math.sin(open)
      const tall = [.3,.52,.7,.8,.72,.4][i], turn = side*open, up = shoulder+.05+.095*i
      box(x,up,z,.18,tall,.03,i%2 ? lilac : pale,turn)
      box(x,up+tall/2,z,.18,.06,.045,violet,turn)
      if (i===3) box(x,up+.12,z,.12,-.16,.06,0xff9df0,turn)
      if (i>3) continue
      const low = shoulder-.24-.09*i
      box(x*.95,low,z,.17,.3+.09*i,.03,i%2 ? pale : 0x9a6bf0,turn)
      box(x*.95,low-.15-.045*i,z,.17,.05,.045,violet,turn)
    }
    // Fairy dust falls away and goes out.
    for (let i=0;i<14;i++) {
      const age = (time*.0004+i*.381)%1, a = i*2.4+age, r = .3+.4*((i*.618)%1), s = .06*(1-age)
      box(r*Math.sin(a),shoulder+.4-1.5*age,r*Math.cos(a)-.15,s,-s,s,[gold,0xff9df0,pale][i%3],time*.002+i)
    }
  },
  hand (box,x,y,z,time,side) {
    // The wand is in the left hand, where no tool ever is.
    if (side<0) return
    limb(box,x,y-.08,z+.02,x,y+.3,z+.24,.035,0xffffff)
    for (const turn of [0,Math.PI/4]) box(x,y+.36,z+.28,.16,-.16,.05,gold,turn*2,turn)
  }
}

// Peter is an explorer, all in yellow, and has the right tool for everything.
const sun = 0xffcf33, straw = 0xf2b01e, leather = 0x8a5230, strap = 0x5d3620, iron = 0xb9c4cf, wood = 0x9c6a3c
const peter = {
  look:{ outfit:0,pack:2,trim:1 },coat:sun,trim:0xe8761f,skin:0xf4bf95,dark:0xc98f2a,boot:strap,
  head (box,y) {
    const t = performance.now()*.001, pair = pairs(box,y), open = t%4.1<.13 ? .12 : 1
    box(0,y,0,.51,.45,.47,0xf4bf95)
    pair(.12,.015,.24,.085,.115*open,.02,0x3b2a20)
    pair(.105,.045,.252,.03,.04*open,.02,0xffffff)
    pair(.12,.1,.24,.11,.03,.025,0x6b3f22)
    box(0,y-.03,.25,.07,.07,.05,0xe7a67c)
    box(0,y-.12,.24,.17,.035,.02,0xffffff)
    box(0,y-.145,.24,.13,.02,.022,0xb5533c)
    pair(.255,.05,-.02,.06,.24,.34,0x6b3f22)
    box(0,y+.02,-.23,.54,.32,.08,0x6b3f22)
    // A wide sun hat, with goggles pushed up on it.
    box(0,y+.19,0,.86,.06,.82,sun)
    box(0,y+.29,-.01,.54,.18,.52,sun)
    box(0,y+.39,-.02,.42,.08,.4,straw)
    box(0,y+.235,-.01,.56,.06,.54,strap)
    for (const d of [-1,1]) {
      box(d*.12,y+.3,.27,.19,.15,.07,strap)
      box(d*.12,y+.3,.305,.13,-.09,.03,0x8fe6ff)
    }
  },
  body (box,{ time,hip,shoulder }) {
    const mid = (hip+shoulder)/2, swing = .05*Math.sin(time*.003)
    // Straps in front, a belt of pouches and a brass compass.
    for (const d of [-1,1]) {
      box(d*.17,mid+.05,.175,.07,shoulder-hip,.03,strap)
      box(d*.21,hip-.02,.2,.13,.14,.08,leather)
      box(d*.21,hip+.03,.245,.14,.05,.02,strap)
    }
    box(0,mid,.19,.13,.13,.04,0xd9a441)
    box(0,mid,.215,.08,.08,.02,0xfdf6df)
    box(0,mid+.01,.228,.018,.06,.01,0xd23a2a)
    // The pack itself, with a bedroll on top and pockets on every side.
    box(0,mid+.04,-.33,.56,.7,.32,leather)
    box(0,mid+.27,-.35,.6,.2,.36,0xa9683c)
    box(0,mid+.17,-.54,.1,.09,.03,0xd9a441)
    box(0,mid-.12,-.52,.36,.26,.1,0xa9683c)
    box(0,mid-.02,-.53,.38,.06,.11,strap)
    box(0,shoulder+.22,-.33,.74,.2,.2,0x3f8f86)
    for (const d of [-1,1]) box(d*.22,shoulder+.22,-.33,.06,.22,.22,strap)
    // A pickaxe and a spade stand up behind the shoulders.
    limb(box,-.33,hip-.02,-.42,-.37,shoulder+.5,-.42,.05,wood)
    limb(box,-.58,shoulder+.4,-.42,-.37,shoulder+.53,-.42,.07,iron)
    limb(box,-.37,shoulder+.53,-.42,-.14,shoulder+.42,-.42,.07,iron)
    limb(box,.34,hip+.02,-.42,.38,shoulder+.42,-.42,.05,wood)
    box(.385,shoulder+.52,-.42,.17,.24,.05,iron)
    // A coil of rope, a hammer, a rolled map and a lantern that swings.
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4
      box(.33,mid+.02+.12*Math.cos(a),-.33+.12*Math.sin(a),.07,.09,.09,0xe0c48a,0,a)
    }
    limb(box,-.33,mid-.2,-.26,-.33,mid+.1,-.26,.045,wood)
    box(-.33,mid+.13,-.26,.1,.1,.2,iron)
    limb(box,.12,shoulder+.02,-.5,.2,shoulder+.42,-.5,.09,0xf5e6c0)
    box(.2,shoulder+.4,-.5,.1,.04,.1,0xd23a2a)
    limb(box,-.2,mid-.28,-.5,-.2+swing,mid-.4,-.52,.025,strap)
    box(-.2+swing,mid-.5,-.52,.13,.17,.13,0x4a3a30)
    box(-.2+swing,mid-.5,-.52,.09,-.12,.15,0xffd873)
  }
}

// Jess is a vampire, and has not touched the ground in four hundred years.
const pallor = 0xd8d3e6, night = 0x17111f, blood = 0xa80f26, glare = 0xff2338, membrane = 0x4a1026
const jess = {
  look:{ coat:9,trim:10,outfit:4,pack:2 },skin:pallor,dark:night,boot:night,stride:.12,hover:.45,reach:.92,
  head (box,y) {
    const t = performance.now()*.001, pair = pairs(box,y), open = t%6.7<.16 ? .1 : 1
    box(0,y,0,.48,.47,.45,pallor)
    // Sunken eyes that burn, under brows like knives.
    pair(.115,.02,.228,.14,.13,.02,0x5b3550)
    pair(.115,.015,.24,.09,-.07*open,.02,glare)
    pair(.115,.015,.252,.02,.07*open,.01,night)
    for (const d of [-1,1]) limb(box,d*.04,y+.07,.245,d*.2,y+.135,.235,.03,night)
    // A smile that is much too wide, and what is in it.
    box(0,y-.125,.228,.25,.05,.02,0x3a0612)
    pair(.13,-.105,.228,.03,.05,.02,0x3a0612)
    pair(.07,-.155,.24,.035,.1,.025,0xffffff)
    box(.07,y-.215,.242,.022,.035,.022,blood)
    for (const d of [-1,1]) limb(box,d*.24,y-.02,0,d*.36,y+.17,-.06,.07,pallor)
    // Hair combed back from a point.
    box(0,y+.225,-.03,.51,.1,.46,night)
    box(0,y+.03,-.22,.51,.42,.1,night)
    pair(.245,.09,-.06,.04,.26,.3,night)
    box(0,y+.17,.222,.13,.08,.03,night)
    box(0,y+.12,.224,.06,.05,.03,night)
    // The collar stands up behind it, red inside.
    for (const d of [-1,1]) {
      box(d*.3,y-.13,-.12,.05,.42,.34,night,d*.35)
      box(d*.27,y-.13,-.1,.03,.38,.32,blood,d*.35)
    }
    box(0,y-.12,-.31,.52,.44,.04,night)
  },
  body (box,{ time,hip,shoulder }) {
    // Bat wings: an arm, three long fingers and the skin between them.
    const beat = Math.sin(time*.0052), open = .3-.22*beat, lift = .3*beat
    for (const side of [-1,1]) {
      const at = (r,up) => [side*(.1+r*Math.cos(open)),shoulder+up+lift*r,-.24-r*Math.sin(open)]
      const wrist = at(.72,.5)
      limb(box,...at(0,-.05),...wrist,.075,night)
      limb(box,...wrist,...at(.74,.72),.04,pallor)
      for (const [r,up] of [[1.5,.1],[1.12,-.42],[.62,-.58]]) limb(box,...wrist,...at(r,up),.04,night)
      for (let i=0;i<8;i++) {
        const r = .1+.17*i, top = r<.72 ? -.05+.55*r/.72 : .5-.4*(r-.72)/.78, low = -.62+.42*Math.max(0,r-.5)+.09*Math.abs(Math.sin(r*5.5))
        const [x,y,z] = at(r,(top+low)/2)
        box(x,y,z,.18,Math.max(.06,top-low),.025,i%2 ? membrane : 0x5c1630,side*open)
      }
    }
    // Coat tails that trail in no wind at all, and a jewel at the throat.
    for (let i=-2;i<3;i++) limb(box,i*.1,hip+.1,-.17,i*.15+.04*Math.sin(time*.002+i),hip-.62+.07*Math.abs(i),-.36+.06*Math.sin(time*.0017+i),.12,i%2 ? blood : night)
    box(0,shoulder-.06,.19,.16,.1,.04,0xf0eaf4)
    box(0,shoulder-.07,.22,.07,-.07,.03,glare)
    // Three small bats that never leave.
    for (let i=0;i<3;i++) {
      const a = time*.0013+i*2.1, x = .95*Math.sin(a), z = .95*Math.cos(a), y = shoulder+.25*Math.sin(time*.0021+i*2)+.2*i
      const flap = .09*Math.sin(time*.024+i), turn = a+Math.PI/2, c = Math.cos(turn), s = Math.sin(turn)
      box(x,y,z,.07,.08,.1,night,turn)
      box(x+.055*s,y+.015,z+.055*c,.05,-.018,.012,glare,turn)
      for (const d of [-1,1]) limb(box,x,y,z,x+d*.2*c,y+flap,z-d*.2*s,.05,night)
    }
  },
  hand (box,x,y,z,time,side) {
    for (let i=-1;i<2;i++) limb(box,x+.045*i,y-.05,z+.03,x+.06*i,y-.19,z+.09+.02*Math.sin(time*.003+i+side),.028,i ? pallor : blood)
  }
}

export const creatures = { jess,peter,ben,norah,harrison,molly,lily }
export const dressed = look => ({ ...look,...creatures[special(look)]?.look })
