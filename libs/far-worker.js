import terrain from './chunk-data.js'
import { farTile } from './far-mesh.js'

// Its own worker, so the horizon never delays the ground underfoot.
let generate
const edits = new Map()
self.onmessage = ({ data }) => {
  if (data.world) {
    generate = terrain(data.world.seed,data.world.open)
    edits.clear()
  }
  for (const { id,tops,kinds } of data.edits || []) edits.set(id,{ tops,kinds })
  if (!data.tile) return
  const { x,z,step } = data.tile
  const mesh = farTile(generate,x,z,step,edits)
  self.postMessage({ x,z,step,...mesh },[mesh.vertices.buffer,mesh.ranges.buffer,mesh.tops.buffer])
}
