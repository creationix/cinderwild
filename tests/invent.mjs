import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fieldNetwork } from '../schematics/wasm-models.js'
import { regions,regionalOptions,roofSteps } from '../schematics/regions.js'
import { invent } from '../schematics/invent.js'
import { diffuseField,shapeWords,surfaceTags } from '../schematics/field-sampler.js'
import { surfaceLayout } from '../schematics/field-layout.js'
import { surfaceSchematic } from '../schematics/build-field.js'
import { customInvention,readBallot,encodeBallot,decodeBallot,fieldBallot } from '../schematics/ballot.js'
import { readSchematic,format } from '../schematics/format.js'
import { lotTokens } from '../schematics/lot-roles.js'
import { protectShell,fitStairs } from '../schematics/lot-sampler.js'
import { groundAccess } from '../dev/diffusion/lot-metrics.mjs'
import { checkShell } from '../dev/diffusion/check-shell.mjs'

function checkLandings (levels,hint,grid,description) {
  const reached=groundAccess(grid)
  for (const y of levels.slice(1,-1)) {
    let inside=0
    for (let j=y*4096;j<(y+1)*4096;j++) if (hint[j]===3 && grid[j] && reached[j+4096]) inside++
    assert.ok(inside>=4,'No walkable landing for '+description+' at '+y)
  }
}

const wasm=await readFile('schematics/field.wasm')
const nets={}
for (const [roofs,steps] of Object.entries(roofSteps)) {
  const name=roofs==='survey' ? 'model' : roofs
  const net=await fieldNetwork(wasm,await readFile('schematics/field-'+name+'.bin'))
  assert.equal(net.meta.step,steps)
  assert.deepEqual(net.meta.tags,shapeWords)
  nets[roofs]=net
}

assert.deepEqual(surfaceTags('Stepped, irregular, hip. This private note stays here.',shapeWords),['irregular','tiered','hipped'])
const results={}
for (const [land,region] of Object.entries(regions)) {
  const options={...regionalOptions(land,'6'),compare:'learned'}
  const net=nets[options.roofs]
  const actual=invent(net,options)
  assert.equal(actual.land,land)
  assert.equal(actual.roofs,region.roofs)
  assert.equal(actual.chosenSeed,options.seed)
  assert.equal(actual.pair.colors,region.p)
  const hint=lotTokens(actual.pair.bare),guarded=hint.slice()
  protectShell(guarded,hint,actual.pair.entry)
  fitStairs(guarded,hint,actual.pair.treads(),actual.pair.entry)
  assert.equal(fitStairs(guarded,hint,actual.pair.treads(),actual.pair.entry),0)
  const {grounded,clear,step,closed}=checkShell(actual.blocks,actual.entry)
  assert.ok(grounded && clear && step && closed,land)
  const data=readSchematic(JSON.stringify(actual))
  assert.equal(data.land,land)
  assert.deepEqual(actual.blocks,data.blocks)
  const layout=surfaceLayout(diffuseField(net,options).field,options.building,land,options)
  // Changing the second set of floor heights refits a single predicted
  // map. The two finishes must match their independent one-side views.
  const againstHeights='9-4-6-4-6'
  const pair=invent(net,{...options,compare:'heights',againstHeights})
  const ref=invent(net,{...options,compare:'none',heights:againstHeights})
  assert.deepEqual(pair.blocks,actual.blocks)
  assert.deepEqual(pair.levels,actual.levels)
  assert.deepEqual(pair.alternate,ref.blocks)
  assert.deepEqual(pair.otherLevels,ref.levels)
  checkLandings(layout.levels,hint,guarded,land)
  assert.deepEqual(actual.blocks,surfaceSchematic(layout,options.seed,'').blocks)
  if (['meadow','amber','moor','snows','blossom','giants','steppe','cinder'].includes(land))
    assert.ok(layout.volumes.every(v=>v.pitch>0))
  if (land==='snows') assert.ok(layout.volumes.every(v=>v.pitch>=1.25))
  if (land==='blossom') assert.ok(layout.volumes.every(v=>v.shape==='hip'))
  if (land==='underground') assert.ok(layout.volumes.every(v=>v.eave>layout.levels[3]))
  if (['dunes','mesas','underground'].includes(land)) {
    assert.ok(layout.volumes.every(v=>v.pitch===0))
    assert.ok(new Set(layout.volumes.map(v=>v.eave)).size>1,land)
  }
  results[land]=customInvention(actual,options,true)
}
const options={...regionalOptions('dunes','6'),seed:'next'}
const second=customInvention(invent(nets.survey,options),options,true)
const at='2026-12-30T00:00:00.000Z'
const vote={mode:'pair',reviewer:'agent',at,answer:'neither',builds:[results.dunes,second]}
for (const answer of ['a','b','tie','neither']) {
  const wire=await encodeBallot({...vote,answer})
  const restored=await decodeBallot(wire)
  assert.deepEqual(restored,readBallot({...vote,answer}))
  assert.equal(restored.builds[0].diffusion.land,'dunes')
  assert.ok(wire.payload.length<=48000)
}
for (const other of [results.meadow,results.mesas,results.dunes]) {
  assert.throws(()=>readBallot({...vote,builds:[results.dunes,other]}),/regional brief/)
}
for (const bad of [{land:'constructor'},{land:'meadow'},{land:''},{style:'slate'},{passes:1},
  {heights:'8-4-6'},{heights:'9-7-6-7-5'},{trainingSteps:42},{roofs:'historic'},{tags:['unknown']},{tags:['hipped','hipped']}]) {
  const other={...second,diffusion:{...second.diffusion,...bad}}
  assert.throws(()=>readBallot({...vote,builds:[results.dunes,other]}),/settings/)
}
const custom=customInvention(invent(nets.survey,options),{...options,prompt:'a private note, tiered'})
const single={mode:'single',reviewer:'human',at,answer:'good',builds:[custom]}
assert.deepEqual(readBallot(single).builds[0].diffusion.tags,['tiered'])
assert.ok(!JSON.stringify(custom).includes('private'))
const picked={...options,heights:'9-7-6-6-6'}
const tuned={...single,builds:[customInvention(invent(nets.survey,picked),picked)]}
assert.deepEqual((await decodeBallot(await encodeBallot(tuned))).builds[0].diffusion.heights,picked.heights)
assert.throws(()=>readBallot({...single,answer:'neither'}))
assert.equal(readSchematic(JSON.stringify({format,land:'unknown',blocks:[]})).land,undefined)
assert.throws(()=>invent(nets.guild,{...options,land:'meadow'}),/tradition/)
const old={format,design:'field',seed:'legacy',blocks:second.blocks,diffusion:fieldBallot}
assert.deepEqual(readBallot({...single,builds:[old]}).builds[0].diffusion,fieldBallot)
const terms={seed:'78',passes:32,guidance:1.5,prompt:'irregular tiered hipped',compare:'builder'}
const a=invent(nets.survey,terms)
const b=invent(nets.survey,{...terms,building:'survey',land:'',roofs:'survey'})
assert.deepEqual(a.blocks,b.blocks)
assert.notDeepEqual(a.blocks,a.alternate)
const free={...terms,compare:'heights',heights:'9-4-6-4-6',againstHeights:'fixed'}
const trial=invent(nets.survey,free)
assert.deepEqual(trial.alternate,a.blocks)
assert.equal(trial.levels[1],9)
assert.deepEqual(trial.otherLevels,a.levels)
// Switching builders must keep the selected floor spacing on both sides.
for (const heights of ['varied',free.heights]) {
  const pair=invent(nets.survey,{...terms,heights})
  const village=invent(nets.survey,{...terms,heights,building:'house',compare:''})
  assert.deepEqual(pair.otherLevels,village.levels)
  assert.deepEqual(pair.alternate,village.blocks)
  if (heights===free.heights) assert.equal(pair.otherLevels[1],9)
}
// Comparing two networks fits the same shell as a builder vs network run.
const finishes=invent(nets.survey,{...free,compare:'finishes'})
const learned=invent(nets.survey,{...free,compare:'learned'})
assert.deepEqual(finishes.pair.bare,learned.pair.bare)
assert.deepEqual(finishes.pair.entry,learned.pair.entry)
assert.deepEqual(finishes.pair.treads(),learned.pair.treads())
assert.deepEqual(finishes.levels,trial.levels)
const tags={...terms,compare:'none',heights:'varied'}
for (const [id,profile] of [[532,'9/6'],[47,'9/6/4'],[664,'5/7/5/6'],[513,'5/7'],[880,'5/7/6'],[1267,'8/7/4/6']]) {
  const chosen=invent(nets.survey,{...tags,seed:'hip-'+id})
  assert.equal(chosen.matched.join(' '),terms.prompt)
  assert.equal(chosen.levels.slice(1).map((n,i)=>n-chosen.levels[i]).join('/'),profile)
}
const candidates=Array.from({length:64},(_,i)=>'hip-'+i)
const tagged=invent(nets.survey,{...tags,seed:candidates[0],candidates})
assert.equal(tagged.chosenSeed,'hip-8')
assert.equal(tagged.tried,9)
assert.deepEqual(tagged.blocks,invent(nets.survey,{...tags,seed:'hip-8'}).blocks)
assert.equal(invent(nets.survey,{...tags,seed:candidates[0],candidates:candidates.slice(0,4)}).tried,4)
assert.throws(()=>invent(nets.survey,{...tags,seed:candidates[0],candidates:candidates.slice(0,5)}),/seed choices/)
const impossible={...tags,prompt:'simple irregular',passes:4}
const closest=invent(nets.survey,{...impossible,seed:candidates[0],candidates})
assert.equal(closest.tried,64)
assert.match(closest.caption,/Closest of 64/)
assert.ok(closest.matched.length<=1)
assert.deepEqual(closest.blocks,invent(nets.survey,{...impossible,seed:closest.chosenSeed}).blocks)
const rating={...single,builds:[customInvention(trial,free)]}
assert.equal((await decodeBallot(await encodeBallot(rating))).builds[0].diffusion.heights,free.heights)
// On span-37 the lower wing's ridge crosses the upstairs landing.
// A high roof must never take the place of a high floor.
const count=Number(process.argv[2] || 1)
assert.ok(Number.isInteger(count) && count>0)
const settings=['fixed','varied','9-7-6-6-6','5-4-4-4-4','5-7-6-4-6','9-4-6-4-6']
for (let index=0;index<count;index++) {
  const i=count===1 ? 37 : index,seed='span-'+i
  const prompt=['irregular tiered hipped','steep hipped','narrow tall','flat tiered'][i%4]
  const {field}=diffuseField(nets.survey,{seed,prompt,passes:32,guidance:1.5})
  for (const heights of settings) {
    const plan=surfaceLayout(field,'survey','',{seed,heights})
    const {blocks,entry}=surfaceSchematic(plan,seed,'slate')
    const {grounded,step,clear,closed}=checkShell(blocks,entry)
    assert.ok(grounded && step && clear && closed,seed+' '+heights)
    const hint=lotTokens(surfaceSchematic(plan,seed,'slate',4).blocks)
    checkLandings(plan.levels,hint,lotTokens(blocks),seed+' '+heights)
  }
}
console.log('Checked',count*settings.length,'custom inventions at six floor settings.')
console.log('Inventions pass all twelve land checks, replay, legacy settings and paired-vote round trips.')
