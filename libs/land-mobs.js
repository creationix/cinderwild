import { kins as realm, nativeBody } from './realm-mobs.js'

// Creatures that belong to one kind of land at home. Like those of the realm,
// each borrows the movement and attacks of another (`base`). `size` is the
// body's width, height and length, held up by `legs`, and `neck` lifts a
// `head` above it. `extra` names what makes it look like itself.
const local = {
  camel:    { base:'sheep', r:.55, height:2.2, hp:4, size:[.72,.66,1.25], legs:.98, neck:.62, head:.34, coat:0xdba65c, trim:0x9c6a35, extra:'hump' },
  tortoise: { base:'pig', r:.5, height:.85, hp:5, size:[.72,.24,.86], legs:.22, neck:.06, head:.27, coat:0xb59a58, trim:0x6d5b2c, extra:'shell' },
  ibex:     { base:'sheep', r:.42, height:1.5, hp:3, size:[.5,.52,.95], legs:.62, neck:.34, head:.32, coat:0xc79a6b, trim:0x6a4630, extra:'horns' },
  bison:    { base:'sheep', r:.6, height:1.8, hp:6, size:[.86,.86,1.3], legs:.5, neck:.02, head:.54, coat:0x7a4a2b, trim:0x3c2418, extra:'mane' },
  highland: { base:'sheep', r:.55, height:1.5, hp:5, size:[.8,.74,1.2], legs:.42, neck:.12, head:.48, coat:0xc8642a, trim:0x8c3f1c, extra:'fringe' },
  deer:     { base:'sheep', r:.42, height:1.7, hp:3, size:[.46,.5,.95], legs:.78, neck:.46, head:.3, coat:0xb8713a, trim:0x5b3722, extra:'antlers' },
  bear:     { base:'pig', r:.6, height:1.5, hp:7, size:[.92,.84,1.3], legs:.42, neck:.1, head:.54, coat:0x6b4630, trim:0x3f2a20, extra:'ears' },
  mammoth:  { base:'sheep', r:.7, height:2.5, hp:9, size:[1.15,1.15,1.55], legs:.8, neck:.22, head:.78, coat:0x7d4f35, trim:0x54321f, extra:'tusks' },
  hare:     { base:'chicken', r:.28, height:.75, hp:2, bouncy:true, size:[.34,.34,.48], legs:.14, neck:.1, head:.28, coat:0xb99468, trim:0xf3e3c8, extra:'long' },
  hedgehog: { base:'chicken', r:.28, height:.5, hp:2, size:[.4,.26,.5], legs:.08, neck:0, head:.22, coat:0xd9b48a, trim:0x5a3d2b, extra:'spines' },
  crane:    { base:'chicken', r:.35, height:1.7, hp:2, bird:true, size:[.36,.36,.66], legs:.72, neck:.62, coat:0xfbf7ee, trim:0xc3cbdc, beak:0xd8a53c, cap:0xe23b3b },
  penguin:  { base:'chicken', r:.32, height:1.05, hp:2, bird:true, size:[.46,.7,.4], legs:.08, neck:.12, coat:0x26304a, trim:0xffffff, beak:0xffa62b, cap:0xffc94d },
  owl:      { base:'chicken', r:.35, height:.8, hp:2, bird:true, hover:2.2, size:[.42,.46,.42], legs:0, neck:.12, coat:0x94704c, trim:0xe9d3ad, beak:0xf0b03a, cap:0x6b4d33 },
  raven:    { base:'chicken', r:.32, height:.7, hp:2, bird:true, hover:2.4, size:[.3,.28,.6], legs:0, neck:.1, coat:0x2a2733, trim:0x4a4560, beak:0x15131a, cap:0xff6a2c },
  // Hostile
  wolf:     { base:'hopper', r:.43, height:1.2, hp:6, size:[.46,.48,1], legs:.46, neck:.22, head:.38, coat:0x6d7689, trim:0x3b4154, extra:'fangs' },
  scorpion: { base:'ram', r:.48, height:1, hp:8 }
}
for (const kin of Object.values(local)) kin.land = true
export const kins = { ...realm,...local }

// Who is out by day and by night. A name missing from `kins` is an animal
// every world has. Nights without a list belong to the usual monsters.
export const wildlife = {
  dunes:[['camel','camel','tortoise'],['scorpion']], mesas:[['ibex','tortoise'],['scorpion']],
  steppe:[['bison','bison','hare']], pillars:[['ibex','crane']], blossom:[['deer','crane']],
  snows:[['mammoth','penguin','penguin'],['wolf','howler']], moor:[['highland','hare'],['wolf']],
  giants:[['bear','deer','owl'],['wolf']], amber:[['deer','hedgehog','owl'],['wolf']],
  cinder:[['newt','raven'],['cinderling']], meadow:[['sheep','pig','chicken','hare']]
}

const dark = 0x241a26, ivory = 0xfff0cf
// What sets one kind apart, in the middle and then on each side `k`. The
// head's middle is at (y,z), `s` across, and the back is at `top`.
const middle = {
  hump (box,{ top,coat }) { box(0,top+.14,-.1,.46,.4,.56,coat); box(0,top+.36,-.1,.28,.16,.32,coat) },
  shell (box,{ top,l }) { box(0,top+.08,-.04,.94,.26,l+.1,0x55702f); box(0,top+.26,-.04,.68,.2,l*.68,0x7f9a42); box(0,top+.38,-.04,.36,.12,l*.36,0xb3bf5e) },
  mane (box,{ y,z,s,top,trim }) { box(0,top+.04,.3,.8,.46,.62,trim); box(0,y-s*.55,z,s*.6,.3,s*.6,trim) },
  fringe (box,{ y,z,s,trim }) { box(0,y+s*.42,z+s*.36,s*.9,.26,.16,trim) },
  ears (box,{ y,z,s,trim }) { box(0,y-s*.16,z+s*.56,s*.5,s*.42,.2,0xb98a62); box(0,y-s*.02,z+s*.78,.13,.09,.06,trim) },
  tusks (box,{ y,z,s,coat,trim,sway }) {
    box(0,y+s*.55,z-.08,s*.72,.24,s*.7,trim)
    box(0,y-s*.42,z+s*.55+sway*.3,.24,.52,.24,coat,0,-.15)
    box(0,y-s*.98,z+s*.62+sway,.19,.46,.19,coat,0,.15)
  },
  long (box) { box(0,.34,-.28,.15,.15,.13,0xffffff) },
  spines (box,{ top,l,trim }) { box(0,top-.02,-.05,.5,.26,l,trim); for (let i=0;i<6;i++) box((i%2-.5)*.26,top+.13,(i-2.7)*.075,.05,.16,.05,i%3 ? trim : 0xcaa27a,0,-.4) },
  fangs (box,{ y,z,s }) { box(0,y-s*.14,z+s*.62,s*.5,s*.34,.24,0x9aa3b5) }
}
const sides = {
  horns (box,{ y,z,s },k) { box(k*.11,y+s*.8,z-.08,.1,.34,.12,0x4d3b30,0,-.35); box(k*.13,y+s*1.35,z-.26,.09,.12,.34,0x4d3b30,0,-.3) },
  mane (box,{ y,z,s },k) { box(k*s*.66,y+s*.35,z-.05,.24,.1,.12,ivory); box(k*s*.84,y+s*.56,z-.05,.1,.22,.1,ivory) },
  fringe (box,{ y,z,s,coat },k) { box(k*s*.9,y+s*.34,z-.05,.44,.1,.1,ivory); box(k*(s*.9+.2),y+s*.62,z-.05,.09,.26,.09,ivory); box(k*.38,.42,0,.1,.3,.98,coat) },
  antlers (box,{ y,z,s },k) {
    box(k*.16,y+s*1.1,z-.06,.06,.46,.06,0xe2c79c,0,-.2)
    box(k*.26,y+s*1.35,z-.08,.24,.06,.06,0xe2c79c)
    box(k*.37,y+s*1.7,z-.08,.06,.26,.06,0xe2c79c)
  },
  ears (box,{ y,z,s,coat },k) { box(k*s*.36,y+s*.55,z-.06,.17,.17,.1,coat) },
  tusks (box,{ y,z,s,trim },k) {
    box(k*s*.34,y-s*.55,z+s*.62,.13,.34,.13,ivory)
    box(k*s*.34,y-s*.74,z+s*.98,.12,.13,.52,ivory,0,-.35)
    box(k*s*.6,y-.04,z-.16,.14,.52,.4,trim)
  },
  long (box,{ y,z,s,coat },k) { box(k*.075,y+s*1.05,z-.05,.085,.36,.07,coat,0,-.2) },
  fangs (box,{ y,z,s,trim,warning },k) {
    box(k*s*.32,y+s*.62,z-.06,.12,.2,.08,trim)
    box(k*.07,y-s*(warning ? .5 : .38),z+s*.7,.04,.1,.04,0xffffff)
  }
}

function beast (box,m,own,now,wave,tone,warning) {
  const { size:[w,h,l],legs,neck,head:s } = own, coat = tone(own.coat), trim = tone(own.trim)
  const top = legs+h, y = top-h*.22+neck, z = l/2+s*.3, sway = .05*Math.sin(now*.003+m.x)
  box(0,legs+h/2,0,w,h,l,coat)
  if (neck>.2) box(0,top-h*.3+neck/2,l/2-.02,s*.68,neck+h*.35,s*.7,coat,0,.2)
  box(0,y,z,s,s*.95,s*1.02,coat)
  if (s<.5) box(0,y-s*.16,z+s*.58,s*.56,s*.44,s*.36,trim)
  box(sway,legs+h*.62,-l/2-.08,.12,h*.5,.12,trim,0,.25)
  const at = { y,z,s,top,l,coat,trim,sway,warning }
  middle[own.extra]?.(box,at)
  const eye = Math.max(.055,s*.17), blink = Math.abs(now+m.x*414)%3700<130
  for (const k of [-1,1]) {
    const x = k*s*.31, f = z+s*.52
    box(x,y+s*.16,f,eye,blink ? .02 : eye*1.25,.03,warning ? 0xff3d2c : dark)
    if (!blink) box(x-.012,y+s*.22,f+.014,eye*.36,eye*.36,.012,0xffffff)
    for (const e of [-1,1]) {
      const step = wave*k*e, lift = Math.max(0,step)*.1
      box(k*(w/2-w*.16),legs*.6+lift,e*(l/2-l*.14)+step*.1,w*.26,legs*.85,w*.28,coat)
      box(k*(w/2-w*.16),legs*.14+lift,e*(l/2-l*.14)+step*.14,w*.28,legs*.28,w*.3,trim)
    }
    sides[own.extra]?.(box,at,k)
  }
}

function bird (box,m,own,now,wave,tone) {
  const { size:[w,h,l],legs,neck } = own, coat = tone(own.coat), trim = tone(own.trim)
  const y = legs+h+neck, z = l*.36, flap = own.hover || !m.grounded ? Math.sin(now*.013+m.x*3) : 0, lean = .05*wave
  box(lean,legs+h/2,0,w,h,l,coat)
  box(lean,legs+h*.45,l*.12,w*.78,h*.84,l*.82,trim)
  if (neck>.2) box(0,legs+h*.6+neck/2,z,.13,neck+.1,.13,coat)
  box(lean,y,z,.3,.28,.3,coat)
  box(lean,y+.14,z,.2,.07,.22,own.cap)
  box(lean,y-.03,z+.24,.09,.08,neck>.2 ? .32 : .16,own.beak)
  box(0,legs+h*.5,-l*.6,w*.6,.09,l*.35,trim)
  for (const k of [-1,1]) {
    box(lean+k*.09,y+.03,z+.155,.07,.08,.02,own.hover ? 0xffd23f : dark)
    if (own.hover) {
      box(k*(w*.5+.2),legs+h*.7+.12*flap,0,.46,.06,l*.75,coat)
      box(k*(w*.5+.54),legs+h*.7+.3*flap,-.05,.34,.05,l*.55,trim)
    } else {
      box(k*(w*.54+.08*Math.abs(flap)),legs+h*.55,-.02,.08,h*.72,l*.62,coat)
      box(k*.1,legs/2,wave*k*.12,.06,legs,.06,own.beak)
      box(k*.1,.03,wave*k*.14+.05,.13,.06,.2,own.beak)
    }
  }
}

function scorpion (box,m,now,wave,tone,warning) {
  const shell = tone(0xb5532a), pale = tone(0xe59a4a), tip = warning ? 0xffe14a : 0x3a1a1c, curl = warning ? .22 : .04*Math.sin(now*.004+m.x)
  box(0,.32,0,.66,.28,.8,shell)
  box(0,.42,-.05,.44,.16,.6,pale)
  for (let i=0;i<5;i++) box(0,.42+.24*i-(i>3 ? .1 : 0),-.52-.16*Math.sin(i*.85)+(i>2 ? (i-2)*(.14+curl) : 0),.24-.02*i,.22,.22,i%2 ? pale : shell)
  box(0,1.2,.02+2*curl,.12,.13,.28,tip,0,.5)
  for (const k of [-1,1]) {
    box(k*.13,.42,.42,.09,.1,.04,warning ? 0xff3d2c : 0x1c1330)
    box(k*.46,.3,.5,.16,.14,.4,shell,k*.3)
    box(k*.46,.34,.78,.3,.22,.26,pale)
    box(k*.38,.34,.97,.09,.14,.2,shell)
    for (let i=0;i<4;i++) box(k*.5,.09+.06*Math.max(0,wave*k*(i%2 ? 1 : -1)),i*.2-.32,.36,.07,.08,shell,k*(i-1.5)*.2)
  }
}

// Draws in the body's own space, feet at 0 and facing +z.
export function drawKin (box,m,now,wave,hit,warning) {
  const own = local[m.kin], tone = c => hit ? 0xff9aa6 : c
  if (!own) nativeBody(box,m,now,wave,hit,warning)
  else if (m.kin==='scorpion') scorpion(box,m,now,wave,tone,warning)
  else (own.bird ? bird : beast)(box,m,own,now,wave,tone,warning)
}
