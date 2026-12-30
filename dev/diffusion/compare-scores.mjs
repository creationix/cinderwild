// Re-sample whole held-out houses in matched pairs. A doorway seen from
// seven new angles still counts as a single house in the bootstrap.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {seededRandom} from '../../libs/noise.js'

const [root,out,step='5000',...chosen]=process.argv.slice(2)
if (!out || !/^\d+$/.test(step)) throw Error('Usage: node dev/diffusion/compare-scores.mjs <runs> <out.json> [step] [run IDs...]')
const test=['--invent','--floors','--custom','--tiered'].includes(chosen[0]) ? chosen.shift().slice(2) : 'plan'
const ids=chosen.length ? chosen : ['conv','upright','local','attention','10']
const streams={stairs:'fresh-varied-v1',mixed:'invent-mix-v1',varied:'fresh-varied-v1',neutral:'fresh-varied-v1','10v':'fresh-varied-v1',
  '20v':'fresh-varied-v1','30v':'fresh-varied-v1',mixedv:'invent-varied-v1'}
const data={}, scores={}
for (const id of ids) {
  const prefix=(test==='plan' ? '' : test+'-')+'scores-'
  const run=data[id]=JSON.parse(await readFile(join(root,'scale-'+id,prefix+step+'.json')))
  for (const key of ['step','seed','batch','ema','seeds']) assert.deepEqual(run[key],data[ids[0]][key],key)
  assert.equal(run.fresh,streams[id] || 'fresh-cinderwild-v1')
  assert.equal(run.floor_cycle??true,!['uncued','neutral'].includes(id))
  assert.equal(run.stair_weight??1,id==='stairs' ? 8 : 1)
  assert.equal(run.step,+step)
  assert.equal(run.seeds.length,test==='tiered'?64:384)
  if (test==='tiered') assert.ok(run.seeds.every(seed=>/^hip-\d+$/.test(seed)))
  assert.equal(run.orientations,id==='upright'?1:8)
  assert.ok(run.fresh)
  assert.equal(run.small || String(run.size),['upright','mixed','mixedv','varied','uncued','neutral','stairs'].includes(id)?'attention':id.replace(/v$/,''))
  scores[id]={parameters:run.parameters,poses:run.orientations,...run.scores}
}
if (data.upright && data.attention) assert.equal(data.upright.parameters,data.attention.parameters)
if (data.local && data.attention) assert.equal(data.local.parameters,data.attention.parameters)
for (const id of [...Object.keys(streams),'uncued']) {
  const control=id.endsWith('v') ? data[id.slice(0,-1)] : data.attention
  if (data[id] && control) assert.equal(data[id].parameters,control.parameters)
}
const rng=seededRandom('paired-holdout-v1'),samples=5000
const n=data[ids[0]].seeds.length
const scale=(a,b)=>(a/b)*100
const round=x=>+x.toFixed(3)
function delta (a,b,key) {
  const edit=key==='details' || key==='reoriented'
  const fold=rows=>rows.map(([intersection,union,,,correct,changed,required])=>
    edit ? [2*correct,changed+required] : [intersection,union])
  const x=fold(a.counts[key]),y=fold(b.counts[key])
  assert.equal(x.length,n);assert.equal(y.length,n)
  const values=[]
  for (let k=0;k<samples;k++) {
    let xn=0,xd=0,yn=0,yd=0
    for (let i=0;i<n;i++) {
      const pos=Math.floor(rng(k,i,501)*n)
      xn+=x[pos][0]; xd+=x[pos][1]
      yn+=y[pos][0]; yd+=y[pos][1]
    }
    values.push(scale(yn,yd)-scale(xn,xd))
  }
  values.sort((l,r)=>l-r)
  const metric=edit ? 'f1' : 'iou'
  return {metric,change:round(100*(b.scores[key][metric]-a.scores[key][metric])),
    lower:round(values[Math.floor(samples*.025)]),upper:round(values[Math.floor(samples*.975)])}
}
const pairs=[['conv','attention'],['local','attention'],['upright','attention'],
  ['attention','10'],['10','20'],['20','30'],['10','30'],['attention','mixed'],['attention','varied'],['10','10v'],
  ['varied','mixedv'],['mixed','mixedv'],['attention','mixedv'],
  ['10v','20v'],['20v','30v'],['10v','30v'],['varied','20v'],['varied','30v'],
  ['attention','uncued'],['varied','neutral'],['uncued','neutral'],['varied','stairs'],['varied','10v']]
const effects={}
for (const [first,next] of pairs) {
  const a=data[first],b=data[next]
  if (!a || !b) continue
  const comparison=first+' → '+next
  effects[comparison]={}
  for (const key of Object.keys(a.scores)) {
    if (!b.scores[key]) continue
    const value=effects[comparison][key]=delta(a,b,key)
    console.log(comparison,key,value.metric,value.change,'pp',value.lower,'to',value.upper)
  }
}
const {batch,fresh,ema,seed}=data[ids[0]]
const report={houses:n,updates:+step,batch,fresh,ema,seed,scores,effects,
  test,streams:Object.fromEntries(ids.map(id=>[id,data[id].fresh])),
  uncertainty:'Paired 95% percentile intervals in points over '+samples+' house bootstraps. Single training seed.'}
await writeFile(out,JSON.stringify(report,null,2)+'\n')
