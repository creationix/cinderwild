// Creatures of the lands beyond the glowing lakes. Each borrows the movement
// and attacks of a creature from home (`base`) and has a body and habits of
// its own. `kin` names it, and crosses a shared game with the rest of it.
export const kins = {
  // Friendly
  moth:       { base:'chicken', r:.35, height:.8, hp:2, hover:1.9 },
  stilt:      { base:'sheep', r:.45, height:2.6, hp:4 },
  newt:       { base:'pig', r:.42, height:.7, hp:3, fireproof:true },
  puff:       { base:'chicken', r:.36, height:.75, hp:2, bouncy:true },
  crab:       { base:'pig', r:.45, height:.6, hp:3 },
  // Hostile
  sporeling:  { base:'hopper', r:.43, height:1.15, hp:6 },
  shardback:  { base:'ram', r:.48, height:1.2, hp:9 },
  cinderling: { base:'ember', r:.4, height:1, hp:5, fireproof:true },
  howler:     { base:'archer', r:.43, height:1.9, hp:5 },
  drifter:    { base:'shaman', r:.45, height:1.5, hp:6, hover:1.6 },
  stalker:    { base:'bandit', r:.4, height:1.8, hp:8 }
}
const lands = {
  forest: [['moth'],['sporeling']],
  spires: [['stilt','moth'],['shardback']],
  ember: [['newt'],['cinderling']],
  frost: [['puff'],['howler']],
  reef: [['crab','stilt'],['drifter']]
}
// Who lives here. Stalkers keep to the caves, with a few moths for company.
export function native (land, deep, h) {
  if (deep) return h%5 ? 'stalker' : 'moth'
  const [calm,wild] = lands[land] ?? lands.forest, group = h%5<3 ? calm : wild
  return group[(h>>>4)%group.length]
}

// A stalker can't move while someone looks at it.
export function watched (m, feet, viewYaw, clear) {
  if (!feet || !Number.isFinite(viewYaw)) return false
  const x = m.p[0]-feet[0], z = m.p[2]-feet[2], d = Math.hypot(x,z)
  return d<22 && (-Math.sin(viewYaw)*x-Math.cos(viewYaw)*z)/(d || 1)>.72 && clear(m.p,feet)
}
// A howler's breath throws its target back, as `gear.pull` does.
export function gust (m, feet) {
  const x = feet[0]-m.p[0], z = feet[2]-m.p[2], d = Math.hypot(x,z) || 1
  return [feet[0]+x/d*8,feet[1]+4,feet[2]+z/d*8,.55]
}

const hot = 0xffe14a
// Draws in the body's own space, feet at 0 and facing +z.
export function nativeBody (box, m, now, wave, hit, warning) {
  const t = now*.004+m.x, tone = c => hit ? 0xff9aa6 : c, eyes = (x,y,z,s,color=0x1c1330) => { for (const k of [-1,1]) box(k*x,y,z,s,s*1.2,.05,color) }
  const small = m.small ? .55 : 1
  switch (m.kin) {
    case 'moth': {
      const flap = Math.sin(now*.016+m.x*3)
      box(0,.4,0,.2,.2,.62,tone(0x4c3f8f))
      box(0,.46,.34,.25,.24,.22,tone(0x7362c9))
      eyes(.08,.48,.46,.08,hot)
      for (const k of [-1,1]) {
        const y = .45+.18*flap
        box(k*.42,y,.12,.62,-.05,.52,tone(0x7dffe0),0,.1)
        box(k*.36,y-.03,-.3,.46,-.05,.38,tone(0xc79bff),0,-.1)
        box(k*.5,y+.035,.14,.2,-.03,.2,tone(0xffe98a))
        box(k*.1,.66,.48,.04,.26,.04,tone(0x4c3f8f),0,.5)
      }
      break
    }
    case 'stilt': {
      const hide = tone(0xd9c7ff), dark = tone(0x7a62b8), sway = .05*Math.sin(t)
      box(0,2.05,0,.62,.5,1.05,hide)
      box(0,2.33,-.05,.5,.14,.8,dark)
      box(0,2.45,.55+sway,.26,.62,.24,hide)
      box(0,2.8,.72+sway,.34,.28,.5,hide)
      box(0,2.74,1+sway,.22,.12,.18,dark)
      for (const k of [-1,1]) {
        box(k*.18,2.86,.8+sway,.05,.1,.1,0x1c1330)
        box(k*.14,3.08,.6+sway,.05,.3,.05,dark)
        box(k*.14,3.26,.6+sway,.12,-.12,.12,0xffb8f0)
        for (const e of [-1,1]) {
          const step = wave*k*e*.22
          box(k*.24,1.4,e*.38+step*.4,.13,.9,.13,dark,0,step*.5)
          box(k*.24,.5,e*.38+step,.1,1,.1,hide,0,-step*.4)
        }
      }
      break
    }
    case 'newt': {
      const skin = tone(0x2b2030), fire = tone(0xff7a2c), wag = .14*Math.sin(t*2)
      box(0,.3,0,.5,.3,.8,skin)
      box(0,.36,.55,.46,.28,.4,skin)
      box(wag*.5,.27,-.55,.26,.2,.4,skin)
      box(wag*1.6,.26,-.9,.14,.13,.4,fire)
      for (let i=0;i<4;i++) box(0,.49,.45-i*.3,.12,-.12,.16,fire)
      for (const k of [-1,1]) {
        box(k*.2,.45,.66,.09,-.1,.12,hot)
        for (const e of [-1,1]) box(k*.33,.13,e*.3+wave*k*e*.1,.2,.16,.16,skin)
      }
      break
    }
    case 'puff': {
      const s = 1+.08*Math.sin(t*2)*(m.grounded ? 1 : -1)
      box(0,.42,0,.72/s,.62*s,.7/s,tone(0xf4fbff))
      box(0,.4,0,.8/s,.4*s,.56/s,tone(0xdfeefa))
      box(0,.4,.02,.56/s,.38*s,.8/s,tone(0xeaf5ff))
      eyes(.14,.48,.43,.1)
      box(0,.36,.43,.12,.06,.06,0xff9db0)
      for (const k of [-1,1]) {
        box(k*.2,.82*s,-.02,.16,.24,.1,tone(0xdfeefa))
        box(k*.17,.05,.12,.2,.1,.26,tone(0x9cc6e8))
      }
      break
    }
    case 'crab': {
      const shell = tone(0xff7f6b), pale = tone(0xffd0a8), snap = .06*Math.max(0,Math.sin(t*1.7))
      box(0,.34,0,.9,.28,.6,shell)
      box(0,.5,-.04,.62,.14,.42,tone(0x3fd0c4))
      for (const k of [-1,1]) {
        box(k*.15,.6,.24,.05,.26,.05,pale)
        box(k*.15,.74,.24,.12,.12,.12,0x1c1330)
        box(k*.55,.36,.38,.24,.16+snap,.34,shell)
        box(k*.55,.46+snap,.58,.2,.07,.22,pale)
        for (let i=-1;i<2;i++) box(k*.52,.14+.07*Math.max(0,wave*k*(i ? 1 : -1)),i*.2-.05,.26,.08,.08,pale,0,.2)
      }
      break
    }
    case 'sporeling': {
      const s = small*(warning ? .8 : m.grounded ? 1+.05*Math.sin(t*2) : 1.12), cap = tone(m.small ? 0xff8ad0 : 0x3f8dff)
      box(0,.32*s,0,.46*small,.6*s,.44*small,tone(0xe9dcc4))
      box(0,.72*s,0,1.05*small,.26*s,1*small,cap)
      box(0,.92*s,0,.7*small,.2*s,.66*small,cap)
      for (let i=0;i<5;i++) box(Math.sin(i*2.5)*.36*small,(.87+.1*(i%2))*s,Math.cos(i*2.5)*.34*small,.16*small,-.08*small,.16*small,0xd4fbff)
      for (const k of [-1,1]) {
        box(k*.12*small,.42*s,.23*small,.1*small,.12*small,.04,warning ? 0xff3d2c : 0x1c1330)
        box(k*.14*small,.05,.06,.18*small,.1,.26*small,tone(0xc4ab86))
      }
      break
    }
    case 'shardback': {
      const stone = tone(0x6c5a8f), open = m.exposed>now
      box(0,.5,0,.82,.5,1.05,stone)
      box(0,.5,.6,.56,.42,.34,tone(0x4a3b6b))
      box(0,.66,.76,.36,.12,.12,tone(0xe8e0ff))
      eyes(.17,.56,.79,.09,warning ? 0xff3d2c : 0x9fe8ff)
      for (let i=0;i<7;i++) {
        const a = (i%3-1)*.26, z = .34-(i/3|0)*.36, tall = open ? .22 : .5+.16*(i%2)
        box(a,.74+tall/2,z,.17,open ? tall : -tall,.17,open ? 0x7e6d9b : i%2 ? 0xc79bff : 0x9fe8ff,.5,-.25)
      }
      for (const k of [-1,1]) for (const e of [-1,1]) box(k*.3,.14,e*.34+wave*k*e*.12,.24,.3,.26,tone(0x4a3b6b))
      break
    }
    case 'cinderling': {
      const pulse = m.fuse ? .5+.5*Math.sin(now*.02) : .5+.5*Math.sin(t), core = pulse>.5 ? 0xffd34a : 0xff7a2c
      box(0,.42,0,.5,-.5,.5,hit ? 0xff9aa6 : core)
      for (const [a,b,d] of [[-.24,.28,.1],[.24,.3,.1],[-.2,.62,-.12],[.22,.6,-.1],[0,.7,.16],[0,.2,-.22]]) {
        const out = m.fuse ? 1.35 : 1
        box(a*out,b,d*out,.34,.28,.4,tone(0x2a2226),a,b)
      }
      eyes(.12,.46,.3,.1,m.fuse ? 0xffffff : 0xfff0a0)
      box(0,.4,-.36,.3,-.22,.08,0x5aff91)
      for (let i=0;i<3;i++) box(.2*Math.sin(t*2+i*2),.9+.12*i+.05*Math.sin(t*3+i),.2*Math.cos(t*2+i*2),.1,-.1,.1,i ? 0xff7a2c : 0xffd34a,t+i)
      for (const k of [-1,1]) box(k*.16,.07,wave*k*.12,.2,.16,.24,tone(0x2a2226))
      break
    }
    case 'howler': {
      const fur = tone(0xe6f2fb), shade = tone(0x9dc0dc), jaw = warning ? .3 : .08
      box(0,.95,0,.82,.86,.56,fur)
      box(0,1.12,.02,.98,.46,.64,shade)
      box(0,1.62,.12,.58,.5,.52,fur)
      box(0,1.46-jaw*.3,.39,.36,jaw,.08,0x14304c)
      eyes(.15,1.68,.39,.1,warning ? 0xff3d2c : 0x59c8ff)
      for (const k of [-1,1]) {
        box(k*.24,1.98,.05,.12,.34,.12,shade,0,-.3)
        box(k*.55,warning ? 1.1 : .8,warning ? .3 : .06-wave*k*.2,.26,.86,.28,fur,0,warning ? -.8 : 0)
        box(k*.22,.28,wave*k*.2,.28,.56,.32,shade)
      }
      if (warning) for (let i=0;i<5;i++) box(Math.sin(i*2.4+t*3)*.2,1.45+.1*Math.sin(i*3+t),.6+i*.16,.1,-.1,.1,0xdff4ff,t+i)
      break
    }
    case 'drifter': {
      const beat = .5+.5*Math.sin(t*1.6), wide = .86+.14*beat, glow = warning ? 0xffe14a : 0xff9ed2
      box(0,1.1,0,wide,-.34,wide,hit ? 0xffd0d8 : glow)
      box(0,1.32,0,wide*.72,-.2,wide*.72,hit ? 0xffd0d8 : 0xffc6e6)
      box(0,.92,0,wide*1.08,.1,wide*1.08,tone(0xb85bd0))
      eyes(.16,1.08,wide/2+.01,.1)
      for (let i=0;i<8;i++) {
        const a = i*Math.PI/4, r = .32*wide
        for (let k=0;k<3;k++) box(Math.sin(a)*r+.06*Math.sin(t*2+i+k),.74-k*.26,Math.cos(a)*r+.06*Math.cos(t*2+i+k),.07,-.24,.07,k%2 ? 0x7dfff0 : glow)
      }
      break
    }
    case 'stalker': {
      const skin = tone(0x14121f), still = m.still, raise = warning ? .55 : .1
      box(0,1.12,0,.4,.72,.3,skin)
      box(0,1.66,.06,.38,.42,.36,skin)
      eyes(.1,1.68,.25,.1,warning ? 0xff3d2c : still ? 0xffffff : 0xb06bff)
      for (const k of [-1,1]) {
        box(k*.3,.95+raise,.12+raise*.6,.11,.95,.12,skin,0,warning ? -1 : -.15)
        box(k*.3,.45+raise*2,.2+raise,.18,.2,.07,tone(0x4a3d70))
        box(k*.13,.38,still ? 0 : wave*k*.24,.13,.78,.15,skin)
        box(k*.17,1.98,-.02,.07,.36,.08,skin,0,-.4)
      }
      break
    }
  }
}
