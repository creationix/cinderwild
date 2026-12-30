import { heldTool } from './held-tool.js'
import { colors, skinColors, isBen, isNora, isHarrison } from './profile.js'

// Draw the explorer in the same instanced box batch as the creatures.
// Body coordinates are in blocks, with +Z forward and +X to the left.
const bone = 0xd9d3bd, black = 0x0b0910
const purple = 0x7a35c9, orange = 0xff7a1c
const navy = 0x21344a, boot = 0x182433, cream = 0xffefbf

export function explorer (box, body, time, first, stride) {
  const nora = isNora(body.look)
  // Scales instead of clothes: a blue body with purple bands.
  const creepy = isHarrison(body.look)
  const look = creepy ? { ...body.look,coat:9,trim:9,outfit:4,pack:2 } : nora ? { ...body.look,coat:4,trim:2,outfit:5,pack:2,skin:0 } : body.look
  const coat = colors[look?.coat ?? body.seat % 7]
  const gold = colors[look?.trim] ?? 0xffb737
  // What the body is doing in the air: flying, falling or just landed.
  const { fly = 0, fall = 0, crouch = 0 } = body.pose || {}
  const height = Math.max(.55, body.eye[1]-body.feet[1]-crouch)
  const h = height/1.62
  // Harrison does not walk. Harrison glides.
  const swing = creepy ? 0 : Math.sin(stride.phase)*stride.amount*(1-fly)*(1-.7*fall)+.16*fly*Math.sin(time*.012)
  const bob = .035*Math.abs(swing)
  const back = first ? -.28 : 0
  const hip = .72*h + bob
  const shoulder = 1.29*h + bob
  const chest = (hip+shoulder)/2
  const outfit = look?.outfit || 0
  const skin = creepy ? bone : nora ? coat : skinColors[look?.skin]
  const dark = creepy ? black : nora ? purple : navy
  const steel = 0x91a7bf
  if (body.armOnly) {
    arm(-1,0)
    return
  }
  const pants = outfit===2 ? steel : outfit===3 ? gold : outfit===5 || creepy ? coat : 0x364f70
  box(0,chest,back,.51,shoulder-hip+.10,.33,coat)
  box(0,hip,back,.53,.095,.35,outfit===1 || outfit===6 ? gold : dark)
  box(0,hip,back+.18,.135,.086,.025,gold)
  if (!first) {
    if (outfit===1 || outfit===6 || outfit===4) {
      const gown = outfit===6
      const w = gown ? .79 : outfit===1 ? .67 : .57
      const length = hip*(outfit===1 ? .32 : gown ? .79 : .62)
      box(0,hip-length/2,0,w,length,.49,coat)
      box(0,hip-length,0,w+.04,.066,.52,gold)
      box(0,shoulder-.02,.176,.26,.13,.04,gold)
      if (gown) box(0,hip-length*.51,0,w+.02,.05,.51,cream)
      if (outfit===4) box(0,chest,.19,.048,shoulder-hip,.05,gold)
    } else if (outfit===2) {
      box(0,chest,.16,.46,.43,.09,steel)
      box(0,chest,.215,.11,.33,.04,gold)
      for (const d of [-1,1]) box(d*.35,shoulder,0,.26,.2,.38,steel)
    } else if (outfit===3) {
      box(0,chest-.15,.16,.48,.33,.05,gold)
      for (const d of [-1,1]) box(d*.15,chest+.13,.16,.09,.38,.07,gold)
    } else if (outfit===5 || outfit===7) {
      for (let i=-1;i<=1;i++) box(0,chest+.16*i,0,.52,.066,.345,gold)
      if (outfit===7) box(.16,hip-.09,.2,.12,.32,.05,0xcd3738)
    } else {
      box(0,shoulder+.036,back,.52,.1,.38,gold)
      box(0,shoulder+.02,.16,.4,.13,.13,gold)
    }
    if (nora) {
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
        limb(box,...from,...to,.26-.032*i,i%2 ? coat : purple)
        box(to[0],to[1]+.15-.016*i,to[2]+.08,.05,.12,.09,orange)
        from = to
      }
      box(...from,.25,.09,.25,orange,Math.PI/4)
    } else if (look?.pack===3) {
      box(0,chest-.17,-.24,.56,.96,.086,gold)
      box(0,chest-.17,-.29,.4,.95,.04,coat)
    } else if (look?.pack===4) {
      for (const d of [-1,1]) {
        box(d*.48,shoulder,-.29,.64,.43,.1,gold)
        box(d*.38,chest-.11,-.29,.43,.29,.09,coat)
        box(d*.63,shoulder+.16,-.29,.45,.26,.12,cream)
      }
    } else if (look?.pack===5) {
      box(.09,chest,-.28,.24,.51,.2,0x824a30)
      for (const d of [-1,1]) box(.09+d*.062,shoulder,-.31,.046,.45,.05,gold)
    } else if (look?.pack===1) {
      for (const side of [-1,1]) {
        box(side*.145,chest,-.27,.23,.5,.23,0x556d90)
        box(side*.145,chest+.15,-.27,.235,.08,.24,gold)
        box(side*.145,chest-.27,-.27,.16,.08,.16,0x66edff)
      }
    } else if (!look?.pack) {
      box(0,chest,-.23,.39,.47,.18,0x673f31)
      box(0,chest+.105,-.254,.42,.18,.19,0xab6439)
      box(0,chest+.024,-.36,.09,.11,.03,gold)
      box(0,chest+.285,-.25,.53,.13,.15,0x447174)
      for (const side of [-1,1]) box(side*.145,chest+.285,-.25,.045,.14,.16,cream)
    }
    if (creepy) {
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
    }
    const glance = body.glance
    if (glance) {
      const c = Math.cos(glance), s = Math.sin(glance)
      head((x,y,z,w,h,d,color,yaw = 0,tilt = 0)=>box(c*x+s*z,y,c*z-s*x,w,h,d,color,glance+yaw,tilt),look,height+bob,coat,gold,skin)
    } else head(box,look,height+bob,coat,gold,skin)
  }
  for (const side of [-1,1]) {
    const step = side*swing-.35*fly
    const ankle = .1 + .12*Math.max(0,step)
    const z = (first ? .06 : 0) + .225*step
    const x = side*(.135+.09*fall)
    const knee = (hip+ankle)*.5
    const bend = (first ? .03 : 0) + .12*step + .105*Math.abs(step) + Math.max(0,1-h)*.3
    limb(box,x,hip,back,x,knee,bend,.212,pants)
    limb(box,x,knee,bend,x,ankle,z,.198,dark)
    box(x,ankle,z+.04,.235,.185,.34,boot)
    box(x,ankle+.085,z+.012,.23,.05,.29,coat)
    arm(side,step)
  }

  function arm (side,step) {
    const hand = body.hands?.[side > 0 ? 0 : 1]
    if (first && !hand) return
    let ax = side*.358, ay = shoulder-(creepy ? .86 : .61)*h, az = back+.09-.22*step
    let yaw = 0, tilt = 0
    const striking = side<0 && body.phase!=null
    // Quick downstroke followed by a longer, eased recovery.
    const t = body.phase || 0
    const stroke = .5-.5*Math.cos(Math.PI*(t<.32 ? t/.32 : (1-t)/.68))
    if (hand) {
      const c = Math.cos(body.yaw), s = Math.sin(body.yaw)
      const dx = hand[0]-body.feet[0], dz = hand[2]-body.feet[2]
      ax = dx*c-dz*s
      az = dz*c+dx*s
      ay = hand[1]-body.feet[1]
      yaw = Math.atan2(hand[3], hand[5])-body.yaw
      tilt = -Math.asin(Math.max(-1,Math.min(1,hand[4])))
    } else if (striking) {
      const pitch = body.pitch || 0
      const aim = body.aim || 0
      const reach = (body.armOnly ? .53 : .38) + stroke*(body.tool ? .16 : .31)
      const drop = body.tool ? .34+.09*stroke : .35-.24*stroke
      const forward = reach*Math.cos(pitch)+drop*Math.sin(pitch)
      const right = body.armOnly ? .41-.14*stroke : .51-.16*stroke
      ax = forward*Math.sin(aim)-right*Math.cos(aim)
      ay = height + reach*Math.sin(pitch)-drop*Math.cos(pitch)
      az = forward*Math.cos(aim)+right*Math.sin(aim)
      yaw = aim+.14
      tilt = -pitch
    } else if (side < 0 && body.using) {
      ay += .43 + .13*Math.sin(time*.023)
      az += .48
    } else if (side < 0 && body.torch && fly < .5) {
      // Held high, or low in the corner of a first-person view.
      ax = body.armOnly ? -.48 : -.5
      ay = body.armOnly ? height-.52 : shoulder+.47
      az = body.armOnly ? .62 : .36
    } else if (fly > .02 || fall > .02) {
      // Both hands reach ahead in flight. A fall throws them up and out.
      ax += side*(.02*fly+.24*fall)
      ay += (shoulder+.55*h-ay)*fly + .78*h*fall*(1-fly)
      az += (.16-az)*fly
    }
    if (side < 0 && body.torch && !striking) flame(box,ax,ay+.1,az,time)
    if (striking && body.tool) heldTool(box,body.tool,ax,ay,az,yaw+(hand ? 0 : .52*(1-stroke)),tilt,stroke,!!hand)
    const reach = Math.hypot(ax-side*.32,ay-shoulder,az-back)
    const flex = Math.sqrt(Math.max(0,.34**2-(reach*.5)**2))
    const ex = (side*.32+ax)*.5 + side*flex*.48
    const ey = (shoulder+ay)*.5 - flex*.64
    const ez = (back+az)*.5 - flex*.6
    limb(box,side*.32,shoulder,back,ex,ey,ez,.168,coat)
    limb(box,ex,ey,ez,ax,ay,az,.139,outfit===2 ? steel : dark)
    // Fingers far too long, that are never quite still.
    if (creepy) for (let i=-1;i<2;i++) {
      const curl = .05*Math.sin(time*.004+i*1.7+side)
      limb(box,ax+.05*i,ay-.05,az+.03,ax+.075*i,ay-.2,az+.09+curl,.035,bone)
      limb(box,ax+.075*i,ay-.2,az+.09+curl,ax+.06*i,ay-.36,az+.03+2*curl,.024,black)
    }
    box(ax,ay,az,.148,.15,.195,creepy || look?.skin ? skin : coat,yaw,tilt)
    box(ax,ay,az,.156,.064,.209,gold,yaw,tilt)
    box(ax-side*.073*Math.cos(yaw),ay+.018,az+side*.073*Math.sin(yaw),.067,.079,.11,look?.skin ? skin : cream,yaw,tilt)
  }
}

// A small flame, brightest at the heart, that shoulders its own sparks.
function flame (box,x,y,z,time) {
  const t = time*.001
  for (let i=0;i<5;i++) {
    const flick = .5+.5*Math.sin(t*(9+i)+i*2.1), h = (.34-.05*i)*(.75+.35*flick), w = .2-.03*i
    box(x+.045*Math.sin(t*7+i*2),y+.05*i+h/2,z+.045*Math.cos(t*6+i*3),w,-h,w,[0xff7a1c,0xff9a22,0xffc233,0xffe26b,0xfff7c8][i],i*.7)
  }
  for (let i=0;i<4;i++) {
    const age = (t*.9+i*.27)%1, w = .05*(1-age)
    box(x+.14*Math.sin(i*2.4+t),y+.3+age*.55,z+.14*Math.cos(i*2.4+t),w,-w,w,i%2 ? 0xffd75a : 0xff8a1e,t*4+i,t*3)
  }
}

// Cloth links in world space, widest at the neck, with darker tips.
export function scarf (box,scarves,yaw,look) {
  const gold = colors[look?.trim] ?? 0xffb737
  const tip = ((gold>>17)&127)*1.62<<16 | ((gold>>8)&255)*.66<<8 | (gold&255)*.5
  for (const links of scarves) for (let i=1;i<links.length;i++) {
    const p = links[i-1].p, q = links[i].p
    const dx = q[0]-p[0], dy = q[1]-p[1], dz = q[2]-p[2], flat = Math.hypot(dx,dz)
    // Hanging straight down, the cloth faces the way the body does.
    const turn = flat>.05 ? Math.atan2(dx,dz) : yaw+Math.PI
    box((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,.205-.014*i,Math.hypot(flat,dy)+.05,.05,
      i>links.length-3 ? tip : gold,turn,Math.atan2(flat>.05 ? flat : 0,dy))
  }
}

// Rotate a box's local Y axis onto the segment between two joints.
function limb (box, x,y,z, a,b,d, width, color) {
  const dx = a-x, dy = b-y, dz = d-z
  const horizontal = Math.hypot(dx,dz)
  box((x+a)/2,(y+b)/2,(z+d)/2,width,Math.hypot(horizontal,dy)+.037,width,color,
    Math.atan2(dx,dz),Math.atan2(horizontal,dy))
}

// A long skull that jerks, with small lights deep in the sockets and a grin
// that every so often opens much too far.
function stare (box,y) {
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

function head (box,look,y,coat,trim,skin) {
  if (isHarrison(look)) return stare(box,y)
  const ben = isBen(look), nora = isNora(look), bare = ben || nora, hair = !bare && look?.hair, hat = bare ? 3 : look?.hat || 0
  const dye = colors[look?.dye] ?? 0x48291f
  const pair = (x,dy,z,w,h,d,c) => {
    box(-x,y+dy,z,w,h,d,c)
    box(x,y+dy,z,w,h,d,c)
  }
  box(0,y,0,.51,.45,.47,skin ?? navy)
  if (nora) {
    // A long snout, bright eyes, swept horns and a crest down the back.
    box(0,y-.07,.34,.37,.2,.3,coat)
    box(0,y-.19,.31,.32,.07,.3,purple)
    pair(.09,-.01,.48,.06,.05,.04,navy)
    pair(.165,.09,.235,.13,.14,.03,0xffe26b)
    pair(.155,.09,.253,.045,.12,.02,0x201727)
    for (const d of [-1,1]) {
      limb(box,d*.17,y+.2,-.05,d*.24,y+.42,-.2,.1,orange)
      limb(box,d*.24,y+.42,-.2,d*.23,y+.57,-.24,.06,0xffc27a)
      box(d*.31,y+.02,-.1,.14,.2,.05,purple,d*.6)
    }
    for (let i=0;i<3;i++) box(0,y+.26-.1*i,.1-.17*i,.07,.16,.14,purple)
  } else if (look?.skin) {
    pair(.11,-.008,.241,.079,.093,.022,cream)
    pair(.1,-.01,.258,.051,.091,.018,0x201727)
    box(0,y-.128,.24,.106,.029,.021,0x8e3a38)
  } else {
    box(0,y-.02,.237,.46,.17,.045,0x0c2236)
    pair(.109,-.02,.264,.065,.087,.018,0xacffff)
    if (!hair && hat!==7) pair(.26,-.025,0,.073,.19,.18,trim)
  }
  // Tongues of fire, tallest in the middle. A negative height glows.
  if (ben) for (let i=0;i<10;i++) {
    const t = performance.now()*.008, h = .62-.04*i+.12*Math.sin(t+i*2.1), r = .025*i, a = i*2.4
    box(r*Math.sin(a)+.03*Math.sin(t*.7+i),y+.16+h/2,r*Math.cos(a)-.02,.2,-h,.2,[0xffe26b,0xffa526,0xff5a14][i>>2])
  }
  if (hair) {
    box(0,y+.185,0,.545,.16,.509,dye)
    box(0,y+.026,-.204,.55,.36,.122,dye)
    if (hair===1) pair(.235,.08,0,.072,.13,.434,dye)
    if (hair===2 || hair===5) pair(.25,-.038,.027,.096,.434,.451,dye)
    if (hair===3) {
      pair(.334,-.05,-.08,.177,.46,.21,dye)
      pair(.326,.1,-.08,.198,.075,.24,trim)
    }
    if (hair===4) {
      pair(.256,.045,-.021,.163,.31,.48,dye)
      pair(.143,.171,.207,.26,.16,.14,dye)
    }
    if (hair===5) {
      box(0,y-.265,-.351,.136,.62,.123,dye)
      box(0,y-.498,-.351,.146,.075,.13,trim)
    }
    if (hair===6) box(0,y+.304,0,.142,.21,.52,dye)
    if (hair===7) {
      box(-.111,y+.105,.245,.327,.098,.065,dye)
      box(-.218,y+.048,.246,.103,.1,.067,dye)
    }
    if (hair===8) {
      pair(.194,-.132,.227,.124,.19,.079,dye)
      box(0,y-.217,.227,.4,.105,.095,dye)
    }
  }
  if (hat<=2) box(0,y+.19,0,.56,.17,.52,coat)
  if (hat===0) {
    box(0,y+.108,.115,.59,.055,.46,coat)
    box(0,y+.195,.267,.12,.11,.03,cream)
  } else if (hat===1) {
    box(0,y+.26,0,.59,.105,.55,trim)
    pair(.227,.344,.21,.11,.14,.1,trim)
    box(0,y+.344,.21,.11,.14,.1,trim)
    box(0,y+.271,.28,.095,.095,.03,0xe64763)
  } else if (hat===2 || hat===8) {
    const long = hat===8
    pair(.18,.32,.08,.155,long ? .38 : .2,.16,coat)
    pair(.18,.32,.17,.08,long ? .29 : .11,.03,trim)
  } else if (hat===4) {
    pair(.117,.254,.22,.167,.176,.096,trim)
    box(0,y+.254,.227,.103,.106,.13,coat)
  } else if (hat===5) {
    box(0,y+.178,0,.808,.074,.727,trim)
    box(0,y+.282,0,.49,.181,.49,coat)
    box(0,y+.416,0,.29,.13,.29,coat)
    box(0,y+.51,0,.144,.084,.144,trim)
  } else if (hat===6) {
    box(0,y+.178,0,.61,.19,.592,0x91a7bf)
    pair(.263,-.024,0,.096,.327,.532,0x778ca8)
    box(0,y+.327,0,.109,.154,.411,trim)
  } else if (hat===7) {
    box(0,y+.24,0,.62,.086,.133,trim)
    pair(.301,.116,0,.046,.29,.139,trim)
    pair(.325,-.04,0,.142,.211,.207,coat)
  }
}
