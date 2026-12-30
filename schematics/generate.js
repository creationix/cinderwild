import { seededRandom } from '../libs/noise.js'
import { stairRotation } from '../libs/orientation.js'
import { keyOf } from './format.js'
import { barn, courtyard, longhouse, smithy, stiltLodge } from './village-buildings.js'
import { gatehouse, market, roundhouse, shrine, windmill } from './landmarks.js'
import { coveredBridge, glasshouse, lighthouse, watermill } from './heritage-buildings.js'
import { generateHouse } from './build-house.js'

const homes = {
  cottage: ['Gabled cottage',cottage],
  longhouse: ['Timber longhouse',longhouse],
  roundhouse: ['Roundhouse',roundhouse],
  stilt: ['Stilt lodge',stiltLodge],
  inn: ['Courtyard inn',courtyard]
}
const village = {
  barn: ['Hay barn',barn],
  smithy: ['Blacksmith’s forge',smithy],
  market: ['Market hall',market],
  windmill: ['Windmill',windmill],
  watermill: ['Watermill',watermill],
  glasshouse: ['Glasshouse',glasshouse]
}
const landmarks = {
  tower: ['Stone watchtower',tower],
  gatehouse: ['Twin-tower gatehouse',gatehouse],
  shrine: ['Hill shrine',shrine],
  bridge: ['Covered bridge',coveredBridge],
  lighthouse: ['Lighthouse',lighthouse]
}
const builders = { ...homes,...village,...landmarks }
const classic=Object.keys(builders)
export const types = [...classic,'house']
export const designs = { ...Object.fromEntries(classic.map(type=>[type,builders[type][0]])),house:'Model house' }
export const groups = [['Homes',['house',...Object.keys(homes)]],['Village buildings',Object.keys(village)],['Landmarks',Object.keys(landmarks)]]
// Preserve old seed-to-family assignments for procedural builds.
export const typeFor = seed => classic[Math.floor(seededRandom(seed)(0,0,901)*classic.length)]

const palettes = [
  { base:'cobblestone', trim:'stoneBrick', beam:'oakLog', wall:'oakPlanks', roof:'clayTile', floor:'parquet' },
  { base:'slateBrick', trim:'cobblestone', beam:'strippedOak', wall:'spruce', roof:'thatch', floor:'oakPlanks' },
  { base:'stoneBrick', trim:'mossBrick', beam:'oakLog', wall:'limestone', roof:'slateTile', floor:'spruce' }
]

export function generate (design,seed,explore = false) {
  if (design==='house') return generateHouse(seed,explore)
  const rnd = seededRandom(seed)
  const choose = (low,high,salt) => low+Math.floor(rnd(salt,0,201)*(high-low+1))
  const palette = palettes[choose(0,palettes.length-1,1)]
  return builders[design][1](choose,palette,explore)
}

function * cottage (choose,p,explore) {
  const cells = new Map(), eaves = new Map(), span = choose(4,6,2), far = choose(6,8,3), side = choose(0,1,4) ? 1 : -1
  const door = choose(-3,-1,5)*side, tall = choose(4,5,6), end = span+1
  const main = { left:-far, right:far-1, back:-span, front:span }
  const wing = { left:choose(0,3,9), right:choose(6,8,7), back:-span-choose(3,5,8), front:-1 }
  const annex = explore && choose(0,1,10) ? { left:-far-3, right:-far+2, back:-span-1, front:choose(0,4,11) } : null
  const left = annex?.left ?? main.left, right = Math.max(main.right,wing.right)
  const pitch = choose(6,12,12)/10, canopy = choose(0,1,13)
  const inside = (x,z,r) => x>=r.left && x<=r.right && z>=r.back && z<=r.front
  const mass = (x,z) => inside(x,z,main) || inside(x,z,wing) || annex && inside(x,z,annex)
  const raised = (x,z,r,axis,offset) => {
    if (x<r.left-1 || x>r.right+1 || z<r.back-1 || z>r.front+1) return 0
    const rise = axis ? Math.min(x-r.left+1,r.right+1-x) : Math.min(z-r.back+1,r.front+1-z)
    return tall+offset+Math.ceil(rise*pitch)
  }
  const roof = (x,z) => Math.max(raised(x,z,main,0,1),raised(x,z,wing,1,0),annex ? raised(x,z,annex,0,-1) : 0)
  const set = (to,x,y,z,material,turn) => to.set(keyOf(x,y,z),turn===undefined ? [x*side,y,z,material] : [x*side,y,z,material,turn])
  const put = (...args) => set(cells,...args)
  const directions = [[-1,0],[1,0],[0,-1],[0,1]]
  const rim = (x,z) => directions.some(([a,b]) => !mass(x+a,z+b))
  for (let z=wing.back;z<=span;z++) for (let x=left;x<=right;x++) if (mass(x,z)) put(x,0,z,rim(x,z) ? p.base : p.floor)
  for (let x=door*side-1;x<=door*side+1;x++) put(x,0,end,p.base)
  yield ['Foundation',[...cells.values()]]

  cells.clear()
  for (let x=left;x<=right;x++) for (let z=wing.back;z<=span;z++) {
    if (!mass(x,z)) continue
    const faces = directions.filter(([a,b]) => !mass(x+a,z+b))
    if (!faces.length) continue
    const front = z===span, post = faces.length>1 || front && Math.abs(x-door*side)===1
    const window = !post && (front ? Math.abs(x-door*side)>2 && (x+far)%4>=2 : (x+z+32)%5<2)
    for (let y=1;y<roof(x,z);y++) {
      if (front && x===door*side && y<=2) continue
      put(x,y,z,post || y===tall-1 || y===3 && front && x===door*side ? p.beam : window && (y===2 || y===3) ? 'glass' : p.wall)
    }
  }
  yield ['Walls and windows',[...cells.values()]]

  for (let x=left-1;x<=right+1;x++) for (let z=wing.back-1;z<=end;z++) {
    const y = roof(x,z)
    if (!y) continue
    const lower = Math.min(y,...directions.map(([a,b]) => roof(x+a,z+b) || y))
    for (let h=lower;h<=y;h++) set(eaves,x,h,z,p.roof)
  }
  yield ['Cross-gabled roof',[...eaves.values()]]

  cells.clear()
  const porch = door*side
  for (let x=porch-2;x<=porch+2;x++) for (let z=end;z<=end+2;z++) {
    put(x,0,z,p.floor)
    const y = canopy ? 3+Math.floor((2-Math.abs(x-porch))/2) : 3
    put(x,y,z,p.roof)
  }
  for (const x of [porch-2,porch+2]) for (let y=0;y<3;y++) put(x,y,end+2,p.beam)
  put(porch,2,end+2,'lantern')
  const chimney = far-3, chimneyZ = 1, top = roof(chimney,chimneyZ)+2
  for (let y=2;y<=top;y++) put(chimney,y,chimneyZ,y===top ? p.trim : 'redBrick')
  put(chimney,1,chimneyZ,'furnace')
  put(-far+1,1,-span+1,'bookshelf')
  put(-far+2,1,-span+1,'barrel')
  put(-far+1,1,-span+2,'craftingTable')
  yield ['Porch, chimney and furnishings',[...cells.values()]]
}

function * tower (choose,p,explore) {
  let rows = []
  const top = choose(14,explore ? 24 : 20,2), r = choose(3,4,3), offset = choose(0,1,4) ? 2 : -2, cap = explore && choose(0,1,5)
  const put = (x,y,z,name,turn) => rows.push(turn===undefined ? [x,y,z,name] : [x,y,z,name,turn])
  const mass = (x,z,n) => Math.max(Math.abs(x),Math.abs(z))<=n && Math.abs(x)+Math.abs(z)<=2*n-1
  const points = [-1,0,1]
  for (let z=-r;z<=r+2;z++) for (let x=-r;x<=r;x++) if (mass(x,z,r) || z>r && Math.abs(x)<2) put(x,0,z,p.base)
  yield ['Footing and approach',rows]

  for (let base=1;base<top-1;base+=5) {
    rows = []
    for (let y=base;y<Math.min(base+5,top-1);y++) for (let x=-r-1;x<=r+1;x++) for (let z=-r-1;z<=r+1;z++) {
      if (x===0 && z===r && y<=2) continue
      const wall = mass(x,z,r) && (!mass(x+1,z,r) || !mass(x-1,z,r) || !mass(x,z+1,r) || !mass(x,z-1,r))
      if (wall) {
        const slit = (x===offset || z===-offset) && y>3 && y%6<2
        put(x,y,z,slit ? 'glass' : y%5===0 ? p.trim : p.base)
      } else if (y<=3 && (Math.abs(x)===r+1 && Math.abs(z)===1 || Math.abs(z)===r+1 && Math.abs(x)===2)) put(x,y,z,p.trim)
    }
    yield ['Stonework',rows]
  }

  rows = []
  const turns = [[1,0],[0,-1],[-1,0],[0,1]]
  const walk = [...points.map(x=>[x,1]),[1,0],...points.toReversed().map(x=>[x,-1]),[-1,0]]
  for (let y=1;y<=top;y++) {
    const i=(y-1)%walk.length, [x,z]=walk[i], [dx,dz]=turns[(i+1>>1)%4]
    if (i%2===0) put(x,y,z,p.floor)
    else put(x,y,z,'stair',stairRotation(dx,dz))
  }
  for (let z=-r-1;z<=r+1;z++) for (let x=-r-1;x<=r+1;x++) {
    if (!mass(x,z,r+1)) continue
    if (!mass(x,z,r)) put(x,top-1,z,p.trim)
    if (Math.abs(x)>1 || Math.abs(z)>1 || x===0 && z===0) put(x,top,z,p.base)
    if (cap && !mass(x,z,r)) {
      put(x,top+1,z,p.beam)
      put(x,top+2,z,'glass')
    } else if (!mass(x,z,r) && (x+z)%2===0) {
      put(x,top+1,z,p.trim)
      put(x,top+2,z,p.base)
    }
  }
  if (cap) for (let y=0;y<=r+1;y++) {
    const edge=r+1-y
    for (let x=-edge;x<=edge;x++) for (let z=-edge;z<=edge;z++) {
      if (Math.max(Math.abs(x),Math.abs(z))===edge) put(x,top+3+y,z,p.roof)
    }
  }
  put(0,top+1,0,'lantern')
  put(0,3,r+1,'lantern')
  yield ['Stairs and battlements',rows]
}
