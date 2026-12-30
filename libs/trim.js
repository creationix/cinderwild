import { blocks, foliage, ofKind } from './blocks.js'
import { slotY } from './height.js'

// What dresses the cubes near a player: loose tufts that break up the outline
// of a tree's crown, and the line that wanders where two kinds of ground meet.
// Both only add to the plain mesh, so the ground is where it looks to be.
const crowns = ofKind(foliage+' glowLeaves'), clear = ofKind('glass stair')
// Ground that spreads into what lies beside it. Cut stone keeps its joints.
const soils = ofKind('grass goldGrass heather moonGrass dirt sand redSand snow ash stone basalt redRock')
const skins = Object.values(blocks), natural = 24
const kindOf = value => (value>>5)-1

function hash (x,y,z,k) {
  let h = Math.imul(x,374761393)^Math.imul(y,1103515245)^Math.imul(z,668265263)^Math.imul(k,2246822519)
  h = Math.imul(h^(h>>>15),0x2c1b3c6d)
  return ((h^(h>>>13))>>>0)/4294967296*2-1
}

let view = new DataView(new ArrayBuffer(1<<18)), n = 0
function room (more) {
  if (n+more<=view.byteLength) return
  const next = new ArrayBuffer(view.byteLength*2)
  new Uint8Array(next).set(new Uint8Array(view.buffer))
  view = new DataView(next)
}
// Twenty bytes a vertex, two of them spare: a place in the column, texture and shade, how far to
// move from it, the way it faces, and a second ground with its share.
// `marks` says which sides of a face are open, or 16 for a tuft and which corner.
export const stride = 20, unit = 128
const byte = v => Math.max(-127,Math.min(127,Math.round(v*127)))
function put (x,y,z,layer,ao,move,marks,face,vary,other,share) {
  view.setInt16(n,Math.round(x*unit),true)
  view.setInt16(n+2,Math.round(y*unit),true)
  view.setInt16(n+4,Math.round(z*unit),true)
  view.setUint8(n+6,layer)
  view.setUint8(n+7,Math.round(ao*255))
  for (let k=0;k<3;k++) {
    view.setInt8(n+8+k,byte(move[k]))
    view.setInt8(n+12+k,byte(face[k]))
  }
  view.setUint8(n+11,marks)
  view.setInt8(n+15,byte(vary))
  view.setUint8(n+16,other)
  view.setUint8(n+17,Math.round(share*255))
  n += stride
}

const sides = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
function tufts (read,x,y,z,layer,left,back) {
  let any = false
  for (const [a,b,c] of sides) any ||= !read(x+a,y+b,z+c)
  if (!any) return
  // Lit by the crown's own roundness, not by the angle of each leaf.
  const away = [0,0,0]
  let open = 0
  for (let i=-1;i<2;i++) for (let j=-1;j<2;j++) for (let k=-1;k<2;k++) if (!read(x+i,y+j,z+k)) {
    away[0] += i; away[1] += j; away[2] += k
    open++
  }
  const far = Math.hypot(...away) || 1, ao = Math.min(1,.45+open/16)
  sides.forEach((way,side) => {
    if (read(x+way[0],y+way[1],z+way[2])) return
    const N = side>>1, A = (N+1)%3, B = (N+2)%3, out = way[N]
    const face = away.map((v,i) => v/far*4+way[i]*1.5), long = Math.hypot(...face) || 1
    // The sides where the block's own faces meet, as an axis and a direction.
    const edges = []
    for (const axis of [A,B]) for (const to of [-1,1]) {
      const next = [x,y,z]
      next[axis] += to
      if (!read(...next)) edges.push([axis,to])
    }
    room(12*stride)
    for (let i=0;i<2;i++) {
      const h = k => hash(left+x,y,back+z,side*16+i*8+k), size = .52+.14*h(0), lean = [h(1)*.55,h(2)*.55]
      // Two directions across the tuft, tipped out of the face.
      const p = [0,0,0], q = [0,0,0], turn = h(3)*Math.PI, C = Math.cos(turn)*size, S = Math.sin(turn)*size
      p[A] = C; p[B] = S; p[N] = C*lean[0]+S*lean[1]
      q[A] = -S; q[B] = C; q[N] = C*lean[1]-S*lean[0]
      const m = [x+.5,y+.5,z+.5]
      m[N] += out*(.52+.10*h(4))
      m[A] += .34*h(5)
      m[B] += .34*h(6)
      // One leans over an open edge of the block, where there is one, and hides it.
      if (edges.length>i) {
        const [axis,to] = edges[(i+Math.floor((h(8)+1)*8))%edges.length]
        m[axis] = [x,y,z][axis]+.5+to*(.44+.08*h(9))
      }
      for (const k of out<0 ? [0,2,1,1,2,3] : [0,1,2,2,1,3]) {
        const u = k&1 ? 1 : -1, v = k>>1 ? 1 : -1
        // Moves are kept as half of what they are, to fit in a byte.
        put(...m,layer,ao,p.map((_,d) => (p[d]*u+q[d]*v)/2),16|k<<5,face.map(v => v/long),h(7),layer,0)
      }
    }
  })
}

// Each corner of a face says how much of either ground is around it, from the
// sixteen blocks level with it, so the faces on both sides of an edge agree.
// The painter draws the line.
const corners = [[0,0],[1,0],[0,1],[1,1]], tally = new Uint8Array(skins.length)
function seam (read,x,y,z) {
  const own = kindOf(read(x,y,z)), level = []
  let mixed = false
  for (let k=-2;k<3;k++) for (let i=-2;i<3;i++) {
    const value = read(x+i,y,z+k), kind = kindOf(value)
    const lies = value && (value&31)===natural && soils.has(kind) && !read(x+i,y+1,z+k) ? kind : -1
    level.push(lies)
    if (lies>=0 && lies!==own) mixed = true
  }
  if (!mixed || level[12]<0) return
  tally.fill(0)
  const near = corners.map(([a,b]) => {
    const list = []
    for (let k=0;k<4;k++) for (let i=0;i<4;i++) {
      const kind = level[i+a+(k+b)*5]
      if (kind<0) continue
      // The four that touch the corner count for more.
      const more = i>0 && i<3 && k>0 && k<3 ? 3 : 1
      list.push([kind,more])
      tally[kind]++
    }
    return list
  })
  let first = -1, second = -1
  for (let k=0;k<tally.length;k++) if (tally[k]) {
    if (first<0 || tally[k]>tally[first]) { second = first; first = k }
    else if (second<0 || tally[k]>tally[second]) second = k
  }
  if (own!==first && own!==second) return
  if (second<first) [first,second] = [second,first]
  const share = near.map(list => {
    let a = 0, b = 0
    for (const [kind,more] of list) if (kind===first) a += more; else if (kind===second) b += more
    return a+b ? b/(a+b) : own===second ? 1 : 0
  })
  if (Math.max(...share)<.1 || Math.min(...share)>.9) return
  // The same shade and lit edges as the face beneath, which this covers.
  const hides = (i,k) => { const v = read(x+i,y+1,z+k); return v && !clear.has(kindOf(v)) ? 1 : 0 }
  const ao = corners.map(([a,b]) => {
    const i = a*2-1, k = b*2-1, p = hides(i,0), q = hides(0,k)
    return .35+.65*(p+q===2 ? 0 : 3-p-q-hides(i,k))/3
  })
  const marks = (read(x,y,z-1) ? 0 : 1) | (read(x,y,z+1) ? 0 : 2) | (read(x-1,y,z) ? 0 : 4) | (read(x+1,y,z) ? 0 : 8)
  const mean = list => list.reduce((a,b) => a+b)/4
  const points = corners.map(([a,b],i) => [a,b,ao[i],share[i]])
  // One block alone still shows, so a face leans to its own in the middle.
  points.push([.5,.5,mean(ao),mean(share)*.4+(own===second ? .6 : 0)])
  room(12*stride)
  for (const i of [0,2,4,2,3,4,3,1,4,1,0,4]) {
    const [a,b,shade,part] = points[i]
    put(x+a,y+1,z+b,skins[first][2],shade,[a,0,b],marks,sides[2],0,skins[second][2],part)
  }
}

// `data` is the column's own voxels and `read(x,y,z)` gives any from -2 to 17.
export function trimMesh (data,read,cx,cz) {
  n = 0
  for (let slot=0;slot<data.length;slot++) {
    const value = data[slot]
    if (!value) continue
    const kind = kindOf(value), x = slot&15, z = slot>>4&15
    if (crowns.has(kind)) tufts(read,x,slotY(slot),z,skins[kind][0],cx*16,cz*16)
    else if (soils.has(kind) && (value&31)===natural) {
      const y = slotY(slot)
      if (!read(x,y+1,z)) seam(read,x,y,z)
    }
  }
  return new Uint8Array(view.buffer.slice(0,n))
}
