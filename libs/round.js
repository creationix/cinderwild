import { blocks, blockNames, turf, roofing } from './blocks.js'
import { faceMap } from './orientation.js'
import { floorY, layers } from './height.js'

// Worn shapes for the ground near a player. Collision, building and saves
// keep their cubes: this only moves corners a little. Each lattice point is
// placed once, from the eight blocks around it, so the skin never tears.
// Natural ground also melts: steps between its blocks turn into slopes.
// For each material: how far it wears [radius], how faceted it breaks
// [0 to 1], how unevenly it lies and how much it melts [0 to 1].
const natural = {
  grass:[.46,0,.09,.95], dirt:[.42,.3,.09,.85], stone:[.44,.9,.13,.9], snow:[.47,.35,.10,1], sand:[.46,0,.07,.95], leaves:[.48,0,.10,.55], fir:[.46,.05,.09,.5],
  basalt:[.4,.9,.12,.8], granite:[.42,.9,.12,.8], gabbro:[.42,.9,.12,.8], shale:[.4,.9,.12,.8], limestone:[.42,.6,.11,.85], marble:[.42,.7,.1,.8], sandstone:[.42,.5,.1,.85],
  ice:[.3,.8,.05,.5], crystal:[.2,1,.1,0], moonGrass:[.46,0,.09,.95], glowLeaves:[.42,0,.15,.75], blueCap:[.44,0,.07,.9], pinkCap:[.44,0,.07,.9], goldCap:[.44,0,.07,.9],
  goldGrass:[.46,0,.09,.95], heather:[.46,0,.13,.95], redSand:[.46,0,.08,.9], redRock:[.42,.7,.1,.6], ash:[.45,.4,.12,.95], magma:[.45,.3,.12,.95],
  amberLeaves:[.48,0,.10,.55], scarletLeaves:[.48,0,.10,.55], blossom:[.48,0,.10,.6]
}
const trunk = { oakLog:[.26,0,0], moonwood:[.26,0,0], strippedOak:[.2,0,0], birch:[.26,0,0], cactus:[.34,0,0] }
const built = { cobblestone:[.16,.2,0], hay:[.2,0,0], pumpkin:[.3,0,0], stoneBrick:[.1,.5,0], mossBrick:[.12,.4,0], slateBrick:[.09,.5,0], redBrick:[.09,.5,0] }
// Crowns carry loose tufts of leaves, which break up their outline.
const crowns = ['leaves','fir','glowLeaves','amberLeaves','scarletLeaves','blossom']
// Roofs melt like ground, but lie even, and never count as land.
const pitched = [.3,.1,0,1], tiled = roofing.split(' ')
const kinds = blockNames.map(name => {
  const roof = tiled.includes(name), [rho,hard,wobble,melt = 0] = natural[name] || roof && pitched || trunk[name] || built[name] || [.07,.5,0]
  const crown = crowns.includes(name)
  return { rho, hard, wobble, melt, crown, tiled:roof, turf:turf.split(' ').includes(name), natural:!!natural[name] || roof, ground:melt>0 && !crown && !roof, open:crown || !!trunk[name], through:name==='glass' || name==='stair', skins:blocks[name] }
})
// Ponds hold up their banks as if they were ground.
kinds.push({ ...kinds[blocks.sand.index],ground:false,through:true })
export const pondVoxel = kinds.length<<5
const leafy = new Set(crowns.map(n => blocks[n][0]))
// What makes a roof over a cave. A tall tree doesn't: the ground under it shows.
const roof = new Set(blockNames.filter(n => natural[n] && !crowns.includes(n)).map(n => blocks[n].index+1))
const W = 20, area = W*W
const cellAt = (x,y,z) => x+2+(z+2)*W+(y+1)*area
const strides = [1,area,W]
const axes = [[1,2],[1,2],[2,0],[2,0],[0,1],[0,1]]
let H, voxels, edges, edgeDone, corners, cornerDone, slopes, slopeDone, covers, coverDone
// Room for one column, as tall as this world is.
function makeRoom () {
  if (H===layers+2) return
  H = layers+2
  const n = area*H
  voxels = new Uint16Array(n)
  edges = new Float32Array(n*24); edgeDone = new Uint8Array(n*3)
  corners = new Float32Array(n*11); cornerDone = new Uint8Array(n)
  slopes = new Float32Array(n*7); slopeDone = new Uint8Array(n)
  covers = new Uint8Array(n*16); coverDone = new Uint8Array(n)
}
let left = 0, back = 0
const mid = 1-Math.SQRT1_2

function hash (x,y,z,k) {
  let h = Math.imul(x,374761393)^Math.imul(y,1103515245)^Math.imul(z,668265263)^Math.imul(k,2246822519)
  h = Math.imul(h^(h>>>15),0x2c1b3c6d)
  return ((h^(h>>>13))>>>0)/4294967296*2-1
}
// Open ground lies on a smooth slope, fitted through the four blocks each way
// around a lattice point: how much it counts, how far to move and which way
// the slope faces. Walls, water and overhangs keep the shapes below.
function slope (cell) {
  const o = cell*7
  if (slopeDone[cell]) return o
  slopeDone[cell] = 1
  slopes.fill(0,o,o+7)
  const Y = Math.floor(cell/area)
  if (Y<3 || Y>H-3) return o
  let count = 0, melt = 0, x = 0, y = 0, z = 0
  for (let k=-2;k<2;k++) for (let i=-2;i<2;i++) {
    let open = false
    for (let j=-2;j<2;j++) {
      const value = voxels[cell+i+k*W+j*area], kind = value && kinds[(value>>5)-1]
      if (!value || kind.open) {
        // A trunk or a crown at the point itself holds it still.
        if (value && i>-2 && i<1 && j>-2 && j<1 && k>-2 && k<1) return o
        open = true
        continue
      }
      if (open || !kind.ground) return o
      count++
      melt += kind.melt
      x -= i+.5
      y -= j+.5
      z -= k+.5
    }
  }
  const long = Math.hypot(x,y,z)
  if (!long) return o
  const n = [x/long,y/long,z/long], off = (count-32)/16*Math.max(...n.map(Math.abs))
  slopes[o] = Math.max(0,Math.min(1,(melt/count-.5)/.3))
  for (let i=0;i<3;i++) {
    slopes[o+1+i] = Math.max(-.95,Math.min(.95,n[i]*off))
    slopes[o+4+i] = n[i]
  }
  return o
}
// What lies on top of a column near this block. Snow, turf or sand runs on
// down a slope, but a cliff too steep for turf keeps its stone.
const groundAt = at => { const v = voxels[at]; return v && kinds[(v>>5)-1].ground ? v>>5 : 0 }
function lying (at,steep) {
  if (groundAt(at)) for (let k=0;k<4 && groundAt(at+area);k++) at += area
  else for (let k=0;k<4 && at>=area && !voxels[at];k++) at -= area
  if (steep) for (let k=0;k<3 && at>=area && kinds[groundAt(at)-1]?.turf && groundAt(at-area);k++) at -= area
  return groundAt(at)
}
// The same for the sixteen columns around a lattice point. The four that
// touch it come first.
const around = [[-1,-1],[0,-1],[-1,0],[0,0],[-2,-2],[-1,-2],[0,-2],[1,-2],[-2,-1],[1,-1],[-2,0],[1,0],[-2,1],[-1,1],[0,1],[1,1]]
const isSteep = cell => slopes[slope(cell)+5]<.3
function cover (cell) {
  const o = cell*16
  if (coverDone[cell]) return o
  coverDone[cell] = 1
  const steep = isSteep(cell)
  for (let i=0;i<16;i++) covers[o+i] = lying(cell-area+around[i][0]+around[i][1]*W,steep)
  return o
}
// Each edge of the lattice, from the four blocks around it: one block alone
// wears away, three leave a corner that fills in a little, and where two
// built materials meet flush, a fine joint shows between them.
function edge (cell,dim) {
  const id = cell*3+dim, o = id*8
  if (edgeDone[id]) return o
  edgeDone[id] = 1
  const p = (dim+1)%3, q = (dim+2)%3, P = strides[p], Q = strides[q]
  let count = 0, u = 0, v = 0, rho = 0, hard = 0, melt = 0, free = true, first, seam = false
  for (let i=0;i<4;i++) {
    const value = voxels[cell-(i&1 ? 0 : P)-(i&2 ? 0 : Q)]
    if (!value) continue
    const kind = value>>5, k = kinds[kind-1]
    count++
    u += i&1 ? -1 : 1
    v += i&2 ? -1 : 1
    rho += k.rho
    hard += k.hard
    melt += k.melt
    if (!k.natural) free = false
    if (first!==undefined && first!==kind && !(k.natural && kinds[first-1].natural)) seam = true
    first = kind
  }
  edges.fill(0,o,o+8)
  if (!count) return o
  rho /= count
  const far = Math.hypot(u,v) || 1
  // u and v point to the open side.
  if (!free) rho = Math.min(rho,.16)
  const flow = free ? melt/count : 0
  const step = 1-Math.min(slopes[slope(cell)],slopes[slope(cell+strides[dim])])
  const push = step*(count===1 ? -(rho*mid*(1-flow)+.25*flow) : count===3 ? rho*.16*(1-flow)+.25*flow : count===2 && seam ? -.018 : 0)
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
  let count = 0, x = 0, y = 0, z = 0, rho = 0, hard = 0, wobble = 0, melt = 0, free = true, solid = 0, wet = 0, sandy = 0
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
    melt += k.melt
    solid |= 1<<i
    if (value===pondVoxel) wet |= 1<<((i&1)+(i>>2)*2)
    else if (value>>5===blocks.sand.index+1) sandy |= 1<<((i&1)+(i>>2)*2)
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
  // The ground beside a wall may slope, but never drags the wall along.
  const most = free ? 1 : .05
  const d = near.map((n,i) => Math.max(-most,Math.min(most,n+away[i]))), all = d[0] && d[1] && d[2] ? 1.4 : 1
  const X = left+cell%W-2, Z = back+Math.floor(cell/W)%W-2, Y = Math.floor(cell/area)
  // The middle of every crossing between ground and air near this point.
  const flow = free ? melt/count : 0, net = [0,0,0]
  if (flow) {
    let crossings = 0
    for (let i=0;i<8;i++) for (let k=0;k<3;k++) {
      const other = i^(1<<k)
      if (other<i || (solid>>i&1)===(solid>>other&1)) continue
      crossings++
      for (let q=0;q<3;q++) if (q!==k) net[q] += i>>q&1 ? .5 : -.5
    }
    if (crossings) for (let q=0;q<3;q++) net[q] /= crossings
  }
  // A shore runs smoothly between the water's corners. The water reaches a
  // way under it, so no gap opens. Sand gives way to grass as smoothly.
  const shore = [0,0,0], line = wet || sandy
  if (free && line && line<15) {
    let crossings = 0
    for (const [a,b,axis,off] of [[0,1,2,-.5],[2,3,2,.5],[0,2,0,-.5],[1,3,0,.5]]) {
      if ((line>>a&1)===(line>>b&1)) continue
      crossings++
      shore[axis] += off
    }
    for (let q=0;q<3;q++) shore[q] /= crossings
  }
  const far = Math.hypot(x,y,z) || 1, S = slope(cell), smooth = slopes[S]
  for (let i=0;i<3;i++) {
    corners[o+i] = (d[i]*all*(1-flow)+net[i]*flow)*(1-smooth)
    corners[o+3+i] = [x,y,z][i]/far*(1-smooth)+slopes[S+4+i]*smooth
    if (free) corners[o+8+i] = slopes[S+1+i]*smooth+shore[i]+(line ? 0 : hash(X,Y,Z,i)*wobble/count)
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
// Twenty bytes a vertex: the cube's own place, texture and shade, then how far
// to move, the way the surface faces, and a second ground with its share.
export const stride = 20, pushScale = 1/127

// `read(x,y,z)` gives a voxel for X and Z from -2 to 17. Far away only the
// open ground is made, with its corners moved and no worn edges.
const tops = new Int16Array(W*W)
export function roundMesh (read,cx,cz,far = false) {
  makeRoom()
  left = cx*16
  back = cz*16
  n = 0
  edgeDone.fill(0)
  cornerDone.fill(0)
  slopeDone.fill(0)
  coverDone.fill(0)
  voxels.fill(17<<5)
  for (let y=0;y<=layers;y++) for (let z=-2;z<=17;z++) for (let x=-2;x<=17;x++) {
    voxels[cellAt(x,y,z)] = y===layers ? 0 : read(x,y+floorY,z)
  }
  if (far) for (let z=0;z<W;z++) for (let x=0;x<W;x++) {
    let y = layers-1
    while (y>0 && !roof.has(voxels[x+z*W+(y+1)*area]>>5)) y--
    tops[x+z*W] = y
  }
  const tally = new Uint8Array(kinds.length+1), share = [0,0,0,0]
  const spot = [0,0,0], grid = Array.from({length:16},() => ({ p:[0,0,0],d:[0,0,0],n:[0,0,0],hard:0,share:0,ao:0,smooth:0 })), ao = [0,0,0,0]
  for (let y=0;y<layers;y++) for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
    const cell = cellAt(x,y,z), value = voxels[cell]
    if (!value) continue
    const kind = kinds[(value>>5)-1]
    if (kind.through) continue
    for (let side=0;side<6;side++) {
      const N = side>>1, out = side&1 ? -1 : 1, front = cell+out*strides[N]
      const ahead = voxels[front]
      if ((!y && side===3) || ahead && !kinds[(ahead>>5)-1].through) continue
      if (far) {
        const fy = y+(N===1 ? out : 0)
        if (fy+floorY<3 || tops[x+2+(N===0 ? out : 0)+(z+2+(N===2 ? out : 0))*W]>fy+10) continue
      }
      const [A,B] = axes[side], a1 = strides[A], b1 = strides[B]
      const base = cell+(out>0 ? strides[N] : 0)
      const c = [corner(base),corner(base+a1),corner(base+b1),corner(base+a1+b1)]
      // Along A at both ends of B, then along B at both ends of A.
      const e = [edge(base,A),edge(base+b1,A),edge(base,B),edge(base+a1,B)]
      const block = i => { const v = voxels[i]; return v && !kinds[(v>>5)-1].through ? 1 : 0 }
      for (let i=0;i<4;i++) {
        const s = i&1 ? a1 : -a1, t = i&2 ? b1 : -b1, p = block(front+s), q = block(front+t)
        ao[i] = p+q===2 ? 0 : 3-p-q-block(front+s+t)
        // A slope hides less light than a step.
        ao[i] += (3-ao[i])*kind.melt*.6
      }
      const lie = c.map(o => slope(o/11)), smooth = lie.map(o => slopes[o])
      let skin = kind
      // Two kinds of ground meet in a line that wanders, whatever the blocks
      // do. Each corner says how much of either is around it, so the faces on
      // both sides of an edge agree. The painter draws the line.
      let first = 0, second = 0, own = 0
      share.fill(0)
      if (kind.ground && Math.min(...smooth)>.5) {
        const near = c.map(o => cover(o/11))
        tally.fill(0)
        for (const o of near) for (let k=0;k<16;k++) tally[covers[o+k]]++
        for (let k=1;k<tally.length;k++) if (tally[k]) {
          if (tally[k]>tally[first] || !first) { second = first; first = k }
          else if (!second || tally[k]>tally[second]) second = k
        }
        if (first) {
          if (second && second<first) [first,second] = [second,first]
          skin = kinds[first-1]
          own = lying(cell,isSteep(base))
          if (second) near.forEach((o,i) => {
            let a = 0, b = 0
            for (let k=0;k<16;k++) { const more = k<4 ? 3 : 1; if (covers[o+k]===first) a += more; else if (covers[o+k]===second) b += more }
            share[i] = a+b ? b/(a+b) : .5
          })
        }
      }
      let worn = second>0
      for (const i of e) if (edges[i] || edges[i+1] || edges[i+2]) worn = true
      for (const i of c) if (corners[i] || corners[i+1] || corners[i+2]) worn = true
      // A roof is flat from corner to corner.
      const steps = worn && !far && !kind.tiled ? 4 : 2
      for (let j=0;j<steps;j++) for (let i=0;i<steps;i++) {
        const g = grid[i+j*4], hiA = i>=steps/2, hiB = j>=steps/2
        const near = c[(hiA ? 1 : 0)+(hiB ? 2 : 0)], ea = e[hiB ? 1 : 0], eb = e[hiA ? 3 : 2]
        // An edge that isn't worn runs straight from corner to corner, just as
        // the face beside it draws it. Points along it would leave pinholes.
        const straight = o => !edges[o] && !edges[o+1] && !edges[o+2]
        const sideA = i===0 || i===steps-1, sideB = j===0 || j===steps-1
        const endA = sideA || sideB && straight(ea), endB = sideB || sideA && straight(eb)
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
        const over = v => (v[0]*(1-s)+v[1]*s)*(1-t)+(v[2]*(1-s)+v[3]*s)*t
        g.smooth = over(smooth)
        if (g.smooth) for (let k=0;k<3;k++) g.n[k] = g.n[k]*(1-g.smooth)+over(lie.map(o => slopes[o+4+k]))*g.smooth
        else if (g.n[N]*out<=.05) { g.n[0] = g.n[1] = g.n[2] = 0; g.n[N] = out }
        // One block alone still shows, so a face leans to its own in the middle.
        g.share = over(share)
        if (second && !sideA && !sideB && (own===first || own===second)) g.share = g.share*.4+(own===second ? .6 : 0)
        g.hard = second ? skin.hard*(1-g.share)+kinds[second-1].hard*g.share : skin.hard
        g.ao = over(ao)
        g.ao += (3-g.ao)*g.smooth*.8
      }
      const rotation = value&31, mapping = rotation<24 ? faceMap[rotation*6+side] : side
      const layer = skin.skins[skin===kind && !first ? mapping&7 : 2], other = second ? kinds[second-1].skins[2] : layer, marks = side|(mapping>>3&1)<<3
      const put = g => {
        view.setInt16(n,Math.round(g.p[0]*256),true)
        view.setInt16(n+2,Math.round((g.p[1]+floorY)*256),true)
        view.setInt16(n+4,Math.round(g.p[2]*256),true)
        view.setUint8(n+6,layer)
        view.setUint8(n+7,Math.round(g.ao*85))
        for (let k=0;k<3;k++) view.setInt8(n+8+k,small(g.d[k]/pushScale))
        // 32 marks a slope, which has no edges to catch the light.
        view.setInt8(n+11,marks|(g.smooth>.5 ? 32 : 0))
        for (let k=0;k<3;k++) view.setInt8(n+12+k,small(g.n[k]*127))
        view.setInt8(n+15,small(g.hard*127))
        view.setUint8(n+16,other)
        view.setUint8(n+17,Math.round(g.share*255))
        n += stride
      }
      room(steps*steps*6*stride)
      if (far) {
        // Far off, a face is one quad with its corners moved and no worn edges.
        const p = grid[0], r = grid[1], q = grid[5], t = grid[4], [r2,t2] = side&1 ? [t,r] : [r,t]
        if (p.ao+q.ao<r.ao+t.ao) { put(p); put(r2); put(t2); put(t2); put(r2); put(q) }
        else { put(p); put(r2); put(q); put(p); put(q); put(t2) }
      } else for (let j=0;j<steps-1;j++) for (let i=0;i<steps-1;i++) {
        const p = grid[i+j*4], r = grid[i+1+j*4], q = grid[i+1+j*4+4], t = grid[i+j*4+4]
        const [r2,t2] = side&1 ? [t,r] : [r,t]
        // Split each corner patch across the bend, so it comes out round.
        if ((i<1)===(j<1) ? steps===4 : p.ao+q.ao<r.ao+t.ao) { put(p); put(r2); put(t2); put(t2); put(r2); put(q) }
        else { put(p); put(r2); put(q); put(p); put(q); put(t2) }
      }
      if (!far && leafy.has(layer)) for (let i=0;i<2;i++) {
        const h = k => hash(left+x,y,back+z,side*16+i*8+k), size = .52+.14*h(0), lean = [h(1)*.55,h(2)*.55]
        // Two directions across the tuft, tipped out of the face.
        const p = [0,0,0], q = [0,0,0], turn = h(3)*3.14, C = Math.cos(turn)*size, S = Math.sin(turn)*size
        p[A] = C; p[B] = S; p[N] = (C*lean[0]+S*lean[1])
        q[A] = -S; q[B] = C; q[N] = (C*lean[1]-S*lean[0])
        const m = [x,y+floorY,z]
        m[N] += (out>0 ? 1 : 0)+out*(.02+.10*h(4))
        m[A] += .5+.34*h(5)
        m[B] += .5+.34*h(6)
        // Lit by the crown's own roundness, not each leaf's angle.
        const near = [0,0,0]
        for (const o of c) for (let k=0;k<3;k++) near[k] += corners[o+3+k]
        near[N] += out*1.5
        const long = Math.hypot(...near) || 1
        room(6*stride)
        for (const k of side&1 ? [0,2,1,1,2,3] : [0,1,2,2,1,3]) {
          const u = k&1 ? 1 : -1, v = k>>1 ? 1 : -1
          for (let d=0;d<3;d++) view.setInt16(n+d*2,Math.round((m[d]+p[d]*u+q[d]*v)*256),true)
          view.setUint8(n+6,layer)
          view.setUint8(n+7,Math.round((ao[0]+ao[1]+ao[2]+ao[3])/4*85))
          for (let d=0;d<3;d++) view.setInt8(n+8+d,0)
          view.setInt8(n+11,side|16|k<<5)
          for (let d=0;d<3;d++) view.setInt8(n+12+d,small(near[d]/long*127))
          view.setInt8(n+15,small(h(7)*127))
          view.setUint8(n+16,layer)
          view.setUint8(n+17,0)
          n += stride
        }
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
