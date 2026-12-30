// Beyond the lakes nothing explodes. Whatever would have gone off there turns
// into one of these: harmless, short and only for show.
export const mostWonders = 6, wonderBoxes = mostWonders*170
export const lasts = 4200
export const kinds = ['butterflies','lanterns','sparks','koi','flowers','fizzle']
const glow = [0x7dffe0,0xc79bff,0xffe98a,0xff8fc8,0x8fd0ff]
const petals = [0xff8fc8,0xffe98a,0xb79bff,0x8fe8ff,0xffb27a]
export const part = (i,k) => { const n = Math.sin(i*127.1+k*311.7)*43758.5; return n-Math.floor(n) }

export function makeWonders () {
  const list = []
  // The same place gives the same wonder on every device.
  function pick (p) {
    const n = Math.floor(part(Math.floor(p[0])%997+Math.floor(p[2])%991*3,Math.floor(p[1])+2)*12)
    return kinds[n%6]
  }
  function add (p,r,now,kind) {
    if (!kinds.includes(kind) && kind!=='grand') kind = pick(p)
    if (list.length>=mostWonders) list.shift()
    list.push({p:[p[0],p[1],p[2]],r:Math.max(1.5,Math.min(9,r)),kind,born:now,seed:part(p[0]%997,p[2]%991)*50})
    return kind
  }
  function update (now) { while (list.length && (now-list[0].born>lasts || now<list[0].born)) list.shift() }
  return { list,add,update,reset () { list.length = 0 } }
}

// A paper koi that swims through the air. `size` is its length.
export function koi (box,x,y,z,turn,size,color,t) {
  const sin = Math.sin(turn), cos = Math.cos(turn)
  const at = (along,side,up,w,h,l,paint,bend=0) => box(x+(sin*along+cos*side)*size,y+up*size,z+(cos*along-sin*side)*size,w*size,-h*size,l*size,paint,turn+bend)
  const wag = Math.sin(t*9)*.35
  at(.12,0,0,.26,.28,.5,color)
  at(.40,0,0,.20,.20,.16,0xfff4e0)
  at(-.24,wag*.12,0,.17,.2,.28,0xfff4e0,wag*.5)
  at(-.50,wag*.34,0,.05,.34,.28,color,wag)
  at(.1,.2,-.04,.2,.03,.16,0xfff4e0,.5)
  at(.1,-.2,-.04,.2,.03,.16,0xfff4e0,-.5)
}

function flowers (box,w,t,fade,eye,count=11) {
  const [x,y,z] = w.p
  for (let i=0;i<count;i++) {
    const a = i*2.4+w.seed, r = w.r*(.25+.75*Math.sqrt(part(i,1))), late = r/w.r*.7
    const up = Math.min(1,Math.max(0,(t-late)*2.4)), grow = up*(2-up)*fade
    if (grow<=0) continue
    const px = x+Math.sin(a)*r, pz = z+Math.cos(a)*r, h = (.7+.9*part(i,2))*grow, nod = Math.sin(t*2+i)*.06
    box(px,y+h/2,pz,.07,h,.07,0x3f9d6c,a)
    box(px+nod,y+h,pz,.16*grow,-.16*grow,.16*grow,0xfff0a8,t+i)
    for (let k=0;k<5;k++) {
      const b = k*Math.PI*.4+t*.3
      box(px+nod+Math.sin(b)*.2*grow,y+h,pz+Math.cos(b)*.2*grow,.17*grow,-.07*grow,.17*grow,petals[i%5],b)
    }
  }
}
function butterflies (box,w,t,fade) {
  const [x,y,z] = w.p
  for (let i=0;i<24;i++) {
    const a = part(i,1)*6.283+t*(.7+part(i,2))*(i%2 ? 1 : -1), out = 1-Math.exp(-t*1.6)
    const r = w.r*(.3+.9*part(i,3))*out, h = .4+out*(1+3*part(i,4))+Math.sin(t*2.6+i)*.4+t*.5
    const px = x+Math.sin(a)*r, py = y+h, pz = z+Math.cos(a)*r, flap = Math.sin(t*15+i*2)*.9, s = .26*fade
    for (const side of [-1,1]) box(px+Math.cos(a)*side*s*.45,py+Math.abs(flap)*s*.35,pz-Math.sin(a)*side*s*.45,s,-.03,s*.8,glow[i%5],a,flap*side)
    box(px,py,pz,.04,.05,s,0x2a2140,a)
  }
}
function lanterns (box,w,t,fade) {
  const [x,y,z] = w.p
  for (let i=0;i<13;i++) {
    const a = i*2.4+w.seed, out = 1-Math.exp(-t*1.2), r = w.r*(.2+.8*part(i,1))*out
    const px = x+Math.sin(a+t*.1)*r, py = y+.4+t*(.9+1.1*part(i,2))+out, pz = z+Math.cos(a+t*.1)*r, s = (.34+.2*part(i,3))*fade*out
    const warm = [0xffb14e,0xff8a5c,0xffd98a][i%3], turn = Math.sin(t+i)*.3
    box(px,py,pz,s,-s*1.15,s,warm,turn)
    box(px,py+s*.62,pz,s*.7,s*.12,s*.7,0x7a3328,turn)
    box(px,py-s*.62,pz,s*.7,s*.12,s*.7,0x7a3328,turn)
    box(px,py-s*.95,pz,.03,s*.5,.03,0xffd98a,turn)
  }
}
// Stars, hearts, rings and spirals drawn in light, one inside another.
const figures = [
  k => { const a = k*6.283, r = k*10%2<1 ? 1-.58*(k*10%1) : .42+.58*(k*10%1); return [Math.sin(a)*r,Math.cos(a)*r] },
  k => { const a = k*6.283, s = Math.sin(a); return [s*s*s,(13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/16] },
  k => [Math.sin(k*6.283),Math.cos(k*6.283)],
  k => [Math.sin(k*18.85)*k,Math.cos(k*18.85)*k]
]
function sparks (box,w,t,fade,eye) {
  const [x,y,z] = w.p, face = Math.atan2(eye[0]-x,eye[2]-z), c = Math.cos(face), s = Math.sin(face)
  const figure = figures[Math.floor(w.seed)%4], out = 1-Math.exp(-t*2.4), high = y+1.5+w.r*.75
  for (let ring=0;ring<2;ring++) for (let i=0;i<44;i++) {
    const [u,v] = figure(i/44), size = w.r*(ring ? .5 : .95)*out, fall = Math.max(0,t-1.6)
    const drift = fall*(.25+.5*part(i,ring+4)), side = u*size+Math.sin(t*3+i)*.05*fall
    const shine = (.10+.07*Math.sin(t*9+i*1.7))*fade*(ring ? .8 : 1.2)
    box(x+c*side,high+v*size-drift*fall,z-s*side,shine*1.5,-shine*1.5,shine*1.5,ring ? 0xffffff : glow[(i>>2)%5],t*2+i,i)
  }
}
function shoal (box,w,t,fade) {
  const [x,y,z] = w.p
  for (let i=0;i<8;i++) {
    const way = i%2 ? 1 : -1, a = i*.8+w.seed+way*t*(.9+.5*part(i,1)), r = w.r*(.45+.5*part(i,2))*(1-Math.exp(-t*2))
    koi(box,x+Math.sin(a)*r,y+.8+i*.32+Math.sin(t*1.7+i)*.4+t*.35,z+Math.cos(a)*r,a+way*Math.PI/2,(.7+.6*part(i,3))*fade,[0xff7a3c,0xffc24a,0xff5a76,0x8fd0ff][i%4],t+i)
  }
}
// The one that doesn't work: a cough of smoke and a star that drops.
function fizzle (box,w,t) {
  const [x,y,z] = w.p, gone = Math.max(0,1-t/1.8)
  for (let i=0;i<10;i++) {
    const a = i*2.4, r = .2+.5*t, s = (.16+.2*part(i,1))*gone
    box(x+Math.sin(a)*r*part(i,2),y+.3+t*(.5+.5*part(i,3)),z+Math.cos(a)*r*part(i,4),s,s,s,i%2 ? 0x8d86a8 : 0xb3acc9,a+t)
  }
  const h = Math.max(.1,.6+2.2*t-3.4*t*t), s = .2*Math.max(0,1-t/2.6)
  box(x+t*.5,y+h,z,s,-s,s,0xffe98a,t*5,t*3)
}
const draw = { flowers,butterflies,lanterns,sparks,koi:shoal,fizzle }
export function wonderView (box,wonders,eye,now) {
  for (const w of wonders.list) {
    const t = (now-w.born)/1000, fade = Math.min(1,Math.max(0,(lasts/1000-t)/.9))
    if (t<0 || fade<=0) continue
    if (w.kind!=='grand') { draw[w.kind](box,w,t,fade,eye); continue }
    // A fall or a crate of TNT: a meadow springs up under a shape of light.
    flowers(box,w,t,fade,eye,10)
    sparks(box,w,t,fade,eye)
  }
}
