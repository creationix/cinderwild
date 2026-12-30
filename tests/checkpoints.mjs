import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { decodeReport } from '../schematics/checkpoints.js'
import { lotTokens } from '../schematics/lot-roles.js'
import { housePair } from '../schematics/lot-sampler.js'
import { designHouse } from '../schematics/house-geometry.js'
import { fieldNetwork } from '../schematics/wasm-models.js'
import { diffuseField } from '../schematics/field-sampler.js'
import { surfaceLayout } from '../schematics/field-layout.js'
import { surfaceSchematic } from '../schematics/build-field.js'
import { readBlocks } from '../schematics/format.js'

const dir='schematics/checkpoints/'
const index=JSON.parse(await readFile(dir+'index.json'))
const network=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
let count=0
const groups=[['plan',index.runs,index.latest],['invent',index.invent,index.latestInvent]]
if (index.floors) groups.push(['floors',index.floors,index.latestFloors])
if (index.custom) groups.push(['custom',index.custom,index.latestCustom])
for (const [set,runs,latest] of groups) {
  assert.ok(runs[latest])
  let expected
  for (const [label,steps] of Object.entries(runs)) {
    assert.deepEqual(steps,[...new Set(steps)].sort((a,b)=>a-b))
    for (const step of steps) {
      const key=(set==='plan' ? '' : set+'-')+label+'-'+step
      const data=gunzipSync(await readFile(dir+key+'.bin'))
      const read=decodeReport(data,label,step,set)
      assert.throws(()=>decodeReport(data,label,step+1,set))
      assert.throws(()=>decodeReport(data.subarray(0,-1),label,step,set))
      assert.throws(()=>read('whole',6))
      assert.throws(()=>read('other',1))
      const {meta}=read('original',0)
      assert.equal(meta.ema,label==='pilot' ? .99 : .998,key)
      assert.equal(meta.passes,12,key)
      for (const mode of meta.modes) {
        let removed=0,open=0
        for (let i=0;i<6;i++) {
          const {blocks,stats}=read(mode,i)
          assert.ok(blocks.length,key+' '+mode)
          assert.equal(readBlocks(blocks).length,stats.raw-stats.removed)
          removed+=stats.removed
          open+=+stats.allReachable
        }
        assert.equal(removed,meta.totals[mode].removed)
        assert.equal(open,meta.totals[mode].allReachable)
      }
      const pairs=meta.records.map(({seed},i)=>({
        seed,bare:read('bare',i).blocks,original:read('original',i).blocks
      }))
      if (expected) assert.ok(pairs.every(({seed,bare,original},i)=>
        seed===expected[i].seed && JSON.stringify(bare)===JSON.stringify(expected[i].bare) &&
          JSON.stringify(original)===JSON.stringify(expected[i].original)),key+' comparison inputs differ')
      else {
        expected=pairs
        // Rebuild each original before comparing. A changed generator
        // could otherwise make the same seed stand for two different lots.
        const start=data.indexOf(10)+1
        for (const [i,{seed,prompt,wing}] of meta.records.entries()) {
          let full,bare
          const invented=set==='invent' || set==='custom'
          if (invented) {
            const plan=surfaceLayout(diffuseField(network,{seed,prompt,passes:32,guidance:1.5}).field,'survey','',{seed,heights:meta.records[i].heights})
            if (set==='custom') assert.deepEqual(plan.levels,meta.records[i].levels)
            full=surfaceSchematic(plan,seed,'slate').blocks
            bare=surfaceSchematic(plan,seed,'slate',4).blocks
          } else {
            const pair=housePair(designHouse(prompt,seed,1.45,{wing},meta.records[i].heights))
            full=pair.full()
            bare=pair.bare
          }
          const tokens=lotTokens(full)
          assert.ok(data.subarray(start+i*tokens.length,start+(i+1)*tokens.length).equals(tokens),seed)
          if (invented) {
            const pos=data.length-(6-i)*tokens.length
            assert.ok(data.subarray(pos,pos+tokens.length).equals(lotTokens(bare)),seed)
          }
        }
      }
      count++
    }
  }
}
console.log('Verified',count,'compressed checkpoint reports, held-out lots, overlays and metrics.')
