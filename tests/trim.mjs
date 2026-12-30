import assert from 'node:assert/strict'
import { trimMesh, stride, unit } from '../libs/trim.js'
import { blocks } from '../libs/blocks.js'
import { floorY, ceiling, index, layers } from '../libs/height.js'

const at = (name,rotation = 24) => name ? (blocks[name].index+1)<<5|rotation : 0
// `ground(x,y,z)` is a whole world. Take one column of it.
function trim (ground,cx = 0,cz = 0) {
  const data = new Uint16Array(layers*256), read = (x,y,z) => y<floorY || y>=ceiling ? 0 : ground(x+cx*16,y,z+cz*16)
  for (let y=floorY;y<ceiling;y++) for (let i=0;i<256;i++) data[index(i&15,y,i>>4)] = read(i&15,y,i>>4)
  const mesh = trimMesh(data,read,cx,cz), v = new DataView(mesh.buffer), out = []
  assert.equal(mesh.length%(stride*3),0)
  for (let o=0;o<mesh.length;o+=stride) {
    const three = (from,by) => [0,1,2].map(k => v.getInt8(o+from+k)/by)
    out.push({ p:[0,2,4].map(k => v.getInt16(o+k,true)/unit),layer:v.getUint8(o+6),ao:v.getUint8(o+7)/255,move:three(8,127),marks:v.getUint8(o+11),face:three(12,127),other:v.getUint8(o+16),share:v.getUint8(o+17) })
  }
  return out
}

// Where two kinds of ground meet, the faces on both sides of an edge agree on
// how much of either is there, also across two columns of the world.
const patch = (x,y,z) => y<6 ? at(y===5 ? (x*7+z*3)%11<5 ? 'heather' : 'grass' : 'dirt') : 0
const seen = new Map(), grass = blocks.grass[2]
let mixed = 0
for (const cx of [0,1]) for (const q of trim(patch,cx)) {
  assert.ok(q.p[1]===6 && !(q.marks&16),'flat on top of the ground')
  const id = [q.p[0]+cx*16,q.p[2]].join(), green = (q.layer===grass ? 255-q.share : 0)+(q.other===grass ? q.share : 0)
  if (q.share>0 && q.share<255) mixed++
  if (seen.has(id)) assert.ok(Math.abs(seen.get(id)-green)<=1,'both sides agree at '+id)
  else seen.set(id,green)
}
assert.ok(mixed>500,'mixed corners '+mixed)
// One block of another kind still shows.
const lone = trim((x,y,z) => y<6 ? at(y<5 || x===8 && z===8 ? 'dirt' : 'grass') : 0), dirt = blocks.dirt[2]
assert.ok(Math.max(...lone.map(q => q.layer===dirt ? 255-q.share : q.other===dirt ? q.share : 0))>150,'a lone block shows')
// Nothing runs up or down a step, across what a player laid, or over cut stone.
assert.equal(trim((x,y) => y<(x<8 ? 5 : 6) ? at(x<8 ? 'sand' : 'grass') : 0).length,0)
assert.equal(trim((x,y) => y<5 ? x<8 ? at('sand') : at('grass',10) : 0).length,0)
assert.equal(trim((x,y) => y<5 ? at(x<8 ? 'marble' : 'stoneBrick') : 0).length,0)
// A seam has the shade and the lit edges of the face it covers.
const edge = trim((x,y,z) => y<6 && z<9 || y===6 && x===3 && z===4 ? at(y===6 ? 'oakPlanks' : x<8 ? 'sand' : 'grass') : 0)
assert.ok(edge.length && edge.every(q => (q.marks&2)===(q.p[2]>8 || q.p[2]===8 && q.marks&2 ? 2 : 0)))

// A crown is ragged on the outside only, and every tuft stays by its block.
const crown = trim((x,y,z) => Math.hypot(x-8,y-20,z-8)<4 ? at('leaves') : 0)
assert.ok(crown.length>1000)
for (const q of crown) {
  const [x,y,z] = q.p.map((v,i) => v-[8.5,20.5,8.5][i]), far = Math.hypot(x,y,z)
  assert.ok(q.marks&16 && q.layer===blocks.leaves[0] && q.ao>.4)
  assert.ok(far>2.5 && far<5.2 && Math.hypot(...q.move)*2<1.3,'by the crown '+far)
  assert.ok((q.face[0]*x+q.face[1]*y+q.face[2]*z)/far>.5,'lit from outside')
}
assert.equal(trim((x,y) => y<30 ? at('leaves') : 0).filter(q => q.p[1]<29 && q.p[1]>floorY+2).length,0,'none inside')
console.log('Tufts and seams dress the cubes and stay out of the way')
