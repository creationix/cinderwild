import { blocks } from '../../libs/blocks.js'
import { lopsided,rotations } from '../../libs/orientation.js'

// Turn on the horizontal plane, reflecting X first for variants 4..7.
// Each transform is about the centre of the even lot (-.5,-.5).
export function direction (x,z,variant) {
  if (variant&4) x=-x
  switch (variant&3) {
    case 0: return [x,z]
    case 1: return [z,-x]
    case 2: return [-x,-z]
    case 3: return [-z,x]
  }
}

export function orientRow ([x,y,z,name,turn=24],variant) {
  const [u,v]=direction(x+.5,z+.5,variant)
  const row=[u-.5,y,v-.5,name]
  if (turn===24 && !lopsided.has(blocks[name].index)) return row
  // Reflections are not rotations. Preserve the new local up and back
  // directions, and derive right from them as the mesher does. These
  // source blocks are symmetric across their local left/right plane.
  const basis=rotations[turn===24 ? 10 : turn]
  const [ux,uz]=direction(basis[3],basis[5],variant)
  const [bx,bz]=direction(basis[6],basis[8],variant)
  const code=rotations.findIndex(r=>r[3]===ux && r[4]===basis[4] && r[5]===uz &&
    r[6]===bx && r[7]===basis[7] && r[8]===bz)
  if (code<0) throw Error('Unrepresentable block transform')
  if (code!==10 || turn!==24) row.push(code)
  return row
}
