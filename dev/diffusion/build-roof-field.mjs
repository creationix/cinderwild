import { readFile,writeFile } from 'node:fs/promises'
import { box, construction, rim, sides, tiles } from '../../schematics/construction.js'
import { format,keyOf,readBlocks } from '../../schematics/format.js'
import { fitCityRoof } from './fit-city-roof.mjs'

const args=process.argv.slice(2), compareRaw=args.includes('--compare-raw')
const [path,output,...selected]=args.filter(arg=>arg!=='--compare-raw')
if (!path || !output) throw Error('Usage: node dev/diffusion/build-roof-field.mjs <profiles.json> <gallery.json> [--compare-raw] [sample ID …]')
const data=JSON.parse(await readFile(path,'utf8'))
const entries=selected.length ? selected.map(id=>{
  const row=data.samples.find(sample=>sample.id===id)
  if (!row) throw Error('Unknown roof-field sample '+id)
  return row
}) : data.samples
const gallery=entries.map(row=>{
  const method={ linear:'Statistical',diffusion:'Heightfield diffusion',latent:'Latent diffusion' }[row.model]
  const type=row.type==='pitched' ? 'Pitched roof' : 'Terraced roof'
  const name=type+' · '+method+' '+row.id.split('-').at(-1)
  const provenance={ credit:data.credit,license:data.license,source:row.source,
    changes:'The roof field was learned from 3DBAG data, then fitted to roof planes. Walls, openings and materials were generated for Cinderwild.' }
  const source={ ...provenance,changes:'Roof geometry rasterized from 3DBAG. Walls, doors, windows and materials were generated for Cinderwild.' }
  const raw={ ...provenance,changes:'The roof field was learned from 3DBAG data. Walls, openings and materials were generated for Cinderwild.' }
  const { heights:fitted,rooms }=fitCityRoof(row.heights,data.side,row.type)
  return { id:row.id,name,group:'Learned from real roofs',
    caption:compareRaw ? 'The same generated footprint and roof field before and after a fit to connected walls and roof planes.'
      : 'Generated roof and footprint fitted to planes. The comparison shows the nearest training profile to the original field.',
    draft:{ format,name,blocks:build(fitted,data.side,row.type),provenance },
    reference:compareRaw ? { format,name:'Raw roof field',blocks:build(row.heights,data.side,row.type),provenance:raw }
      : { format,name:'Nearest source profile',blocks:build(row.reference,data.side,row.type),provenance:source },
    comparison:compareRaw ? ['Fitted roof','Raw roof field'] : [method,'Nearest source'],
    compareLabel:compareRaw ? 'Compare fitted and raw' : 'Compare with source',
    metrics:{ footprintIoU:row.iou,overlapHeightError:row.height_error,rooms:rooms.length } }
})
await writeFile(output,JSON.stringify(gallery)+'\n')

function build (hex,side,type) {
  const field=Buffer.from(hex,'hex')
  if (side!==48 || field.length!==side*side) throw Error('Expected a 48 × 48 roof field.')
  const half=side/2, bounds=box(-half,half-1,-half,half-1)
  const raw=(x,z)=>x>=-half && x<half && z>=-half && z<half ? field[(z+half)*side+x+half] : 0
  const inside=(x,z)=>raw(x,z)>0
  const level=(x,z)=>{
    const value=raw(x,z)
    if (!value) return 0
    const adjacent=sides.map(([dx,dz])=>raw(x+dx,z+dz)).filter(Boolean).sort((a,b)=>a-b)
    if (adjacent.length<3 || adjacent.at(-1)-adjacent[0]>3) return value
    const median=adjacent[adjacent.length>>1]
    return Math.abs(median-value)<=1 ? value : median
  }
  const facade=type==='pitched' ? 'redBrick' : 'limestone'
  const band=type==='pitched' ? 'spruce' : 'stoneBrick'
  const roof=type==='pitched' ? 'slateTile' : 'copper'
  const work=construction()
  let entrance
  for (const [x,z] of tiles(bounds)) {
    if (!inside(x,z) || inside(x,z+1) || level(x,z)<5) continue
    if (!inside(x-2,z) || !inside(x+2,z) || inside(x-1,z+1) || inside(x+1,z+1)) continue
    const score=z-Math.abs(x)*.7
    if (!entrance || score>entrance.score) entrance={ x,z,score }
  }
  for (const [x,z] of tiles(bounds)) {
    if (!inside(x,z)) continue
    const edge=rim(inside,x,z), cap=level(x,z)
    work.put(x,0,z,edge ? 'stoneBrick' : 'parquet')
    const neighbors=sides.map(([dx,dz])=>level(x+dx,z+dz))
    if (edge) {
      const door=entrance && z===entrance.z && Math.abs(x-entrance.x)<=1
      const end=neighbors[2]*neighbors[3]===0, side=neighbors[0]*neighbors[1]===0
      const frame=end ? x : z
      const mullion=((frame%5)+5)%5
      for (let y=1;y<cap;y++) {
        if (door && y<=3+Number(x===entrance.x)) continue
        const bay=(mullion===1 || mullion===2) && !(end && side)
        const window=bay && (y%5===2 || y%5===3) && y<cap-1
        const sill=bay && y%5===1 && y+2<cap
        const trim=y===1 || end && side || door && y===4+Number(x===entrance.x)
        work.put(x,y,z,window ? 'glass' : sill ? 'quartz' : trim ? band : facade)
      }
    }
    const low=Math.min(cap,...neighbors.filter(Boolean))
    if (cap-low>2) work.post(x,z,low,cap-1,facade)
    work.post(x,z,Math.max(low,cap-2),cap,roof)
    if (edge && cap>=6) {
      for (const [dx,dz] of sides) if (!inside(x+dx,z+dz))
        work.put(x+dx,cap-1,z+dz,band)
    }
  }
  if (entrance) {
    const { x,z }=entrance
    for (let dx=-2;dx<=2;dx++) {
      if (!inside(x+dx,z+1)) work.put(x+dx,0,z+1,'stoneBrick')
    }
    if (!inside(x-2,z+1)) work.put(x-2,3,z+1,'lantern')
    if (!inside(x+2,z+1)) work.put(x+2,3,z+1,'lantern')
  }
  const sorted=new Map(work.stage('Roof field')[1].map(row=>[keyOf(...row),row]))
  return readBlocks([...sorted.values()])
}
