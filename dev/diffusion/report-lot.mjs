// Score the EMA sample files independently from the network, before the
// reviewer sees them. Keep a record for each seed as well as aggregates.
import { readFile,writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { gunzipSync,gzipSync } from 'node:zlib'
import { lotSize } from '../../schematics/lot-roles.js'
import { measureLot } from './lot-metrics.mjs'

const [folder]=process.argv.slice(2)
if (!folder) throw Error('Usage: node dev/diffusion/report-lot.mjs <sample folder>')
const settings=JSON.parse(await readFile(join(folder,'samples.json')))
const bytes=gunzipSync(await readFile(join(folder,'raw.bin.gz')))
const {records,modes,parameters,step}=settings
if (bytes.length!==records.length*modes.length*lotSize || modes[0]!=='original') throw Error('Incorrect sample file')
const sample=i=>bytes.subarray(i*lotSize,(i+1)*lotSize)
const stats={},totals={},clean=[]
console.log(parameters,'parameters, step',step,'EMA',settings.ema)
for (const [j,mode] of modes.entries()) {
  const rows=stats[mode]=records.map(({seed,entry},i)=>{
    const {grid,stats}=measureLot(sample(j*records.length+i),mode,entry,sample(i))
    clean.push(grid)
    return {seed,...stats}
  })
  const sum=key=>rows.reduce((n,row)=>n+Number(row[key]),0)
  const mean=key=>+(sum(key)/rows.length).toFixed(4)
  const summary=totals[mode]={n:rows.length,raw:sum('raw'),floating:sum('floating'),removed:sum('removed'),
    symmetry:mean('symmetry'),allReachable:sum('allReachable'),doors:sum('doors'),accessible:sum('accessible')}
  if (mode!=='whole') Object.assign(summary,{occupancy:mean('occupancy'),material:mean('material'),enclosed:sum('enclosed')})
  console.log(mode,JSON.stringify(summary))
}
if (['invent','custom'].includes(settings.generator)) {
  const bare=gunzipSync(await readFile(join(folder,'bare.bin.gz')))
  if (bare.length!==records.length*lotSize) throw Error('Incomplete bare examples')
  clean.push(bare)
}
const report={...settings,totals,stats}
await writeFile(join(folder,'report.json'),JSON.stringify(report,null,2)+'\n')
const metadata=Buffer.from(JSON.stringify(report)+'\n')
await writeFile(join(folder,'examples.bin'),gzipSync(Buffer.concat([metadata,...clean]),{level:9}))
