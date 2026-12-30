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
  const reached=groundAccess(guarded)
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
  for (const y of layout.levels.slice(1,-1)) {
    let inside=0
    for (let j=y*4096;j<(y+1)*4096;j++) if (hint[j]===3 && guarded[j] && reached[j+4096]) inside++
    assert.ok(inside>=4,'No walkable landing for '+land+' at '+y)
  }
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
console.log('Inventions pass all twelve land checks, replay, legacy settings and paired-vote round trips.')
