import { simplex2 } from './noise.js'

// The lands beyond the glowing lakes. `tint` and `fog` color the sky there and
// `glimmer` the lights that drift in the air.
export const biomes = [
  { id:'forest', name:'The glowing forest', icon:'🍄', rank:.024, tint:[.55,.68,.92], fog:[.09,.12,.27], glimmer:[0x7dffe0,0xc79bff,0xffe98a] },
  { id:'spires', name:'The singing spires', icon:'💎', rank:.007, tint:[.78,.66,.98], fog:[.21,.11,.33], glimmer:[0xe2b8ff,0x9fe8ff,0xffffff] },
  { id:'ember', name:'The cinder waste', icon:'🌋', rank:.009, tint:[.98,.62,.50], fog:[.27,.08,.06], glimmer:[0xff7a2c,0xffc04a,0xff4a2a] },
  { id:'frost', name:'The hushed peaks', icon:'❄️', rank:.008, tint:[.66,.86,1.02], fog:[.17,.29,.42], glimmer:[0xffffff,0xdff4ff,0xb8e4ff] },
  { id:'reef', name:'The dry reef', icon:'🪸', rank:.022, tint:[.62,.94,.84], fog:[.05,.24,.27], glimmer:[0x7dfff0,0xff9ed2,0xfff3a0] }
]
const size = 140, soft = 36
const clamp = (n,a,b) => Math.max(a,Math.min(b,n))

export function realmBiomes (random,dx,dz) {
  const centers = new Map()
  function center (i,j) {
    const id = i+','+j
    let c = centers.get(id)
    if (!c) {
      if (centers.size>400) centers.clear()
      // No two neighbors match, even diagonally, so another land is always near.
      const n = (((i+2*j+Math.floor(random(0,0,740)*5))%5)+5)%5
      centers.set(id,c = { x:(i+.5+(random(i,j,741)-.5)*.6)*size,z:(j+.5+(random(i,j,742)-.5)*.6)*size,n })
    }
    return c
  }
  const roll = (X,Z) => 17+5*simplex2(X/61,Z/61)+2*simplex2(X/19,Z/19)
  const heights = [
    roll,
    // Flat terraces, four blocks apart.
    (X,Z) => { const n = simplex2(X/52,Z/52)*2.2+.35*simplex2(X/17,Z/17), k = Math.floor(n), t = clamp((n-k-.75)*4,0,1); return 17+4*(k+t) },
    (X,Z) => { const ridge = 1-Math.abs(simplex2(X/46,Z/46)); return 13+15*ridge**3+2*simplex2(X/13,Z/13) },
    (X,Z) => { const ridge = 1-Math.abs(simplex2(X/58,Z/58)); return 14+27*ridge*ridge+3*simplex2(X/15,Z/15) },
    (X,Z) => 14+2.5*simplex2(X/38,Z/38)+2*Math.sin(X/9+2*simplex2(X/50,Z/50))
  ]
  // Which land a column is in, and the height where several blend.
  function at (x,z) {
    const X = x+dx, Z = z+dz
    const u = x+15*simplex2(X/47,Z/47), v = z+15*simplex2(X/47+31,Z/47)
    const i = Math.floor(u/size), j = Math.floor(v/size), near = []
    let best = Infinity, n
    for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) {
      const c = center(a,b), d = Math.hypot(c.x-u,c.z-v)
      near.push(d,c.n)
      if (d<best) { best = d; n = c.n }
    }
    let sum = 0, h = 0
    for (let k=0;k<near.length;k+=2) {
      const w = Math.max(0,1-(near[k]-best)/soft)**2
      if (!w) continue
      sum += w
      h += w*heights[near[k+1]](X,Z)
    }
    return { n,h:Math.round(clamp(h/sum,6,46)) }
  }
  return { at,biome:(x,z)=>biomes[at(Math.floor(x),Math.floor(z)).n] }
}
