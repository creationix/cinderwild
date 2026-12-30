// Plot the first house in the slab test. Only the middle floor moved.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {rises} from '../../schematics/storeys.js'
import {elevations} from './elevations.mjs'

const [path,first,second]=process.argv.slice(2)
if (!second) throw Error('Usage: node dev/diffusion/post-slabs.mjs <out.png> <fixed.json> <varied.json>')
const [a,b]=await Promise.all([first,second].map(async file=>JSON.parse(await readFile(file))))
for (const key of ['step','parameters','ema','seed']) assert.equal(a[key],b[key])
assert.deepEqual(a.sampling,b.sampling)
assert.equal(a.fresh,'fresh-cinderwild-v1')
assert.equal(b.fresh,'fresh-varied-v1')
assert.deepEqual(a.rows.map(row=>row.seed),b.rows.map(row=>row.seed))
// The headline rate weights each pane equally. Also count each plan
// once, so a few long walls cannot obscure losses on smaller houses.
const sum=values=>values.reduce((total,n)=>total+n,0)
const plans={more:0,fewer:0,tied:0}
for (const [i,{windows}] of a.rows.entries()) {
  const other=b.rows[i].windows
  assert.equal(sum(windows),sum(other))
  const gain=other[0]-windows[0]
  plans[gain>0 ? 'more' : gain<0 ? 'fewer' : 'tied']++
}
console.log('Window changes correct with varied training',plans)
assert.equal(a.examples.length,2)
const plots=a.examples.map(({seed,levels,original,predicted},i)=>{
  const other=b.examples[i]
  assert.deepEqual({seed,levels,original},{seed:other.seed,levels:other.levels,original:other.original})
  const rows=original.length,cols=original[0].length
  return {seed,title:rises(levels).join(' / '),rows,cols,levels,
    sets:[original,predicted,other.predicted].map(grid=>grid.flat())}
})
const {parameters,step}=a
const methods={posterior:'Random reveal',confident:'Confident first',revise:'Revision'}
const measure=(label,key)=>{
  assert.equal(a.totals[key].cells,b.totals[key].cells)
  return [label,a.totals[key].rate,b.totals[key].rate]
}
await elevations(path,{
  title:'Same roof. Same walls. Move one floor.',parameters,step,plots,
  method:a.sampling ? a.sampling.passes+' passes · WebAssembly · '+methods[a.sampling.sampler] : 'One prediction per shell',
  scope:'Glass and beams · '+a.rows.length+' paired test houses',
  measures:[
    measure('Glass follows the floor','windows'),
    measure('Beam follows the floor','beams'),
    ['Share of glass placed correctly',a.totals.glass.precision,b.totals.glass.precision]
  ],
  note:'Gold ticks mark floors. Only interior planks moved. The first two scores use positions where the target changes.'
})
