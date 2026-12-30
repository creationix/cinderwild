import { height,width,keyOf,readBlocks } from '../../schematics/format.js'

const area=width*width, offsets=[-1,1,-width,width,-area,area]
// For a full-size house with an entrance on the +Z face. Check the
// entrance exactly, then seal just those ten cells for the air test.
export function checkShell (blocks,{x,z}) {
  const grid=new Uint8Array(area*height)
  for (const row of readBlocks(blocks)) {
    const key=keyOf(...row)
    if (grid[key]) throw Error('Overlapping blocks')
    grid[key]=1
  }
  let clear=true,step=true
  for (let u=x-1;u<=x+1;u++) for (let w=z-1;w<=z+6;w++) {
    if (!grid[keyOf(u,0,w)]) step=false
    for (let y=1;y<=(w===z ? 4-Math.abs(x-u) : 3);y++) if (grid[keyOf(u,y,w)]) clear=false
  }
  const queue=new Uint32Array(grid.length)
  function flood (count,air) {
    for (let head=0;head<count;head++) {
      const p=queue[head], col=p%area, x=col%width
      if (air && (p<area || p>=grid.length-area || !x || x===width-1 ||
          col<width || col>=area-width)) return -1
      for (const d of offsets) {
        if ((!x && d===-1) || (x===width-1 && d===1) || (col<width && d===-width) ||
            (col>=area-width && d===width)) continue
        const i=p+d
        if (grid[i]!==Number(!air)) continue
        grid[i]=2
        queue[count++]=i
      }
    }
    return count
  }
  let count=0
  for (let i=0;i<area;i++) if (grid[i]) { grid[i]=2; queue[count++]=i }
  const grounded=flood(count,false)===blocks.length
  for (let u=x-1;u<=x+1;u++) for (let y=1;y<=4-Math.abs(x-u);y++) grid[keyOf(u,y,z)]=1
  queue[0]=keyOf(x,2,z-1)
  const blocked=grid[queue[0]]
  grid[queue[0]]=2
  const volume=blocked ? 0 : flood(1,true)
  return {grounded,clear,step,closed:volume>0,volume}
}
