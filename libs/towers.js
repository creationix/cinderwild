import { surfaceSchematic } from '../schematics/build-field.js'
import { box, sides, volume } from './roof.js'
import { seededRandom } from './noise.js'

const { abs, floor, max } = Math, random = seededRandom('towers')

// Tall houses for the cities under the ground, several families to each. The
// workshop's builder makes the walls, floors, stairs and roofs. These plans
// stack its roof sections higher than a village would, and step them back.
const palette = (wall,beam,trim,base,roof,cap,plant) => ({ wall,beam,trim,base,roof,cap,plant })
// Each section gives left, right, back, front, floors, ridge along X, pitch, shape.
const plans = {
  // Old stone tenements: a broad shop floor, then rooms stepping up to a watchman's roof.
  lamps:[
    ['hall',[6,5,5,5,5],[[-6,6,-6,4,2,1,1,'hip'],[-6,2,-6,4,5,0,1.25,'gable']]],
    ['hall',[7,5,4,5],[[-6,6,-6,2,3,1,1,'clipped'],[-2,6,-6,4,4,0,1.25,'gable']]],
    ['keep',[6,5,5,5,5],[[-6,6,-6,4,2,1,0,'flat'],[-4,4,-6,2,5,1,1.25,'hip']]],
    ['hall',[6,4,5,4],[[-6,2,-6,4,4,0,1.25,'clipped'],[-2,6,-6,4,2,0,1,'gable']]]
  ],
  // Broad caps on a trunk, like bracket fungus, and steep thatch between them.
  roots:[
    ['lodge',[6,8,8],[[-4,4,-6,4,3,0,1.25,'hip']]],
    ['house',[6,5,5,5],[[-6,6,-6,4,2,1,1.25,'clipped'],[-4,4,-6,2,4,0,1.5,'clipped']]],
    ['house',[7,5,5],[[-6,2,-6,4,3,0,1.5,'gable'],[-2,6,-6,2,2,1,1.25,'gable']]],
    ['house',[5,4,5,5,4],[[-6,6,-6,4,1,1,1,'hip'],[-6,6,-6,2,3,1,1,'hip'],[-4,4,-6,2,5,0,1.25,'hip']]]
  ],
  // Rooms piled over the ovens that warm them.
  kiln:[
    ['forge',[7,5,5],[[-6,6,-6,4,1,1,.6666666666666666,'hip'],[-6,2,-6,4,3,0,.6666666666666666,'gable']]],
    ['forge',[6,5,4,4],[[-6,6,-6,2,3,1,.5,'gable'],[-4,4,-4,4,4,0,.5,'gable']]],
    ['mesa',[6,5,5,5,4],[[-6,6,-6,4,2,1,0,'flat'],[-6,4,-6,2,4,1,0,'flat'],[-6,2,-6,2,5,1,0,'flat']]],
    ['mesa',[7,5,5,5],[[-6,2,-6,4,4,1,0,'flat'],[-2,6,-6,4,3,1,0,'flat'],[-6,6,-6,4,1,1,0,'flat']]]
  ],
  // Steep roofs, so that the frost slides off.
  rime:[
    ['snow',[5,5,5,5],[[-5,5,-6,4,4,0,2,'hip']]],
    ['snow',[6,5,5,4],[[-6,6,-6,2,2,1,1.5,'gable'],[-4,4,-6,4,4,0,2,'gable']]],
    ['snow',[5,5,4],[[-6,2,-6,4,3,0,2,'gable'],[-2,6,-6,2,2,1,2,'gable']]],
    ['snow',[6,5,5,5,4],[[-6,6,-6,4,1,1,1.25,'hip'],[-4,4,-6,2,5,0,2,'hip']]]
  ]
}
const colors = {
  lamps:[palette('limestone','oakLog','spruce','stoneBrick','slateTile','slateBrick','leaves'),palette('quartz','spruce','oakLog','limestone','patina','copper','leaves')],
  roots:[palette('birch','oakLog','spruce','mossBrick','jadeTile','spruce','fir'),palette('strippedOak','spruce','oakLog','mossBrick','thatch','oakLog','leaves')],
  kiln:[palette('redBrick','basalt','copper','gabbro','slateTile','copper','magma'),palette('sandstone','spruce','redBrick','gabbro','clayTile','copper','magma')],
  rime:[palette('quartz','spruce','oakLog','limestone','slateTile','snow','fir'),palette('oakPlanks','spruce','blue','stoneBrick','snow','ice','fir')]
}
export const count = 8
const goods = ['barrel','bookshelf','loom','craftingTable','barrel','hay']
const built = new Map()
export function tower (kind,n) {
  const key = kind+'-'+n
  if (built.has(key)) return built.get(key)
  const [building,rises,parts] = plans[kind][n%4], levels = [0]
  for (const h of rises) levels.push(levels.at(-1)+h)
  const volumes = parts.map(([l,r,b,f,floors,alongX,pitch,shape]) => volume(box(l,r,b,f),!!alongX,levels[floors]+1,pitch,shape))
  const { blocks,entry } = surfaceSchematic({ volumes,building,levels,land:kind,colors:colors[kind][n>>2] },key,'')
  // A household on every floor, each with a light and something to its name.
  const taken = new Map(blocks.map(([x,y,z,name]) => [[x,y,z].join(),name])), has = (...p) => taken.get(p.join())
  levels.slice(0,-1).forEach((y,i) => {
    const { left,right,back,front } = volumes.reduce((a,b) => b.eave>a.eave ? b : a).walls, x = (left+right)/2, up = levels[i+1]
    if (has(x,up,front-3) && !has(x,up-1,front-3)) blocks.push([x,up-1,front-3,'lantern'])
    for (let k=back+6;k<front;k++) for (const u of [left+1,right-1]) {
      const pick = random(u*7+n,y*31+k,861)
      if (pick<.6 && has(u,y,k) && !has(u,y+1,k) && abs(u-entry.x)>1) blocks.push([u,y+1,k,goods[floor(pick*10)]])
    }
  })
  // Lamps behind some of the windows, so people can be seen to live there.
  for (const [x,y,z,name] of blocks.slice()) {
    if (name!=='glass' || has(x,y+1,z)==='glass' || random(x*9+n,y*9+z,862)>.7) continue
    const under = levels.findLast(l => l<y), way = sides.find(([a,b]) => /oakPlanks|parquet/.test(has(x+a,under,z+b)) && !has(x+a,y,z+b))
    const [u,w] = way ? [x+way[0],z+way[1]] : [0,0]
    // Every section has its stairs in the middle of the back wall.
    if (!way || volumes.some(({ walls:r }) => abs(u-(r.left+r.right)/2)<4 && w>=r.back && w<r.back+7)) continue
    blocks.push([u,y,w,'lantern'])
    taken.set([u,y,w].join(),'lantern')
  }
  const made = { blocks,entry,levels,high:max(...blocks.map(b => b[1])),columns:new Map() }
  for (const [x,y,z,name] of blocks) {
    const at = x*32+z
    if (!made.columns.has(at)) made.columns.set(at,[])
    made.columns.get(at).push([y,name])
  }
  built.set(key,made)
  return made
}
