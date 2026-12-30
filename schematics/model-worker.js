import { planNetwork,voxelNetwork,repairNetwork,fieldNetwork,lotNetwork } from './wasm-models.js'
import { available,downloadWeights,networkLabel } from './lot-weights.js'
import { rises } from './storeys.js'

const stairNote=edits=>edits===undefined ? '' : ' Stair fitting changed '+edits+' cells after generation.'

async function asset (file) {
  const response=await fetch(new URL(file,import.meta.url))
  if (!response.ok) throw Error('Could not load '+file+'.')
  return response
}

async function lotRunner (net) {
  const { lotSample,housePair }=await import('./lot-sampler.js')
  const { layoutHouse }=await import('./house-geometry.js')
  return async (options,progress,pair)=>{
    if (pair) return lotSample(net,options,progress,pair)
    if (options.mode==='whole') return lotSample(net,options,progress)
    const { prompt='',sourceSeed=options.seed,variation=1,locks={} }=options
    const sample=await model('house')
    const { plan }=sample({prompt,seed:sourceSeed,variation,locks})
    const layout=layoutHouse(plan,sourceSeed,options.heights)
    const result=lotSample(net,options,progress,housePair(layout))
    result.levels=layout.levels
    result.caption='Floor heights · '+rises(layout.levels).join(' / ')+' blocks.'+stairNote(result.stairs)
    return result
  }
}

// An imported file contains numeric weights. Only the workshop's own
// WebAssembly is executed. Both sides of a comparison share one instance.
let localModel
function importedLot ({weightId,weights,network},progress) {
  if (!network && (!weightId || !(weights instanceof File) || weights.size>128*1024*1024))
    throw Error('Choose a Cinderwild FP32 model file up to 128 MB.')
  if (network) weightId='release/'+network
  if (localModel?.weightId!==weightId) {
    const run=(async ()=>{
      const release=network && available(await (await asset('checkpoints/index.json')).json()).find(m=>m.id===network)
      if (network && !release) throw Error('This model is not available on this preview.')
      const wasm=await (await asset('lot-global.wasm')).arrayBuffer()
      const net=await lotNetwork(wasm,release ? await downloadWeights(release,progress) : new Uint8Array(await weights.arrayBuffer()))
      const stream=net.meta.splits?.train?.stream
      if (release && (net.meta.architecture!==release.size || net.meta.step!==release.step || net.meta.ema!==.998 ||
          (net.meta.floor_cycle??true)!==release.cycle || stream!==release.stream))
        throw Error('Wrong model revision. Reload and try again.')
      const sample=await lotRunner(net)
      return async (options,progress,pair)=>{
        const result=await sample(options,progress,pair)
        if (stream==='invent-varied-v1') {
          const {surfaceSource}=await import('./build-field.js')
          const credit=result.provenance?.credit
          result.provenance={...surfaceSource,
            credit:credit?.includes(surfaceSource.credit) ? credit : surfaceSource.credit,
            changes:'Voxel details learned from generated house plans and Custom roof maps with varied floor heights.'}
        }
        result.caption=net.meta.parameters.toLocaleString()+' parameters · '+net.meta.step.toLocaleString()+' updates.'+
          (stream==='invent-varied-v1' ? ' Trained on Custom roofs and varied floor heights.' :
            stream==='fresh-varied-v1' ? ' Trained on varied floor heights.' : '')+
          (result.caption ? ' '+result.caption : '')
        return result
      }
    })()
    localModel={weightId,run}
    run.catch(()=>{ if (localModel?.run===run) localModel=undefined })
  }
  return localModel.run
}

async function finishInvention (invent,net,options,progress) {
  const dual=options.compare==='finishes'
  if (!dual && options.compare!=='learned') return invent(net,options,progress)
  const {finishPasses,protect=true,temperature=.55}=options
  const networks=dual ? [options.network,options.againstNetwork] : [options.network]
  const details=finishPasses*networks.length
  const full=invent(net,options,(info,get)=>progress({...info,passes:info.passes+details,stage:info.stage || 'Shape'},get))
  const passes=options.passes*full.tried
  const total=passes+details
  // Fit the field only once. Each voxel model gets fresh random draws
  // from the same seed and sees only the unpainted shell. Run in series
  // so that one device never needs to keep two large networks warm.
  const sample={seed:full.chosenSeed,style:full.pair.style,mode:'details',
    passes:finishPasses,temperature,protect,stairs:options.stairs,airBias:options.airBias,sampler:options.sampler}
  const names=[]
  if (dual) full.labels=[]
  for (const [i,network] of networks.entries()) {
    const left=dual && !i
    const finish=await (network ? importedLot({network},progress) : model('lot'))
    const result=await finish(sample,(info,get)=>progress({...info,passes:total,
      step:passes+i*finishPasses+info.step,elapsed:full.elapsed+info.elapsed,
      stage:(dual ? (left ? 'Left · ' : 'Right · ') : '')+(info.stage || 'Details')},get),full.pair)
    full.elapsed+=result.elapsed
    if (left) {
      full.blocks=result.blocks
      full.provenance=result.provenance
    } else {
      full.learned=result.blocks
      full.rightSource=result.provenance
    }
    const name=network ? networkLabel(network) : '281k pilot'
    const steps=result.trainingSteps
    names.push(name+' · '+steps.toLocaleString()+' updates.'+stairNote(result.stairs))
    if (dual) {
      const short=network ? {varied:'Plans',mixedv:'Custom',neutral:'No cycle'}[network.split('-')[0]] ||
        name.split(' · ')[0]+(network.includes('v-') ? ' varied' : '') : 'Pilot'
      full.labels.push(short+' · '+steps/1000+'k')
      if (left) progress({split:{blocks:result.blocks,label:full.labels[0]}})
    }
  }
  delete full.pair
  full.caption+=(dual ? ' Left · '+names[0]+' Right · '+names[1] : ' Right · '+names[0])+
    ' '+finishPasses+' passes '+(protect ? 'with' : 'without')+' shell protection.'
  return full
}

async function load (type) {
  const field=type==='field' || type==='field-historic' || type==='field-guild'
  if (field || ['voxel','repair','lot'].includes(type)) {
    const [wasm,weights]=await Promise.all([field ? 'field.wasm' : type+'.wasm',
      field && type!=='field' ? type+'.bin' : type+'-model.bin'].map(async file=>
      (await asset(file)).arrayBuffer()))
    if (type==='repair') return repairNetwork(wasm,new Uint8Array(weights))
    if (field) {
      const { invent }=await import('./invent.js')
      const { roofSteps }=await import('./regions.js')
      const net=await fieldNetwork(wasm,new Uint8Array(weights))
      return async (options,progress)=>{
        const roofs=options.roofs || 'survey'
        if (net.meta.step!==roofSteps[roofs] || !!net.meta.years!==(roofs==='historic'))
          throw Error('The selected roof model does not match its weights.')
        return finishInvention(invent,net,options,progress)
      }
    }
    if (type==='lot') {
      return lotRunner(await lotNetwork(wasm,new Uint8Array(weights)))
    }
    const net=await voxelNetwork(wasm,new Uint8Array(weights))
    const { voxelSample }=await import('./voxel-sampler.js')
    return (options,progress,corrector)=>voxelSample(net,options,progress,corrector)
  }
  const wasm=await (await asset('plan.wasm')).arrayBuffer()
  if (type==='house') {
    const { default:model }=await import('./house-model.js')
    const { houseSampler,sampleHouse }=await import('./house-geometry.js')
    const sample=houseSampler(await planNetwork(wasm,model))
    return ({ prompt,seed,variation,locks })=>sampleHouse(prompt,seed,variation,locks,sample)
  }
  if (type==='description') {
    const { planDenoiser }=await import('./plan-diffusion.js')
    const model=await (await asset('plan-model.json')).json()
    const sample=planDenoiser(model,await planNetwork(wasm,model))
    return ({ prompt,seed,variation })=>sample(prompt,seed,variation)
  }
  throw Error('Unknown building model.')
}

const models=new Map()
function model (type) {
  if (!models.has(type)) models.set(type,load(type).catch(error=>{
    models.delete(type)
    throw error
  }))
  return models.get(type)
}
self.onmessage=async ({ data:{ id,type,options } })=>{
  try {
    const repair=type==='voxel' && options.repair && options.repair!=='off'
    const use=type==='field' && ['historic','guild'].includes(options.roofs) ? 'field-'+options.roofs : type
    const selected=type==='lot' && (options.weights || options.network) ?
      importedLot(options,progress=>self.postMessage({id,progress})) : model(use)
    const [run,corrector]=await Promise.all([selected,repair ? model('repair') : undefined])
    let nextFrame=0
    const result=await run(options,(progress,blocks)=>{
      // Send every pass count. A new scene involves meshing and lighting,
      // so bound snapshots independently of the speed of inference.
      if (blocks && progress.step<progress.passes && progress.elapsed>=nextFrame) {
        progress.blocks=blocks()
        nextFrame=progress.elapsed+130
      }
      self.postMessage({id,progress})
    },corrector)
    self.postMessage({ id,result })
  } catch (error) {
    self.postMessage({ id,error:error.message || 'Could not run the building model.' })
  }
}
