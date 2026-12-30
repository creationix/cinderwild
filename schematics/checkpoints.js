// Checkpoints are sampled on the training machine. Load the six small
// role grids for the chosen run only, with no need for its large weights.
import { lotSize,lotTokens,palette } from './lot-roles.js'
import { lotRows,lotSource,housePair } from './lot-sampler.js'
import { designHouse } from './house-geometry.js'
import { houseStyles } from './build-house.js'
import { surfaceSource } from './build-field.js'
import { rises } from './storeys.js'

const models={
  pilot:'281k · Original pilot',conv:'281k · Convolutions',local:'397k · Local gates',
  upright:'397k · Attention, no transforms',attention:'397k · Attention',
  mixed:'397k · Inventions, even floors',mixedv:'397k · Inventions, varied floors',
  varied:'397k · Varied floor heights',stairs:'397k · Stair training ×8',
  uncued:'397k · Even floors, no cycle',neutral:'397k · Varied floors, no cycle',
  '10v':'10M · Attention · Varied floors',10:'10M · Attention · Even floors',
  '20v':'20M · Attention · Varied floors','30v':'30M · Attention · Varied floors',
  20:'20M · Attention · Even floors',30:'30M · Attention · Even floors'
}
const short={pilot:'Pilot',conv:'Conv',local:'Local',upright:'Upright',attention:'397k',mixed:'Mix',mixedv:'Varied mix',stairs:'Stairs ×8',varied:'Varied',uncued:'Even, no cycle',neutral:'Varied, no cycle','10v':'10M varied','20v':'20M varied','30v':'30M varied',10:'10M',20:'20M',30:'30M'}
const isInvention=set=>set==='invent' || set==='custom'
const names={original:'Procedural',details:'With shell',whole:'From scratch',roof:'New roof',wing:'New side',bare:'Bare shell'}
const tones=['clay','slate','jade','straw','clay','slate']
const percent=n=>Math.round(n*100)+'%'
const formatStep=n=>n/1000+'k'
const get=id=>document.getElementById('report-'+id)
const cache=new Map()

async function file (name) {
  const response=await fetch(new URL('./checkpoints/'+name,import.meta.url))
  if (!response.ok) throw Error('Could not load the comparison. Try again when online.')
  return response
}

export function decodeReport (data,network,step,set='plan') {
  const start=data.indexOf(10)+1
  if (!start || start>65536) throw Error('Invalid checkpoint header.')
  const meta=JSON.parse(new TextDecoder().decode(data.subarray(0,start)))
  const {records,modes}=meta
  const stored=isInvention(set) ? [...modes,'bare'] : modes
  if ((meta.generator || 'plan')!==set || meta.network!==network || meta.step!==step || records.length!==6 ||
      modes.join()!=='original,details,whole,roof,wing' ||
      data.length!==start+lotSize*stored.length*records.length)
    throw Error('Unexpected checkpoint format.')
  return (mode,i)=>{
    if (!records[i]) throw Error('Unknown checkpoint seed.')
    const {seed,prompt,wing}=records[i]
    const materials=palette(houseStyles[tones[i]])
    if (mode==='bare' && !isInvention(set)) {
      const {bare}=housePair(designHouse(prompt,seed,1.45,{wing},records[i].heights))
      return {blocks:lotRows(lotTokens(bare),materials),meta}
    }
    const index=stored.indexOf(mode)
    if (index<0) throw Error('Missing checkpoint task.')
    const pos=start+lotSize*(index*records.length+i)
    const cells=data.subarray(pos,pos+lotSize)
    const stats=meta.stats[mode]?.[i]
    if (cells.some(n=>n>=materials.length)) throw Error('Invalid checkpoint sample.')
    if (mode==='bare') return {blocks:lotRows(cells,materials),meta}
    if (stats?.seed!==seed) throw Error('Invalid checkpoint sample.')
    return {blocks:lotRows(cells,materials),stats,total:meta.totals[mode],meta}
  }
}

function load (network,step,set) {
  const key=(set==='plan' ? '' : set+'-')+network+'-'+step
  if (!cache.has(key)) {
    if (cache.size>=2) cache.delete(cache.keys().next().value)
    const pending=file(key+'.bin').then(async response=>{
      const body=response.body.pipeThrough(new DecompressionStream('gzip'))
      return decodeReport(new Uint8Array(await new Response(body).arrayBuffer()),network,step,set)
    })
    cache.set(key,pending)
    pending.catch(()=>{ if (cache.get(key)===pending) cache.delete(key) })
  }
  return cache.get(key)
}

function scores (a,b) {
  const table=get('stats')
  table.replaceChildren()
  const row=(text,read)=>{
    const tr=table.insertRow()
    const heading=document.createElement('th')
    heading.scope='row'
    heading.textContent=text
    tr.append(heading)
    for (const result of [a,b]) if (result) tr.insertCell().textContent=read(result)
  }
  if (b) row('This seed',r=>r===a ? 'Left' : 'Right')
  row('Floating removed',r=>r.removed.toLocaleString())
  row('Roof mirror match',r=>percent(r.symmetry))
  row('Entry test',r=>r.allReachable ? 'Pass' : 'Fail')
  if (a.enclosed!=null || b?.enclosed!=null)
    row('Room enclosed',r=>r.enclosed==null ? '—' : r.enclosed ? 'Yes' : 'No')
  table.hidden=false
}

export function checkpointControls (start,show) {
  const panel=document.getElementById('checkpoints')
  const form=get('form'), model=get('network'), slider=get('step')
  const tests=get('set')
  const seed=get('seed'), task=get('task'), against=get('against')
  const link=get('link'), note=get('note')
  const steps=()=>runs[model.value]
  const selected=()=>steps()[+slider.value]
  let runs,opening,index
  function chooseSet (preferred) {
    const invented=isInvention(tests.value)
    runs=tests.value==='plan' ? index.runs : index[tests.value]
    model.replaceChildren()
    for (const [id,list] of Object.entries(runs)) {
      if (!Object.hasOwn(models,id) || !list.length || !list.every(Number.isSafeInteger))
        throw Error('Invalid checkpoint index.')
      model.add(new Option(models[id],id))
    }
    const latest=tests.value==='custom' ? index.latestCustom : invented ? index.latestInvent :
      tests.value==='floors' ? index.latestFloors : index.latest
    model.value=Object.hasOwn(runs,preferred) ? preferred : latest
    seed.replaceChildren()
    for (let i=0;i<6;i++) {
      const name=(invented ? 'hold-' : 'lot-')+i
      seed.add(new Option(name,name))
    }
    seed.selectedIndex=invented ? 2 : tests.value==='floors' ? 1 : 4
  }
  function update (want=against.value || 'original') {
    const point=selected()
    get('count').value=point.toLocaleString()
    slider.setAttribute('aria-valuetext',point.toLocaleString()+' updates')
    slider.disabled=steps().length===1
    get('back').disabled=+slider.value===0
    get('ahead').disabled=+slider.value===steps().length-1
    against.replaceChildren(new Option('Off','off'))
    if (+slider.value) against.add(new Option('Previous checkpoint','previous'))
    for (const [id,label] of Object.entries(names)) {
      if (id!==task.value && (id!=='bare' || task.value==='details')) against.add(new Option(label,id))
    }
    if (steps().length>1) {
      const group=document.createElement('optgroup')
      group.label='Hold the right side at'
      for (const step of steps()) group.append(new Option(step.toLocaleString()+' updates','step-'+step))
      against.append(group)
    }
    for (const id of Object.keys(runs)) {
      if (id!==model.value && runs[id].includes(point)) against.add(new Option(models[id],id))
    }
    against.value=[...against.options].some(o=>o.value===want) ? want : 'original'
    link.hidden=true
  }
  function chooseStep (point) {
    slider.max=steps().length-1
    slider.value=steps().includes(point) ? steps().indexOf(point) : +slider.max
  }
  async function display () {
    const current=start('Opening recorded voxel samples…')
    link.hidden=true
    get('stats').hidden=true
    get('total').textContent=''
    note.textContent='Opening samples…'
    try {
      const id=model.value, point=selected(), choice=against.value, mode=task.value, i=seed.selectedIndex
      const other=Object.hasOwn(runs,choice)
      const pinned=choice==='previous' ? steps()[+slider.value-1] : steps().find(n=>choice==='step-'+n)
      const second=other ? choice : id, time=pinned ?? point
      const compare=pinned || other ? mode : choice
      const test=tests.value
      const [left,right]=await Promise.all([load(id,point,test),choice==='off' ? null : load(second,time,test)])
      if (!current.current()) return
      const a=left(mode,i), b=right?.(compare,i)
      const {records,passes,parameters,ema}=a.meta
      const seedName=records[i].seed
      if (b && b.meta.records[i].seed!==seedName) throw Error('Mismatched comparison seeds.')
      const label=key=>test==='floors' && ['10','20','30'].includes(key) ? key+'M even' : short[key]
      const labels=other || pinned
        ? [label(id)+' · '+formatStep(point),label(second)+' · '+formatStep(time)]
        : [names[mode],names[compare]]
      const title=short[id]+' · '+formatStep(point)+' · '+names[mode]+' · '+seedName
      const caption=parameters.toLocaleString()+' parameters · EMA '+ema+' · '+passes+' passes · Floating blocks removed'
      const view='checkpoint/'+seedName+'/'+mode+'/'+(compare==='whole' && mode!=='whole')
      const source=key=>isInvention(test) || ['mixed','mixedv'].includes(key) ? {...surfaceSource,
        changes:'Cinderwild shell and voxel details derived from generated examples. The trained model predicts full blocks.'} : lotSource
      const floors=mode==='whole' || compare==='whole' ? undefined : records[i].levels
      link.href='?'+new URLSearchParams({checkpoints:id,step:point,task:mode,seed:seedName,against:choice,test})
      link.hidden=false
      show({name:title,blocks:a.blocks,provenance:source(id),rightSource:source(second),levels:floors},b?.blocks,...labels,view,caption)
      scores(a.stats,b?.stats)
      const {prompt,levels}=records[i]
      const description=(levels ? 'Test floor heights · '+rises(levels).join(' / ')+' blocks. ' : '')+
        (isInvention(test) ? 'Shape words · '+(prompt || 'Free draw')+'. ' : '')
      note.textContent=(mode==='whole' ? '' : description)+(mode==='whole' || compare==='whole'
        ? 'On blank lots, doorways are inferred. Missing doors fail.'
        : 'The entry test checks the planned doorway and a walkable path from the street.')
      const total=a.total
      get('total').textContent='Across '+total.n+' seeds'+(b ? ' on the left' : '')+', '+
        total.allReachable+' passed the entry test. Roof mirror match averaged '+percent(total.symmetry)+
        '. Removed '+total.removed.toLocaleString()+' floating blocks in total.'+
        (total.enclosed==null ? '' : ' '+total.enclosed+' had an enclosed room behind the door.')
    } catch (error) {
      if (current.current()) note.textContent=error.message
      current.fail(error)
    }
  }
  async function open (query=new URLSearchParams()) {
    if (opening) return
    opening=true
    panel.open=true
    const current=start('Loading the training runs…')
    try {
      const data=await (await file('index.json')).json()
      if (!current.current()) return
      index=data
      for (const option of tests.options) option.disabled=option.value!=='plan' && !data[option.value]
      const choice=[...tests.options].find(o=>o.value===query.get('test') && !o.disabled)
      tests.value=choice?.value || 'plan'
      chooseSet(query.get('checkpoints'))
      chooseStep(+query.get('step'))
      if ([...seed.options].some(o=>o.value===query.get('seed'))) seed.value=query.get('seed')
      if ([...task.options].some(o=>o.value===query.get('task'))) task.value=query.get('task')
      update(query.get('against') || 'original')
      get('settings').disabled=false
      await display()
    } catch (error) {
      if (current.current()) note.textContent=error.message
      current.fail(error)
    } finally { opening=false }
  }
  panel.ontoggle=()=>{ if (panel.open && !runs) open() }
  form.onsubmit=event=>{event.preventDefault(); display()}
  slider.oninput=()=>update()
  form.onchange=event=>{
    if (event.target===tests) chooseSet(model.value)
    if (event.target===model || event.target===tests) chooseStep()
    update()
    display()
  }
  for (const [id,n] of [['back',-1],['ahead',1]]) get(id).onclick=()=>{
    slider.value=+slider.value+n
    update()
    display()
  }
  get('next').onclick=()=>{
    seed.selectedIndex=(seed.selectedIndex+1)%seed.length
    display()
  }
  return open
}
