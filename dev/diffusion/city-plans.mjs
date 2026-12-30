// Sample on ryze, then fit and check plans for the cave's 17-block plots.
// node dev/diffusion/city-plans.mjs [output.js] [sample-cache.json]
import { readFile,writeFile } from 'node:fs/promises'
import { fieldNetwork } from '../../schematics/wasm-models.js'
import { diffuseField } from '../../schematics/field-sampler.js'
import { surfaceLayout } from '../../schematics/field-layout.js'
import { storeys } from '../../schematics/storeys.js'
import { roofSource } from '../../schematics/build-field.js'

import { tower } from '../../libs/towers.js'
import { height,width,keyOf } from '../../schematics/format.js'
import { groundAccess } from './lot-metrics.mjs'
import { checkShell } from './check-shell.mjs'

// Each section gives left, right, back, front, floors, ridge along X, pitch, shape.
const landmarks = {
  // Old stone tenements: a broad shop floor, then rooms stepping up to a watchman's roof.
  lamps:[
    ['hall',[6,5,5,5,5],[[-6,6,-6,4,2,1,1,'hip'],[-6,2,-6,4,5,0,1.25,'gable']]],
    ['hall',[7,5,4,5],[[-6,6,-6,2,3,1,1,'clipped'],[-2,6,-6,4,4,0,1.25,'gable']]],
    ['keep',[6,5,5,5,5],[[-6,6,-6,4,2,1,0,'flat'],[-4,4,-6,2,5,1,1.25,'hip']]],
    ['hall',[6,4,5,4],[[-6,2,-6,4,4,0,1.25,'clipped'],[-2,6,-6,4,2,0,1,'gable']]]
  ],
  // Broad caps on a trunk, like bracket fungus, and steep thatch between them.
  roots:[
    ['lodge',[6,8,8],[[-4,4,-5,3,3,0,1.25,'hip']]],
    ['house',[6,5,5,5],[[-6,6,-6,4,2,1,1.25,'clipped'],[-4,4,-6,2,4,0,1.5,'clipped']]],
    ['house',[7,5,5],[[-6,2,-6,4,3,0,1.5,'gable'],[-2,6,-6,2,2,1,1.25,'gable']]],
    ['house',[5,4,5,5,4],[[-6,6,-6,4,1,1,1,'hip'],[-6,6,-6,2,3,1,1,'hip'],[-4,4,-6,2,5,0,1.25,'hip']]]
  ],
  // Rooms piled over the ovens that warm them.
  kiln:[
    ['forge',[7,5,5],[[-6,6,-6,4,1,1,.6666666666666666,'hip'],[-6,2,-6,4,3,0,.6666666666666666,'gable']]],
    ['forge',[6,5,4,4],[[-6,6,-6,2,3,1,.5,'gable'],[-4,4,-4,4,4,0,.5,'gable']]],
    ['mesa',[6,5,5,5,4],[[-6,6,-6,4,2,1,0,'flat'],[-6,4,-6,2,4,1,0,'flat'],[-6,2,-6,2,5,1,0,'flat']]],
    ['mesa',[7,5,5,5],[[-5,3,-5,3,4,1,0,'flat'],[-3,5,-5,3,3,1,0,'flat'],[-5,5,-5,3,1,1,0,'flat']]]
  ],
  // Steep roofs, so that the frost slides off.
  rime:[
    ['snow',[5,5,5,5],[[-5,5,-6,4,4,0,2,'hip']]],
    ['snow',[6,5,5,4],[[-6,6,-6,2,2,1,1.5,'gable'],[-4,4,-6,4,4,0,2,'gable']]],
    ['snow',[5,5,4],[[-6,2,-6,4,3,0,2,'gable'],[-2,6,-6,2,2,1,2,'gable']]],
    ['snow',[6,5,5,5,4],[[-6,6,-6,4,1,1,1.25,'hip'],[-4,4,-6,2,5,0,2,'hip']]]
  ]
}

const [,,output='schematics/city-plans.js',cache]=process.argv
// A field picks the footprint, shoulders and ridge axes. Fit the top in
// the local roof tradition. The same weights and passes run in Invent.
const studies={
  lamps:['model',['city','hall','city','keep','city','hall','keep'],['tall irregular','tiered tall flat','irregular tiered broad','tall narrow']],
  roots:['guild',['lodge','shrine','hall'],['irregular tiered hipped','steep hipped','irregular tall','compact hipped']],
  kiln:['model',['forge','city','keep'],['tiered irregular','irregular hipped','tall tiered','sprawling steep']],
  rime:['historic',['snow','lodge','snow'],['irregular steep','tiered hipped','steep tall','steep narrow']]
}
async function draw () {
  const wasm=await readFile('schematics/field.wasm'), nets={}, all={}
  for (const [kind,[model,profiles,cues]] of Object.entries(studies)) {
    const net=nets[model]??=await fieldNetwork(wasm,await readFile('schematics/field-'+model+'.bin'))
    const plans=all[kind]=[]
    for (let id=0;id<256;id++) {
      const seed=kind+'-'+id, prompt=cues[id%cues.length], profile=profiles[id%profiles.length]
      const {field}=diffuseField(net,{seed,prompt,passes:32,guidance:1.5})
      const layout=surfaceLayout(field,profile,'underground',{seed,heights:'varied'})
      if (!layout) continue
      const sections=layout.volumes.map(({walls:w,alongX,eave,pitch,shape})=>
        [w.left,w.right,w.back,w.front,+alongX,layout.levels.indexOf(eave-1),pitch,shape])
      plans.push({id,sections})
    }
    console.log(kind,plans.length,'roof maps,',plans.filter(s=>s.sections.length>1).length,'with wings')
  }
  if (cache) await writeFile(cache,JSON.stringify(all))
  return all
}

const raw=cache && await readFile(cache,'utf8').catch(e=>{if(e.code!=='ENOENT') throw e})
const samples=raw ? JSON.parse(raw) : await draw()

// Keep the model's relative ridge directions and stepping. The main upper
// room must contain a five-wide stair spiral. Even wall spans put its axis
// and the entrance on whole blocks. Leave a block for eaves on every side.
function fit (kind,{id,sections},count) {
  const area=([l,r,b,f])=>(r-l)*(f-b)
  const top=Math.max(...sections.map(row=>row[5]))
  const main=sections.filter(row=>row[5]===top).sort((a,b)=>area(b)-area(a))[0]
  const levels=[0], prototype=storeys(kind+'-'+id,5,'varied')
  for (let i=1;i<=count;i++) {
    const raw=prototype[i]-prototype[i-1]
    const limit=count===5 ? 5 : 6
    const step=i===1 ? 5+(raw-5)%(count===5?2:3) : Math.min(raw,limit)
    levels.push(levels.at(-1)+step)
  }
  function axis (k,span) {
    const lo=Math.min(...sections.map(row=>row[k])),hi=Math.max(...sections.map(row=>row[k+1]))
    const at=x=>span*(x-lo)/(hi-lo)
    return row=>{
      const n=Math.min(span,Math.max(row===main?6:4,2*Math.round((at(row[k+1])-at(row[k]))/2)))
      const mid=(at(row[k])+at(row[k+1]))/2
      const left=Math.max(0,Math.min(span-n,Math.round(mid-n/2)))-span/2
      return [left,left+n]
    }
  }
  const profiles=studies[kind][1],profile=profiles[id%profiles.length]
  const building=kind==='lamps' ? (main[6] ? 'hall' : count>=4 && id%4===0?'keep':'city') :
    kind==='roots' ? (profile==='lodge'?'lodge':'house') :
    kind==='kiln' ? (profile==='city'?'mesa':'forge') : 'snow'
  const overhang=building==='lodge' || building==='mesa'
  const x=axis(0,sections.length===1 || overhang?10:12),z=axis(2,overhang?8:10)
  const dz=building==='hall'?2:1
  const parts=[]
  for (const row of [main,...sections.filter(r=>r!==main)]) {
    const [,,,,along,floor,pitch,shape]=row
    const k=floor===top ? count : Math.max(1,Math.min(count-1,Math.round(count*floor/top)))
    const y=levels[k]+1
    const part=[...x(row),...z(row).map(k=>k-dz),along,y,pitch,shape]
    if (!parts.some(p=>p.every((v,i)=>part[i]===v))) parts.push(part)
  }
  return {id,building,levels,parts}
}

function inspect (kind,plan,stats) {
  const {blocks,entry,high:h}=tower(kind,plan)
  const reject=why=>{stats[why]=(stats[why]||0)+1}
  if (h>35 && plan.id>=0) return reject('tall')
  const grid=new Uint8Array(width*width*height), outline=new Array(17*17).fill(0)
  const lot=blocks.filter(([x,,z])=>Math.abs(x)<=8 && Math.abs(z)<=8)
  for (const [x,y,z] of blocks) {
    if (y && (Math.abs(x)>8 || Math.abs(z)>8)) return reject('wide')
    grid[keyOf(x,y,z)]=1
    if (y) {
      const i=x+8+17*(z+8)
      outline[i]=Math.max(y,outline[i])
    }
  }
  for (const [k,v] of Object.entries(checkShell(blocks,entry))) if (!v) return reject(k)
  if (!checkShell(lot,entry).grounded) return reject('support')
  const reached=groundAccess(grid)
  for (const y of plan.levels.slice(1,-1)) {
    let area=0
    for (const [a,t,b,name] of lot) {
      if (t!==y || name!=='oakPlanks') continue
      const i=keyOf(a,y+1,b)
      if (grid[i] || grid[i+width*width]) continue
      if (!reached[i]) return reject('landing')
      area++
    }
    if (area<12) return reject('small')
  }
  Object.assign(plan,{r:8,h,door:[entry.x,entry.z]})
  return {plan,outline}
}

// Keep the four original hand-designed landmarks as well as the new samples.
function landmark (kind,n) {
  const [building,rises,rows]=landmarks[kind][n]
  const levels=[0]
  for (const rise of rises) levels.push(levels.at(-1)+rise)
  const dz=building==='hall' ? 1 : 0
  const parts=rows.map(([l,r,b,f,k,along,pitch,shape])=>[l,r,b-dz,f-dz,along,levels[k]+1,pitch,shape])
  const plan={id:-1-n,building,levels,parts}, stats={}
  if (!inspect(kind,plan,stats)) throw Error('Invalid landmark '+kind+' '+n+': '+JSON.stringify(stats))
  return plan
}

// A hidden wing should not score as a setback. Compare the eaves visible
// across the frontage and the side, and prefer a genuine change of height.
function silhouette ({parts,levels}) {
  const top=levels.at(-1)+1
  const change=axis=>{
    let blocks=0
    for (let u=-7;u<=7;u++) {
      const y=Math.max(0,...parts.filter(p=>p[axis]<=u && p[axis+1]>=u).map(p=>p[5]))
      if (y) blocks+=Math.min(10,top-y)
    }
    return blocks
  }
  return change(0)*1.5+change(2)
}

// Select for visible steps in the silhouette and for difference from the
// nearest roof already selected. Never use a seed twice within a city.
function choose (kind,list) {
  const ids=new Set(), catalog=[]
  for (const n of [5,4,3,2,1]) {
    const stats={}
    const candidates=list.filter(s=>!ids.has(s.id)).map(s=>inspect(kind,fit(kind,s,n),stats)).filter(Boolean)
    console.log(kind,n,'storeys',candidates.length,'usable',JSON.stringify(stats))
    if (candidates.length<8) throw Error('Insufficient plans for '+kind+' '+n)
    const chosen=[]
    for (const c of candidates) {
      c.distance=Infinity
      c.detail=silhouette(c.plan)+Math.min(3,c.plan.parts.length)*6
    }
    while (chosen.length<8) {
      const prior=chosen.at(-1)
      for (const c of candidates) {
        if (prior) {
          const d=prior.outline.reduce((s,y,i)=>s+Math.abs(y-c.outline[i]),0)
          c.distance=Math.min(c.distance,d)
        }
        const same=chosen.filter(v=>v.plan.building===c.plan.building).length
        c.score=c.detail+(prior?c.distance/16:0)+(same ? -17*same : 58)
      }
      candidates.sort((a,b)=>b.score-a.score)
      const next=candidates.shift()
      ids.add(next.plan.id)
      chosen.push(next)
    }
    catalog.unshift(chosen.map(v=>v.plan))
  }
  for (let i=0;i<landmarks[kind].length;i++) {
    const plan=landmark(kind,i)
    catalog[plan.levels.length-2].push(plan)
  }
  return catalog
}

const {credit,license}=roofSource('guild')
let file='// Generated by dev/diffusion/city-plans.mjs. Groups run from one to five floors.\n'+
  '// '+credit+'\n// CC BY 4.0 · '+license+' · See /blog/building-houses/methods.md\n'+
  '// Negative IDs mark hand-designed landmarks. All other IDs are the model seed suffix.\n'+
  '// Parts are left, right, back, front, ridge along X, eave, pitch, shape.\n'+
  'export const cityPlans={\n'
for (const [kind,list] of Object.entries(samples)) {
  file+='  '+kind+':[\n'
  for (const group of choose(kind,list)) file+='    [\n'+group.map(p=>'      '+JSON.stringify(p)).join(',\n')+'\n    ],\n'
  file+='  ],\n'
}
await writeFile(output,file+'}\n')
