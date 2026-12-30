import { lands } from '../libs/lands.js'
import { seededRandom } from '../libs/noise.js'

// One palette per place. Houses share their local building traditions,
// while their actual footprint and ridges still come from the roof model.
const palette=(wall,beam,trim,base,roof,cap,plant)=>({wall,beam,trim,base,roof,cap,plant})
const tiered='irregular tiered hipped'
export const regions={
  meadow:{
    form:'house',roofs:'guild',hint:'Thatch, oak frames and stone foundations',
    cues:[tiered,'compact steep','irregular steep','low hipped','tiered steep broad'],
    p:palette('quartz','oakLog','spruce','stoneBrick','thatch','spruce','leaves')
  },
  dunes:{
    form:'terrace',roofs:'survey',hint:'Sandstone terraces, shaded courtyards and blue awnings',
    cues:['flat tiered','irregular tiered','low broad flat','compact flat','sprawling irregular tiered'],
    p:palette('sandstone','strippedOak','teal','limestone','sandstone','quartz','cactus')
  },
  mesas:{
    form:'mesa',roofs:'survey',hint:'Stepped red rock, pale bands and timber galleries',
    cues:['irregular tiered','broad flat tiered','narrow tiered','sprawling flat','compact tall tiered'],
    p:palette('redRock','spruce','sandstone','redBrick','redRock','sandstone','cactus')
  },
  amber:{
    form:'house',roofs:'guild',hint:'Clay ridges, warm timber and autumn foliage',
    cues:[tiered,'steep irregular','broad tiered','compact hipped','tiered steep hipped'],
    p:palette('limestone','oakLog','spruce','cobblestone','clayTile','redBrick','amberLeaves')
  },
  moor:{
    form:'house',roofs:'historic',hint:'Low stone walls and steep thatched gables',
    cues:['compact steep','steep narrow','low irregular','steep hipped',tiered],
    p:palette('limestone','spruce','oakLog','slateBrick','thatch','slateBrick','fir')
  },
  snows:{
    form:'snow',roofs:'historic',hint:'Very steep roofs, small windows and broad chimneys',
    cues:['compact steep','steep narrow','irregular steep','steep tiered','steep hipped'],
    p:palette('oakPlanks','spruce','strippedOak','stoneBrick','slateTile','snow','fir')
  },
  blossom:{
    form:'shrine',roofs:'guild',hint:'Layered jade roofs, cherry pillars and raised eaves',
    cues:[tiered,'broad hipped tiered','tall tiered hipped','compact hipped','irregular hipped'],
    p:palette('quartz','cherry','redBrick','marble','jadeTile','patina','blossom')
  },
  cinder:{
    form:'forge',roofs:'survey',hint:'Basalt forges, copper bands and tall smokestacks',
    cues:['sprawling irregular','tiered steep','low broad irregular','irregular hipped','compact tiered'],
    p:palette('redBrick','basalt','copper','gabbro','slateTile','copper','magma')
  },
  steppe:{
    form:'steppe',roofs:'guild',hint:'Wide low thatched roofs, long halls and pennants',
    cues:['broad hipped','low sprawling','broad irregular','low hipped',tiered],
    p:palette('sandstone','oakLog','strippedOak','limestone','thatch','oakLog','hay')
  },
  giants:{
    form:'lodge',roofs:'historic',hint:'Tall forest lodges with deep eaves and heavy log posts',
    cues:['narrow steep','tall irregular','steep hipped','tiered steep',tiered],
    p:palette('oakPlanks','spruce','oakLog','mossBrick','jadeTile','spruce','fir')
  },
  pillars:{
    form:'keep',roofs:'survey',hint:'Limestone keeps, battlements and buttresses',
    cues:['narrow tall','tall tiered','broad steep','compact tall','irregular tiered'],
    p:palette('limestone','slateBrick','stoneBrick','limestone','slateTile','slateBrick','mossBrick')
  },
  underground:{
    form:'city',roofs:'survey',hint:'Stacked stone towers, glowing galleries and crystal beacons',
    cues:['narrow tall','flat tiered','tall irregular','compact tall flat','tall tiered broad'],
    p:palette('stoneBrick','slateBrick','patina','gabbro','slateBrick','copper','crystal')
  }
}
for (const {id,name} of lands) regions[id].name=name
regions.underground.name='An underground city'

export const roofSteps={survey:10000,historic:10000,guild:13000}
export function regionalOptions (land,seed,sceneSeed=seed) {
  if (!Object.hasOwn(regions,land)) throw Error('Unknown building land.')
  const {cues,form,roofs}=regions[land]
  const rand=seededRandom(sceneSeed)
  const prompt=cues[Math.floor(rand(0,0,835)*cues.length)]
  const building=form==='house' && land!=='moor' && rand(0,0,836)<.2 ? 'hall' : form
  return {land,building,roofs,seed,prompt,style:'',passes:32,guidance:1.5,heights:'varied'}
}
export function landName (land) {
  const name=regions[land].name
  return name.charAt(0).toLowerCase()+name.slice(1)
}
