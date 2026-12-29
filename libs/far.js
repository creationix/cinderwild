import { visible } from './gl.js'
import { index } from './height.js'
import { tileSize, inset } from './far-mesh.js'
import { soft } from './style.js'
import { inRealm } from './realm-place.js'

// Keeps a ring of distant tiles around the player, finest nearby. Only one
// tile is ever being made, nearest first.
const steps = [[260,4],[520,8],[Infinity,16]]
export function stepFor (distance,now) {
  const wanted = steps.find(([d]) => distance<d)[1]
  // Hold on to a finer tile for a while, so a border never flickers.
  return now && now<wanted && distance<steps.find(s => s[1]===now)[0]+48 ? now : wanted
}

// Every program that reads a mesh declares `data` first, so the tiles share its location.
export function makeFar (gl,{ seed,open },reach,location) {
  const worker = new Worker(new URL('./far-worker.js', import.meta.url), { type: 'module' })
  const tiles = new Map(), offset = new Float32Array(3)
  let busy = false, world = { seed,open,soft }, edits = [], extent = 0, version = 0, stale = false, looked
  worker.onmessage = ({ data }) => {
    busy = false
    looked = null
    if (stale) return
    const id = data.x+','+data.z, old = tiles.get(id)
    if (old) drop(old)
    const buffer = gl.createBuffer(), vao = gl.createVertexArray()
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW)
    gl.bindVertexArray(vao)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location,4,gl.FLOAT,false,0,0)
    gl.bindVertexArray(null)
    tiles.set(id,{ x:data.x,z:data.z,step:data.step,buffer,vao,ranges:data.ranges,tops:data.tops,high:data.high,dirty:false,version:-1 })
  }
  function drop (tile) {
    gl.deleteBuffer(tile.buffer)
    gl.deleteVertexArray(tile.vao)
  }
  // A changed column keeps its shape in the distance after it unloads.
  function remember (column,surface) {
    const tops = new Int16Array(256), kinds = new Uint8Array(256)
    for (let i=0;i<256;i++) {
      const y = tops[i] = Math.max(0,surface(column.occupancy,i)-1)
      kinds[i] = column.kinds[index(i&15,y,i>>4)]-1
    }
    edits.push({ id:column.x+','+column.z,tops,kinds })
    const tile = tiles.get((column.x>>2)+','+(column.z>>2))
    if (tile) tile.dirty = true
    looked = null
  }
  function reset (next) {
    for (const t of tiles.values()) drop(t)
    tiles.clear()
    world = { ...next,soft }
    edits = []
    extent = 0
    stale = true
    looked = null
  }
  function update (eye) {
    // The same place with the same tiles wants the same as before.
    if (looked && Math.abs(looked[0]-eye[0])+Math.abs(looked[1]-eye[2])<2) return
    looked = [eye[0],eye[2]]
    const cx = Math.floor(eye[0]/tileSize), cz = Math.floor(eye[2]/tileSize), r = Math.ceil(reach/tileSize)
    let best, nearest = Infinity
    extent = reach
    if (!inRealm(eye[0])) for (let x=cx-r;x<=cx+r;x++) for (let z=cz-r;z<=cz+r;z++) {
      const far = Math.hypot(x*tileSize+32-eye[0],z*tileSize+32-eye[2])
      if (far>reach+45) continue
      const tile = tiles.get(x+','+z), step = stepFor(far,tile?.step)
      if (tile?.step===step && !tile.dirty) continue
      if (!tile) extent = Math.min(extent,far-46)
      // Missing ground comes before ground that only needs more detail.
      const rank = far+(tile ? 2000 : 0)
      if (rank<nearest) { nearest = rank; best = { x,z,step } }
    } else extent = 0
    for (const [id,t] of tiles) if (Math.hypot(t.x*tileSize+32-eye[0],t.z*tileSize+32-eye[2])>reach+140) {
      drop(t)
      tiles.delete(id)
    }
    if (busy || !best) return
    stale = false
    busy = true
    worker.postMessage({ world,tile:best,edits })
    world = undefined
    edits = []
  }
  function draw (viewProjection,eyePos,offsetLocation,columns,wanted) {
    for (const tile of tiles.values()) {
      if (wanted && !wanted(tile)) continue
      offset[0] = tile.x*tileSize-eyePos[0]
      offset[1] = -eyePos[1]
      offset[2] = tile.z*tileSize-eyePos[2]
      if (!visible(viewProjection,offset[0],offset[1],offset[2],tileSize,tile.high)) continue
      offset[0] -= inset
      if (tile.version!==version) {
        // Join the columns that nothing nearer covers into as few draws as can be.
        tile.version = version
        tile.runs = []
        for (let i=0;i<16;i++) {
          if (columns.has((tile.x*4+(i&3))+','+(tile.z*4+(i>>2)))) continue
          const start = tile.ranges[i*2], count = tile.ranges[i*2+1], last = tile.runs.at(-1)
          if (last && last[0]+last[1]===start) last[1] += count
          else tile.runs.push([start,count])
        }
      }
      if (!tile.runs.length) continue
      gl.uniform3fv(offsetLocation,offset)
      gl.bindVertexArray(tile.vao)
      for (const [start,count] of tile.runs) if (count) gl.drawArrays(gl.TRIANGLES,start,count)
    }
    gl.bindVertexArray(null)
  }
  // The ground of a tile that is already made.
  function height (x,z) {
    const tile = tiles.get((x>>6)+','+(z>>6)), n = tileSize/tile?.step
    return tile?.tops[Math.floor((x&63)*n/tileSize)+Math.floor((z&63)*n/tileSize)*n]
  }
  function dispose () {
    worker.terminate()
    for (const t of tiles.values()) drop(t)
  }
  return { update,draw,height,remember,reset,dispose, changed () { version++ }, get extent () { return extent }, set reach (n) { reach = n; looked = null } }
}
