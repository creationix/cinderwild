// The network returns seven logits per cell. The browser uses the game's
// seeded RNG rather than PyTorch's batch generator. Seeded browser runs
// repeat here, but the saved Python runs use a different random stream.
import { seededRandom } from '../libs/noise.js'
import { generate } from './generate.js'
import { keyOf, readBlocks } from './format.js'
import { finishRoof } from './finish-roof.js'
import { revise } from './room-repair.js'

const mask=7, cells=24*32*32
const index=(x,y,z)=>y*1024+(z+16)*32+x+16
const cutoff={ cottage:4, roundhouse:3, stilt:8 }

function probabilities (logits,offset,bias,temperature,values) {
  let max=logits[offset]+bias
  for (let i=1;i<7;i++) max=Math.max(max,logits[offset+i])
  let sum=0
  for (let i=0;i<7;i++) {
    values[i]=Math.exp((logits[offset+i]+(i ? 0 : bias)-max)/temperature)
    sum+=values[i]
  }
  return sum
}

// Retain components that touch the display lot. Never erase a source
// block outside the redraw region, even if the generated part floats.
function grounded (grid) {
  const keep=new Uint8Array(cells), queue=new Uint16Array(cells)
  let tail=0
  function add (id) {
    if (grid[id] && !keep[id]) { keep[id]=1; queue[tail++]=id }
  }
  for (let i=0;i<1024;i++) add(i)
  for (let head=0;head<tail;head++) {
    const id=queue[head]
    if ((id&31)>0) add(id-1)
    if ((id&31)<31) add(id+1)
    if ((id&992)>0) add(id-32)
    if ((id&992)<992) add(id+32)
    if (id>=1024) add(id-1024)
    if (id<cells-1024) add(id+1024)
  }
  return keep
}

export function voxelSample (network,options,progress,corrector) {
  const { seed,family,mode,temperature,passes,finish,repair='off' }=options
  const rounds=repair==='off' ? 0 : options.rounds ?? 3
  const { meta,tokens,predict }=network
  const kind=meta.families.indexOf(family)
  if (kind<0 || !['whole','wing','roof'].includes(mode) ||
      !Number.isInteger(passes) || passes<1 || passes>1024 ||
      typeof seed!=='string' || !seed.length || seed.length>80 ||
      !Number.isFinite(temperature) || temperature<.25 || temperature>1.5 ||
      !['off','learned','rooms'].includes(repair) || !Number.isInteger(rounds) || rounds<0 || rounds>8 ||
      (repair!=='off' && !rounds) || (repair==='rooms' && finish!=='raw') ||
      !['raw','smooth','balanced','fit'].includes(finish)) throw Error('Invalid diffusion settings.')
  if (rounds && corrector?.meta.parent!==meta.step) throw Error('Missing or incompatible repair model.')
  const random=seededRandom(seed)
  const fixed=new Map()
  const edit=mode!=='whole', bias=edit ? .7 : 0
  const locked=(x,y)=>mode==='wing' ? x<2 : mode==='roof' && y<cutoff[family]
  tokens.fill(mask)
  let source,reference
  if (edit) {
    const seeds=meta.seeds[kind]
    const base=options.sourceSeed ?? seed
    const select=/^[0-9]{1,10}$/.test(base) ? Number(base)%seeds.length : Math.floor(seededRandom(base)(0,0,23)*seeds.length)
    reference=seeds[select]
    const experimental=Number(reference.split('-').at(-1))%2===1
    const rows=[...generate(family,reference,experimental)].flatMap(([,batch])=>batch)
    source=readBlocks([...new Map(rows.map(row=>[keyOf(...row),row])).values()])
    for (let i=0;i<cells;i++) if (locked((i&31)-16,i>>10)) tokens[i]=0
    for (const row of source) {
      const [x,y,z,material]=row
      if (x< -16 || x>=16 || y>=24 || z< -16 || z>=16) throw Error('Source exceeds the model grid.')
      if (!locked(x,y)) continue
      const id=index(x,y,z), role=meta.roles.findIndex(names=>names.includes(material))
      if (role<1) throw Error('Unknown source material.')
      tokens[id]=role
      fixed.set(id,row)
    }
  }
  function blocks (connected) {
    const rows=[]
    for (let id=0;id<cells;id++) {
      if (tokens[id]===0 || tokens[id]===mask || (connected && !connected[id] && !fixed.has(id))) continue
      rows.push(fixed.get(id) || [(id&31)-16,id>>10,((id>>5)&31)-16,meta.materials[tokens[id]]])
    }
    return rows
  }

  const values=new Float64Array(7), scores=new Float32Array(cells)
  const reveal=new Uint16Array(cells)
  let missing=tokens.reduce((sum,t)=>sum+Number(t===mask),0)
  const start=performance.now()
  for (let step=1;step<=passes;step++) {
    const left=passes-step+1
    const logits=predict(kind)
    let count=0
    for (let id=0;id<cells;id++) {
      if (tokens[id]!==mask) continue
      if (!edit && random(id,step,1)>=1/left) continue
      if (edit && left>1) {
        const sum=probabilities(logits,id*7,bias,1,values)
        scores[id]=1/sum+random(id,step,2)*.12*left/passes
      }
      reveal[count++]=id
    }
    if (edit && left>1) {
      reveal.subarray(0,count).sort((a,b)=>scores[b]-scores[a])
      count=Math.ceil(missing/left)
    }
    for (let j=0;j<count;j++) {
      const id=reveal[j]
      const sum=probabilities(logits,id*7,bias,temperature,values)
      let sample=random(id,step,3)*sum, role=0
      while (role<6 && sample>=values[role]) sample-=values[role++]
      tokens[id]=role
    }
    missing-=count
    progress?.({ step,passes:passes+rounds,missing,elapsed:performance.now()-start },blocks)
  }
  if (missing) throw Error('Voxel sampling left unresolved cells.')
  const supported=grounded(tokens)
  let raw=blocks(supported), draft,changes
  if (rounds) {
    draft=raw
    // Protect the original air as well as its material blocks. Revise
    // exactly the same grounded draft that we show in a comparison.
    const protectedCells=new Uint8Array(cells)
    if (edit) for (let i=0;i<cells;i++) protectedCells[i]=locked((i&31)-16,i>>10)
    for (let i=0;i<cells;i++) if (!supported[i] && !protectedCells[i]) tokens[i]=0
    for (let round=1;round<=rounds;round++) {
      const seal=round===rounds && repair==='rooms'
      revise(corrector,kind,tokens,protectedCells,seal)
      progress?.({ step:passes+round,passes:passes+rounds,missing,round,seal,elapsed:performance.now()-start },blocks)
    }
    raw=blocks(grounded(tokens))
    const before=new Map(draft.map(row=>[keyOf(...row),row[3]]))
    let added=0,replaced=0
    for (const row of raw) {
      const id=keyOf(...row)
      if (!before.has(id)) added++
      else if (before.get(id)!==row[3]) replaced++
      before.delete(id)
    }
    changes={ added,removed:before.size,replaced }
  }
  // A roof redraw locks by height. Apply any cosmetic finish above
  // that height only, preserving every known cell including empty air.
  const adjusted=finishRoof(raw,finish,x=>mode==='wing' && x<2,family)
  let result=adjusted.blocks
  if (mode==='roof' && finish!=='raw') {
    result=result.filter(([x,y])=>!locked(x,y))
    result.push(...fixed.values())
  }
  return { name:meta.labels[kind],blocks:result,raw,draft,changes,reference,source,
    repairTraining:rounds ? corrector.meta.step : undefined,
    elapsed:performance.now()-start,trainingSteps:meta.step }
}
