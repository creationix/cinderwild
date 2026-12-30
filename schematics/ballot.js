import { format, height, keyOf, readBlocks, width } from './format.js'
import { designs } from './generate.js'
import { houseSource } from './house-geometry.js'
import { roofSource } from './build-field.js'
import { regions,roofSteps } from './regions.js'
import { validHeights } from './storeys.js'
import { shapeWords,surfaceTags } from './field-sampler.js'
import { houseStyles } from './build-house.js'
import { lotSource } from './lot-sampler.js'
import { seededRandom } from '../libs/noise.js'

export const voteFormat = 'cinderwild-building-votes-1'
// Voxel ballots use fresh seeds and a fixed sampler. Preserve the settings
// with the rows so later experiments can be kept separate.
export const voxelDesigns={
  'voxel-cottage':'Voxel cottage',
  'voxel-roundhouse':'Voxel roundhouse',
  'voxel-stilt':'Voxel stilt lodge'
}
export const voxelBallot={ mode:'whole',temperature:.6,passes:32,finish:'raw',trainingSteps:3000 }
export const repairedBallot={ ...voxelBallot,repair:'rooms',rounds:3,repairTraining:4800 }
export const fieldBallot={passes:32,guidance:1.5,trainingSteps:10000}
export const lotBallot={mode:'details',family:'house',style:'slate',passes:16,temperature:.55,airBias:1.4,protect:true}
export const fieldFinish={finishPasses:16,temperature:.55,airBias:1.4,sampler:'revise',protect:true,stairs:true}
const cues=['','steep hipped','low broad irregular','compact steep','sprawling irregular tiered',
  'narrow tall','broad hipped','sprawling steep irregular','flat tiered']
export const fieldCue=seed=>cues[Math.floor(seededRandom(seed)(0,0,832)*cues.length)]
const lot=design=>design==='lot-house' || design==='lot-reference'
export function customInvention (result,{seed,prompt='',style='',passes,guidance,land='',building='survey',roofs='survey',heights},round=false) {
  // Store only the words understood by the model. Free text stays local.
  return {format,design:round ? 'regional' : 'field-custom',seed,experimental:true,blocks:result.blocks,
    diffusion:{tags:surfaceTags(prompt,shapeWords),style,passes,guidance,trainingSteps:result.trainingSteps,
      ...(land || roofs!=='survey' ? {land,building,roofs} : {}),...(heights ? {heights} : {})}}
}
// The roof draw and finish have independent weights. Keep the roof
// settings common to a pair and record the exact voxel model on each side.
export function finishedInvention (result,request,right) {
  const item=customInvention(result,{...request,seed:result.chosenSeed})
  return {...item,name:result.land ? regions[result.land].name : 'Invented building',design:'field-finish',
    blocks:right ? result.learned : result.blocks,levels:result.levels,
    provenance:right ? result.rightSource : result.provenance,
    finish:{...fieldFinish,network:right ? request.againstNetwork : request.network}}
}
function checkedInvention (settings,regional) {
  const {tags,style,passes,guidance,trainingSteps,heights}=settings || {}
  const {land='',building='survey',roofs='survey'}=settings || {}
  const form=Object.hasOwn(regions,land) ? regions[land].form : undefined
  if (!Array.isArray(tags) || tags.length>shapeWords.length || new Set(tags).size!==tags.length ||
      tags.some(tag=>!shapeWords.includes(tag)) || typeof style!=='string' || style && !Object.hasOwn(houseStyles,style) ||
      !Number.isInteger(passes) || passes<1 || passes>1024 || !Number.isFinite(guidance) ||
      guidance<0 || guidance>3 || !Object.hasOwn(roofSteps,roofs) || trainingSteps!==roofSteps[roofs] ||
      typeof land!=='string' || typeof building!=='string' || typeof roofs!=='string' ||
      heights!==undefined && !validHeights(heights,true) ||
      (land ? !form || building!==form && !(building==='hall' && form==='house') : building!=='survey') ||
      regional && (!land || style || passes!==32 || guidance!==1.5 || roofs!==regions[land].roofs))
    throw Error('Invalid invented building settings.')
  return {tags,style,passes,guidance,trainingSteps,...(land || roofs!=='survey' ? {land,building,roofs} : {}),
    ...(heights ? {heights} : {})}
}
function checkedSettings (provided,expected) {
  if (!Object.entries(expected).every(([key,value])=>provided?.[key]===value) ||
      Object.keys(provided).length!==Object.keys(expected).length)
    throw Error('Invalid voxel vote settings.')
  return expected
}

export function readBallot (data) {
  const { mode,answer,at } = data
  const reviewer = data.reviewer ?? 'human'
  const pair = mode==='pair' && ['a','b','tie','neither'].includes(answer)
  const single = mode==='single' && ['good','bad'].includes(answer)
  if (!(pair || single) || !['human','agent'].includes(reviewer) || typeof at!=='string' || !Number.isFinite(Date.parse(at)))
    throw Error('Invalid workshop vote.')
  if (!Array.isArray(data.builds) || data.builds.length!==(pair ? 2 : 1)) throw Error('A vote has the wrong number of builds.')
  const builds = data.builds.map(build => {
    const { design,seed } = build
    const voxel=Object.hasOwn(voxelDesigns,design)
    const custom=design==='field-custom' && single || design==='regional' || design==='field-finish'
    if (build.format!==format || !(voxel || lot(design) || custom || design==='field' || Object.hasOwn(designs,design)) ||
        typeof seed!=='string' || (custom ? !seed.trim() || seed.length>80 : !/^[a-z0-9]{1,12}$/.test(seed)))
      throw Error('Invalid workshop vote build.')
    const blocks = readBlocks(build.blocks)
    const result={ format,name:designs[design],design,seed,experimental:build.experimental===true,blocks }
    if (design==='house') {
      result.provenance=houseSource
      if (build.heights!==undefined) {
        if (!validHeights(build.heights))
          throw Error('Invalid plan heights.')
        result.heights=build.heights
      }
      if (build.storeys!==undefined) {
        if (![2,3].includes(build.storeys) || !['fixed','varied'].includes(build.heights))
          throw Error('Invalid height comparison.')
        result.storeys=build.storeys
      }
    }
    if (voxel) {
      const settings=build.diffusion?.repair===undefined ? voxelBallot : repairedBallot
      result.name=voxelDesigns[design]
      result.diffusion=checkedSettings(build.diffusion,settings)
    }
    if (design==='field' || custom) {
      result.name='Invented building'
      const regional=design==='regional' || design==='field-finish' && !!build.diffusion?.land
      result.diffusion=custom ? checkedInvention(build.diffusion,regional) : checkedSettings(build.diffusion,fieldBallot)
      result.provenance=roofSource(result.diffusion.roofs)
      if (result.diffusion.land) result.name=regions[result.diffusion.land].name
      if (design==='field-finish') {
        const network=build.finish?.network
        const {heights,passes,guidance,style,roofs='survey'}=result.diffusion
        if (typeof network!=='string' || !/^(varied|mixedv)-[1-9][0-9]{3,5}$/.test(network) ||
            +network.split('-')[1]%5000 || +network.split('-')[1]>100000 ||
            heights!=='varied' || passes!==32 || guidance!==1.5 || style || !regional && roofs!=='survey')
          throw Error('Invalid invented house finish.')
        result.finish=checkedSettings(build.finish,{...fieldFinish,network})
        if (network.startsWith('mixedv-') && roofs==='historic') result.provenance=roofSource()
      }
    }
    if (lot(design)) {
      const {trainingSteps,heights,network}=build.diffusion || {}
      const expected={...lotBallot,trainingSteps}
      if (network!==undefined) {
        if (typeof network!=='string' || !/^(?:varied|neutral|mixedv|[123]0v?)-[1-9][0-9]{3,5}$/.test(network) ||
            +network.split('-')[1]!==trainingSteps || trainingSteps%5000 || trainingSteps>100000)
          throw Error('Invalid model revision.')
        expected.network=network
      } else if (![3000,5000,8500].includes(trainingSteps)) throw Error('Invalid model revision.')
      // Older pilot ballots omitted heights. Their source was always fixed.
      if (heights!==undefined || network!==undefined) {
        if (!validHeights(heights)) throw Error('Invalid finish heights.')
        expected.heights=heights
      }
      result.name='House finish'
      result.diffusion=checkedSettings(build.diffusion,expected)
      result.provenance=lotSource
    }
    return result
  })
  if (pair && builds.some(b=>b.storeys!==undefined) &&
      (!builds.every(b=>b.design==='house' && b.seed===builds[0].seed && b.storeys===builds[0].storeys &&
        b.experimental===builds[0].experimental) || builds[0].heights===builds[1].heights))
    throw Error('Expected two floor patterns on one plan.')
  if (pair && builds.some(b=>lot(b.design)) &&
      (!builds.every(b=>lot(b.design)) || builds[0].seed!==builds[1].seed ||
       builds[0].design===builds[1].design || JSON.stringify(builds[0].diffusion)!==JSON.stringify(builds[1].diffusion)))
    throw Error('Expected two finishes of the same shell.')
  if (pair && builds.some(b=>b.design==='regional') &&
      (!builds.every(b=>b.design==='regional') || builds[0].seed===builds[1].seed ||
       JSON.stringify(builds[0].diffusion)!==JSON.stringify(builds[1].diffusion)))
    throw Error('Expected two variants of the same regional brief.')
  if (pair && builds.some(b=>b.design==='field-finish')) {
    const [a,b]=builds
    if (a.design!==b.design || a.seed!==b.seed || JSON.stringify(a.diffusion)!==JSON.stringify(b.diffusion) ||
        a.finish.network===b.finish.network || a.finish.network.split('-')[1]!==b.finish.network.split('-')[1])
      throw Error('Expected two models at the same step on one invented house.')
  }
  return { mode,answer,reviewer,at:new Date(at).toISOString(),builds }
}

// Large houses can exceed the server limit even after gzipping JSON rows.
// Delta-code lot indices in the original order, keeping the material names
// with the vote so it will still decode after the game adds more materials.
const packable=design=>design==='house' || design==='field' || design==='field-custom' || design==='field-finish' || design==='regional' || lot(design) || Object.hasOwn(voxelDesigns,design)
function compact (build) {
  if (!packable(build.design) || build.blocks.some(row=>row.length!==4)) return build
  const palette=[...new Set(build.blocks.map(row=>row[3]))]
  let last=0
  const cells=build.blocks.map(row=>{
    const key=keyOf(...row), delta=key-last
    last=key
    return delta*palette.length+palette.indexOf(row[3])
  })
  return { ...build,blocks:{ palette,cells } }
}
function expand (build) {
  if (!packable(build.design) || Array.isArray(build.blocks)) return build
  const { palette,cells }=build.blocks
  const limit=width*width*height
  if (!Array.isArray(cells) || cells.length>limit || !Array.isArray(palette) || palette.length>256 || !palette.length && cells.length)
    throw Error('Invalid compressed house.')
  let key=0
  const blocks=cells.map(code=>{
    if (!Number.isSafeInteger(code)) throw Error('Invalid house block.')
    const delta=Math.floor(code/palette.length)
    key+=delta
    if (key<0 || key>=limit) throw Error('House blocks exceed the schematic lot.')
    return [key%width-width/2,Math.floor(key/(width*width)),Math.floor(key/width)%width-width/2,palette[code-delta*palette.length]]
  })
  return { ...build,blocks }
}

export async function encodeBallot (raw) {
  const vote=readBallot(raw), encoder=new TextEncoder()
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(vote)))
  const bytes=encoder.encode(JSON.stringify({ ...vote,builds:vote.builds.map(compact) }))
  const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  const packed=await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  const payload=btoa(String.fromCharCode(...new Uint8Array(packed)))
  if (payload.length>48000) throw Error('This vote is too large to sync.')
  return { id, mode:vote.mode, answer:vote.answer, reviewer:vote.reviewer, payload }
}

export async function decodeBallot (stored) {
  const bytes=Uint8Array.from(atob(stored.payload),c=>c.charCodeAt(0))
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const parts=[]
  let size=0
  try {
    for (;;) {
      const { done,value }=await reader.read()
      if (done) break
      size+=value.length
      if (size>512000) throw Error('Vote payload is too large.')
      parts.push(value)
    }
    const data=JSON.parse(await new Blob(parts).text())
    if (Array.isArray(data.builds) && data.builds.length<=2) data.builds=data.builds.map(expand)
    const vote=readBallot(data)
    if (vote.mode!==stored.mode || vote.answer!==stored.answer || vote.reviewer!==stored.reviewer) throw Error('Vote metadata does not match its payload.')
    return vote
  } finally { await reader.cancel() }
}
