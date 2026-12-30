// Keep the original Custom prompt sequence and check the final layout
// before turning a roof map into a pair of training grids.
import {seededRandom} from '../../libs/noise.js'
import {surfaceLayout} from '../../schematics/field-layout.js'
import {surfaceSchematic} from '../../schematics/build-field.js'
import {lotTokens,lotSize} from '../../schematics/lot-roles.js'
import {readBlocks} from '../../schematics/format.js'
import {checkShell} from './check-shell.mjs'
import {groundAccess} from './lot-metrics.mjs'

// Draw subsets of the very same controls as Custom. Most combinations
// pick at most one word for each opposing attribute. Some deliberately
// mix surprising tags, and some leave the prompt completely free.
const groups=[['compact','sprawling'],['narrow','broad'],['simple','irregular'],
  ['low','tall'],['flat','steep'],['tiered'],['hipped']]
const random=seededRandom('invent-mix-v1')
export function inventionPrompts (net) {
  if (groups.flat().join()!==net.meta.tags.join()) throw Error('Shape vocabulary changed')
  return n=>{
    if (n%20===0) return ''
    const all=n%7===0 ? net.meta.tags : groups.map((g,i)=>g[Math.floor(random(n,i,23)*g.length)])
    const limit=Math.min(all.length,1+Math.floor(random(n,0,24)*5))
    const ranked=all.map((tag,i)=>({tag,score:random(n,i,25)})).sort((a,b)=>a.score-b.score)
    return net.meta.tags.filter(t=>ranked.slice(0,limit).some(x=>x.tag===t)).join(' ')
  }
}

export function drawInvention (field,seed,heights) {
  const layout=surfaceLayout(field,'survey','',{seed,heights})
  if (!layout) return null
  const shell=surfaceSchematic(layout,seed,'slate',4),target=surfaceSchematic(layout,seed,'slate')
  const a=lotTokens(readBlocks(shell.blocks)),b=lotTokens(readBlocks(target.blocks))
  return {layout,target,a,b}
}

export function packInvention ({layout,target,a,b},after) {
  const {grounded,clear,step,closed}=checkShell(target.blocks,target.entry)
  if (!grounded || !clear || !step || !closed) return 'envelope'
  const walk=groundAccess(b)
  for (const y of layout.levels.slice(1,-1)) {
    let n=0
    for (let j=y*4096;j<(y+1)*4096;j++) if (a[j]===3 && b[j] && walk[j+4096]) n++
    if (n<4) return 'landing'
  }
  after[0]=3
  for (let j=0;j<lotSize;j++) after[j+1]=16*a[j]+b[j]
}
