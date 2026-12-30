// A true elevation through the back wall, one square per voxel. All three
// drawings in a row share their extent, palette and floor marks.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { designHouse } from '../../schematics/house-geometry.js'
import { keyOf } from '../../schematics/format.js'
import { rises } from '../../schematics/storeys.js'
import { elevations } from './elevations.mjs'
import { loadReport } from './lot-photo.mjs'

const [root,path,first='attention',next='varied',name='floor-check.json']=process.argv.slice(2)
if (!path) throw Error('Usage: node dev/diffusion/post-floors.mjs <root> <output.png> [baseline] [varied run] [scores.json]')
const {multi,models}=JSON.parse(await readFile(join(root,name)))
const folders=[first,next].map(id=>join(root,'reports','floors-'+id+'-'+models[id].step))
const [a,b]=await Promise.all(folders.map(loadReport))
for (const key of ['records','step','parameters','passes','airBias','temperature','ema'])
  assert.deepEqual(a.meta[key],b.meta[key],key)
assert.equal(a.meta.generator,'floors')
assert.equal(a.meta.network,first)
assert.equal(b.meta.network,next)
const plots=[]
for (let i=0;i<6;i++) {
  const {seed,wing,prompt,levels}=a.meta.records[i]
  if (levels.length<3) continue
  const {main}=designHouse(prompt,seed,1.45,{wing},'varied')
  const {left,right,back}=main.walls, cols=right-left+1,rows=levels.at(-1)+1
  assert.ok(a.cells('original',i).equals(b.cells('original',i)))
  const title=rises(levels).join(' / ')
  const cells=[a.cells('original',i),a.cells('details',i),b.cells('details',i)]
  plots.push({title,seed,rows,cols,levels,sets:cells.map(grid=>Array.from({length:rows*cols},(_,j)=>
    grid[keyOf(left+j%cols,rows-1-Math.floor(j/cols),back)]))})
}
assert.equal(plots.length,3)
const {parameters,step,passes}=a.meta
const measure=(label,key)=>[label,...[first,next].map(id=>models[id].sum[key].rate)]
await elevations(path,{
  title:'Can the windows follow the floor?',parameters,step,plots,
  method:'Same test shells · '+passes+' passes',
  scope:'Changed wall positions across '+multi+' unseen multi-storey plans',
  measures:[
    measure('Glass at new window positions','newWindows'),
    measure('Glass at obsolete positions ↓','oldWindows'),
    measure('Beams at new floor heights','newBands')
  ],
  note:'Same plans, masks and random draws. Three examples shown. Unsupported blocks removed. No shell protection.'
})
