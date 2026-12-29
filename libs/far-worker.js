import terrain from './chunk-data.js'
import { farTile } from './far-mesh.js'

// Its own worker, so the horizon never delays the ground underfoot.
let generate, soft = false
const edits = new Map()
self.onmessage = ({ data }) => {
  if (data.world) {
    generate = terrain(data.world.seed,data.world.open)
    edits.clear()
    soft = !!data.world.soft
  }
  for (const { id,tops,kinds } of data.edits || []) edits.set(id,{ tops,kinds })
  if (!data.tile) return
  const { x,z,step } = data.tile
  const mesh = farTile(generate,x,z,step,edits,soft)
  self.postMessage({ x,z,step,...mesh },[mesh.vertices.buffer,mesh.ranges.buffer,mesh.tops.buffer])
}
