import { blocks, blockNames } from './blocks.js'
import { faceMap } from './orientation.js'
import { floorY, layers } from './height.js'

// Worn shapes for the ground near a player. Collision, building and saves
// keep their cubes: this only moves corners a little. Each lattice point is
// placed once, from the eight blocks around it, so the skin never tears.
// How far a material wears [radius], how faceted it breaks [0 to 1], and how
// unevenly it lies.
const natural = {
  grass:[.30,0,.085], dirt:[.22,.25,.08], stone:[.20,.85,.10], snow:[.36,0,.08], sand:[.30,0,.06], leaves:[.38,.1,.13], fir:[.34,.15,.12],
  basalt:[.16,.9,.09], granite:[.2,.85,.1], gabbro:[.18,.9,.1], shale:[.14,.9,.09], limestone:[.24,.5,.09], marble:[.2,.7,.08], sandstone:[.24,.4,.08],
  ice:[.16,.8,.05], crystal:[.2,1,.1], moonGrass:[.30,0,.085], glowLeaves:[.38,0,.12], blueCap:[.40,0,.06], pinkCap:[.40,0,.06], goldCap:[.40,0,.06]
}
const trunk = { oakLog:[.26,0,0], moonwood:[.26,0,0], strippedOak:[.2,0,0] }
const built = { cobblestone:[.16,.2,0], hay:[.2,0,0], pumpkin:[.3,0,0], stoneBrick:[.1,.5,0], mossBrick:[.12,.4,0], slateBrick:[.09,.5,0], redBrick:[.09,.5,0] }
const kinds = blockNames.map(name => {
  const [rho,hard,wobble] = natural[name] || trunk[name] || built[name] || [.07,.5,0]
  return { rho, hard, wobble, natural:!!natural[name], through:name==='glass' || name==='stair', skins:blocks[name] }
})
const W = 18, H = layers+2, area = W*W
const cellAt = (x,y,z) => x+1+(z+1)*W+(y+1)*area
const strides = [1,area,W]
const axes = [[1,2],[1,2],[2,0],[2,0],[0,1],[0,1]]
const voxels = new Uint16Array(area*H)
const edges = new Float32Array(area*H*3*8), edgeDone = new Uint8Array(area*H*3)
const corners = new Float32Array(area*H*11), cornerDone = new Uint8Array(area*H)
let left = 0, back = 0
const mid = 1-Math.SQRT1_2

function hash (x,y,z,k) {
  let h = Math.imul(x,374761393)^Math.imul(y,1103515245)^Math.imul(z,668265263)^Math.imul(k,2246822519)
  h = Math.imul(h^(h>>>15),0x2c1b3c6d)
  return ((h^(h>>>13))>>>0)/4294967296*2-1
}
// Each edge of the lattice, from the four blocks around it: one block alone
// wears away, three leave a corner that fills in a little, and where two
// built materials meet flush, a fine joint shows between them.
function edge (cell,dim) {
  const id = cell*3+dim, o = id*8
  if (edgeDone[id]) return o
  edgeDone[id] = 1
  const p = (dim+1)%3, q = (dim+2)%3, P = strides[p], Q = strides[q]
  let count = 0, u = 0, v = 0, rho = 0, hard = 0, first, seam = false
  for (let i=0;i<4;i++) {
    const value = voxels[cell-(i&1 ? 0 : P)-(i&2 ? 0 : Q)]
    if (!value) continue
    const kind = value>>5, k = kinds[kind-1]
    count++
    u += i&1 ? -1 : 1
    v += i&2 ? -1 : 1
    rho += k.rho
    hard += k.hard
    if (first!==undefined && first!==kind && !(k.natural && kinds[first-1].natural)) seam = true
    first = kind
  }
  edges.fill(0,o,o+8)
  if (!count) return o
  rho /= count
  const far = Math.hypot(u,v) || 1
  // u and v point to the open side.
  const push = count===1 ? -rho*mid : count===3 ? rho*.16 : count===2 && seam ? -.018 : 0
  edges[o+p] = push*u
  edges[o+q] = push*v
  edges[o+3+p] = u/far
  edges[o+3+q] = v/far
  edges[o+6] = Math.max(.06,rho)
  edges[o+7] = hard/count
  return o
}
function corner (cell) {
  const o = cell*11
  if (cornerDone[cell]) return o
  cornerDone[cell] = 1
  let count = 0, x = 0, y = 0, z = 0, rho = 0, hard = 0, wobble = 0, free = true
  for (let i=0;i<8;i++) {
    const value = voxels[cell-(i&1 ? 0 : 1)-(i&2 ? 0 : area)-(i&4 ? 0 : W)]
    if (!value) continue
    const k = kinds[(value>>5)-1]
    count++
    x += i&1 ? -1 : 1
    y += i&2 ? -1 : 1
    z += i&4 ? -1 : 1
    rho += k.rho
    hard += k.hard
    wobble += k.wobble
    if (!k.natural) free = false
  }
  corners.fill(0,o,o+11)
  if (!count) return o
  const near = [0,0,0], away = [0,0,0]
  for (let dim=0;dim<3;dim++) for (const from of [cell,cell-strides[dim]]) {
    const e = edge(from,dim)
    for (let i=0;i<3;i++) {
      near[i] = Math.min(near[i],edges[e+i])
      away[i] = Math.max(away[i],edges[e+i])
    }
  }
  const d = near.map((n,i) => n+away[i]), all = d[0] && d[1] && d[2] ? 1.4 : 1
  const X = left+cell%W-1, Z = back+Math.floor(cell/W)%W-1, Y = Math.floor(cell/area)
  const far = Math.hypot(x,y,z) || 1
  for (let i=0;i<3;i++) {
    corners[o+i] = d[i]*all
    corners[o+3+i] = [x,y,z][i]/far
    if (free) corners[o+8+i] = hash(X,Y,Z,i)*wobble/count
  }
  corners[o+6] = Math.max(.06,rho/count)
  corners[o+7] = hard/count
  return o
}

let bytes = new ArrayBuffer(1<<20), view = new DataView(bytes), n = 0
function room (more) {
  if (n+more<=bytes.byteLength) return
  const next = new ArrayBuffer(bytes.byteLength*2)
  new Uint8Array(next).set(new Uint8Array(bytes))
  bytes = next
  view = new DataView(bytes)
}
const small = v => Math.max(-127,Math.min(127,Math.round(v)))
// Sixteen bytes a vertex: the cube's own place, texture and shade, then how
// far to move and the way the surface faces.
export const stride = 16, pushScale = .4/127

// `read(x,y,z)` gives a voxel for X and Z from -1 to 16.
export function roundMesh (read,cx,cz) {
  left = cx*16
  back = cz*16
  n = 0
  edgeDone.fill(0)
  cornerDone.fill(0)
  voxels.fill(17<<5)
  for (let y=0;y<=layers;y++) for (let z=-1;z<=16;z++) for (let x=-1;x<=16;x++) {
    voxels[cellAt(x,y,z)] = y===layers ? 0 : read(x,y+floorY,z)
  }
  const spot = [0,0,0], grid = Array.from({length:16},() => ({ p:[0,0,0],d:[0,0,0],n:[0,0,0],hard:0,ao:0 })), ao = [0,0,0,0]
  for (let y=0;y<layers;y++) for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
    const cell = cellAt(x,y,z), value = voxels[cell]
    if (!value) continue
    const kind = kinds[(value>>5)-1]
    if (kind.through) continue
    for (let side=0;side<6;side++) {
      const N = side>>1, out = side&1 ? -1 : 1, front = cell+out*strides[N]
      const ahead = voxels[front]
      if ((!y && side===3) || ahead && !kinds[(ahead>>5)-1].through) continue
      const [A,B] = axes[side], a1 = strides[A], b1 = strides[B]
      const base = cell+(out>0 ? strides[N] : 0)
      const c = [corner(base),corner(base+a1),corner(base+b1),corner(base+a1+b1)]
      // Along A at both ends of B, then along B at both ends of A.
      const e = [edge(base,A),edge(base+b1,A),edge(base,B),edge(base+a1,B)]
      const block = i => { const v = voxels[i]; return v && !kinds[(v>>5)-1].through ? 1 : 0 }
      for (let i=0;i<4;i++) {
        const s = i&1 ? a1 : -a1, t = i&2 ? b1 : -b1, p = block(front+s), q = block(front+t)
        ao[i] = p+q===2 ? 0 : 3-p-q-block(front+s+t)
      }
      let worn = false
      for (const i of e) if (edges[i] || edges[i+1] || edges[i+2]) worn = true
      for (const i of c) if (corners[i] || corners[i+1] || corners[i+2]) worn = true
      const steps = worn ? 4 : 2
      for (let j=0;j<steps;j++) for (let i=0;i<steps;i++) {
        const g = grid[i+j*4], endA = i===0 || i===steps-1, endB = j===0 || j===steps-1, hiA = i>=steps/2, hiB = j>=steps/2
        const near = c[(hiA ? 1 : 0)+(hiB ? 2 : 0)], ea = e[hiB ? 1 : 0], eb = e[hiA ? 3 : 2]
        let s = endA ? 0 : endB ? corners[near+6] : edges[eb+6], t = endB ? 0 : endA ? corners[near+6] : edges[ea+6]
        if (hiA) s = 1-s
        if (hiB) t = 1-t
        const from = endA && endB ? corners : endA || endB ? edges : null, at = endA && endB ? near : endB ? ea : eb
        spot[0] = x; spot[1] = y; spot[2] = z
        if (out>0) spot[N]++
        spot[A] += s
        spot[B] += t
        for (let k=0;k<3;k++) {
          const low = corners[c[0]+8+k]+(corners[c[1]+8+k]-corners[c[0]+8+k])*s, high = corners[c[2]+8+k]+(corners[c[3]+8+k]-corners[c[2]+8+k])*s
          g.p[k] = spot[k]
          g.d[k] = (from ? from[at+k] : 0)+(t===0 ? low : t===1 ? high : low+(high-low)*t)
          g.n[k] = worn && from ? from[at+3+k] : k===N ? out : 0
        }
        if (g.n[N]*out<=.05) { g.n[0] = g.n[1] = g.n[2] = 0; g.n[N] = out }
        g.hard = kind.hard
        g.ao = (ao[0]*(1-s)+ao[1]*s)*(1-t)+(ao[2]*(1-s)+ao[3]*s)*t
      }
      const rotation = value&31, mapping = rotation<24 ? faceMap[rotation*6+side] : side
      const layer = kind.skins[mapping&7], marks = side|(mapping>>3&1)<<3
      const put = g => {
        view.setInt16(n,Math.round(g.p[0]*256),true)
        view.setInt16(n+2,Math.round((g.p[1]+floorY)*256),true)
        view.setInt16(n+4,Math.round(g.p[2]*256),true)
        view.setUint8(n+6,layer)
        view.setUint8(n+7,Math.round(g.ao*85))
        for (let k=0;k<3;k++) view.setInt8(n+8+k,small(g.d[k]/pushScale))
        view.setInt8(n+11,marks)
        for (let k=0;k<3;k++) view.setInt8(n+12+k,small(g.n[k]*127))
        view.setInt8(n+15,small(g.hard*127))
        n += stride
      }
      room(steps*steps*6*stride)
      for (let j=0;j<steps-1;j++) for (let i=0;i<steps-1;i++) {
        const p = grid[i+j*4], r = grid[i+1+j*4], q = grid[i+1+j*4+4], t = grid[i+j*4+4]
        const [r2,t2] = side&1 ? [t,r] : [r,t]
        // Split each corner patch across the bend, so it comes out round.
        if ((i<1)===(j<1) ? steps===4 : p.ao+q.ao<r.ao+t.ao) { put(p); put(r2); put(t2); put(t2); put(r2); put(q) }
        else { put(p); put(r2); put(q); put(p); put(q); put(t2) }
      }
    }
  }
  return new Uint8Array(bytes.slice(0,n))
}

// Glass and stairs keep the flat mesh. Pick their quads out of it.
export function flatParts (meshes) {
  const out = []
  meshes.forEach((m,i) => {
    if (m) for (let k=0;k<m.length;k+=24) if (m[k+3]>=4194304) {
      for (let v=0;v<24;v+=4) out.push(m[k+v],m[k+v+1]+i*16,m[k+v+2],m[k+v+3])
    }
  })
  return out.length ? new Float32Array(out) : null
}
