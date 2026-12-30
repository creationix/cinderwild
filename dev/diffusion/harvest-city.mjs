import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

const endpoint='https://archive.3dbag.nl/v20250903/api/features/collections/pand/items'
const regions=[
  { name:'delft', bbox:[84500,446650,85250,447650], split:'train' },
  { name:'amsterdam', bbox:[120750,486750,121350,487550], split:'train' },
  { name:'utrecht', bbox:[136200,455550,137000,456400], split:'train' },
  { name:'the-hague', bbox:[82300,455300,83000,456050], split:'train' },
  { name:'giethoorn', bbox:[201400,522150,203100,524000], split:'train' },
  { name:'leiden', bbox:[93400,463400,94350,464200], split:'validation' }
]
const [dir,config,bound]=process.argv.slice(2)
if (!dir) throw Error('Usage: node dev/diffusion/harvest-city.mjs <output dir> [regions.json] [max buildings per region]')
const max=Number(bound ?? '400')
if (!Number.isInteger(max) || max<1) throw Error('The per-region limit must be a positive integer.')
const locations=config && config!=='-' ? JSON.parse(await readFile(config,'utf8')) : regions
const manifest=[]
for (const { name,bbox,split } of locations) {
  if (!/^[a-z0-9-]+$/.test(name) || !bbox || bbox.length!==4 || !bbox.every(Number.isFinite) || !['train','validation'].includes(split))
    throw Error('Each region needs a name, four RD coordinates, and train or validation split.')
  const cache=join(dir,'raw',name+'-'+bbox.join('_')+'-'+max)
  await mkdir(cache,{recursive:true})
  let next=endpoint+'?bbox='+bbox.join(',')+'&limit='+Math.min(100,max)
  let total=0
  for (let page=1; next && total<max; page++) {
    const file=join(cache,page+'.json')
    const source=next
    const data=await loadPage(source,file)
    if (data.features?.length===0) break
    if (!Array.isArray(data.features) || !data.metadata?.transform) throw Error('Expected a CityJSON feature page.')
    manifest.push({ name,split,file,source,take:Math.min(data.features.length,max-total) })
    total+=data.features.length
    next=data.links?.find(link=>link.rel==='next')?.href
    if (next && !next.startsWith(endpoint+'?')) throw Error('Unexpected 3DBAG pagination URL.')
  }
  console.log(name,Math.min(total,max),'of the buildings returned')
}
await writeFile(join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')

async function loadPage (source,file) {
  try { return JSON.parse(await readFile(file,'utf8')) }
  catch (error) { if (error.code!=='ENOENT') throw error }
  for (let attempt=0; attempt<3; attempt++) {
    await pause(500)
    try {
      const response=await fetch(source,{ signal:AbortSignal.timeout(45000) })
      if (!response.ok) throw Error('3DBAG returned HTTP '+response.status)
      const body=await response.text(), data=JSON.parse(body)
      await writeFile(file+'.tmp',body)
      await rename(file+'.tmp',file)
      return data
    } catch (error) {
      if (attempt===2) throw error
      await pause(2000*(attempt+1))
    }
  }
}
