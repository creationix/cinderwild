import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { faceMap } from '../libs/orientation.js'
import { blocks } from '../libs/blocks.js'
import { createWorld } from '../libs/world.js'

async function mesher (path) {
  const { memory,faces_ptr,chunk_ptr,mesh_ptr,generate_mesh } = (await WebAssembly.instantiate(readFileSync(path))).instance.exports
  new Uint8Array(memory.buffer,faces_ptr(),faceMap.length).set(faceMap)
  const input = new Uint16Array(memory.buffer,chunk_ptr(),18**3)
  return fill => { fill(input); const n = generate_mesh(); return new Float32Array(memory.buffer,mesh_ptr(),n).slice() }
}
const mesh = await mesher(new URL('../libs/mesh.wasm',import.meta.url))
const at = (d,x,y,z) => d[(x+1)+(y+1)*18+(z+1)*324]
// The axes a face runs along, in the order the mesher and the shader use.
const axes = [[1,2],[1,2],[2,0],[2,0],[0,1],[0,1]]

// Every face of every block is drawn once, and its open sides are marked
// exactly where no block stands beside it.
function check (fill) {
  let input
  const out = mesh(d=>{ fill(d); input = d.slice() })
  const drawn = new Set()
  let marked = 0
  for (let i=0;i<out.length;i+=24) {
    const corners = []
    for (let k=0;k<6;k++) {
      const [x,y,z,meta] = out.subarray(i+k*4,i+k*4+4), code = Math.floor(x/128)
      corners.push({p:[x-code*128,y,z],code,side:(meta>>16)&7})
    }
    const {side,code} = corners[0], [a,b] = axes[side], n = side>>1
    const lo = [0,1,2].map(k=>Math.min(...corners.map(c=>c.p[k]))), hi = [0,1,2].map(k=>Math.max(...corners.map(c=>c.p[k])))
    const wide = hi[a]-lo[a], deep = hi[b]-lo[b], open = code>>10
    if (code) for (const c of corners) {
      assert.equal(c.code>>2,code>>2)
      assert.equal((c.code>>2&15)+1,wide)
      assert.equal((c.code>>6&15)+1,deep)
      assert.equal(!!(c.code&1),c.p[a]===hi[a])
      assert.equal(!!(c.code&2),c.p[b]===hi[b])
    }
    for (let u=lo[a];u<hi[a];u++) for (let v=lo[b];v<hi[b];v++) {
      const q = [0,0,0]
      q[n] = lo[n]-(side%2 ? 0 : 1)
      q[a] = u
      q[b] = v
      const id = side+':'+q
      assert.ok(!drawn.has(id))
      drawn.add(id)
      for (const [bit,axis,step,edge] of [[1,a,-1,u===lo[a]],[2,a,1,u===hi[a]-1],[4,b,-1,v===lo[b]],[8,b,1,v===hi[b]-1]]) {
        const next = q.slice()
        next[axis] += step
        const free = !at(input,...next)
        assert.equal(free,edge && !!(open&bit),id+' '+bit)
        if (free) marked++
      }
    }
  }
  let faces = 0
  for (let x=0;x<16;x++) for (let y=0;y<16;y++) for (let z=0;z<16;z++) if (at(input,x,y,z)) {
    for (const [i,j,k] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) if (!at(input,x+i,y+j,z+k)) faces++
  }
  assert.equal(drawn.size,faces)
  return marked
}
let dice = 5
const random = () => (dice = dice*16807%2147483647)/2147483647
const stone = (blocks.stone.index+1)<<5|24, dirt = (blocks.dirt.index+1)<<5|24
for (const [fullness,mix] of [[.5,.5],[.9,.1],[.1,0],[.97,0]]) {
  assert.ok(check(d=>{ for (let i=0;i<d.length;i++) d[i] = random()<fullness ? random()<mix ? dirt : stone : 0 })>0)
}
check(d=>{ for (let z=0;z<18;z++) for (let y=0;y<18;y++) for (let x=0;x<18;x++) d[x+y*18+z*324] = y<6+(x>>2)+(z>>3) ? stone : 0 })

// How much it adds on real ground.
const old = process.argv[2] && await mesher(process.argv[2])
let now = 0, before = 0, time = 0, was = 0
const rounds = old ? 1 : 0
for (const seed of ['craft','regrow','snow'].slice(0,rounds*3)) {
  const next = createWorld(seed,fill=>{
    let t = performance.now()
    const a = mesh(fill)
    time += performance.now()-t
    t = performance.now()
    const b = old(fill)
    was += performance.now()-t
    now += a.length/24
    before += b.length/24
    return a
  },new Map(),true)
  for (let i=0;i<120;i++) next([40,20,40],[],6)
}
console.log('Soft edges are marked on every open side of every face',old ? {before,now,more:now/before-1,was:was/360,time:time/360} : '')
