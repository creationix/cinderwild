// The worn ground has no holes: every edge of it is shared by two triangles,
// except where the column ends or a surface is left to the plain mesh.
import assert from 'node:assert/strict'
import { roundMesh, stride, pushScale } from '../libs/round.js'
import { blocks } from '../libs/blocks.js'
import { floorY } from '../libs/height.js'

const at = (name) => name ? (blocks[name].index+1)<<5 : 0
// Uneven natural ground, a built wall and a pit, away from the borders.
const height = (x,z) => 4+((x*7+z*13)%5>2 ? 1 : 0)+(x>8 && z>8 ? 2 : 0)-(x===5 && z===5 ? 2 : 0)
function read (x,y,z) {
  if (y<floorY) return at('stone')
  if (x>=10 && x<=12 && z===4 && y>=height(x,z) && y<9) return at('oakPlanks')
  const h = height(x,z)
  return y<h-3 ? at('stone') : y<h-1 ? at('dirt') : y<h ? at((x+z)%7 ? 'grass' : 'sand') : 0
}
const mesh = roundMesh(read,0,0), view = new DataView(mesh.buffer,mesh.byteOffset)
assert.ok(mesh.length && mesh.length%(stride*3)===0)
const point = i => {
  const o = i*stride, p = [0,1,2].map(k => view.getInt16(o+k*2,true)/256+view.getInt8(o+8+k)*pushScale)
  assert.ok(p.every(Number.isFinite))
  return p
}
const edges = new Map(), name = p => p.map(v => Math.round(v*500)).join()
for (let i=0;i<mesh.length/stride;i+=3) {
  const names = [0,1,2].map(k => name(point(i+k))), places = [0,1,2].map(k => point(i+k))
  if (new Set(names).size<3) continue
  for (let k=0;k<3;k++) {
    const a = names[k], b = names[(k+1)%3], id = a<b ? a+'|'+b : b+'|'+a
    const e = edges.get(id) || { n:0,at:places[k] }
    e.n++
    edges.set(id,e)
  }
}
const inside = ([x,y,z]) => x>1.5 && x<14.5 && z>1.5 && z<14.5 && y>floorY+2
const open = [...edges.values()].filter(e => e.n===1 && inside(e.at))
assert.equal(open.length,0,open.length+' open edges, first at '+open[0]?.at)
// Built walls keep their place: a plank wears by less than a tenth of a block.
for (let i=0;i<mesh.length/stride;i++) if (view.getUint8(i*stride+6)===blocks.oakPlanks[0]) {
  for (let k=0;k<3;k++) assert.ok(Math.abs(view.getInt8(i*stride+8+k)*pushScale)<.08)
}

// Far away the ground under a tall tree is still there, and a cave is not.
{
  const at = n => (blocks[n].index+1)<<5|24
  const tree = (x,y,z) => y<=8 ? y===-9 || y===-8 ? 0 : at(y===8 ? 'grass' : 'stone') : y<=36 && x>=4 && x<=11 && z>=4 && z<=11 && y>28 ? at('fir') : 0
  const far = roundMesh(tree,0,0,true), v = new DataView(far.buffer ?? far,far.byteOffset ?? 0,far.byteLength)
  let under = 0, cave = 0
  for (let i=0;i<v.byteLength/stride;i++) if (v.getUint8(i*stride+6)===blocks.grass[2]) {
    under++
  } else if (v.getUint8(i*stride+6)===blocks.stone[0]) cave++
  assert.ok(under>=256*6,'ground under a tree: '+under)
  assert.equal(cave,0,'no cave faces')
}

// Stairs of open ground come out as one even slope, facing one way, and the
// turf runs down it. A cliff of the same ground keeps its stone.
{
  const at = n => (blocks[n].index+1)<<5|24
  const hill = (x,y,z) => y<Math.floor(x/2)+4 ? at(y<Math.floor(x/2)+3 ? 'stone' : 'grass') : 0
  const m = roundMesh(hill,0,0), v = new DataView(m.buffer,m.byteOffset)
  let least = Infinity, most = -Infinity
  for (let i=0;i<m.length/stride;i++) {
    const o = i*stride, [x,y,z] = [0,1,2].map(k => v.getInt16(o+k*2,true)/256+v.getInt8(o+8+k)*pushScale)
    if (x<2 || x>14 || z<2 || z>14 || y<floorY+2) continue
    least = Math.min(least,y-x/2)
    most = Math.max(most,y-x/2)
    const n = [12,13,14].map(k => v.getInt8(o+k)/127)
    assert.ok(n[0]<-.25 && n[1]>.75 && Math.abs(n[2])<.1,'faces up the hill: '+n)
    assert.ok([blocks.grass[0],blocks.grass[2]].includes(v.getUint8(o+6)),'turf all the way down')
  }
  assert.ok(most-least<.75,'steps of a block shrink: '+(most-least))
  const cliff = roundMesh((x,y,z) => y<(x<8 ? 4 : 20) ? at(y===3 && x<8 || y===19 ? 'grass' : 'stone') : 0,0,0)
  const w = new DataView(cliff.buffer,cliff.byteOffset)
  let stone = 0
  for (let i=0;i<cliff.length/stride;i++) if (w.getUint8(i*stride+(w.getUint8(i*stride+17)>127 ? 16 : 6))===blocks.stone[0] && w.getInt16(i*stride+2,true)>8*256) stone++
  assert.ok(stone>850,'bare cliff: '+stone)
}

// Where two kinds of ground meet, the faces on both sides of an edge agree on
// how much of either is there, also across two columns of the world.
{
  const at = n => (blocks[n].index+1)<<5|24
  const patch = cx => (x,y,z) => y<6 ? at(y===5 ? ((x+cx*16)*7+z*3)%11<5 ? 'heather' : 'grass' : 'dirt') : 0
  const seen = new Map()
  let mixed = 0
  for (const cx of [0,1]) {
    const m = roundMesh(patch(cx),cx,0), v = new DataView(m.buffer,m.byteOffset)
    for (let i=0;i<m.length/stride;i++) {
      const o = i*stride, share = v.getUint8(o+17), id = [v.getInt16(o,true)+cx*4096,v.getInt16(o+2,true),v.getInt16(o+4,true)].join()
      if (share>0 && share<255) mixed++
      const [a,b] = [v.getUint8(o+6),v.getUint8(o+16)], grass = blocks.grass[2]
      // The share of grass, whichever way round a face names the two.
      const green = (a===grass ? 255-share : 0)+(b===grass ? share : 0)
      if (seen.has(id)) assert.ok(Math.abs(seen.get(id)-green)<=1,'both sides agree at '+id+': '+seen.get(id)+' and '+green)
      else seen.set(id,green)
    }
  }
  assert.ok(mixed>500,'mixed corners '+mixed)
  // One block of another kind still shows.
  const lone = roundMesh((x,y,z) => y<6 ? at(y<5 || x===8 && z===8 ? 'dirt' : 'grass') : 0,0,0), v = new DataView(lone.buffer)
  let most = 0
  for (let i=0;i<lone.length/stride;i++) {
    const o = i*stride, share = v.getUint8(o+17)
    most = Math.max(most,v.getUint8(o+6)===blocks.dirt[2] ? 255-share : 0,v.getUint8(o+16)===blocks.dirt[2] ? share : 0)
  }
  assert.ok(most>150,'a lone block shows: '+most)
}
