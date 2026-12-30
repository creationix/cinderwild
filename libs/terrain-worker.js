import { createWorld } from './world.js'
import { loadMesher } from './mesh.js'

let world, mesh
self.onmessage = async ({ data }) => {
  if (!mesh) mesh = await loadMesher()
  if (!world || data.reset) world = createWorld(data.seed, mesh, data.saved, data.open, data.lot)
  const salvage = data.salvage ? [] : null
  // Send the center as soon as it's ready. Stop at a bounded amount of
  // queued geometry so a slow client can catch up before we produce more.
  let bytes = 0
  const start = performance.now()
  for (let i=0; ; i++) {
    const result = world(data.eye, i ? null : data.edits, data.radius, i ? null : salvage, i ? undefined : data.prediction, data.near)
    const buffers = []
    if (result) {
      if (!result.refine) buffers.push(result.occupancy.buffer, result.kinds.buffer, result.fuel.buffer)
      if (result.round) buffers.push(result.round.buffer)
      if (result.flat) buffers.push(result.flat.buffer)
      for (const mesh of result.meshes || []) if (mesh) buffers.push(mesh.buffer)
      for (const buffer of buffers) bytes += buffer.byteLength
    }
    // In fast flight, ground comes a few columns at a time instead of one a
    // frame, but never for so long that an edit has to wait.
    const landscape = data.lot?.land && result?.more && i<5 && performance.now()-start<16
    const streaming = bytes<4*1024*1024 && (landscape || !!result?.remesh && i<15 || result?.hurry && performance.now()-start<20)
    self.postMessage({result, streaming, salvage:i ? null : salvage}, buffers)
    if (!streaming) break
  }
}
