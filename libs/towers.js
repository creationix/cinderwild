import { surfaceSchematic } from '../schematics/build-field.js'
import { sides, section } from './roof.js'
import { stairRotation } from './orientation.js'
import { keyOf } from '../schematics/format.js'
import { seededRandom } from './noise.js'
import { palette } from './house-styles.js'

const { abs, floor, max } = Math, random = seededRandom('towers')

// Tall houses for the cities under the ground, several families to each. The
// workshop's builder makes the walls, floors, stairs and roofs. These plans
// stack its roof sections higher than a village would, and step them back.
const colors = {
  lamps:[palette('limestone','slateBrick','slateTile','stoneBrick','patina','copper','leaves'),palette('marble','spruce','slateBrick','slateBrick','roseTile','stoneBrick','leaves')],
  roots:[palette('oakPlanks','oakLog','spruce','mossBrick','jadeTile','spruce','fir'),palette('limestone','spruce','oakLog','mossBrick','thatch','oakLog','leaves')],
  kiln:[palette('redBrick','basalt','copper','slateBrick','slateTile','copper','magma'),palette('sandstone','slateBrick','redBrick','basalt','clayTile','copper','magma')],
  hollow:[palette('basalt','slateBrick','marble','basalt','slateTile','marble','ash'),palette('slateBrick','basalt','marble','basalt','slateTile','basalt','ash')],
  court:[palette('basalt','marble','gold','slateBrick','roseTile','gold','scarletLeaves'),palette('slateBrick','basalt','marble','basalt','roseTile','basalt','scarletLeaves')],
  rime:[palette('marble','spruce','slateBrick','limestone','slateTile','snow','fir'),palette('limestone','spruce','ice','stoneBrick','snow','slateBrick','fir')]
}
const goods = ['barrel','bookshelf','loom','craftingTable','barrel','hay']
// Fit the same surfaces as the workshop, in local materials. Plans carry
// their lot height and door so this only runs for houses the player sees.
export function tower (kind,plan,paint=0) {
  const { building,parts,levels,id } = plan, n = id<0 ? -1-id : id+8, key = kind+'-'+n
  const volumes = parts.map(section)
  const p = colors[kind][paint]
  const { blocks,entry } = surfaceSchematic({ volumes,building,levels,land:kind,colors:p },key,'')
  // A household on every floor, each with a light and something to its name.
  const taken = new Map(blocks.map(([x,y,z,name]) => [keyOf(x,y,z),name])), has = (x,y,z) => taken.get(keyOf(x,y,z))
  function add (x,y,z,name) {
    blocks.push([x,y,z,name])
    taken.set(keyOf(x,y,z),name)
  }
  // A setback can move a room away from the old back wall. Find a
  // clear patch of floor against an actual wall, away from the stair.
  levels.slice(0,-1).forEach((y,i) => {
    const up = levels[i+1], floor = y ? 'oakPlanks' : 'parquet'
    const open = (x,z) => has(x,y,z)===floor && !has(x,y+1,z) && !has(x,y+2,z)
    const room = []
    for (const [x,h,z,name] of blocks) {
      if (h!==y || name!==floor || !open(x,z) || has(x,y+3,z) || !has(x,up,z)) continue
      if (!y && abs(x-entry.x)<2 && z>=entry.z-3) continue
      let walls = 0, ways = 0
      for (const [a,b] of sides) {
        if (open(x+a,z+b)) ways++
        else if (has(x+a,y+1,z+b) && has(x+a,y+2,z+b)) walls++
      }
      if (ways) room.push({ x,z,walls,order:random(x+7*n,z,870+y) })
    }
    room.sort((a,b) => b.walls-a.walls || b.order-a.order)
    const count = room.length>=30 ? 3 : room.length>=17 ? 2 : 1
    for (const { x,z } of room.slice(0,count)) {
      if (has(x,y+1,z-1)==='craftingTable') continue
      let piece = goods[Math.floor(random(x+n,y*31+z,861)*goods.length)]
      if (piece==='craftingTable' && !open(x,z+1)) piece = 'bookshelf'
      add(x,y+1,z,piece)
    }
    const light = room.findLast(({ x,z }) => !has(x,up-1,z))
    if (light) add(light.x,up-1,light.z,'lantern')
  })
  // Lamps behind some of the windows, so people can be seen to live there.
  for (const [x,y,z,name] of blocks.slice()) {
    if (name!=='glass' || has(x,y+1,z)==='glass' || random(x*9+n,y*9+z,862)>.2) continue
    const under = levels.findLast(l => l<y), way = sides.find(([a,b]) => /oakPlanks|parquet/.test(has(x+a,under,z+b)) && !has(x+a,y,z+b))
    const [u,w] = way ? [x+way[0],z+way[1]] : [0,0]
    // Every section has its stairs in the middle of the back wall.
    if (!way || volumes.some(({ walls:r }) => abs(u-(r.left+r.right)/2)<4 && w>=r.back && w<r.back+7)) continue
    add(u,y,w,'lantern')
  }
  // Trailing leaves, icicles and hot coals at the mouth of a flue.
  for (const cell of blocks.slice()) {
    const [x,y,z,material] = cell
    const edge = material===p.roof || material===p.trim && has(x,y+1,z)===p.roof
    if ((kind==='roots' || kind==='rime') && edge && !has(x,y-1,z) &&
        random(x+5*n,z,864)<.4) {
      const end = max(4,y-1-floor(random(x,z,n+872)*3))
      for (let j=y-1;j>=end && !has(x,j,z);j--) add(x,j,z,kind==='roots' ? 'leaves' : 'ice')
    }
    if (kind==='kiln' && material==='redBrick' && has(x,y-1,z)==='basalt' &&
        has(x,y-2,z)==='copper' && !has(x,y+1,z)) cell[3] = 'magma'
  }
  return { blocks,entry,levels,high:max(...blocks.map(b => b[1])) }
}

// Keep only packed columns during play. The full schematic is temporary.
// The stepped approach may continue past the lot onto an already paved street.
const built = new WeakMap()
export function placeTower (kind,{ plan,paint,turn },u,v,t,place) {
  const stride = plan.h+1, side = 2*plan.r+1
  const at = (x,z) => (x+plan.r+(z+plan.r)*side)*stride
  let choices = built.get(plan)
  if (!choices) built.set(plan,choices=[])
  if (!choices[paint]) {
    const data = new Uint16Array(side*side*stride)
    for (const [x,y,z,name] of tower(kind,plan,paint).blocks)
      if (max(abs(x),abs(z))<=plan.r) data[at(x,z)+y] = t[name]
    choices[paint] = data
  }
  const data = choices[paint], start = at(u,v)
  for (let y=0;y<stride;y++) {
    const value = data[start+y]
    if (!value) continue
    // A forge displays the fire on the local +Z face of its porch.
    if (value===t.furnaceOn || value===t.craftingTable) {
      const sign = value===t.furnaceOn ? -1 : 1
      place(y,(value&~31)|stairRotation(sign*[0,1,0,-1][turn],sign*[1,0,-1,0][turn]))
    } else place(y,value)
  }
}
