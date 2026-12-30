import { createHash } from 'node:crypto'
import { direction } from './orient-lot.mjs'
import { lotSize } from '../../schematics/lot-roles.js'

// Hash sorted occupied coordinates, ignoring materials. Normalizing the
// horizontal offset also catches an overlapping house translated in the lot.
export function fingerprint (cells,variant=0) {
  let left=64, back=64
  const points=new Int32Array(cells.length)
  for (let i=0;i<cells.length;i++) {
    const key=cells[i], u=key%64, v=(key>>6)&63
    const [x,z]=variant ? direction(u,v,variant) : [u,v]
    points[i]=(key&~4095)+x+z*64
    if (x<left) left=x
    if (z<back) back=z
  }
  const offset=left+back*64
  for (let i=0;i<points.length;i++) points[i]-=offset
  points.sort()
  return createHash('sha256').update(points).digest('hex')
}

// Read occupied indices directly from a packed record. The old three
// families carry the no-shell code 15 in every upper half-byte.
export function unpackShapes (row) {
  if (row.length!==lotSize+1) throw Error('Incorrect pair size')
  const bare=[],full=[]
  for (let i=0;i<lotSize;i++) {
    const code=row[i+1]
    if (code&15) full.push(i)
    if (row[0]===3 && code>>4) bare.push(i)
  }
  return {bare,full}
}
