import assert from 'node:assert/strict'
import { panes, panesLast } from '../libs/mesh.js'

// Glass goes last, whole faces at a time, and everything keeps its order.
const metas = [3,16,79,1<<23|5,16|1<<21,16|1<<11,7]
const mesh = Float32Array.from({ length:metas.length*24 },(_,i) => i%4===3 ? metas[Math.floor(i/24)] : i)
const before = mesh.slice(), sorted = panesLast(mesh)
const faces = Array.from({ length:metas.length },(_,i) => sorted.slice(i*24,i*24+24))
assert.deepEqual(faces.map(f => f[3]),[3,79,16|1<<21,7,16,1<<23|5,16|1<<11])
assert.equal(panes(sorted),18)
for (const f of faces) assert.deepEqual(f,before.slice(f[0],f[0]+24))
assert.equal(panes(new Float32Array(0)),0)
assert.equal(panes(panesLast(Float32Array.from({ length:48 },(_,i) => i%4===3 ? 16 : 0))),12)
console.log('Glass is drawn after solid ground')
