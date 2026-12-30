// Assemble the case log from immutable EMA reports and the visual notes
// written after examining each pair of contact sheets. No training loss.
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const [root,out,chart]=process.argv.slice(2)
if (!out) throw Error('Usage: node dev/diffusion/checkpoint-log.mjs <experiment root> <runs.md> [scores.json]')
const points={}
const notes=JSON.parse(await readFile(new URL('./review-notes.json',import.meta.url)))
const json=async (...parts)=>JSON.parse(await readFile(join(root,...parts)))
const num=n=>Number(n).toLocaleString('en-US')
const pct=n=>(100*n).toFixed(1)+'%'
const models={
  mixedv:'397k with inventions and varied floors',
  '10v':'10M with varied floors',
  '20v':'20M with varied floors',
  '30v':'30M with varied floors',
  varied:'397k with varied floors',
  neutral:'397k with varied floors, no vertical cycle',
  uncued:'397k with even floors, no vertical cycle'
}
const groups=new Map()
for (const [id,note] of Object.entries(notes)) {
  const report=await json('reports',id,'report.json')
  const {step,network,records,ema,passes,temperature,airBias}=report
  assert.equal(id,network+'-'+step)
  assert.deepEqual([records.length,ema,passes,temperature,airBias],[6,.998,12,.6,1])
  if (!groups.has(network)) groups.set(network,[])
  const scores=await json('scale-'+network,'scores-'+step+'.json')
  assert.equal(scores.seeds.length,384)
  assert.equal(scores.step,step)
  assert.equal(scores.parameters,report.parameters)
  assert.deepEqual(scores.seeds.slice(0,6),records.map(r=>r.seed))
  let changed
  try {
    changed=await json('scale-'+network,'floors-scores-'+step+'.json')
  } catch (error) {
    if (error.code!=='ENOENT') throw error
  }
  if (changed) {
    for (const key of ['step','parameters','seeds','fresh','orientations','ema','seed']) {
      assert.deepEqual(changed[key],scores[key])
    }
  }
  groups.get(network).push({report,note,f1:scores.scores.details.f1,changed:changed?.scores.details.f1})
  if (changed && ['10','10v','20v','30v','varied','mixedv'].includes(network)) {
    const stepData=points[step]??={}
    stepData[network]={plan:scores.scores.details.f1,floors:changed.scores.details.f1}
  }
}
const lines=[
  '# Cinderwild voxel training log',
  '',
  '[Inspect the recorded samples](/schematics/?checkpoints=latest) · [Read the experiment](/blog/building-houses/#full-lot) · [Reproduce the runs](./methods.md#full-lot)',
  '',
  'Every 5,000 updates we freeze the moving average of the weights and render the same six unseen lots. Each starts from the same random draws across models. Choose a time in the tables to turn the houses together. The first checkpoint opens against the procedural target. Later checkpoints open against the previous one.',
  '',
  '## Reading the tables',
  '',
  '- **Edit F1** measures exact block changes across 384 unseen houses in their original orientation. One prediction per house, all cells hidden, with a bare shell for guidance. We pool the counts before calculating F1.',
  '- **Varied floors** uses the same 384 plans and seeds. We rebuild both the shell and the target with different floor heights. Twenty single-storey controls happen to stay the same height. Compare models down a column using the same set of houses.',
  '- **Removed** counts unsupported blocks discarded across six sampled lots. In a redraw, known blocks stay fixed. **Mirror** averages the better of two roof height reflections. An intentional wing can lower it.',
  '- **Entry** and **room** count how many of six sampled houses pass. We check a framed doorway reachable from the lot edge and test for holes after plugging that doorway. These checks are independent. Blank lots have no planned entrance, so their door detector can miss a door or mistake a hole for one.',
  '- **Sampling** uses 12 passes, temperature 0.60, air bias +1, FP32 arithmetic and no shell protection. The model can erase walls. All tasks use the same six seeds. The comments come from inspecting the renders.',
  ''
]
function table (heads,rows) {
  const line=cells=>'| '+cells.join(' | ')+' |'
  lines.push(line(heads),line(heads.map((_,i)=>i?'---:':'---')),...rows.map(line),'')
}
if (groups.has('10') && groups.has('10v')) {
  const matched=[]
  for (const b of groups.get('10v').slice().sort((a,b)=>a.report.step-b.report.step)) {
    const {step,parameters,records}=b.report
    const a=groups.get('10').find(x=>x.report.step===step)
    if (!a || a.changed===undefined || b.changed===undefined) continue
    assert.equal(a.report.parameters,parameters)
    assert.deepEqual(a.report.records,records)
    const turn=test=>'['+(step/1000)+'k](/schematics/?checkpoints=10v&step='+step+
      '&task=details&seed=lot-1&against=10&test='+test+')'
    matched.push([turn('plan'),pct(a.f1),pct(b.f1),turn('floors'),pct(a.changed),pct(b.changed)])
  }
  if (matched.length) {
    lines.push('## Is the model following the floors?', '',
      'The 10M runs share the same plans and sequence of rotations and mirrors. Only the floor heights in the generated training pairs change. Follow a step to compare finishes on one shell. The varied model is on the left. The scores measure edits across all 384 houses in each test.', '')
    table(['Even test','Even training','Varied training','Varied test','Even training','Varied training'],matched)
  }
}
const sizes=['varied','10v','20v','30v'].filter(id=>groups.has(id))
if (sizes.length>1) {
  lines.push('## Does a larger network follow moved floors?', '',
    'Each cell is edit F1 on the same 384 houses with varied heights. Open a score to compare the same sample with the model one column to its left. The first column compares with the builder. A dash means no reviewed sample yet.', '',
    'These models use the same sequence of training houses. The three large models differ in their attention layers. The small model also changes the local convolution layers and was resumed after a longer validation at 5k, so its later random masks differ.', '')
  const steps=[...new Set(sizes.flatMap(id=>groups.get(id).map(item=>item.report.step)))].sort((a,b)=>a-b)
  table(['Updates',...sizes.map(id=>id==='varied' ? '397k' : id.slice(0,-1)+'M')],
    steps.map(step=>[num(step),...sizes.map((id,i)=>{
      const row=groups.get(id).find(item=>item.report.step===step)
      if (!row?.changed) return '—'
      const previous=i && groups.get(sizes[i-1]).find(item=>item.report.step===step)
      if (previous) assert.deepEqual(previous.report.records,row.report.records)
      const against=previous?.changed ? sizes[i-1] : 'original'
      return '['+pct(row.changed)+'](/schematics/?checkpoints='+id+'&test=floors&step='+step+
        '&task=details&seed=lot-1&against='+against+')'
    })]))
}
if (groups.has('mixedv')) {
  const rows=[]
  let seeds
  for (const [id,name] of [['attention','Plans, even'],['mixed','Mix, even'],['varied','Plans, varied'],['mixedv','Mix, varied']]) {
    const fixed=await json('scale-'+id,'invent-scores-5000.json')
    const changed=await json('scale-'+id,'custom-scores-5000.json')
    const run=await json('reports','all-'+id+'-custom','report.json')
    const t=run.totals.details
    seeds ??= fixed.seeds
    for (const s of [fixed,changed]) {
      assert.deepEqual(s.seeds,seeds)
      assert.deepEqual([s.parameters,s.step,s.seeds.length,s.fresh],[396882,5000,384,run.data])
    }
    assert.deepEqual([run.network,run.step,run.passes,t.n],[id,5000,12,384])
    const score=(s,test)=>'['+pct(s.scores.details.f1)+'](/schematics/?checkpoints='+id+
      '&test='+test+'&step=5000&task=details&seed=hold-2&against='+
      ({mixedv:'varied',mixed:'attention',varied:'attention'}[id] || 'original')+')'
    rows.push([name,score(fixed,'invent'),score(changed,'custom'),num(t.removed),num(t.allReachable),num(t.enclosed)])
  }
  lines.push('## Does training on Custom roofs help?', '',
    'Four 397k runs at 5k. The mix replaces 3,910 plans with tag-driven inventions. Open the edit scores to inspect the same held-out roofs on even or varied floors. Here the sampled counts cover all 384 inventions on varied floors. Each sample gets 12 passes.', '')
  table(['Training','Even test','Varied test','Removed','Entry','Room'],rows)
  const transfer=[]
  for (const pair of groups.get('mixedv').slice().sort((a,b)=>a.report.step-b.report.step)) {
    const {step}=pair.report
    const plan=groups.get('varied').find(s=>s.report.step===step)
    if (!plan) continue
    const row=[num(step)]
    for (const test of ['floors','custom','invent']) {
      let order
      for (const {report} of [plan,pair]) {
        const {network,data,parameters}=report
        const score=await json('scale-'+network,test+'-scores-'+step+'.json')
        assert.deepEqual([score.parameters,score.step,score.fresh],[parameters,step,data])
        order??=score.seeds
        assert.deepEqual(score.seeds,order)
        assert.equal(order.length,384)
        if (test!=='floors') assert.deepEqual(order,seeds)
        if (test==='custom') points[step][network].custom=score.scores.details.f1
        const seed=test==='floors' ? 'lot-1' : 'hold-2'
        const against=network==='mixedv' ? 'varied' : 'original'
        row.push('['+pct(score.scores.details.f1)+'](/schematics/?checkpoints='+network+
          '&test='+test+'&step='+step+'&task=details&seed='+seed+'&against='+against+')')
      }
    }
    transfer.push(row)
  }
  if (transfer.length>1) {
    lines.push('### Is the mix helping as training continues?', '',
      'Both 397k networks train on varied floors. The mix replaces half the house plans with tag-driven inventions. For each test set the first score is plan training and the second is the mix. The last set keeps six-block storeys. A mix score opens both predictions at the same step.', '')
    table(['Updates','Plans','Mix','Custom','Mix','Even Custom','Mix'],transfer)
  }
  const finals=[]
  for (const [id,name,against] of [['varied','397k plans','original'],['mixedv','397k mix','varied'],
    ['10','10M even','original'],['10v','10M varied','10'],['20v','20M varied','10v'],['30v','30M varied','20v']]) {
    if (!groups.get(id)?.some(item=>item.report.step===50000)) continue
    let result
    try {
      result=await json('reports','final-'+id+'-custom','report.json')
    } catch (error) {
      // The 384-house Custom sampling job can finish after the six
      // review lots. Only a pending report may be omitted.
      if (error.code==='ENOENT') continue
      throw error
    }
    const scored=await json('scale-'+id,'custom-scores-50000.json')
    const t=result.totals.details
    assert.deepEqual([result.network,result.step,result.passes,result.generator,t.n],[id,50000,12,'custom',384])
    assert.deepEqual([scored.parameters,scored.step,scored.fresh],[result.parameters,result.step,result.data])
    assert.deepEqual(scored.seeds,seeds)
    assert.deepEqual(result.records.map(record=>record.seed),seeds)
    const link='['+name+'](/schematics/?checkpoints='+id+'&test=custom&step=50000&task=details&seed=hold-2&against='+against+')'
    finals.push([link,pct(scored.scores.details.f1),num(t.removed),num(t.allReachable),num(t.enclosed)])
  }
  if (finals.length) {
    lines.push('### Do longer runs transfer to new roofs?', '',
      'All 384 Custom test houses with varied floors at 50,000 updates. The 10M even run saw six-block storeys. The other runs varied the heights. We measured edits before sampling, then counted loose blocks, walkable entrances and enclosed rooms after 12 passes.', '')
    table(['Run','Edit F1','Removed','Entry','Room'],finals)
  }
}
for (const [network,items] of groups) {
  items.sort((a,b)=>a.report.step-b.report.step)
  const first=items[0].report
  const open=(step,task,i=4,floors=false)=>{
    const params=new URLSearchParams({checkpoints:network,step,task,seed:first.records[i].seed,
      against:step===first.step ? 'original' : 'previous'})
    if (floors) params.set('test','floors')
    return '['+(step/1000)+'k](/schematics/?'+params+')'
  }
  const stream={'fresh-cinderwild-v1':'six-block floors','fresh-varied-v1':'varied floor heights',
    'invent-varied-v1':'varied floor heights on both plans and Custom roof maps'}[first.data]
  assert.ok(stream)
  lines.push('## '+(models[network] || network+'M run'),'',
    num(first.parameters)+' trainable parameters. Two fresh examples per update, '+num(items.at(-1).report.step*2)+
    ' so far. The generated house examples use '+stream+'. EMA 0.998 after the initial running average.','')
  for (const {report} of items) {
    for (const key of ['parameters','data','records','orientations']) assert.deepEqual(report[key],first[key])
  }
  const variations=items.filter(item=>item.changed!==undefined)
  if (variations.length) {
    lines.push('### Moving the floors','',
      'Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.','')
    table(['Step','Even floors','Varied floors'],variations.map(({report,f1,changed})=>
      [open(report.step,'details',1,true),pct(f1),pct(changed)]))
  }
  for (const [task,label] of [['details','Given a bare shell'],['whole','From an empty lot'],
    ['roof','Redraw the roof'],['wing','Redraw one side']]) {
    const paired=task==='details',free=task==='whole'
    lines.push('### '+label,'')
    table(['Step',...(paired?['Edit F1']:[]),'Removed','Mirror','Entry',...(free?[]:['Room'])],items.map(({report,f1})=>{
      const t=report.totals[task]
      assert.equal(t.n,6)
      return [open(report.step,task),...(paired?[pct(f1)]:[]),num(t.removed),pct(t.symmetry),
        t.allReachable+'/6',...(free?[]:[t.enclosed+'/6'])]
    }))
  }
  lines.push('### What changed in the pictures','')
  for (const {report,note} of items) lines.push('- '+open(report.step,'details')+' — '+note)
  lines.push('')
}
lines.push('## The smaller controls','',
  'The 5k controls used the same training stream, batch order, mask schedule and 12-pass samples. The upright control kept all houses facing their original direction. Local gates preserve the attention model’s parameter count but omit communication between its 48 coarse tokens. The plain convolution model omits that block entirely.','')
const controls=[]
for (const [id,name] of [['conv','Conv'],['local','Local'],['attention','Attention'],['upright','Upright'],['10','10M']]) {
  const {scores}=await json('scale-'+id,'scores-5000.json')
  const {totals:{details,whole}}=await json('reports',id+'-5000','report.json')
  controls.push(['['+name+'](/schematics/?checkpoints='+id+'&step=5000&task=details&seed=lot-4&against=original)',
    pct(scores.details.f1),pct(scores.reoriented.f1),details.allReachable+'/6',details.enclosed+'/6',whole.allReachable+'/6'])
}
table(['Run','Upright','Other 7','Entry','Room','Free entry'],controls)
lines.push('The first two columns of scores show edit F1 on the 384 houses first as built, then pooled over their other seven rotations and reflections. The next two refer to the six shell samples. The final column covers blank lots. All five runs still produced broken buildings from scratch at this point.','',
  'We held out whole houses before training. No exact occupied bare or finished shape in the test set appeared among the 100,000 training examples, including horizontal translations, rotations and reflections.','',
  'The house plans derive from [© 3DBAG by tudelft3d and 3DGI](https://docs.3dbag.nl/en/copyright/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cinderwild groups roof dimensions, generates block examples and renders the outputs.','')
await writeFile(out,lines.join('\n'))
if (chart) await writeFile(chart,JSON.stringify(points)+'\n')
console.log('Reviewed',Object.keys(notes).length,'EMA checkpoints.')
