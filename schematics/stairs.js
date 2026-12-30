import { box,tiles } from './construction.js'
import { keyOf } from './format.js'

// Return the top cell of each tread. The ordinary builder uses these
// flights all the way up to the attic. The optional voxel guard stops
// at the highest inhabited storey.
export function * houseTreads ({main,levels},attic=true) {
  for (let j=0;j<levels.length-(attic ? 1 : 2);j++) {
    const y=levels[j],h=levels[j+1]-y
    const lane=main.walls.back+1+(j%2 ? 2 : 0)
    for (let i=1;i<=h;i++) {
      const x=j%2 ? Math.ceil(h/2)-i : i-Math.ceil(h/2)
      for (const z of [lane,lane+1]) yield [x,y+i,z]
    }
  }
}

export function * surfaceTreads ({volumes,building,levels},wells=new Set(),attic=true) {
  const spiral=building!=='survey' || levels.some((y,i)=>y!==6*i)
  for (const v of [...volumes].sort((a,b)=>b.eave-a.eave)) {
    if (v.eave<=levels[1]+1) continue
    const cx=(v.walls.left+v.walls.right)/2, start=v.walls.back+1
    const well=box(cx-3,cx+3,start,start+(spiral ? 4 : 3))
    if ([...tiles(well)].some(([x,z])=>wells.has(keyOf(x,0,z)))) continue
    for (const [x,z] of tiles(well)) wells.add(keyOf(x,0,z))
    if (spiral) {
      // A spiral fits even the narrowest nine-block wing.
      const ring=[]
      for (let n=0;n<4;n++) ring.push([cx-2+n,start])
      for (let n=0;n<4;n++) ring.push([cx+2,start+n])
      for (let n=0;n<4;n++) ring.push([cx+2-n,start+4])
      for (let n=0;n<4;n++) ring.push([cx-2,start+4-n])
      const end=attic ? v.eave-1 : levels[levels.indexOf(v.eave-1)-1]
      for (let y=1;y<=end;y++) {
        const [x,z]=ring[(y-1)%ring.length]
        yield [x,y,z]
      }
      continue
    }
    // Preserve the original six-block survey generator.
    for (let floor=0;floor<v.eave-7;floor+=6) {
      const reverse=floor%12!==0, lane=start+(reverse ? 2 : 0)
      for (let i=1;i<=6;i++) for (const z of [lane,lane+1]) {
        yield [cx+(reverse ? 3-i : i-3),floor+i,z]
      }
    }
  }
}
