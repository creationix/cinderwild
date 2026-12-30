import assert from 'node:assert/strict'
import {features,fit,prepare,probability,report,trial} from '../dev/diffusion/preferences.mjs'
import {voteFormat} from '../schematics/ballot.js'
import {format} from '../schematics/format.js'

const house=(seed,n)=>({seed,format,design:'house',blocks:[
  [0,0,0,'oakLog'],[1,0,0,'oakLog'],[1,0,1,'glass'],
  ...Array.from({length:n},(_,i)=>[1,i+1,1,'oakPlanks'])
]})
const transform=b=>({...b,seed:'rotated',blocks:b.blocks.map(([x,y,z,m])=>[6-z,y,-4+x,m]).reverse()})
const pair=(a,b,answer='a',reviewer='human')=>({at:'2026-12-27',mode:'pair',reviewer,answer,builds:[a,b]})
const extract=votes=>prepare({format:voteFormat,votes})
const a=house('alpha',3),b=house('bravo',8)
assert.deepEqual(features(a.blocks),features(transform(a).blocks))
assert.throws(()=>features([]),/Empty/)
const linked=extract([
  pair(a,b),pair(house('c',1),transform(a),'tie'),
  pair(house('c',10),house('d',12),'b','agent'),
  pair(house('e',13),house('f',14),'neither')
])
assert.equal(linked[0].group,linked[2].group)
assert.notEqual(linked[0].group,linked[3].group)
assert.ok(!/alpha|bravo|2026|oakLog/.test(JSON.stringify(linked)))
assert.throws(()=>fit(linked),/single task/)
assert.equal(trial(linked,'human','pair','agent').validation,null)
assert.equal(trial(linked,'human','pair').neither,1)
assert.equal(trial(linked,'human','pair').ties,1)
const winners=Array.from({length:10},(_,i)=>{
  const tall=house('hi'+i,i+16),short=house('lo'+i,i+1)
  return i%2 ? pair(tall,short) : pair(short,tall,'b')
})
const rows=extract(winners)
const summary=trial(rows,'human','pair')
assert.equal(summary.groups,10)
assert.equal(summary.validation.points,10)
assert.equal(summary.validation.preferMoreBlocks,10)
assert.ok(summary.validation.brier<.25)
const weights=fit(rows)
const prediction=probability(weights,rows[0].x)
assert.ok(prediction<.5)
assert.ok(Math.abs(probability(weights,rows[0].x.map(x=>-x))+prediction-1)<1e-10)
assert.equal(report(rows,[features(a.blocks),features(b.blocks)]).estimates.length,1)
const singles=extract(winners.map(({builds},i)=>({mode:'single',at:'2026-12-27',
  builds:[builds[0]],answer:i%2 ? 'good' : 'bad'})))
assert.equal(fit(singles.slice(0,1)),null)
const result=report(singles,[features(house('h',22).blocks)])
assert.ok(result.estimates[0].wouldKeep>.5)
assert.equal(result.trials[0].validation.points,10)
console.log('Preference checks passed for grouping, swaps, abstention, transfer, ranking and single ratings.')
