import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { houseFields,houseSizes } from '../../schematics/house-plan.js'
import { seededRandom } from '../../libs/noise.js'
import { measureBuilding } from './measure-roofs.mjs'

const [output,...harvests]=process.argv.slice(2)
if (!output || !harvests.length) throw Error('Usage: node dev/diffusion/geometry-corpus.mjs <output.json> <harvest dir> …')
const credit='© 3DBAG by tudelft3d and 3DGI'
const license='https://docs.3dbag.nl/en/copyright/'
const train=[], validation=[], ids=new Set()
for (const folder of harvests) {
  const pages=JSON.parse(await readFile(join(folder,'manifest.json'),'utf8'))
  for (const { name,split,file,take } of pages) {
    const { features,metadata }=JSON.parse(await readFile(file,'utf8'))
    for (const feature of features.slice(0,take)) {
      const { id }=feature
      if (ids.has(id)) continue
      ids.add(id)
      const geometry=measureBuilding(feature,metadata.transform)
      if (!geometry) continue
      const plan=encode(geometry)
      const rows=split==='train' ? train : validation
      const captions=describe(id,plan)
      rows.push({ id,region:name,plan,captions,geometry })
    }
  }
}
// Avoid overwhelming the sampler with the common, unbranched ridge.
const groups=Object.groupBy(train,row=>row.plan[5])
for (const row of train) row.weight=train.length/(3*groups[row.plan[5]].length)
const source={ credit,license,release:'v20250903',buildings:ids.size,
  changes:'Measured pitched roof edges and attached volumes, then quantized them for Cinderwild.' }
const data={ sizes:houseSizes,fields:Object.keys(houseFields),source,train,validation }
await writeFile(output,JSON.stringify(data)+'\n')
console.log('Harvested',ids.size,'distinct buildings')
for (const [split,rows] of Object.entries({ train,validation })) {
  const counts=houseSizes.map((size,i)=>Array.from({length:size},(_,j)=>rows.filter(row=>row.plan[i]===j).length))
  console.log(split,rows.length,'buildings,',new Set(rows.map(row=>row.plan.join(','))).size,'distinct plans')
  console.log(Object.fromEntries(Object.keys(houseFields).map((key,i)=>[key,counts[i].join(' ')])))
}

function closest (options,target) {
  return options.reduce((i,value,j)=>Math.abs(value-target)<Math.abs(options[i]-target) ? j : i,0)
}
function encode ({width,length,eave,pitch,taper,wing}) {
  const slope=degrees=>closest(houseFields.pitch,Math.tan(degrees*Math.PI/180))
  const storeys=h=>h<4.5 ? 0 : h<9.5 ? 1 : 2
  // Two blocks per metre at typical house scale. Compress very large or
  // narrow lots to leave space for distinct bays and overhanging eaves.
  const scale=Math.max(1.5,Math.min(2,38/length,22/width))
  const plan=[
    closest(houseFields.span,width*scale),
    closest(houseFields.length,length*scale),
    storeys(eave),slope(pitch),closest([0,.45,.9],taper),
    !wing ? 0 : wing.cross ? 1 : 2
  ]
  if (!wing) return plan.concat([-1,-1,-1,-1,-1])
  return plan.concat([
    closest(houseFields.wingSpan,wing.length*scale),
    closest(houseFields.reach,wing.projection*scale),
    closest(houseFields.offset,wing.offset),
    Number(wing.eave<eave-1.65),
    slope(wing.pitch)
  ])
}

function describe (id,[span,length,storeys,pitch,roof,wing,width,reach,offset,lower]) {
  const random=seededRandom(id)
  const terms=[
    span<2 ? ['narrow','slender'] : span>3 ? ['wide','broad'] : ['medium span','regular width'],
    length<2 ? ['compact','short'] : length>3 ? ['long','elongated'] : ['medium length','rectangular'],
    [['one storey','one story','single level','low cottage'],['two storeys','two stories','double level','two floors'],['three storeys','three stories','tall townhouse','three floors']][storeys],
    [['low pitch','shallow'],['moderate slope','gentle pitch'],['pitched','sloping'],['steep','sharp']][pitch],
    [['gable','gabled','gable roof'],['clipped gable','half hip','clipped'],['hipped','hip roof','hip']][roof],
    [['simple','plain','single ridge'],['cross wing','cross gable','perpendicular wing'],['parallel wing','side addition','parallel annex']][wing]
  ]
  if (wing) terms.push(
    width>2 ? ['wide wing','broad wing'] : ['small wing','narrow wing'],
    reach>2 ? ['deep extension','deep wing'] : ['short extension','shallow wing'],
    [['central wing','centered'],['offset','asymmetric'],['end wing','corner']][offset],
    lower ? ['lower wing','low annex'] : ['level eaves','matching eaves']
  )
  // Include short captions that don't name a wing at all. Otherwise the
  // model treats a missing wing tag as an implicit request for one type.
  return [1,1,.8,.65,.5,.4,.3,.25].map((chance,version)=>terms.flatMap((choices,i)=>{
    if (random(i,version,1)>chance) return []
    return [choices[Math.floor(random(i,version,2)*choices.length)]]
  }).join(', ')).reverse()
}
