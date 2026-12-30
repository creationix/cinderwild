// Annotate air in the procedural training buildings. Their front faces +Z,
// and the upper door frame is three blocks above the floor. These facts
// are used to make targets, never as an input to the repair network.
import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [folder]=process.argv.slice(2)
if (!folder) throw Error('Usage: node dev/diffusion/mark-rooms.mjs <voxel corpus>')
const cells=24*32*32, inside=7, entrance=8
const adjacent=[-1,1,32,-32,1024,-1024]

function annotate (grid,kind) {
  // The first dense horizontal layer is the deck for a raised lodge.
  let floor=0
  while (floor<23 && grid.subarray(floor*1024,(floor+1)*1024).reduce((a,v)=>a+(v!==0),0)<48) floor++
  const centre=(floor+1)*1024+16*32+16
  const width=kind===1 ? 3 : 1
  // Look for the first continuous run of wall above the entry. Cottages
  // can have an offset entrance. The other two families use a centred one.
  let opening
  for (let z=1;z<=12;z++) {
    const row=centre+z*32
    const start=kind===0 ? -4 : kind===1 ? -1 : -2, end=-start
    const xs=[]
    for (let x=start;x<=end;x++) if (!grid[row+x]) xs.push(x)
    if (xs.length!==width || xs.some(x=>grid[row+x+1024] || !grid[row+x+2048])) continue
    if (kind!==0 && xs[(width-1)/2]!==0) continue
    opening=xs.map(x=>row+x)
    break
  }
  if (!opening || grid[centre]) throw Error('Cannot find door or interior')
  for (const p of opening) grid[p]=grid[p+1024]=entrance
  // Some roundhouse wall tops stop short of a steep or swept roof.
  // Fill the interval down from a roof tile where the column is already
  // a wall at lintel height. Leave overhanging eaves alone.
  let fixed=0
  if (kind===1) for (let col=0;col<1024;col++) {
    let first=3*1024+col
    if (!grid[first] || grid[first]===4) continue
    while (first<cells && grid[first]) first+=1024
    let limit=first
    while (limit<cells && !grid[limit]) limit+=1024
    if (grid[limit]===4) for (let i=first;i<limit;i+=1024) {
      grid[i]=4
      fixed++
    }
  }
  grid[centre]=inside
  const queue=[centre]
  for (const p of queue) {
    if (!((p+1)&31) || !(p&31) || (p&992)===992 || !(p&992) || p>=cells-1024 || p<1024)
      throw Error('Open shell')
    for (const d of adjacent) if (!grid[p+d]) {
      grid[p+d]=inside
      queue.push(p+d)
    }
  }
  return { size:queue.length,fixed }
}

for (const part of ['train','validation']) {
  const buf=await readFile(join(folder,part+'.bin'))
  const volumes=[[],[],[]]
  for (let i=0;i<buf.length;i+=cells+1) {
    const grid=buf.subarray(i+1,i+1+cells)
    try { volumes[buf[i]].push(annotate(grid,buf[i])) }
    catch (error) { throw Error(part+' example '+(i/(cells+1))+' in family '+buf[i]+'. '+error.message) }
  }
  await writeFile(join(folder,part+'-rooms.bin'),buf)
  for (const [i,rows] of volumes.entries()) {
    const counts=rows.map(r=>r.size)
    console.log(part,i,rows.length,'rooms',Math.min(...counts),'to',Math.max(...counts),'inside voxels,',
      rows.filter(r=>r.fixed).length,'with roof gaps filled')
  }
}
