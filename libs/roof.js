// Shared by the village builder and the workshop's roof fitter.
export const sides = [[1,0],[-1,0],[0,1],[0,-1]]
export const box = (left,right,back,front) => ({ left,right,back,front })
export const grow = (r,n = 1) => box(r.left-n,r.right+n,r.back-n,r.front+n)
export const within = (r,x,z) => x>=r.left && x<=r.right && z>=r.back && z<=r.front

export function * tiles ({ left,right,back,front }) {
  for (let z=back;z<=front;z++) for (let x=left;x<=right;x++) yield [x,z]
}

// All distances are between block centers. The horizontal ridge is the
// intersection of two planes. A hip adds two more, one at either end.
export function volume (walls,alongX,eave,pitch,shape='gable') {
  const bounds=grow(walls)
  const half=(alongX ? bounds.front-bounds.back : bounds.right-bounds.left)/2
  const drop=shape==='gable' ? Infinity : shape==='clipped' ? Math.ceil(half*.55) : 0
  function roof (x,z) {
    if (!within(bounds,x,z)) return 0
    const u=Math.min(x-bounds.left,bounds.right-x)
    const v=Math.min(z-bounds.back,bounds.front-z)
    const run=alongX ? Math.min(v,u+drop) : Math.min(u,v+drop)
    return eave+Math.round(run*pitch)
  }
  const ridge=roof((walls.left+walls.right)/2,(walls.back+walls.front)/2)
  return { walls,bounds,alongX,eave,pitch,shape,roof,ridge }
}
// One roof section of a stored plan.
export const section = ([l,r,b,f,alongX,eave,pitch,shape]) => volume(box(l,r,b,f),!!alongX,eave,pitch,shape)
