// Plot the first house in the slab test. Only the middle floor moved.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {rises} from '../../schematics/storeys.js'
import {elevations,palette} from './elevations.mjs'

const [path,first,second,article]=process.argv.slice(2)
if (!second) throw Error('Usage: node dev/diffusion/post-slabs.mjs <out.png> <fixed.json> <varied.json> [article directory]')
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
// The article toggles between the two observed walls, with no interpolation.
// Keep the elevations inline with the text even when scripting is disabled.
if (article) {
  assert.equal(step,50000)
  assert.equal(parameters,9995490)
  assert.ok(a.ema && !a.sampling)
  assert.deepEqual(plots.map(p=>p.levels),[[0,5,12,18],[0,8,12,18]])
  for (const {cols,rows,levels,sets,seed} of plots) {
    assert.equal(seed,'lot-1')
    const width=cols+4, y=rows-levels[1]-.5
    const svg=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${2*width} ${rows}">`]
    for (const [i,wall] of sets.slice(1).entries()) {
      const paths=new Map()
      for (let j=0;j<wall.length;) {
        const role=wall[j], x=j%cols
        let n=1
        while (x+n<cols && wall[j+n]===role) n++
        paths.set(role,(paths.get(role)||'')+`M${x} ${Math.floor(j/cols)+.5}h${n}`)
        j+=n
      }
      svg.push(`<g transform="translate(${i*width+2})" fill="none">`)
      for (const [role,d] of paths) svg.push(`<path stroke="${palette[role]}" d="${d}"/>`)
      const grid=Array.from({length:cols-1},(_,x)=>`M${x+1} 0v${rows}`).join('')+
        Array.from({length:rows-1},(_,y)=>`M0 ${y+1}h${cols}`).join('')
      svg.push(`<path stroke="#110d29" stroke-width=".07" d="${grid}"/>`,
        `<path fill="#ffd166" d="M-1.8 ${y-1}l1.55 1-1.55 1zM${cols+1.8} ${y-1}l-1.55 1 1.55 1z"/></g>`)
    }
    await writeFile(`${article}/floor-${levels[1]}.svg`,svg.join('\n')+'\n</svg>\n')
  }
}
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
