import { setBusy } from '../update.js'
import { format, height, keyOf, label, readBlocks, readSchematic } from './format.js'
import { designs, generate, groups, typeFor, types } from './generate.js'
import { readSponge } from './sponge.js'
import { makeViewport,clearing } from './viewport.js'
import { regions,landName,regionalOptions,roofSteps } from './regions.js'
import { diffusionExplorer } from './diffusion.js'
import { planHouse,planLandmark } from './model-client.js'
import { houseSteps } from './build-house.js'
import { houseControls } from './house-controls.js'
import { floorMenu,rises } from './storeys.js'
import { houseSource,layoutHouse } from './house-geometry.js'
import { customInvention,fieldBallot,fieldCue,fieldFinish,finishedInvention,lotBallot,readBallot,repairedBallot,voteFormat,voxelBallot,voxelDesigns } from './ballot.js'
import { liveControls,voxelRunner } from './live-diffusion.js'
import { generationControls } from './generation-controls.js'
import { liveModels,selectRelease } from './lot-weights.js'
import { checkpointControls } from './checkpoints.js'
import { addVote, canExportSharedVotes, countVotes, listSharedVotes, listVotes, syncVotes } from './votes.js'

const get = id => document.getElementById(id), canvas = document.querySelector('canvas')
const seed = get('seed'), design = get('design'), explore = get('explore'), mode = get('vote-mode')
const compareView = get('compare-view')
const layer = get('layer'), status = get('status'), save = get('save'), photo = get('photo')
const saveRight=get('save-right')
const query = new URLSearchParams(location.search)
const cutaway=get('cutaway')
let requestedFloor=Number(query.get('floor'))
const reviewer = query.get('reviewer')==='agent' ? 'agent' : 'human'
const pause = () => new Promise(resolve => setTimeout(resolve,75))
const fresh = () => crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
const map = rows => new Map(rows.map(row => [keyOf(...row),row]))
const state = { blocks:new Map(), name:'Live preview' }
const saving = new WeakSet()
let viewport, activity = 0, stream, working = true, voting = false, round, presentation = 0
let thumbs = []
let samples, loadingSamples, pilotSource
let explorer, loadingExplorer, explorerView
const settingsForm=get('diffusion-settings')
const promptForm=get('build-prompt'), promptButton=promptForm.querySelector('button')
const deck = []
const voxels=voxelRunner()
setBusy(() => working || voting || state.blocks.size>0)
get('review-source').hidden = reviewer!=='agent'

for (const [name,entries] of groups) {
  const group = document.createElement('optgroup')
  group.label = name
  for (const type of entries) group.append(new Option(designs[type],type))
  design.append(group)
}

function tell (text) { status.textContent=text }
function cancel () {
  get('field-rate').hidden=true
  get('field-keep').onclick=get('field-pass').onclick=null
  voxels.clear()
  stream?.abort()
  stream = undefined
  get('disconnect').disabled = true
  return ++activity
}
function setWorking (value) {
  working = value
  get('generate-button').disabled = !viewport
  save.disabled = working || !state.blocks.size
  save.textContent=pilotSource ? 'Save left JSON' : 'Save JSON'
  saveRight.hidden=!pilotSource
  saveRight.disabled=working || !pilotSource?.size
  photo.disabled = working || !state.blocks.size
}
function updatePreview () {
  get('layer-value').value = +layer.value===+layer.max ? 'All' : `${+layer.value+1} of ${+layer.max+1}`
  viewport.show(state.blocks,+layer.value)
  const other=state.floors?.other || pilotSource
  if (other) {
    const ceiling=state.floors?.right[+cutaway.value]
    viewport.pairWith(other,ceiling ? ceiling-1 : layer.value===layer.max ? height-1 : +layer.value)
  }
}
// A single horizontal plane can cut straight through a room on one side
// and show an attic on the other. Cut below each plan's own ceiling.
function floorViews (left,right=left,other=pilotSource,selected=requestedFloor) {
  if (!left || !right) return
  state.floors={left,right,other}
  const count=Math.min(left.length,right.length)-1
  cutaway.replaceChildren(new Option('All floors','0'))
  for (let i=1;i<=count;i++) cutaway.add(new Option(i===1 ? 'Ground floor' : 'Floor '+i,i))
  cutaway.hidden=false
  requestedFloor=0
  if (Number.isInteger(selected) && selected>0 && selected<=count) {
    cutaway.value=selected
    cutaway.onchange()
  }
}
function shareFloor (link=state.floors?.link) {
  if (!state.floors || !link || link.hidden) return
  state.floors.link=link
  const url=new URL(link.href)
  if (+cutaway.value) url.searchParams.set('floor',cutaway.value)
  else url.searchParams.delete('floor')
  link.href=url
}
cutaway.onchange=()=>{
  const floor=+cutaway.value
  layer.value=floor ? state.floors.left[floor]-1 : layer.max
  updatePreview()
  shareFloor()
  if (floor) viewport.reset('cut',Math.max(state.floors.left[floor],state.floors.right[floor]))
  else viewport.reset()
}
function describe () {
  let minX=Infinity, maxX=-Infinity, minZ=Infinity, maxZ=-Infinity, maxY=-1
  for (const [x,y,z] of state.blocks.values()) {
    minX=Math.min(minX,x); maxX=Math.max(maxX,x)
    minZ=Math.min(minZ,z); maxZ=Math.max(maxZ,z); maxY=Math.max(maxY,y)
  }
  const all = layer.value===layer.max
  layer.max = Math.max(0,maxY)
  if (all) layer.value=layer.max
  layer.disabled = maxY<=0
  get('build-name').textContent = state.name
  get('build-size').textContent = maxY>=0 ? `${maxX-minX+1} × ${maxY+1} × ${maxZ-minZ+1}` : ''
  const count = state.blocks.size
  get('block-count').textContent = count ? `${count.toLocaleString()} ${count===1 ? 'block' : 'blocks'}` : ''
  updatePreview()
}
function present (name,blocks,fit = true,provenance,site) {
  Object.assign(state,{ name,blocks,provenance,site,floors:undefined,rightSource:undefined })
  cutaway.hidden=true
  cutaway.value='0'
  get('land-toggle').hidden=!site
  get('orbit-hint').hidden=!!site
  viewport.scenery(get('show-land').checked ? site : undefined)
  get('build-source').hidden=!provenance
  if (provenance) {
    const credit=get('source-license'), original=get('source-record')
    credit.textContent=provenance.credit
    credit.href=provenance.license
    original.parentElement.hidden=!provenance.source
    if (provenance.source) original.href=provenance.source.replace(/^https:\/\/cinderwild\.com\/blog\//,'/blog/')
  }
  layer.value = layer.max
  if (fit) viewport.fit(blocks.values())
  describe()
}
function change (rows) {
  // The viewport can have a pending iterator over the previous snapshot.
  const next = new Map(state.blocks)
  for (const row of rows) {
    const key = keyOf(...row)
    if (row[3]===null) next.delete(key)
    else next.set(key,row)
  }
  state.blocks = next
  describe()
}
function download (blob,name) {
  const link = document.createElement('a')
  link.href=URL.createObjectURL(blob)
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
const json = data => new Blob([JSON.stringify(data)],{ type:'application/json' })
const filename = () => state.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'schematic'

function startPlan (message='Planning in a WebAssembly worker…') {
  const run=cancel()
  setWorking(true)
  tell(message)
  const current=()=>run===activity
  return { current,fail (error) {
    if (!current()) return
    setWorking(false)
    tell(error.message || 'Could not generate this building.')
  } }
}
async function stepsFor (type,text) {
  if (type!=='house') return [...generate(type,text,explore.checked)]
  const layout=await planHouse('',text,explore.checked ? 1.3 : .8,{},'varied')
  return [...houseSteps(layout)]
}
async function build () {
  const run = cancel(), text = seed.value.trim() || fresh()
  clearPilot()
  const type = design.value==='any' ? typeFor(text) : design.value
  seed.value = text
  setWorking(true)
  let steps
  try { steps=await stepsFor(type,text) }
  catch (error) {
    if (run===activity) { setWorking(false); tell(error.message) }
    return
  }
  if (run!==activity) return
  present(designs[type],new Map(),false,type==='house' ? houseSource : undefined)
  viewport.fit(steps.flatMap(([,rows])=>rows))
  for (const [part,rows] of steps) {
    tell(part+'…')
    const batch=Math.max(48,Math.ceil(rows.length/12))
    for (let i=0;i<rows.length;i+=batch) {
      if (run!==activity) return
      change(rows.slice(i,i+batch))
      await pause()
    }
  }
  if (run!==activity) return
  setWorking(false)
  tell('Build complete.')
}

async function openFile (file) {
  if (!file || !viewport) return
  const run = cancel()
  setWorking(true)
  tell('Opening schematic…')
  try {
    if (file.size>8*1024*1024) throw Error('Schematic file exceeds 8 MB.')
    const data = /\.schem$/i.test(file.name) ? await readSponge(file) : readSchematic(await file.text())
    if (run!==activity) return
    clearPilot()
    present(data.name,map(data.blocks),true,data.provenance,clearing(data.land,data.blocks))
    tell(data.changed ? `Opened with ${data.changed.toLocaleString()} blocks approximated or omitted.` : 'Schematic opened.')
  } catch (error) {
    if (run===activity) tell(error.message || 'Could not open this schematic.')
  } finally { if (run===activity) setWorking(false) }
}

async function connect () {
  const run = cancel(), controller = new AbortController()
  stream = controller
  get('disconnect').disabled = false
  tell('Connecting to generator…')
  let started = false
  try {
    const url = new URL(get('stream-url').value,location.href)
    if (!['http:','https:'].includes(url.protocol)) throw Error('Enter an HTTP or HTTPS URL.')
    const response = await fetch(url,{ signal:controller.signal, cache:'no-store' })
    if (!response.ok || !response.body) throw Error(`Could not open stream (${response.status}).`)
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let rest = ''
    function event (line) {
      if (!line.trim()) return
      if (line.length>8*1024*1024) throw Error('Generator event exceeds 8 MB.')
      const incoming = JSON.parse(line)
      const rows = readBlocks(incoming.blocks,true)
      if (!started || incoming.reset===true) {
        clearPilot()
        present(label(incoming.name) || 'Live generator',new Map(),false)
        started=false
      }
      change(rows)
      if (!started && state.blocks.size) { viewport.fit(state.blocks.values()); started=true }
      tell(label(incoming.stage) || 'Receiving blocks…')
      setWorking(false)
    }
    try {
      while (run===activity) {
        const { done,value } = await reader.read()
        if (run!==activity) return
        if (done) { event(rest); break }
        const lines = (rest+value).split('\n')
        rest = lines.pop()
        if (rest.length>8*1024*1024) throw Error('Generator event exceeds 8 MB.')
        lines.forEach(event)
      }
    } finally { await reader.cancel().catch(()=>{}) }
    if (run===activity) tell(started ? 'Generator stream finished.' : 'The stream contained no blocks.')
  } catch (error) {
    if (run===activity) tell(error.message || 'Generator stream failed.')
  } finally { if (run===activity) cancel() }
}

function clearPilot () {
  explorerView=undefined
  if (!pilotSource) return
  pilotSource=undefined
  previewSplit(false)
}
function pilotButtons () {
  const sample=samples?.get(get('pilot-sample').value)
  get('open-draft').disabled=!sample
  get('compare-draft').disabled=!sample?.reference
  get('compare-draft').textContent=sample?.compareLabel || (sample?.comparison ? 'Compare passes' : 'Compare with source')
}
// Historical checkpoints. Each of the three comparisons shares the same
// 32-pass draft and the same camera. The live model can change separately.
function repairSamples ({ materials,samples }) {
  const labels=['Original','Masked again','3D repair','Room repair']
  const methods=['original','mask','3d','rooms']
  const notes=['','The original model reconsidered a quarter of the cells at a time.',
    'Three rounds of the first repair network. Check whether the door survived.',
    'Two rounds of the early room model at training step 500, with an enclosure check.']
  return samples.flatMap(({ seed,variants })=>{
    const builds=variants.map((rows,i)=>({ name:labels[i]+' · seed '+seed,format,
      blocks:rows.map(code=>{
        const p=code>>3
        return [(p&31)-16,p>>10,((p>>5)&31)-16,materials[code&7]]
      }) }))
    return [1,2,3].map(i=>({
      id:'repair-'+methods[i]+'-'+seed,group:'Correction experiments · seed '+seed,
      name:labels[i]+' · seed '+seed,draft:builds[i],reference:builds[0],
      comparison:[labels[i],labels[0]],compareLabel:'Compare with draft',caption:notes[i]
    }))
  })
}
async function loadPilot () {
  return loadingSamples ??= (async () => {
    try {
      const [entries,trials]=await Promise.all(['pilot','repair'].map(async file=>{
        const response=await fetch(new URL('./'+file+'-samples.json',import.meta.url))
        if (!response.ok) throw Error('Diffusion samples are unavailable.')
        return response.json()
      }))
      entries.push(...repairSamples(trials))
      const select=get('pilot-sample')
      samples=new Map(entries.map(sample=>[sample.id,sample]))
      const sections=new Map()
      for (const { id,name,group } of entries) {
        if (group && !sections.has(group)) {
          const list=document.createElement('optgroup')
          list.label=group
          select.append(list)
          sections.set(group,list)
        }
        const list=sections.get(group) ?? select
        list.append(new Option(name,id))
      }
      select.disabled=!entries.length
      pilotButtons()
    } catch (error) {
      loadingSamples=undefined
      throw error
    }
  })()
}
function openPilot (compare) {
  const sample=samples?.get(get('pilot-sample').value)
  if (!sample) return
  try {
    const draft=readSchematic(JSON.stringify(sample.draft))
    const reference=compare && sample.reference ? readSchematic(JSON.stringify(sample.reference)) : null
    explorerView=undefined
    const [left,right]=sample.comparison || ['Diffusion','Source']
    showDiffusion(draft,reference?.blocks,left,right,true,sample.caption || 'Diffusion sample loaded.')
  } catch (error) { tell(error.message || 'Could not open the diffusion sample.') }
}
function showSecondDescription () {
  const enabled=get('second-description').checked
  get('comparison-description').hidden=!enabled
  get('description-b').required=enabled
}
async function buildFromDescription () {
  const text=get('description').value, otherText=get('second-description').checked ? get('description-b').value : ''
  const seed=get('description-seed').value, creativity=+get('description-creativity').value
  const task=startPlan()
  promptButton.disabled=true
  try {
    const a=await planLandmark(text,seed,creativity)
    const b=otherText ? await planLandmark(otherText,seed,creativity) : undefined
    if (!task.current()) return
    const words=get('description-words')
    words.textContent='Model vocabulary in this prompt'+(b ? ' pair' : '')+' · '+[...new Set([...a.words,...(b?.words || [])])].join(', ')
    words.hidden=false
    explorerView=undefined
    showDiffusion(a,b?.blocks,'A · '+a.name,b && 'B · '+b.name,true,b ? 'Both plans use the same seed and creativity.' : 'Generated a building plan from the description.')
  } catch (error) { task.fail(error) }
  finally { promptButton.disabled=false }
}
function showDiffusion (draft,other,left,right,fit,caption) {
  cancel()
  pilotSource=other ? map(other) : undefined
  previewSplit(!!other,left,right)
  present(draft.name,map(draft.blocks),false,draft.provenance)
  state.rightSource=draft.rightSource
  if (fit) viewport.fit(other ? [...draft.blocks,...other] : draft.blocks)
  floorViews(draft.levels,draft.otherLevels)
  setWorking(false)
  tell(caption)
}

// Use a stable camera while the model reveals scattered cells. The final
// view uses the actual bounds once floating components have been removed.
function beginVoxels (pair,model='voxel',land) {
  const name=model==='field' ? 'Predicting the roof map' : 'Voxel diffusion'
  const site=land && state.site?.land===land ? state.site : clearing(land,[[-27,0,-27],[27,0,27]])
  previewSplit(pair)
  viewport.fit(model==='voxel' ? [[-11,0,-10],[10,16,10]] : [[-20,0,-18],[20,28,20]])
  present(name,new Map(),false,undefined,site)
  if (pair) viewport.pairWith(new Map(),height-1)
  let leftReady=false
  return ([a,b],left)=>{
    if (left) previewSplit(true,left,'Drawing…')
    if (!leftReady) present(left ? 'Voxel details' : name,map(a),false,undefined,site)
    if (left) {
      viewport.fit(a)
      leftReady=true
    }
    if (pair || leftReady) viewport.pairWith(map(b),height-1)
  }
}

async function generateVoxels (requests,compare,done,model='voxel') {
  const run=cancel()
  const previous=snapshot()
  get('vote-family').value=model==='field' && !requests[0].land ? 'survey' : model
  if (model==='field') get('vote-land').value=requests[0].land || ''
  clearPilot()
  setWorking(true)
  tell('Generating with WebAssembly…')
  try {
    const results=await voxels.run(requests,{
      preview:beginVoxels(requests.length===2,model,requests[0].land),
      cancel () {
        restore(previous)
        done('Generation stopped.')
        tell('Generation stopped. Restored the previous preview.')
      },
      async finish ([a,b]) {
        if (!a.blocks.length || (b && !b.blocks.length) || (a.learned && !a.learned.length))
          throw Error('No grounded blocks. Try another seed or temperature.')
        const other=b ? b.blocks : a.learned || { source:a.source,raw:a.raw,repair:a.draft,revision:a.revision?.before,surface:a.raw,structure:a.source,original:a.original,builder:a.alternate,heights:a.alternate }[compare]
        const modelNames={survey:'Survey',historic:'Old towns',guild:'Historic mix'}
        const left=compare==='training' ? modelNames[a.roofs] : compare==='passes' ? 'A · '+requests[0].passes : b ? 'A' : model==='field' ? 'Built' :
          a.stairs ? 'Model + stairs' : model==='lot' ? 'Voxel model' : compare==='repair' ? 'Repaired' : compare==='raw' ? 'Finished' : 'Redrawn'
        const right=compare==='training' ? modelNames[b.roofs] : compare==='builder' ? (a.land ? 'Original' : 'Village') :
          compare==='passes' ? 'B · '+requests[1].passes : { source:requests[0].mode==='details' ? 'Bare shell' : 'Original',
          raw:'Raw',seed:'B',repair:'First draft',surface:'Roof map',structure:'Bare shell',original:'Procedural',learned:requests[0].stairs ? 'Voxel + stairs' : 'Voxel finish' }[compare]
        pilotSource=other ? map(other) : undefined
        if (compare==='heights') previewSplit(true,rises(a.levels).join(' / '),rises(b?.levels || a.otherLevels).join(' / '))
        else if (a.labels) previewSplit(true,...a.labels)
        else if (a.revision) previewSplit(true,'Revisited · '+requests[0].passes,'Before · '+a.revision.initial)
        else previewSplit(!!other,left,right)
        present(model==='voxel' ? a.name+' · Voxel diffusion' : a.name,map(a.blocks),false,a.provenance,clearing(a.land,a.blocks,other))
        state.rightSource=b?.provenance || a.rightSource
        viewport.fit(other ? [...a.blocks,...other] : a.blocks)
        if (compare!=='surface') floorViews(a.levels,b?.levels || a.otherLevels)
        await viewport.ready()
      }
    },model)
    if (run!==activity || !results) return
    const [a,b]=results
    const heights=levels=>rises(levels).join(' / ')
    const message=compare==='heights' ? (b ? 'Same plan, model and seed.' : 'Same roof map, fitted twice.')+
      ' Heights from the ground up in blocks. A · '+heights(a.levels)+' and B · '+heights(b?.levels || a.otherLevels)+'.' :
      b ? 'A '+a.blocks.length.toLocaleString()+' blocks · B '+b.blocks.length.toLocaleString()+' blocks.' :
      a.caption || (a.reference ? 'Started from '+a.reference+'.' : 'Generated from scratch on this device.')
    setWorking(false)
    const edits=a.changes
    const summary=a.revision ? a.revision.revised.toLocaleString()+' cells differ after revisiting.' :
      edits ? edits.added+' added, '+edits.removed+' removed, '+edits.replaced+' replaced.' : ''
    const label=model==='lot' ? 'Edits' : 'Repairs'
    done(message+(summary ? ' '+label+(b ? ' to A' : '')+' · '+summary : ''),a.chosenSeed,a.levels)
    if (state.floors) shareFloor(get((requests[0].locks ? 'house' : model)+'-link'))
    if (model==='field' && !b && compare!=='finishes') offerRating(a,{...requests[0],seed:a.chosenSeed})
    tell(summary && !b ? label+' · '+summary : model==='field' ? 'Built from a generated roof map.' :
      'Voxel diffusion complete · '+requests.map(item=>item.passes).join(' / ')+' passes.')
  } catch (error) {
    if (run===activity) { done(error.message); tell(error.message) }
  }
}
function offerRating (result,options) {
  const run=activity, section=get('field-rate'), receipt=get('field-receipt')
  const keep=get('field-keep'), pass=get('field-pass')
  const build=customInvention(result,options)
  get('field-question').textContent=options.land ? 'Does '+(options.compare==='none' ? 'this' : 'the left design')+' belong in '+landName(options.land)+'?' :
    options.compare==='none' ? 'Would you keep this design?' : 'Would you keep the design on the left?'
  section.hidden=false
  receipt.textContent='Rating shares the blocks, seed, highlighted tags and settings with Cinderwild on Revision.'
  keep.disabled=pass.disabled=false
  const rate=async answer=>{
    if (section.hidden || run!==activity || keep.disabled) return
    keep.disabled=pass.disabled=true
    try {
      const ballot=readBallot({mode:'single',answer,reviewer,at:new Date().toISOString(),builds:[build]})
      await addVote(ballot)
    } catch {
      if (run===activity) {
        keep.disabled=pass.disabled=false
        receipt.textContent='Could not save this vote. Try again.'
      }
      return
    }
    if (run===activity) receipt.textContent='Vote saved on this device. Syncing…'
    try {
      await syncVotes()
      if (run===activity) receipt.textContent='Vote synced to Revision. Shuffle to try another.'
    } catch {
      if (run===activity) receipt.textContent='Vote saved on this device. Retry sync under Vote on builds.'
    }
  }
  keep.onclick=()=>rate('good')
  pass.onclick=()=>rate('bad')
}
async function loadExplorer () {
  return loadingExplorer ??= (async () => {
    try {
      explorer=await diffusionExplorer()
      const { families,labels,modes,seeds,temperatures }=explorer.settings
      for (const [index,family] of families.entries()) get('diffusion-family').append(new Option(labels[index],family))
      for (const mode of modes) get('diffusion-mode').append(new Option(mode==='whole' ? 'From scratch' : 'Redraw a wing',mode))
      for (const seed of seeds) get('diffusion-seed').append(new Option(String(seed),String(seed)))
      get('diffusion-seed').value=String(seeds[1] ?? seeds[0])
      get('diffusion-weirdness').max=temperatures.length-1
      settingsForm.hidden=false
    } catch (error) {
      loadingExplorer=undefined
      throw error
    }
  })()
}
function showExplorer () {
  if (!explorer || !viewport || voting) return
  const mode=get('diffusion-mode').value, family=get('diffusion-family').value, seed=get('diffusion-seed').value
  const weirdness=+get('diffusion-weirdness').value, finish=get('diffusion-finish').value
  const compare=get('diffusion-compare')
  compare.querySelector('[value=source]').disabled=mode==='whole'
  compare.querySelector('[value=raw]').disabled=finish==='raw'
  compare.querySelector('[value=smooth]').disabled=finish==='smooth' || finish==='raw'
  if (compare.selectedOptions[0].disabled) compare.value=finish==='raw' ? 'none' : 'raw'
  try {
    const { draft,raw,source,temperature,changed }=explorer.get(mode,family,seed,weirdness,finish)
    const comparison={ raw,source }
    if (compare.value==='smooth') comparison.smooth=explorer.get(mode,family,seed,weirdness,'smooth').draft.blocks
    const fit=explorerView!==`${mode}/${family}`
    explorerView=`${mode}/${family}`
    const left={ raw:'Raw',smooth:'Smoothed',balanced:'Balanced',fit:'Profile' }[finish]
    const right={ raw:'Raw',smooth:'Smoothed',source:'Source' }[compare.value]
    get('diffusion-temperature').value=temperature.toFixed(2)
    const caption=finish==='raw' ? 'Raw model output.' : `Roof finish adjusted ${changed} ${changed===1 ? 'column' : 'columns'}.`
    showDiffusion(draft,comparison[compare.value],left,right,fit,caption)
  } catch (error) { tell(error.message || 'Could not open this diffusion setting.') }
}

async function candidate (type) {
  const sample = fresh()
  const blocks = [...map((await stepsFor(type,sample)).flatMap(([,rows])=>rows)).values()]
  const build={ format, name:designs[type], design:type, seed:sample, experimental:explore.checked, blocks }
  if (type==='house') {
    build.provenance=houseSource
    build.heights='varied'
    build.name='Model house · Learned roof plan'
  }
  return build
}
function profile (build) {
  const surface = new Map()
  for (const [x,y,z] of build.blocks) {
    const key = keyOf(x,0,z)
    surface.set(key,Math.max(y+1,surface.get(key) || 0))
  }
  return surface
}
function distance (a,b) {
  let changed=0, area=a.size
  for (const [key,height] of a) if (b.get(key)!==height) changed++
  for (const key of b.keys()) if (!a.has(key)) { changed++; area++ }
  return changed/area
}
// A height vote changes only the floor spacing. Both sides use the same
// sampled rooms, wings, materials, style and seed, in a hidden order.
async function compareHeights (pair) {
  const seed=fresh(), storeys=Math.random()<.5 ? 2 : 3, experimental=explore.checked
  const {plan}=await planHouse('',seed,experimental ? 1.3 : .8,{storeys})
  const choices=Math.random()<.5 ? ['fixed','varied'] : ['varied','fixed']
  return choices.slice(0,pair ? 2 : 1).map(heights=>{
    const layout=layoutHouse(plan,seed,heights)
    const steps=houseSteps(layout)
    const blocks=[...map([...steps].flatMap(([,rows])=>rows)).values()]
    return {format,name:'Floor heights',design:'house',seed,storeys,heights,levels:layout.levels,experimental,blocks,provenance:houseSource}
  })
}
async function candidates (type,pair) {
  if (type==='heights') return compareHeights(pair)
  const first = await candidate(type)
  if (!pair) return [first]
  // Compare roof heights and outlines so the pair does more than swap colors.
  const a=profile(first)
  let second, best=-1
  for (let i=0;i<8;i++) {
    const other=await candidate(type), score=distance(a,profile(other))
    if (score>best) { second=other; best=score }
    if (score>=.18) break
  }
  return [first,second]
}
function nextType () {
  const family=get('vote-family').value
  if (['house','heights','field','survey','lot','finishes'].includes(family)) return family
  if (family==='voxel' || family==='repair') {
    const types=Object.keys(voxelDesigns)
    return types[Math.floor(Math.random()*types.length)]
  }
  if (!deck.length) {
    deck.push(...types)
    for (let i=deck.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1))
      const picked=deck[j]
      deck[j]=deck[i]
      deck[i]=picked
    }
  }
  return deck.pop()
}
function inspect (index,thumbnail=false) {
  if (!round?.builds[index]) return
  const build = round.builds[index]
  const previous=+cutaway.value
  present(round.builds.length===2 ? `${build.name} ${index===0 ? 'A' : 'B'}` : build.name,map(build.blocks),false,build.provenance,round.site)
  if (!thumbnail) floorViews(build.levels,undefined,undefined,previous || requestedFloor)
  get('inspect-a').setAttribute('aria-pressed',String(index===0))
  get('inspect-b').setAttribute('aria-pressed',String(index===1))
}
function clearThumbnails () {
  for (const src of thumbs) URL.revokeObjectURL(src)
  thumbs = []
  get('choices').hidden = true
}
function previewSplit (split,left='A',right='B') {
  viewport.setSplit(split)
  get('comparison-labels').hidden=!split
  get('left-preview-label').textContent=left
  get('right-preview-label').textContent=right
  const subject = split ? `Side-by-side previews of ${left} and ${right} with synchronized rotation and zoom.` : '3D building preview.'
  canvas.setAttribute('aria-label',subject+' Drag or use arrow keys to orbit. Scroll, pinch, or use plus and minus to zoom.')
}
function comparisonLayout (pair,split) {
  previewSplit(split)
  get('compare-layout').hidden=!pair
}
function enableAnswers (on) {
  for (const button of get('answers').children) button.disabled=!on
  get('skip').disabled=!on
}
async function renderRound (fit = false) {
  if (!round) return
  const view=++presentation, { builds }=round
  const pair=builds.length===2, split=pair && compareView.value==='split'
  const current=()=>view===presentation
  comparisonLayout(pair,split)
  clearThumbnails()
  enableAnswers(false)
  if (fit) viewport.fit(builds.flatMap(build=>build.blocks))
  try {
    if (split) {
      present(builds[0].name,map(builds[0].blocks),false,builds[0].provenance,round.site)
      get('build-size').textContent=''
      get('block-count').textContent=`A ${builds[0].blocks.length.toLocaleString()} blocks · B ${builds[1].blocks.length.toLocaleString()} blocks`
      const other=map(builds[1].blocks)
      viewport.pairWith(other,height-1)
      if (builds[1].levels) floorViews(builds[0].levels,builds[1].levels,other)
    } else if (pair) {
      for (const [index,id] of ['inspect-a','inspect-b'].entries()) {
        inspect(index,true)
        const image=await viewport.photograph()
        if (!current()) return
        if (image) {
          const src=URL.createObjectURL(image)
          thumbs.push(src)
          get(id).querySelector('img').src=src
        }
      }
      get('choices').hidden=false
      inspect(0)
    } else inspect(0)
    await viewport.ready()
    if (!current()) return
    enableAnswers(true)
    if (status.textContent==='Preparing two builds…') tell('Compare these two variants.')
  } catch (error) {
    if (!current()) return
    if (split) {
      compareView.value='single'
      tell('Side-by-side view could not start. Showing one build at a time.')
      void renderRound()
    } else tell(error.message || 'Could not show this round.')
  }
}
async function voxelRound (type,pair,land) {
  const compare=type==='finishes', finish=type==='lot', invented=type==='field' || type==='survey' || compare
  const model=invented ? 'field' : finish ? type : 'voxel'
  const family=type.slice('voxel-'.length)
  const trial=compare || finish || get('vote-family').value==='repair'
  const brief=land && fresh()
  const settings=finish && {...lotBallot,heights:get('vote-heights').value}
  if (finish && get('vote-network').value) settings.network=get('vote-network').value
  const requests=Array.from({ length:pair && !trial ? 2 : 1 },()=>{
    const seed=fresh()
    if (compare) {
      const step=get('vote-step').value
      const shape=land ? regionalOptions(land,seed,brief) : {seed,style:'',heights:'varied',
        passes:32,guidance:1.5,prompt:'irregular tiered hipped',candidates:[seed,fresh(),fresh(),fresh()]}
      return {...shape,...fieldFinish,compare:'finishes',network:'varied-'+step,againstNetwork:'mixedv-'+step}
    }
    if (land) return regionalOptions(land,seed,brief)
    if (invented) return {...fieldBallot,seed,prompt:fieldCue(seed)}
    if (finish) return {...settings,seed,teacher:true}
    return { ...repairedBallot,seed,family }
  })
  // Keep the first draft and its own correction together. Randomise the
  // order before showing either result, including during the light pass.
  const original=trial ? Math.floor(Math.random()*2) : -1
  let candidates
  const preview=beginVoxels(!trial && pair && compareView.value==='split',model,land)
  const results=await voxels.run(requests,{
    preview:trial ? ()=>{} : preview,
    cancel () {
      get('skip').disabled=false
      tell('Generation stopped. Skip to draw new buildings.')
    },
    async finish (builds) {
      if (builds.some(b=>!b.blocks.length ||
        (invented && b.trainingSteps!==(land ? roofSteps[regions[land].roofs] : fieldBallot.trainingSteps)) ||
        (finish && !b.original?.length) || (compare && !b.learned?.length) ||
        (model==='voxel' && (b.trainingSteps!==repairedBallot.trainingSteps ||
          b.repairTraining!==repairedBallot.repairTraining || (trial && !b.draft.length)))))
        throw Error('Could not generate this round. Skip to another.')
      candidates=Array.from({length:pair ? 2 : 1},(_,i)=>{
        const j=trial ? 0 : i
        const build=builds[j], seed=requests[j].seed
        if (compare) return finishedInvention(build,requests[j],i!==original)
        if (land) return {...customInvention(build,requests[j],true),format,name:regions[land].name,provenance:build.provenance,levels:build.levels}
        if (invented) return {format,name:'Invented building',design:'field',seed,experimental:true,
          blocks:build.blocks,diffusion:fieldBallot,provenance:build.provenance,levels:build.levels}
        if (finish) return {format,name:'House finish',design:i===original ? 'lot-reference' : 'lot-house',
          seed,experimental:true,blocks:i===original ? build.original : build.blocks,provenance:build.provenance,
          levels:build.levels,diffusion:{...settings,trainingSteps:build.trainingSteps}}
        return { format,name:voxelDesigns[type],design:type,seed:requests[j].seed,experimental:true,
          blocks:i===original ? builds[j].draft : builds[j].blocks,diffusion:i===original ? voxelBallot : repairedBallot }
      })
      const split=pair && compareView.value==='split'
      previewSplit(split)
      const site=clearing(land,...candidates.map(b=>b.blocks))
      present(candidates[0].name,map(candidates[0].blocks),false,candidates[0].provenance,site)
      if (split) viewport.pairWith(map(candidates[1].blocks),height-1)
      await viewport.ready()
    }
  },model)
  return results && candidates
}
const journey=[]
function nextLand () {
  if (get('vote-land').value) return get('vote-land').value
  if (!journey.length) journey.push(...Object.keys(regions))
  return journey.splice(Math.floor(Math.random()*journey.length),1)[0]
}
async function newRound (message) {
  if (!viewport || !voting) return
  const run=cancel(), pair=mode.value==='pair', type=nextType()
  round=undefined
  presentation++
  clearThumbnails()
  enableAnswers(false)
  const compare=type==='finishes'
  const custom=get('vote-land').querySelector('[value=custom]')
  custom.hidden=custom.disabled=!compare
  if (!compare && custom.selected) get('vote-land').value=''
  const land=type==='field' || compare && !custom.selected ? nextLand() : ''
  get('vote-finish').hidden=type!=='lot'
  get('vote-models').hidden=!compare
  get('vote-land-label').hidden=get('vote-land').hidden=!land && !compare
  get('prompt').textContent=type==='heights' ? (pair ? 'Which floor heights look better?' : 'Do these floor heights look right?') :
    land ? (pair ? 'Which belongs in ' : 'Does this belong in ')+landName(land)+'?' :
    compare ? (pair ? 'Which finish looks better?' : 'Would you keep this finish?') :
    pair ? 'Which one would you put in Cinderwild?' : 'Would you put this building in Cinderwild?'
  const voxel=compare || Object.hasOwn(voxelDesigns,type) || type==='field' || type==='survey' || type==='lot'
  const trial=get('vote-family').value==='repair'
  get('vote-source').textContent=land ? regions[land].name+' · '+regions[land].hint :
    compare ? 'Closest of four new roofs for irregular, tiered and hipped' :
    type==='heights' ? (pair ? 'Same plan · Even and varied floors in random order' : 'Random floor spacing · Two or three storeys') :
    type==='survey' ? 'Original footprints and rooflines drawn from noise' :
    type==='lot' ? (pair ? 'Same plan · Voxel and procedural finishes in random order' : 'Random voxel or procedural finish') :
    trial ? voxelDesigns[type]+(pair ? ' · One draft and its repair, in random order' : ' · Random draft or repair') :
    voxel ? voxelDesigns[type]+' · 32 passes + 3 repairs' : type==='house'
    ? 'Learned roof plans · 3DBAG house model'
    : 'Procedural generator · '+designs[type]
  tell(message || 'Generating new buildings…')
  let builds
  try { builds=voxel ? await voxelRound(type,pair,land) : await candidates(type,pair) }
  catch (error) {
    if (run===activity) { tell(error.message); get('skip').disabled=false }
    return
  }
  if (run!==activity || !builds) return
  round={ mode:mode.value,builds,site:clearing(land,...builds.map(b=>b.blocks)) }
  get('answers').replaceChildren()
  tell(message || (pair ? 'Preparing two builds…' : 'Rate this build.'))
  const options = pair ? [['I prefer A','a'],['I prefer B','b'],['Tie','tie']] : [['I like it','good'],['Not for me','bad']]
  if (pair && (compare || land || type==='heights' || type==='lot')) options.push(['Neither fits','neither'])
  for (const [title,value] of options) {
    const button = document.createElement('button')
    button.type='button'
    button.textContent=title
    button.value=value
    button.onclick=()=>record(value)
    get('answers').append(button)
  }
  void renderRound(true)
}
async function refreshVotes () {
  const count = await countVotes()
  get('vote-count').textContent = `${count} ${count===1 ? 'vote' : 'votes'} on this browser`
  get('export-votes').disabled = count===0
}
async function refreshSync () {
  const retry=get('retry-sync')
  retry.hidden=true
  get('vote-sync').textContent='Syncing with Revision…'
  try {
    const count=await syncVotes()
    get('vote-sync').textContent=count ? `${count} synced to Revision` : 'Votes sync to Revision.'
  } catch {
    get('vote-sync').textContent='Votes are saved on this browser. Sync is pending.'
    retry.hidden=false
  }
}
async function showOwnerExport () {
  try {
    const owner=await canExportSharedVotes()
    get('export-shared-votes').hidden=!owner
    get('vote-sign-in').hidden=owner
  } catch {}
}
async function record (answer) {
  const ballot = round
  if (!ballot || saving.has(ballot)) return
  saving.add(ballot)
  const run = activity
  const buttons = [...get('answers').children,get('skip')]
  buttons.forEach(button=>{ button.disabled=true })
  try {
    await addVote(readBallot({ ...ballot, answer, reviewer, at:new Date().toISOString() }))
    await refreshVotes()
    void refreshSync()
    if (run===activity) void newRound('Vote saved. Here’s another.')
  } catch { if (run===activity) tell('Could not save your vote in this browser.') }
  finally {
    saving.delete(ballot)
    if (run===activity) buttons.forEach(button=>{ button.disabled=false })
  }
}
let workshopState
function snapshot () {
  return { ...state,pilotSource,explorerView,floor:+cutaway.value,
    left:get('left-preview-label').textContent,right:get('right-preview-label').textContent }
}
function restore (saved) {
  const { name,blocks,provenance,left,right }=saved
  pilotSource=saved.pilotSource
  explorerView=saved.explorerView
  previewSplit(!!pilotSource,left,right)
  present(name,blocks,false,provenance,saved.site)
  state.rightSource=saved.rightSource
  viewport.fit(pilotSource ? [...blocks.values(),...pilotSource.values()] : blocks.values())
  if (saved.floors) {
    floorViews(saved.floors.left,saved.floors.right,pilotSource,saved.floor)
    shareFloor(saved.floors.link)
  }
  setWorking(false)
}
function switchMode (vote) {
  if (!viewport || voting===vote) return
  voting = vote
  cancel()
  get('workshop').hidden = vote
  get('vote').hidden = !vote
  get('workshop-tab').setAttribute('aria-pressed',String(!vote))
  get('vote-tab').setAttribute('aria-pressed',String(vote))
  if (vote) {
    workshopState=snapshot()
    clearPilot()
    void refreshVotes().catch(error=>tell(error.message || 'This browser could not open its vote storage.'))
    void refreshSync()
    void showOwnerExport()
    void newRound()
  } else {
    round = undefined
    presentation++
    clearThumbnails()
    restore(workshopState)
    workshopState=undefined
    tell('Workshop ready.')
  }
}

get('generate').onsubmit = e => { e.preventDefault(); if (viewport) void build() }
get('shuffle').onclick = () => { seed.value=fresh(); if (viewport) void build() }
get('reset-view').onclick = () => {
  if (state.floors) {
    cutaway.value='0'
    cutaway.onchange()
  } else viewport?.reset()
}
get('street-view').onclick = () => viewport?.reset('front')
get('roof-view').onclick = () => viewport?.reset('roof')
get('light').onchange = e => viewport?.light(+e.target.value)
layer.oninput = () => {
  if (state.floors && +cutaway.value) {
    cutaway.value='0'
    viewport.reset()
  }
  shareFloor()
  if (viewport) updatePreview()
}
get('import').onchange = e => {
  void openFile(e.target.files[0])
  e.target.value=''
}
function saveSide (right) {
  const blocks=right ? pilotSource : state.blocks
  if (working || !blocks?.size) return
  const name=state.name+(right ? ' · '+get('right-preview-label').textContent : '')
  const provenance=right ? state.rightSource || state.provenance : state.provenance
  download(json({format,name,blocks:[...blocks.values()],provenance,land:state.site?.land}),
    filename()+(right ? '-right' : '')+'.json')
}
save.onclick=()=>saveSide(false)
saveRight.onclick=()=>saveSide(true)
photo.onclick = async () => {
  const name=filename()+'.png'
  photo.disabled = true
  const blob=await viewport.photograph()
  if (blob) download(blob,name)
  photo.disabled=working || !state.blocks.size
}
get('stream').onsubmit = e => { e.preventDefault(); if (viewport) void connect() }
get('disconnect').onclick = () => { cancel(); tell('Generator disconnected.') }
get('diffusion-pilot').ontoggle = e => {
  if (e.target.open) void loadPilot().catch(error=>tell(error.message))
}
get('diffusion-controls').ontoggle = e => {
  if (e.target.open) void loadExplorer().then(()=>{ if (!explorerView) showExplorer() }).catch(error=>tell(error.message))
}
settingsForm.onchange=showExplorer
settingsForm.onsubmit=e=>e.preventDefault()
promptForm.onsubmit=e=>{ e.preventDefault(); if (viewport) void buildFromDescription() }
get('second-description').onchange=showSecondDescription
get('pilot-sample').onchange = () => {
  pilotButtons()
  if (get('pilot-sample').value.startsWith('repair-')) openPilot(true)
}
get('open-draft').onclick = () => openPilot(false)
get('compare-draft').onclick = () => openPilot(true)
get('workshop-tab').onclick = () => switchMode(false)
get('vote-tab').onclick = () => switchMode(true)
get('house-vote').onclick = () => { get('vote-family').value='house'; switchMode(true) }
get('voxel-vote').onclick = () => { get('vote-family').value='voxel'; switchMode(true) }
let voteFloors
get('lot-vote').onclick=()=>{
  get('vote-family').value='lot'
  get('vote-network').value=get('lot-network').value
  voteFloors(get('lot-heights').value)
  switchMode(true)
}
get('field-vote').onclick=()=>{
  const land=get('field-land').value
  const compare=get('field-compare').value==='finishes' && get('vote-step').options.length
  get('vote-family').value=compare ? 'finishes' : land ? 'field' : 'survey'
  get('vote-land').value=land || (compare ? 'custom' : '')
  if (compare) {
    const step=get('field-network').value.split('-')[1]
    if ([...get('vote-step').options].some(o=>o.value===step)) get('vote-step').value=step
  }
  switchMode(true)
}
get('vote-family').onchange = () => newRound()
get('vote-land').onchange=get('vote-step').onchange=()=>newRound()
get('vote-heights').onchange=get('vote-network').onchange=()=>newRound()
get('show-land').onchange = () => viewport.scenery(get('show-land').checked ? state.site : undefined)
mode.onchange = () => { void newRound() }
compareView.onchange = () => { void renderRound() }
get('skip').onclick = () => { void newRound() }
get('inspect-a').onclick = () => inspect(0)
get('inspect-b').onclick = () => inspect(1)
get('export-votes').onclick = async () => {
  try { download(json({ format:voteFormat,votes:await listVotes() }),'cinderwild-building-votes.json') }
  catch { tell('Could not export votes from this browser.') }
}
get('retry-sync').onclick = refreshSync
get('export-shared-votes').onclick = async () => {
  const button=get('export-shared-votes')
  button.disabled=true
  try {
    await refreshSync()
    const { votes,skipped }=await listSharedVotes()
    download(json({ format:voteFormat,votes }),'cinderwild-shared-votes.json')
    if (skipped) tell(`Exported ${votes.length} votes. Skipped ${skipped} unreadable submissions.`)
    else tell(`Exported ${votes.length} shared votes.`)
  } catch (error) { tell(error.message || 'Could not export the shared vote collection.') }
  finally { button.disabled=false }
}
addEventListener('online',()=>{ if (voting) void refreshSync() })

try {
  viewport = await makeViewport(canvas)
  get('generate-button').disabled=false
  promptButton.disabled=false
  const openHouse=houseControls((...args)=>{
    get('vote-family').value='house'
    if (state.floors?.link===get('house-link')) requestedFloor=+cutaway.value
    explorerView=undefined
    showDiffusion(...args)
    shareFloor(get('house-link'))
  },fresh,startPlan,generateVoxels)
  const openVoxels=liveControls(generateVoxels,fresh)
  const openField=generationControls('field',generateVoxels,fresh)
  voteFloors=floorMenu(get('vote-heights'))
  const openLot=generationControls('lot',generateVoxels,fresh)
  const pairsReady=liveModels().then(models=>{
    const steps=models.filter(m=>m.stream==='invent-varied-v1' && models.some(n=>n.id==='varied-'+m.step))
    for (const {step} of steps.sort((a,b)=>b.step-a.step))
      get('vote-step').add(new Option(step.toLocaleString()+' updates each',step))
    get('vote-family').querySelector('[value=finishes]').disabled=!steps.length
  })
  const openReports=checkpointControls(startPlan,(draft,other,left,right,view,caption)=>{
    const fit=explorerView!==view
    const cut=layer.value===layer.max ? null : +layer.value
    const floor=+cutaway.value
    explorerView=view
    showDiffusion(draft,other,left,right,fit,caption)
    if (!fit && cut!==null) {
      if (state.floors && floor<cutaway.options.length) cutaway.value=floor
      layer.value=cut
      updatePreview()
    }
    shareFloor(get('report-link'))
  })
  const grid=get('voxel-grid')
  grid.onchange=()=>{
    get('voxel-form').hidden=grid.value!=='32'
    get('lot-form').hidden=grid.value!=='64'
  }
  if (query.get('view')==='votes') {
    if (query.has('geometry')) get('vote-family').value='house'
    else if (['all','voxel','repair','field','survey','lot','heights','house','finishes'].includes(query.get('family'))) get('vote-family').value=query.get('family')
    if (Object.hasOwn(regions,query.get('land'))) get('vote-land').value=query.get('land')
    let available=true
    if (get('vote-family').value==='finishes') {
      await pairsReady
      if (!query.has('land') || query.get('land')==='custom') get('vote-land').value='custom'
      if (query.has('step')) get('vote-step').value=query.get('step')
      if (!get('vote-step').value) {
        get('vote-step').selectedIndex=0
        await build()
        tell('That pair of networks is unavailable. Choose a training step in Vote.')
        available=false
      }
    }
    if (get('vote-family').value==='lot') {
      voteFloors(query.get('heights'))
      const models=await liveModels()
      if (query.has('network') && !selectRelease(get('vote-network'),models,query.get('network'))) {
        await build()
        tell('That model is unavailable here. Open Vote and choose a model before comparing finishes.')
        available=false
      }
    }
    if (available) switchMode(true)
  }
  else if (query.has('checkpoints')) openReports(query)
  else if (query.has('invent')) openField(query)
  else if (query.get('diffusion')==='live') {
    // Older URLs had no grid option. Preserve the pilot experiment for
    // those links, including repair and roof comparisons.
    const full=query.get('grid')==='64' || query.get('family')==='house' || query.size===1
    grid.value=full ? '64' : '32'
    grid.onchange()
    if (full) openLot(query)
    else openVoxels(query)
  }
  else if (query.has('geometry')) openHouse(query)
  else if (query.has('prompt')) {
    get('prompt-model').open=true
    get('description').value=query.get('prompt').slice(0,240) || get('description').value
    if (query.get('seed')) get('description-seed').value=query.get('seed').slice(0,80)
    if (query.get('against')) {
      get('description-b').value=query.get('against').slice(0,240)
      get('second-description').checked=true
      showSecondDescription()
    }
    await buildFromDescription()
  }
  else if (query.has('diffusion')) {
    await loadExplorer()
    for (const [id,key] of [['diffusion-family','family'],['diffusion-mode','mode'],['diffusion-seed','seed'],['diffusion-finish','finish'],['diffusion-compare','compare']]) {
      const select=get(id), value=query.get(key)
      if (Array.from(select.options).some(option=>option.value===value)) select.value=value
    }
    const value=query.get('weirdness')
    if (['0','1','2'].includes(value)) get('diffusion-weirdness').value=value
    showExplorer()
    get('diffusion-controls').open=true
  }
  else if (query.has('pilot')) {
    get('diffusion-pilot').open=true
    await loadPilot()
    const requested=query.get('pilot')
    if (samples.has(requested)) get('pilot-sample').value=requested
    pilotButtons()
    openPilot(!!samples.get(get('pilot-sample').value)?.reference)
  } else await build()
} catch (error) { tell(error.message || 'Could not start the preview.') }
