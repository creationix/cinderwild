import { faceMap } from './orientation.js'

// Six corners of four numbers make a face. Only glass has holes in it, and it
// goes last, so everything before it can be drawn by a shader that never
// leaves a pixel out. See PANES in chunk.js.
const face = 24, isPane = meta => meta>=1<<23 || (meta&63 | meta>>15&64)===16
export function panes (data) {
  let n = 0
  while (n<data.length && isPane(data[data.length-n-face+3])) n += face
  return n/4
}
export function panesLast (data) {
  const held = []
  let to = 0
  for (let i=0;i<data.length;i+=face) {
    if (isPane(data[i+3])) held.push(data.slice(i,i+face))
    else {
      if (to<i) data.copyWithin(to,i,i+face)
      to += face
    }
  }
  for (const f of held) { data.set(f,to); to += face }
  return data
}

// One instance per worker. Copy the result before the next call reuses it.
export async function loadMesher () {
  const response = await fetch(new URL('./mesh.wasm', import.meta.url))
  if (!response.ok) throw new Error('Cannot load mesh.wasm')
  const { memory, faces_ptr, chunk_ptr, mesh_ptr, generate_mesh } =
    (await WebAssembly.instantiate(await response.arrayBuffer())).instance.exports
  new Uint8Array(memory.buffer, faces_ptr(), faceMap.length).set(faceMap)
  const input = new Uint16Array(memory.buffer, chunk_ptr(), 18 ** 3)
  return fill => {
    fill(input)
    const n = generate_mesh()
    return panesLast(new Float32Array(memory.buffer, mesh_ptr(), n).slice())
  }
}
