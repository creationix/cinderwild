// From a regional roof sample to a finite, replayable street of houses.
// node dev/diffusion/village-plans.mjs [output.js] [raw-plans.json]
// The optional intermediate cache is for repeating the selection step.
import { readFile,writeFile } from 'node:fs/promises'
import { fieldNetwork } from '../../schematics/wasm-models.js'
import { regionalOptions,regions } from '../../schematics/regions.js'
import { diffuseField } from '../../schematics/field-sampler.js'
import { surfaceLayout } from '../../schematics/field-layout.js'
import { checkShell } from './check-shell.mjs'
import { roofSource } from '../../schematics/build-field.js'
import { sides } from '../../libs/roof.js'
import { furniture,villageHouse } from '../../libs/village-house.js'

const [, ,output='schematics/village-plans.js',cache]=process.argv
const lands=Object.keys(regions).filter(land=>land!=='underground')
const options=(land,id)=>regionalOptions(land,'travel-'+id,'cue-'+(id>>1))
async function draw () {
  const wasm=await readFile('schematics/field.wasm'), nets={}, all=[]
  for (const land of lands) {
    const {roofs}=regions[land], file=roofs==='survey'?'model':roofs
    const net=nets[roofs]??=await fieldNetwork(wasm,await readFile('schematics/field-'+file+'.bin'))
    for (let id=0;id<64;id++) {
      const o=options(land,id)
      const {field}=diffuseField(net,o)
      const plan=surfaceLayout(field,o.building,land,o)
      if (!plan) continue
      const sections=plan.volumes.map(({walls:w,alongX,eave,pitch,shape})=>
        [w.left,w.right,w.back,w.front,+alongX,eave,pitch,shape])
      all.push({land,seed:o.seed,levels:plan.levels,sections})
    }
    console.log('Sampled',land)
  }
  if (cache) await writeFile(cache,JSON.stringify(all))
  return all
}

// Fit the roof *planes* to a lot. Keep pitches, ridge axes, relative
// heights and overlaps. Odd spans keep gables and stairs on block centres.
// A habitable wing needs at least a 9×9 footprint for the stair well.
function fit ({land,seed,sections,levels},size) {
  const id=Number(seed.slice(7)), {building}=options(land,id)
  const l=Math.min(...sections.map(s=>s[0])), r=Math.max(...sections.map(s=>s[1]))
  const b=Math.min(...sections.map(s=>s[2])), f=Math.max(...sections.map(s=>s[3]))
  const scale=Math.min(1,(14+size*4)/(r-l),(12+size*4)/(f-b))
  function axis (start,end,minimum) {
    const half=Math.max(minimum,Math.round((end-start)*scale/2))
    const at=n=>2*Math.round((n-start)*half/(end-start))-half
    return (a,b)=>{
      const left=at(a),right=at(b)
      if (right-left>=8) return [left,right]
      const x=Math.min(half-8,Math.max(-half,Math.round((left+right)/2)-4))
      return [x,x+8]
    }
  }
  const x=axis(l,r,5),z=axis(b,f,4)
  const high=Math.max(...sections.map(s=>s[5]))
  const stories=Math.min(levels.length-1,size===0 ? 1 : 2)
  const parts=[]
  for (const [a,c,d,e,along,y,pitch,shape] of sections) {
    const h=levels[Math.max(1,stories-(levels.indexOf(high-1)-levels.indexOf(y-1)))]+1
    const row=[...x(a,c),...z(d,e),along,h,pitch,shape]
    if (!parts.some(part=>part.join()===row.join())) parts.push(row)
  }
  return {id,building,levels:levels.slice(0,stories+1),parts}
}

const key=(x,y,z)=>x+64*z+4096*y
function prepare (source,size) {
  const plan=fit(source,size)
  const {blocks,entry}=villageHouse(source.land,plan)
  let r=0,h=0
  const cells=new Map(), roof=new Map()
  for (const [x,y,z,name] of blocks) {
    if (![x,y,z].every(Number.isInteger)) return
    cells.set(key(x,y,z),name)
    if (y) roof.set(key(x,0,z),Math.max(y,roof.get(key(x,0,z))||0))
    r=Math.max(r,Math.abs(x),Math.abs(z))
    h=Math.max(h,y)
  }
  if (r>15 || h>32 || Math.abs(entry.x)>r-5) return
  const at=(x,y,z)=>cells.get(key(x,y,z))
  // Fit the workbench and supplies against real interior walls. Do not
  // block the entrance, a window or the first tread of a staircase.
  const spaces=blocks.filter(([x,y,z,kind])=>!y && kind==='parquet' &&
    !at(x,1,z) && !at(x,2,z) && !at(x,3,z) &&
    (Math.abs(x-entry.x)>1 || z<entry.z-3) &&
    sides.some(([a,b])=>at(x+a,1,z+b) && at(x+a,2,z+b) && at(x+a,0,z+b)!=='parquet'))
  spaces.sort(([x,,z],[u,,v])=>z-v || Math.abs(x-entry.x)-Math.abs(u-entry.x) || x-u)
  const fittings=[]
  for (const [x,,z] of spaces) {
    if (fittings.length===furniture.length) break
    const name=furniture[fittings.length]
    cells.set(key(x,1,z),name)
    fittings.push([x,z])
  }
  if (fittings.length!==furniture.length) return
  // A ground-floor character must be able to walk up the full approach
  // and stand beside every workstation without climbing the furniture.
  const clear=(x,z)=>at(x,0,z) && !at(x,1,z) && !at(x,2,z)
  for (let z=entry.z-1;z<=r;z++) for (let x=entry.x-1;x<=entry.x+1;x++)
    if (at(x,1,z) || at(x,2,z) || at(x,3,z)) return
  const todo=[[entry.x,entry.z]], seen=new Set()
  for (const [x,z] of todo) {
    if (seen.has(key(x,0,z)) || !clear(x,z)) continue
    seen.add(key(x,0,z))
    for (const [a,b] of sides) todo.push([x+a,z+b])
  }
  if (!fittings.every(([x,z])=>sides.some(([a,b])=>seen.has(key(x+a,0,z+b))))) return
  if (blocks.some(([x,y,z,name])=>!y && name==='parquet' && clear(x,z) && !seen.has(key(x,0,z)))) return
  // Intersecting wings can leave two upper rooms on opposite sides of
  // a ridge. Every free upstairs floor tile needs an actual step-by-step
  // route from the front door, including headroom on the way up.
  if (plan.levels.length>2) {
    const reached=new Set(),queue=[[entry.x,0,entry.z]]
    for (const [x,y,z] of queue) {
      const k=key(x,y,z)
      if (reached.has(k) || !at(x,y,z) || at(x,y+1,z) || at(x,y+2,z)) continue
      reached.add(k)
      for (const [a,b] of sides) for (const step of [0,1,-1]) {
        if (step===1 && at(x,y+3,z) || step===-1 && at(x+a,y+2,z+b)) continue
        queue.push([x+a,y+step,z+b])
      }
    }
    const floor=blocks.filter(([x,y,z,name])=>y===plan.levels[1] && name==='oakPlanks' && !at(x,y+1,z) && !at(x,y+2,z))
    if (floor.length<12 || floor.some(([x,y,z])=>!reached.has(key(x,y,z)))) return
  }
  const {grounded,clear:open,step,closed}=checkShell(blocks,entry)
  if (!grounded || !open || !step || !closed) return
  for (let i=0;i<3;i++) {
    const [x,z]=fittings[i]
    fittings[i].push(...sides.find(([a,b])=>seen.has(key(x+a,0,z+b))))
  }
  Object.assign(plan,{r,h,door:[entry.x,entry.z],fittings})
  // Compare the silhouette and footprint, not seed or material labels.
  const heights=[]
  for (let z=-15;z<=15;z++) for (let x=-15;x<=15;x++) heights.push(roof.get(key(x,0,z))||0)
  return {plan,heights}
}
function distance (a,b) {
  let delta=0
  for (let i=0;i<a.length;i++) delta+=Math.abs(a[i]-b[i])
  return delta
}
function select (sources) {
  const selected=[]
  for (const [size,count] of [[2,4],[1,6],[0,6]]) {
    let choices=sources.filter(s=>!selected.some(c=>'travel-'+c.plan.id===s.seed))
      .map(s=>prepare(s,size)).filter(Boolean)
    for (let i=0;i<count;i++) {
      const score=({plan,heights})=>{
        const diversity=selected.length ? Math.min(...selected.map(c=>distance(c.heights,heights))) : 1000
        const wings=Math.min(3,plan.parts.length)
        return diversity+80*wings+(plan.parts.some(p=>p[7]==='hip')?90:0)
      }
      choices.sort((a,b)=>score(b)-score(a))
      if (!choices.length || selected.some(c=>distance(c.heights,choices[0].heights)===0))
        throw Error('Insufficient unique houses for '+sources[0].land+' size '+size)
      selected.push(choices.shift())
    }
  }
  return selected.map(c=>c.plan).sort((a,b)=>a.r-b.r || a.id-b.id)
}

const raw=cache && await readFile(cache,'utf8').catch(e=>{if(e.code!=='ENOENT') throw e})
const data=raw?JSON.parse(raw):await draw()
const {credit,license}=roofSource('guild')
let file='// Generated by dev/diffusion/village-plans.mjs. Fitted roof planes at village scale.\n'+
  '// '+credit+'\n// CC BY 4.0 · '+license+' · See /blog/building-houses/methods.md\n'+
  '// Each part gives left, right, back, front, ridge along X, eave, pitch, shape.\n'+
  'export const villagePlans={\n'
for (const land of lands) {
  const plans=select(data.filter(s=>s.land===land))
  console.log(land,plans.length,'houses, radii',plans.map(p=>p.r).join(','))
  file+='  '+land+':[\n'+plans.map(p=>'    '+JSON.stringify(p)).join(',\n')+'\n  ],\n'
}
await writeFile(output,file+'}\n')
