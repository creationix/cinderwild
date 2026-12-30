import { diffuseField } from './field-sampler.js'
import { surfaceLayout,surfaceBlocks } from './field-layout.js'
import { surfaceSchematic,surfaceStyle,roofSource } from './build-field.js'
import { regions } from './regions.js'
import { shapeMatch } from './shape-match.js'
import { rises } from './storeys.js'
import { surfaceTreads } from './stairs.js'

// The only geometric input is the network's own prediction. A failed
// fit is reported to the player, never replaced by a stock building.
export function invent (net,options,progress) {
  const {style,candidates=[options.seed],passes=32,land='',roofs='survey'}=options
  const building=options.building??(land ? regions[land]?.form : 'survey')
  if (land && (!Object.hasOwn(regions,land) ||
      building!==regions[land].form && !(building==='hall' && regions[land].form==='house')))
    throw Error('Unknown building tradition.')
  if (!Array.isArray(candidates) || ![1,4,64].includes(candidates.length) || candidates[0]!==options.seed)
    throw Error('Invalid seed choices.')
  const start=performance.now()
  const search=candidates.length===64
  let best,tried=0
  for (const [i,seed] of candidates.entries()) {
    tried++
    const prediction=diffuseField(net,{...options,seed},(info,field)=>progress?.({
      ...info,step:i*passes+info.step,passes:passes*candidates.length,elapsed:performance.now()-start,
      stage:candidates.length>1 ? 'Seed '+(i+1)+(search ? ' of up to ' : ' of ')+candidates.length : undefined
    },()=>surfaceBlocks(field)))
    const layout=surfaceLayout(prediction.field,building,land,{seed,heights:options.heights})
    if (!layout) continue
    const match=shapeMatch(layout,prediction.words)
    if (!best || match.score>best.match.score) best={seed,prediction,layout,match}
    if (search && match.matched.length===prediction.words.length) break
  }
  if (!best) throw Error('The model left too little connected floor space. Try another seed or lower guidance.')
  const {seed,prediction,layout,match}=best
  const {words,trainingSteps}=prediction
  const elapsed=performance.now()-start
  const count=layout.volumes.length
  const full=surfaceSchematic(layout,seed,style)
  const label=words.length ? 'Fitted tags · '+(match.matched.join(' · ') || 'None of the requested tags') : 'Free draw'
  const levels=land || options.heights ? 'Floor heights · '+rises(layout.levels).join(' / ')+' blocks. ' : ''
  const choice=search ? (match.matched.length===words.length ? 'All tags matched on try '+tried+'. ' : 'Closest of 64. ') :
    tried>1 ? 'Closest of four. ' : ''
  const caption=levels+choice+label+' · '+count+' roof section'+(count===1 ? '' : 's')+
    ' · '+Math.round(100*layout.overlap)+'% footprint overlap after fitting.'
  const raw=options.compare==='surface' ? surfaceBlocks(prediction.field) : undefined
  const source=options.compare==='structure' ? surfaceSchematic(layout,seed,style,4).blocks : undefined
  const result={...full,levels:layout.levels,name:land ? regions[land].name+' · '+seed : 'Invented building',
    land,roofs,building,provenance:roofSource(roofs),chosenSeed:seed,matched:match.matched,
    elapsed,trainingSteps,tried,raw,source,caption}
  if (options.compare==='builder') {
    const alternate=layout.building==='survey' ? 'house' : 'survey'
    const other=surfaceLayout(prediction.field,alternate,land,{seed,heights:options.heights})
    result.alternate=surfaceSchematic(other,seed,style).blocks
    result.otherLevels=other.levels
  }
  if (options.compare==='heights') {
    const other=surfaceLayout(prediction.field,building,land,{seed,heights:options.againstHeights})
    result.alternate=surfaceSchematic(other,seed,style).blocks
    result.otherLevels=other.levels
  }
  if (options.compare==='learned' || options.compare==='finishes') {
    const shell=surfaceSchematic(layout,seed,'slate',4)
    result.pair={bare:shell.blocks,entry:shell.entry,style:surfaceStyle(seed,style),treads:()=>surfaceTreads(layout,new Set(),false),
      colors:land && !style ? regions[land].p : undefined,provenance:result.provenance}
  }
  return result
}
