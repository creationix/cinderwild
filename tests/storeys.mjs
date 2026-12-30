import assert from 'node:assert/strict'
import {groundAccess} from '../dev/diffusion/lot-metrics.mjs'
import {checkShell} from '../dev/diffusion/check-shell.mjs'
import {designHouse,layoutHouse} from '../schematics/house-geometry.js'
import {housePair,fitStairs,protectShell} from '../schematics/lot-sampler.js'
import {lotTokens} from '../schematics/lot-roles.js'
import {encodeBallot,decodeBallot,readBallot,lotBallot} from '../schematics/ballot.js'
import {readBlocks,keyOf,format} from '../schematics/format.js'
import {floorPatterns,rises,storeys,validHeights} from '../schematics/storeys.js'

assert.throws(()=>storeys('seed',3,'missing'),/Unknown floor heights/)
assert.deepEqual(storeys('seed',3),[0,6,12,18])
assert.deepEqual(storeys('seed',3,'upper'),[0,5,12,16])
assert.deepEqual(storeys('seed',3,'grand'),[0,9,14,18])
assert.deepEqual(storeys('seed',3,'5-7-6'),[0,5,12,18])
assert.deepEqual(storeys('seed',3,'8-4-6'),[0,8,12,18])
assert.deepEqual(storeys('other',2,'8-4-6'),[0,8,12])
assert.deepEqual(storeys('seed',5,'9-7-6-6-6'),[0,9,16,22,28,34])
assert.throws(()=>storeys('seed',4,'8-4-6'),/Unknown/)
assert.equal(validHeights('8-4-6-5-4',true),true)
assert.equal(validHeights('8-4-6-5-4'),false)
for (const bad of ['custom',5,null,['8-4-6'],'4-4-6','9-8-5','9-7-7','9-7-5-9','constructor','8-4-6 '])
  assert.throws(()=>storeys('seed',3,bad),/Unknown/)
const seen=new Set()
for (let k=0;k<160;k++) {
  const seed='floors-'+k
  for (const type of ['house','snow','lodge','city']) {
    const levels=storeys(seed,5,'varied',type)
    assert.deepEqual(levels.slice(0,3),storeys(seed,2,'varied',type))
    const h=rises(levels)
    assert.ok(h[0]>=(type==='lodge' ? 7 : 5) && h[0]<=(type==='snow' ? 7 : 9))
    for (let i=1;i<h.length;i++) {
      assert.ok(h[i]>=4 && h[i]<=(i===1 ? 7 : 6))
      assert.notEqual(h[i],h[i-1])
    }
    seen.add(h.slice(0,3).join('/'))
  }
}
assert.ok(seen.size>=32)

const example=designHouse('steep','sky',1,{storeys:3,wing:'cross',lower:false})
const grand=layoutHouse(example.plan,'sky','grand')
assert.deepEqual(example.volumes.map(v=>v.walls),grand.volumes.map(v=>v.walls))
assert.deepEqual(example.volumes.map(v=>v.ridge),grand.volumes.map(v=>v.ridge))
assert.deepEqual(example.entry,grand.entry)
assert.deepEqual(housePair(example).full(),housePair(layoutHouse(example.plan,'sky','fixed')).full())
assert.notDeepEqual(housePair(example).bare,housePair(grand).bare)

// A shelf blocking the only approach to the ground-floor stair. The
// cheapest breach is one cell off centre. Leave every other block intact.
{
  const pair=housePair(designHouse('steep','sky',1,{storeys:3,wing:'none'},'grand'))
  const hint=lotTokens(pair.bare), tokens=hint.slice()
  protectShell(tokens,hint,pair.entry)
  fitStairs(tokens,hint,pair.treads())
  const z=0, opening=keyOf(3,2,z)
  for (let x=-31;x<32;x++) if (hint[keyOf(x,0,z)]===11) {
    tokens[keyOf(x,2,z)]=7
    if (x!==3) tokens[keyOf(x,1,z)]=7
  }
  const landing=keyOf(0,10,0)
  assert.equal(groundAccess(tokens)[landing],0)
  const expected=tokens.slice()
  expected[opening]=0
  assert.equal(fitStairs(tokens,hint,pair.treads(),pair.entry),1)
  assert.ok(tokens.every((t,i)=>t===expected[i]))
  assert.equal(groundAccess(tokens)[landing],1)
  assert.equal(fitStairs(tokens,hint,pair.treads(),pair.entry),0)
}

function check (layout) {
  const {levels,main,seed,heights}=layout
  const id=seed+' '+heights+' '+rises(levels).join('/')
  const pair=housePair(layout)
  const full=readBlocks(pair.full()),bare=readBlocks(pair.bare)
  const {grounded,step,clear,closed}=checkShell(full,pair.entry)
  assert.ok(grounded && step && clear && closed,'Bad shell '+id)
  const reachable=groundAccess(lotTokens(full))
  const shell=lotTokens(bare)
  const guarded=new Uint8Array(shell)
  protectShell(guarded,shell,pair.entry)
  const blocked=groundAccess(guarded)
  assert.ok(fitStairs(guarded,shell,pair.treads(),pair.entry)>0)
  assert.equal(fitStairs(guarded,shell,pair.treads(),pair.entry),0)
  assert.deepEqual(shell,lotTokens(bare))
  const fitted=groundAccess(guarded)
  const {left,right,back}=main.walls
  const windowRows=new Set(full.filter(([x,,z,m])=>z===back && x>left && x<right && m==='glass').map(b=>b[1]))
  for (const [i,base] of levels.slice(0,-1).entries()) {
    const top=levels[i+1],h=top-base
    // A visitor must be able to reach a walking surface on every inhabited floor.
    const visited=full.some(([x,y,z,m])=>y===base && (m==='parquet' || m==='oakPlanks') && reachable[keyOf(x,y+1,z)])
    assert.ok(visited,'Inaccessible floor '+base+' in '+id)
    const inside=grid=>bare.some(([x,y,z,m])=>y===base && (m==='parquet' || m==='oakPlanks') && grid[keyOf(x,y+1,z)])
    if (base) assert.equal(inside(blocked),false,'Unexpected route '+base+' in '+id)
    assert.ok(inside(fitted),'Unreachable landing '+base+' in '+id)
    assert.ok(shell[keyOf(0,top,0)],'Missing slab '+top+' in '+id)
    const panes=Array.from(windowRows).filter(y=>y>base && y<=top).sort((a,b)=>a-b)
    const start=base+(h>=8 ? 3 : 2)
    assert.deepEqual(panes,Array.from({length:top-1-start},(_,i)=>start+i),'Window height '+id)
    const beam=full.filter(([,y,z,m])=>z===back && y===top && m==='oakLog')
    assert.ok(beam.length>=right-left-3,'Missing rear beam '+top+' in '+id)
  }
}
const count=Number(process.argv[2] || 24)
const patterns=[...Object.keys(floorPatterns),'5-7-6','8-4-6','9-7-6','5-4-4']
for (let i=0;i<count;i++) {
  const wing=['cross','parallel','none'][i%3],storeys=i%4===0 ? 2 : 3
  const seed='storey-check-'+i
  const {plan}=designHouse('',seed,1.2,{wing,storeys})
  for (const pattern of patterns) check(layoutHouse(plan,seed,pattern))
}
console.log(count*patterns.length,'matched houses reached on every inhabited floor')

const ballot={mode:'pair',answer:'neither',reviewer:'agent',at:'2026-12-30T00:00:00Z'}
const row={seed:'sky',format,experimental:true}
const builds=['fixed','varied'].map(heights=>({...row,design:'house',storeys:3,heights,
  blocks:housePair(layoutHouse(example.plan,row.seed,heights)).full()}))
const trial={...ballot,builds}
assert.deepEqual(await decodeBallot(await encodeBallot(trial)),readBallot(trial))
assert.throws(()=>readBallot({...trial,builds:[builds[0],builds[0]]}),/floor patterns/)
assert.throws(()=>readBallot({...trial,builds:[builds[0],{...builds[1],seed:'other'}]}),/floor patterns/)
const compare=options=>({...ballot,builds:builds.map((b,i)=>({...row,blocks:b.blocks,
  design:i ? 'lot-reference' : 'lot-house',diffusion:{...lotBallot,...options}}))})
for (const options of [{trainingSteps:8500},{trainingSteps:8500,heights:'varied'},
  {trainingSteps:35000,heights:'grand',network:'10-35000'},
  {trainingSteps:15000,heights:'5-7-6',network:'varied-15000'},
  {trainingSteps:25000,heights:'upper',network:'20v-25000'},
  {trainingSteps:50000,heights:'varied',network:'30v-50000'},
  {trainingSteps:50000,heights:'varied',network:'mixedv-50000'},
  {trainingSteps:5000,heights:'upper',network:'varied-5000'}]) {
  const data=compare(options)
  assert.deepEqual(await decodeBallot(await encodeBallot(data)),readBallot(data))
}
for (const network of ['10-5000','10-30000','10x-35000','40v-35000','30vv-35000','../10-35000'])
  assert.throws(()=>readBallot(compare({network,trainingSteps:35000,heights:'grand'})),/revision/)
assert.throws(()=>readBallot(compare({network:'10-35000',trainingSteps:35000})),/heights/)
assert.throws(()=>readBallot(compare({trainingSteps:8500,heights:'stretched'})),/heights/)
