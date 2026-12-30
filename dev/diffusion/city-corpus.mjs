import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { cityFaces,contains,orient } from './surface-polygons.mjs'

const [source,output]=process.argv.slice(2)
if (!source || !output) throw Error('Usage: node dev/diffusion/city-corpus.mjs <harvest dir> <profiles.json>')
const side=48, train=[], validation=[], ids=new Set(), shapes=new Set()
const pages=JSON.parse(await readFile(join(source,'manifest.json'),'utf8'))
for (const { name,split,file,take } of pages) {
  const { features,metadata }=JSON.parse(await readFile(file,'utf8'))
  for (const feature of features.slice(0,take)) {
    if (ids.has(feature.id)) continue
    ids.add(feature.id)
    const profile=rasterize(feature,metadata.transform)
    if (!profile || shapes.has(profile.heights)) continue
    shapes.add(profile.heights)
    const rows=split==='train' ? train : validation
    rows.push({ ...profile,id:feature.id,region:name,
      source:'https://archive.3dbag.nl/v20250903/api/features/collections/pand/items/'+feature.id })
  }
}
await writeFile(output,JSON.stringify({ side,version:'2025.09.03',
  credit:'© 3DBAG by tudelft3d and 3DGI',license:'https://docs.3dbag.nl/en/copyright/',
  changes:'Roof and ground surfaces aligned, scaled and rasterized into block heightfields.',
  train,validation })+'\n')
for (const [split,rows] of Object.entries({train,validation})) {
  const counts=Object.groupBy(rows,row=>row.region)
  console.log(split,rows.length,Object.fromEntries(Object.entries(counts).map(([region,examples])=>[region,examples.length])))
}

function rasterize ({ CityObjects,vertices,id },{ scale }) {
  const attrs=CityObjects[id]?.attributes
  if (!attrs || attrs.b3_is_glas_dak) return
  const shape=orient(cityFaces({CityObjects,vertices},scale),long=>Math.min(1.55,(side-4)/long))
  if (!shape) return
  const { floor,top }=shape
  const heights=Buffer.alloc(side*side)
  let cells=0, missing=0
  for (let z=0;z<side;z++) for (let x=0;x<side;x++) {
    const u=x-(side-1)/2, v=z-(side-1)/2
    if (!floor.some(face=>contains(face,u,v))) continue
    const h=Math.max(0,...top.filter(({ rings })=>contains(rings,u,v)).map(({ height })=>height(u,v)))
    if (h<2 || h>40) { missing++; continue }
    heights[z*side+x]=Math.max(3,Math.round(h))
    cells++
  }
  if (cells<60 || missing>cells*.035) return
  const roof=attrs.b3_dak_type || 'unknown'
  const type=roof.includes('slanted') ? 'pitched' : 'flat'
  return { heights:heights.toString('hex'),type,roof,year:attrs.oorspronkelijkbouwjaar || null }
}
