// Masked voxel diffusion over the complete 64 x 48 x 64 Cinderwild lot.
import { seededRandom } from '../libs/noise.js'
import { format,keyOf,readBlocks,width } from './format.js'
import { lotMaterials,lotSize,lotTokens,palette } from './lot-roles.js'
import { designHouse,houseSource } from './house-geometry.js'
import { houseSchematic,houseStyles } from './build-house.js'
import { houseTreads } from './stairs.js'

const mask=12, area=width*width
const labels=['Cottage','Roundhouse','Stilt lodge','House']
export const lotSource={...houseSource,
  changes:'Trained on 3DBAG-derived synthetic houses from the workshop and three procedural families. The model predicts full-size Cinderwild blocks.'}

export function supported (tokens) {
  const keep=new Uint8Array(lotSize), queue=new Uint32Array(lotSize)
  let tail=0
  function add (i) {
    if (tokens[i] && tokens[i]!==mask && !keep[i]) {
      keep[i]=1
      queue[tail++]=i
    }
  }
  for (let i=0;i<area;i++) add(i)
  for (let head=0;head<tail;head++) {
    const i=queue[head]
    if (i%width) add(i-1)
    if (i%width<width-1) add(i+1)
    if (i%area>=width) add(i-width)
    if (i%area<area-width) add(i+width)
    if (i>=area) add(i-area)
    if (i<lotSize-area) add(i+area)
  }
  return keep
}

export function lotRows (tokens,materials=lotMaterials) {
  const rows=[]
  for (let id=0;id<lotSize;id++) {
    const role=tokens[id]
    if (role && role!==mask) rows.push([id%64-32,id>>12,((id>>6)&63)-32,materials[role]])
  }
  return rows
}

export function housePair (layout) {
  const bare=houseSchematic(layout,'slate',true)
  return {bare:bare.blocks,entry:layout.entry,treads:()=>houseTreads(layout,false),
    full:()=>houseSchematic(layout,'slate').blocks}
}

// Guard the envelope and approach. Materials, glass and projections
// still come from the network. The raw comparison omits these guards.
export function protectShell (tokens,hint,{x,z}) {
  for (let i=0;i<lotSize;i++) if (hint[i] && !tokens[i]) tokens[i]=hint[i]
  for (let u=x-1;u<=x+1;u++) for (let v=z-1;v<=Math.min(31,z+7);v++) {
    if (v<=z+6 && !tokens[keyOf(u,0,v)]) tokens[keyOf(u,0,v)]=2
    for (let y=1;y<=(v===z ? 4-Math.abs(u-x) : 3);y++) tokens[keyOf(u,y,v)]=0
  }
}

// A tall hall can have a clear door and stairwell with a pile of blocks
// between them. Search inside the footprint, charging one per cell removed.
// Each tile costs the same from all directions, so the first visit from a
// cheapest predecessor is enough. Never cut the shell or a new tread.
function approach (changes,tokens,hint,steps,entry) {
  const bottom=new Set(steps.filter(i=>i>=area && i<2*area).map(i=>i-area))
  if (!bottom.size) return
  const first=keyOf(entry.x,0,entry.z-1)
  if (hint[first]!==11) return
  const previous=new Int16Array(area).fill(-1), queue=[[first]]
  previous[first]=first
  const solid=i=>(changes.get(i) ?? tokens[i])!==0
  for (let cost=0;cost<queue.length;cost++) for (const i of queue[cost] || []) {
    for (const j of [i-width,i-1,i+1,i+width]) {
      if (j<0 || j>=area || Math.abs(j%width-i%width)>1) continue
      if (bottom.has(j)) {
        for (let p=i;p!==first;p=previous[p]) {
          changes.set(p+area,0)
          changes.set(p+2*area,0)
        }
        return
      }
      if (previous[j]!==-1 || hint[j]!==11) continue
      const feet=j+area, head=feet+area
      if (hint[feet] || hint[head] || changes.get(feet) || changes.get(head)) continue
      previous[j]=i
      const next=cost+Number(solid(feet))+Number(solid(head))
      const layer=queue[next]??=[]
      layer.push(j)
    }
  }
}

// Optional, after sampling. Use only the floor plan, never the target.
// Put a block below each tread so it joins its neighbour. Leave three
// cells clear above it, including the hole through the landing.
export function fitStairs (tokens,hint,treads,entry) {
  const changes=new Map()
  const steps=Array.from(treads,([x,y,z])=>keyOf(x,y,z))
  // Clear the approach and landing before placing the next flight.
  // Restrict this to interior floor tiles in the unfinished shell.
  const floor=i=>hint[i]===3 || hint[i]===11
  for (const i of steps) for (const base of [i-area,i]) if (floor(base)) {
    for (let dx=-2;dx<=2;dx++) for (let dz=-2;dz<=2;dz++) {
      const spot=base+dz*width+dx
      if (!floor(spot)) continue
      for (let j=spot+area;j<=spot+3*area;j+=area) if (!hint[j]) changes.set(j,0)
    }
  }
  for (const i of steps) {
    for (let j=i-area;j<=i;j+=area) changes.set(j,tokens[j] || 7)
    for (let j=i+area;j<=i+3*area;j+=area) changes.set(j,0)
  }
  if (entry) approach(changes,tokens,hint,steps,entry)
  let edits=0
  for (const [j,t] of changes) if (tokens[j]!==t) {
    tokens[j]=t
    edits++
  }
  return edits
}

export function lotSample (net,options,progress,pair) {
  const {seed,sourceSeed=seed,mode='whole',family='house',passes=16,temperature=.55,
    style='slate',protect=true,sampler='posterior'}=options
  const {tokens,hint,meta}=net
  const kind=meta.families.indexOf(family)
  if (kind<0 || typeof seed!=='string' || !seed.length || seed.length>80 ||
      typeof sourceSeed!=='string' || !sourceSeed || sourceSeed.length>80 ||
      !Number.isInteger(passes) || passes<1 || passes>1024 ||
      !Number.isFinite(temperature) || temperature<.15 || temperature>1.5 ||
      !Object.hasOwn(houseStyles,style) || !['whole','details','roof','wing'].includes(mode) ||
      !['posterior','confident','revise'].includes(sampler) ||
      (mode!=='whole' && family!=='house')) throw Error('Invalid full-lot settings.')
  const details=mode==='details', edit=mode==='roof' || mode==='wing'
  const random=seededRandom(seed), materials=palette(pair?.colors || houseStyles[style])
  const start=performance.now()
  let reference,source,original
  const locked=id=>mode==='wing' ? id%64<34 : mode==='roof' && id<12*area
  tokens.fill(mask)
  hint.fill(mask)
  if (mode!=='whole') {
    reference=sourceSeed
    pair??=housePair(designHouse(options.prompt || '',sourceSeed,1,{},options.heights))
    const base=lotTokens(readBlocks(details ? pair.bare : pair.full()))
    source=lotRows(base,materials)
    if (details) {
      hint.set(base)
      if (options.teacher) original=lotRows(lotTokens(pair.full()),materials)
    } else {
      for (let i=0;i<lotSize;i++) if (locked(i)) tokens[i]=base[i]
    }
  }
  const weights=new Float64Array(mask)
  // Training gives edits extra weight compared to surrounding air.
  // Restore a prior for air when sampling freely around the walls.
  const air=options.airBias ?? (details ? 1.4 : 1)
  if (!Number.isFinite(air) || Math.abs(air)>4) throw Error('Invalid air bias.')
  const confidence=new Float32Array(lotSize)
  const repair=sampler==='revise' ? Math.floor(passes*.25) : 0
  const initial=passes-repair
  const compare=options.compare==='revision'
  if (compare && !repair) throw Error('Use at least four passes to revisit blocks.')
  let first
  let missing=tokens.reduce((sum,t)=>sum+(t===mask),0)
  for (let step=1;step<=passes;step++) {
    const revisit=step>initial
    if (revisit) {
      // Reopen a different subset of low-confidence decisions each time.
      // They now have neighbours that were unavailable on the first try.
      for (let i=0;i<lotSize;i++) {
        if (locked(i) || confidence[i]>.989) continue
        if (random(i,step,663)<.08+.67*(1-confidence[i])) {
          tokens[i]=mask
          missing++
        }
      }
    }
    const logits=net.predict(details ? 4 : kind)
    const left=revisit ? 1 : initial-step+1
    for (let i=0;i<lotSize;i++) {
      if (tokens[i]!==mask) continue
      const draw=random(i,step,661)
      if (sampler==='posterior' && draw>=1/left) continue
      const j=i*mask
      if (hint[i]===0 || !details) logits[j]+=air
      let max=-Infinity,best=0
      for (let k=0;k<mask;k++) if (logits[j+k]>max) { max=logits[j+k];best=k }
      if (sampler!=='posterior' && left>1) {
        let mass=1
        for (let k=0;k<mask;k++) if (k!==best) mass+=Math.exp(logits[j+k]-max)
        const threshold=1-.75*Math.pow(step/initial,1.2)
        if (1/mass<threshold && draw>=.18/left) continue
      }
      let sum=0
      for (let k=0;k<mask;k++) {
        weights[k]=Math.exp((logits[j+k]-max)/(revisit ? temperature*.6 : temperature))
        sum+=weights[k]
      }
      let pick=random(i,step,662)*sum, role=0
      while (role<mask-1 && pick>=weights[role]) pick-=weights[role++]
      tokens[i]=role
      confidence[i]=weights[role]/sum
      missing--
    }
    // A comparison takes one snapshot of this very run. Never feed
    // grounded blocks, shell repairs or fitted stairs back to the model.
    if (compare && step===initial) first=tokens.slice()
    progress?.({step,passes,missing,stage:revisit ? 'Revisiting blocks' : undefined,
      elapsed:performance.now()-start},()=>lotRows(tokens,materials))
  }
  if (missing) throw Error('Full-lot sampling left unresolved cells.')
  const raw=lotRows(tokens,materials)
  function finish (grid) {
    if (details && protect) protectShell(grid,hint,pair.entry)
    const stairs=details && protect && options.stairs ? fitStairs(grid,hint,pair.treads(),pair.entry) : undefined
    const keep=supported(grid)
    for (let i=0;i<lotSize;i++) if (!keep[i] && !(edit && locked(i))) grid[i]=0
    return stairs
  }
  const stairs=finish(tokens)
  if (first) finish(first)
  let revised=0
  const changes={added:0,removed:0,replaced:0}
  for (let i=0;i<lotSize;i++) {
    if (first && first[i]!==tokens[i]) revised++
    if (details && hint[i]!==tokens[i]) changes[hint[i] ? tokens[i] ? 'replaced' : 'removed' : 'added']++
  }
  const blocks=lotRows(tokens,materials)
  return {format,name:details ? 'Voxel details' : 'Full-lot '+labels[kind],blocks,raw,source,original,
    reference,changes:details ? changes : undefined,provenance:pair?.provenance || lotSource,
    revision:first ? {initial,passes:repair,revised,before:lotRows(first,materials)} : undefined,
    stairs,trainingSteps:meta.step,elapsed:performance.now()-start}
}
