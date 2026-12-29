import { blocks, blockNames } from './blocks.js'
import { waterLayer } from './tiles.js'

// Hills beyond the loaded columns, sampled from the same generator at wider
// steps and drawn by the same shader. A tile covers four by four columns, and
// each column's triangles sit together so it can give way to the real one.
export const tileSize = 64
// Crowns overhang a tile's sides. X starts this far in, so it is never
// negative and stays below 128, where the chunk mesher keeps other marks.
export const inset = 16
const grass = blocks.grass[2], dirt = blocks.dirt[0], stone = blocks.stone[0], snow = blocks.snow[0]
const log = blocks.oakLog[0], leaf = blocks.leaves[0], fir = blocks.fir[0]
const skins = blockNames.map(name => blocks[name])
// A land says what lies on top of a place and what shows where it is steep.
const surface = c => c.layer ?? (c.top ? skins[(c.top>>5)-1][2] : c.h>=24 ? snow : c.h>=18 ? stone : grass)
const cliff = c => c.side && skins[(c.side>>5)-1][0]

// `edits` maps a column's "x,z" to its remembered { tops, kinds }.
export function farTile (generate,tx,tz,step,edits,soft = false) {
  const left = tx*tileSize, back = tz*tileSize
  const out = [], ranges = []
  const area = new Map()
  const ground = (x,z) => {
    const id = (x>>4)+','+(z>>4), edit = edits?.get(id)
    if (edit) {
      // The tallest block in the step stands for it, so a tower stays up.
      let h = -Infinity, kind
      const a = x-step/2, b = z-step/2
      for (let i=0;i<step;i++) for (let j=0;j<step;j++) {
        const at = ((a+i)&15)+((b+j)&15)*16
        if (edit.tops[at]>h) { h = edit.tops[at]; kind = edit.kinds[at] }
      }
      return { h, layer:blocks[blockNames[kind]]?.[2] ?? stone }
    }
    if (!area.has(id)) area.set(id,generate.distant((x>>4)*16,(z>>4)*16))
    return area.get(id).ground(x,z)
  }
  const n = tileSize/step, heights = new Array((n+2)*(n+2))
  const cell = (i,j) => heights[(i+1)+(j+1)*(n+2)] ??= ground(left+i*step+step/2,back+j*step+step/2)

  // Two axes across each face, wound to face outward: +x -x +y -y +z -z.
  const axes = [[1,2],[2,1],[2,0],[0,2],[0,1],[1,0]]
  function quad (side,p,q,layer,low = 3) {
    const [u,v] = axes[side], corner = [0,0,0]
    const wide = Math.min(31,Math.round(q[u]-p[u])), tall = Math.min(31,Math.round(q[v]-p[v]))
    for (const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
      corner[side>>1] = p[side>>1]
      corner[u] = a ? q[u] : p[u]
      corner[v] = b ? q[v] : p[v]
      const ao = side!==2 && corner[1]===p[1] ? low : 3
      out.push(corner[0]+inset,corner[1],corner[2],
        (layer&63) | (layer&64)<<15 | b*tall<<6 | a*wide<<11 | side<<16 | ao<<19)
    }
  }
  function block (x0,y0,z0,x1,y1,z1,layer) {
    quad(2,[x0,y1,z0],[x1,y1,z1],layer)
    quad(0,[x1,y0,z0],[x1,y1,z1],layer,1)
    quad(1,[x0,y0,z0],[x0,y1,z1],layer,1)
    quad(4,[x0,y0,z1],[x1,y1,z1],layer,1)
    quad(5,[x0,y0,z0],[x1,y1,z0],layer,1)
  }
  // One ring of a crown, from radius r at the bottom to s at the top. Few
  // sides, each turned a little by where it stands, so no two line up.
  function ring (x,z,r,low,s,high,layer) {
    const sides = step===16 ? 5 : 6, skin = (layer&63) | (layer&64)<<15 | 2<<16, turn = x*1.7+z*2.3
    for (let k=0;k<sides;k++) {
      const at = (j,wide,y,ao) => out.push(x+wide*Math.cos(turn+j*2*Math.PI/sides)+inset,y,z+wide*Math.sin(turn+j*2*Math.PI/sides),skin | ao<<19)
      if (r) { at(k,r,low,1); at(k,s,high,3); at(k+1,r,low,1) }
      if (s) { at(k,s,high,3); at(k+1,s,high,3); at(k+1,r,low,1) }
    }
  }
  // Slopes: each corner takes the height between the four samples around it.
  const topOf = c => c.h+(c.wet ? -.1 : 1)
  const point = (i,j) => {
    let sum = 0
    for (const [a,b] of [[-1,-1],[0,-1],[-1,0],[0,0]]) {
      const c = cell(i+a,j+b)
      if (c.wet) return topOf(c)
      sum += topOf(c)
    }
    return sum/4
  }
  function slope (i,j) {
    const c = cell(i,j), h = [point(i,j),point(i+1,j),point(i,j+1),point(i+1,j+1)], steep = Math.max(...h)-Math.min(...h)>step*1.6
    const layer = c.wet ? waterLayer : steep && cliff(c) || surface(c)
    const x0 = i*step+inset, z0 = j*step
    // Water on two sides of a bank takes the corner between them, so a river
    // runs on a slant instead of down a stair.
    const wet = (a,b) => cell(i+a,j+b).wet
    const cut = c.wet ? -1 : [0,1,2,3].findIndex(k => wet(k&1 ? 1 : -1,0) && wet(0,k>>1 ? 1 : -1))
    const split = cut<0 ? Math.abs(h[0]-h[3])<Math.abs(h[1]-h[2]) : cut===1 || cut===2
    for (const three of split ? [[0,3,1],[0,2,3]] : [[0,2,1],[1,2,3]]) {
      const skin = cut>=0 && three.includes(cut) && !three.includes(3-cut) ? waterLayer : layer
      for (const k of three) out.push(x0+(k&1)*step,h[k],z0+(k>>1)*step,(skin&63) | (skin&64)<<15 | 2<<16 | 3<<19)
    }
    // Skirts hide the seam where finer or real ground begins.
    const skirt = (p,q,side) => {
      for (const [k,d] of side ? [[p,0],[p,5],[q,0],[q,0],[p,5],[q,5]] : [[p,0],[q,0],[p,5],[q,0],[q,5],[p,5]]) {
        out.push(x0+(k&1)*step,h[k]-d,z0+(k>>1)*step,(layer&63) | (layer&64)<<15 | 2<<16 | 2<<19)
      }
    }
    if (!i || step===4 && i%per===0) skirt(0,2,true)
    if (i===n-1 || step===4 && i%per===per-1) skirt(1,3,false)
    if (!j || step===4 && j%per===0) skirt(0,1,false)
    if (j===n-1 || step===4 && j%per===per-1) skirt(2,3,true)
  }
  // How far the drawn hill is above the real one at a place in the tile, so
  // that a tree stands on what shows.
  function seat (a,b,h) {
    const i = Math.floor(a/step), j = Math.floor(b/step), u = a/step-i, v = b/step-j
    if (cell(i,j).layer) return 0
    return (point(i,j)*(1-u)+point(i+1,j)*u)*(1-v)+(point(i,j+1)*(1-u)+point(i+1,j+1)*u)*v-h-1
  }
  const per = 16/step
  for (let cz=0;cz<4;cz++) for (let cx=0;cx<4;cx++) {
    const start = out.length/4
    for (let j=cz*per;j<(cz+1)*per;j++) for (let i=cx*per;i<(cx+1)*per;) {
      if (soft && !cell(i,j).layer) { slope(i++,j); continue }
      const c = cell(i,j), layer = c.wet ? waterLayer : surface(c)
      const top = c.h+(c.wet ? -.1 : 1)
      // One quad for a level run of the same ground.
      let end = i+1
      while (end<(cx+1)*per) {
        const d = cell(end,j)
        if (soft && !d.layer) break
        if (d.h!==c.h || !d.wet!==!c.wet || surface(d)!==surface(c)) break
        end++
      }
      const z0 = j*step, z1 = z0+step
      quad(2,[i*step,top,z0],[end*step,top,z1],layer)
      function wall (side,k,m,x0,x1,za,zb,seam) {
        const next = cell(k,m).h+1
        // Real ground may sit a little lower than its sample next door.
        const low = seam ? Math.min(next,top)-4 : next
        if (low<top) quad(side,[x0,low,za],[x1,top,zb],c.wet ? cell(k,m).wet ? waterLayer : stone : top-next>3 ? cliff(c) || (layer===snow ? stone : layer===grass ? dirt : layer) : layer,2)
      }
      const seam = (k,edge) => k%edge===0
      const edge = step===4 ? per : n
      wall(0,end,j,end*step,end*step,z0,z1,seam(end,edge))
      wall(1,i-1,j,i*step,i*step,z0,z1,seam(i,edge))
      for (let k=i;k<end;k++) {
        wall(4,k,j+1,k*step,(k+1)*step,z1,z1,seam(j+1,edge))
        wall(5,k,j-1,k*step,(k+1)*step,z0,z0,seam(j,edge))
      }
      i = end
    }
    const X = left+cx*16, Z = back+cz*16, id = (X>>4)+','+(Z>>4)
    if (!edits?.has(id)) {
      if (!area.has(id)) area.set(id,generate.distant(X,Z))
      const { tree } = area.get(id)
      for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
        // Farther off, fewer and stouter trees stand for the forest.
        if (step>4 && ((x*7+z*13)%16)*4>=(step===8 ? 40 : 18)) continue
        const found = tree(X+x,Z+z)
        if (!found) continue
        const a = cx*16+x+.5, b = cz*16+z+.5, up = soft ? seat(a,b,found.h) : 0
        const t = { ...found,h:found.h+up,top:found.top+up }
        const layer = t.leaf ? skins[(t.leaf>>5)-1][0] : t.fir ? fir : leaf, stout = step>4 ? 1.35 : 1
        const tier = (r,low,high) => block(a-r*stout,low,b-r*stout,a+r*stout,high,b+r*stout,layer)
        const skirt = (r,low,s,high) => ring(a,b,r*stout,low,s*stout,high,layer)
        // A round crown swells from its foot and closes over at the top.
        const crown = (r,low,high,wide = .4) => {
          const y = low+(high-low)*wide
          skirt(r*.55,low,r*1.15,y)
          if (step===4) { skirt(r*1.15,y,r*.7,y+(high-y)*.7); skirt(r*.7,y+(high-y)*.7,0,high+.4) }
          else skirt(r*1.15,y,0,high+.8)
        }
        if (t.shape && t.shape!=='round' && t.shape!=='fir') {
          const bark = skins[(t.log>>5)-1][0], r = t.shape==='cactus' ? .6 : .5
          if (!t.leaf) { if (step<16) block(a-r,t.h,b-r,a+r,t.top,b+r,bark); continue }
          if (step===4) block(a-r,t.h,b-r,a+r,t.top-1,b+r,bark)
          if (soft) {
            if (t.shape==='umbrella') crown(4.2,t.top-2.2,t.top+.3,.35)
            else if (t.shape==='palm') crown(2.8,t.top-1,t.top+1,.3)
            else if (t.shape==='birch') crown(2,t.h+3.5,t.top+.5)
            else crown(3.7,t.top-3.4,t.top+1)
          } else if (t.shape==='umbrella') { tier(4,t.top-2,t.top-1); tier(2.8,t.top-1,t.top) }
          else if (t.shape==='palm') { tier(2.6,t.top-1,t.top); tier(1.2,t.top,t.top+1) }
          else if (t.shape==='birch') tier(1.9,t.h+4,t.top)
          else { tier(3.6,t.top-3,t.top-1); tier(2.4,t.top-1,t.top+1) }
          continue
        }
        // Close enough to see daylight under the crown, a tree has a trunk.
        const trunk = step===4 || t.giant
        if (trunk) { const r = t.giant ? 1.5 : .5; block(a-r,t.h,b-r,a+r,t.h+(t.giant ? 9 : 3),b+r,log) }
        const from = t.h+(t.giant ? 9 : trunk ? 3 : 1), tall = t.top+1-from
        if (soft) {
          // Needles hang in skirts, each tucked under the one above.
          const parts = t.giant ? [[6.4,0,2.6,.42],[4.7,.34,1.6,.74],[2.9,.66,0,1]] : [[3,0,1.1,.6],[2.1,.45,0,1.05]]
          if (t.giant || t.fir) for (const [r,low,s,high] of step===16 && !t.giant ? [[2.8,0,0,1.05]] : parts) skirt(r,from+tall*low,s,from+tall*high)
          else crown(2.5,from,t.top+1)
        } else if (t.giant) {
          tier(5.5,from,from+tall*.4)
          tier(3.6,from+tall*.4,from+tall*.75)
          tier(1.6,from+tall*.75,t.top+1)
        } else if (t.fir && step<16) {
          tier(2.5,from,from+tall*.55)
          tier(1.3,from+tall*.55,t.top+1)
        } else tier(t.fir ? 1.9 : 2.2,from,t.top+1)
      }
    }
    ranges.push(start,out.length/4-start)
  }
  // How high the ground is, for what lands out there.
  const tops = Int16Array.from({ length:n*n },(_,k) => cell(k%n,Math.floor(k/n)).h)
  let high = 0
  for (let i=1;i<out.length;i+=4) if (out[i]>high) high = out[i]
  return { vertices:new Float32Array(out), ranges:new Uint32Array(ranges), tops, high }
}
