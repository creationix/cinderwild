import { launchers } from './launchers.js'
import { koi } from './wonders.js'

const rainbow = [0xf0483e,0xff9a2e,0xffe14a,0x62cf52,0x3f9cf0,0x8f5be8]
// Shots share the animals' batch, self-lit unless solid. This is the
// most that one takes.
export const boxesPerShot = 14
export function volleyView (box,volley,now) {
  for (const { spell,p,v,trail,gone,done,seed,dream } of volley.shots) {
    const { color,core,form,size=.3 } = spell
    const speed = Math.hypot(...v) || 1
    const turn = Math.atan2(v[0],v[2]), tilt = Math.acos(Math.max(-1,Math.min(1,v[1]/speed)))
    const spin = now*.012+seed
    if (dream) {
      // Heavy shot turns into a koi, and the rest into a star with a rainbow.
      if (done || gone<.9) continue
      for (let i=1;i<trail.length;i++) {
        const q = trail[i], w = .2*(1-i/trail.length)
        box(q[0],q[1]+Math.sin(spin+i)*.08,q[2],w,-w,w,rainbow[i%6],spin+i,spin)
      }
      if (spell.sound==='cannon') koi(box,p[0],p[1],p[2],turn,1.3,color,now*.001+seed)
      else {
        const w = .26+.05*Math.sin(now*.02)
        for (let i=0;i<3;i++) box(p[0],p[1],p[2],w,-w,w,i ? 0xffe98a : 0xffffff,spin+i,spin*.7+i*.8)
      }
      continue
    }
    if (done) {
      // A ring of sparks where it landed.
      const t = Math.min(1,(now-done)/volley.fade), reach = .35+(spell.r || 1)*t
      for (let i=spell.quiet ? 8 : 0;i<14;i++) {
        const a = i*2.4+seed, up = Math.sin(i*1.7), w = .2*(1-t)
        box(p[0]+Math.cos(a)*reach*Math.cos(up),p[1]+Math.sin(up)*reach*.8+.2,p[2]+Math.sin(a)*reach*Math.cos(up),
          w,-w,w,form==='rainbow' ? rainbow[i%6] : i%2 ? color : core,a+spin,spin)
      }
      continue
    }
    // Leave the view clear for the first step out of the hand.
    if (gone<.9) continue
    for (let i=1;i<trail.length;i+=spell.quiet ? 2 : 1) {
      if (gone<1.2+i*speed/60) break
      const q = trail[i], w = (form==='arrow' ? .07 : size*.62)*(1-i/trail.length)
      box(q[0],q[1],q[2],w,-w,w,form==='rainbow' ? rainbow[i%6] : i<4 ? core : color,spin+i,spin)
    }
    // Local +Y points along the flight, as it does on a held tool.
    const along = (up,w,h,l,paint,lit) => box(p[0]+v[0]/speed*up,p[1]+v[1]/speed*up,p[2]+v[2]/speed*up,w,lit ? -h : h,l,paint,turn,tilt)
    if (form==='arrow') {
      along(-.3,.055,.8,.055,spell.hot ? 0x6d3b22 : core)
      along(.16,.13,.2,.13,spell.hot ? core : 0xb9d3df,spell.hot)
      along(-.66,.18,.2,.04,color,spell.hot)
      along(-.66,.04,.2,.18,color,spell.hot)
    } else if (form==='rocket') {
      along(0,.26,.6,.26,color)
      along(.38,.17,.2,.17,core)
      along(-.36,.5,.16,.06,0x35414f)
      along(-.36,.06,.16,.5,0x35414f)
      along(-.56-.08*Math.sin(now*.05),.2,.34,.2,0xffd75a,true)
    } else if (form==='shard') {
      along(0,.16,.62,.16,color,true)
      along(.1,.09,.8,.09,core,true)
    } else {
      const solid = spell.sound==='cannon' && spell.does!=='bomb'
      box(p[0],p[1],p[2],size,solid ? size : -size,size,color,spin,spin*.7)
      box(p[0],p[1],p[2],size*.78,solid ? size*.78 : -size*.78,size*.78,core,-spin*1.3,spin)
      if (!solid && !spell.quiet) for (let i=0;i<4;i++) {
        const a = spin*1.6+i*Math.PI/2, w = size*.28
        box(p[0]+Math.cos(a)*size,p[1]+Math.sin(a*1.3)*size*.7,p[2]+Math.sin(a)*size,w,-w,w,form==='rainbow' ? rainbow[i] : i%2 ? core : color,a,a)
      }
    }
  }
}

// Drifting lights: a cloud of them around the player beyond the lakes,
// and a few over each glowing lake at home.
export const motes = 72
const glimmer = [0x7dffe0,0xc79bff,0xffe98a]
export function fireflies (box,eye,now,realm,lakes) {
  const wrap = (n,size) => ((n%size)+size)%size-size/2
  function mote (i,x,y,z) {
    const shine = .5+.5*Math.sin(now*.002+i*1.9)
    if (shine>.15) box(x,y,z,.035+.045*shine,-(.035+.045*shine),.035+.045*shine,(realm?.glimmer ?? glimmer)[i%3],i,now*.001)
  }
  if (realm) for (let i=0;i<48;i++) {
    const t = now*.0002
    mote(i,eye[0]+wrap(i*13.7+2*Math.sin(t*3+i)-eye[0],30),eye[1]+wrap(i*5.3+1.5*Math.sin(t*5+i*2)-eye[1],10),
      eye[2]+wrap(i*21.1+2*Math.cos(t*4+i)-eye[2],30))
  }
  lakes.slice(0,2).forEach((p,k)=>{
    for (let i=0;i<12;i++) {
      const a = i*2.4+now*.00025*(i%2 ? 1 : -1), r = p.r*(.25+i%5*.22)
      mote(i+k,p.x+.5+Math.sin(a)*r,p.y+1.5+(i%4)*.55+.3*Math.sin(now*.001+i),p.z+.5+Math.cos(a)*r)
    }
  })
}

// The held model. `part` takes positions along the tool, as heldTool does.
export function heldLauncher (part,id) {
  const { color,core } = launchers.find(s=>s.id===id)
  const steel = 0x78b0c9, dark = 0x304861, oak = 0xb16936, brass = 0xffbc4b
  if (id==='bow' || id==='crossbow') {
    const cross = id==='crossbow'
    if (cross) part(.12,0,.09,.7,.09,oak)
    const at = cross ? .4 : .1
    // The limbs bend back from the grip, one short piece at a time.
    for (const side of [-1,1]) {
      part(at,.14*side,.07,.09,.2,cross ? dark : oak)
      part(at-.07,.32*side,.06,.08,.2,cross ? dark : oak)
      part(at-.17,.47*side,.05,.09,.13,brass)
    }
    part(at-.18,0,.02,.02,.92,0xf6ecd2)
    part(at+.02,0,.045,.66,.045,core)
    part(at+.38,0,.1,.12,.1,color)
    return
  }
  if (['cannon','rocket','mortar','drill'].includes(id)) {
    const wide = id==='rocket' || id==='mortar' ? .26 : .19
    part(-.02,-.1,.08,.2,.12,oak)
    part(.2,0,wide,.58,wide,id==='cannon' ? dark : id==='mortar' ? 0x6b4a31 : color)
    part(.03,0,wide+.05,.09,wide+.05,brass)
    part(.46,0,wide+.06,.09,wide+.06,id==='rocket' ? core : steel)
    if (id==='drill') for (let i=0;i<4;i++) part(.55+i*.08,0,.17-i*.04,.08,.17-i*.04,i%2 ? steel : 0xd6faff,i*.4)
    else part(.52,0,wide-.06,.05,wide-.06,0x15202b)
    return
  }
  // A wand, or a taller staff for the strongest spells.
  const staff = ['blizzard','lavastaff','waterstaff','meteor'].includes(id), top = staff ? .72 : .46
  part(top*.38,0,.06,top*1.25,.06,oak)
  part(-.12,0,.085,.06,.085,brass)
  part(top-.04,0,.12,.07,.12,brass)
  for (const side of [-1,1]) part(top+.07,.1*side,.045,.2,.045,brass,side*.35)
  part(top+.12,0,.17,-.2,.17,color,.7)
  part(top+.12,0,.12,-.26,.12,core,.2)
}
