// Frozen records on either side of the 5k resume point. A new builder
// must keep the original training stream reproducible or version it.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {fieldNetwork} from '../schematics/wasm-models.js'
import {diffuseField} from '../schematics/field-sampler.js'
import {lotSize} from '../schematics/lot-roles.js'
import {inventionPrompts,drawInvention,packInvention} from '../dev/diffusion/custom-pairs.mjs'

const net=await fieldNetwork(await readFile('schematics/field.wasm'),await readFile('schematics/field-model.bin'))
const promptFor=inventionPrompts(net)
const row=Buffer.alloc(lotSize+1)
for (const [n,choice,levels,hash] of [
  [392,'varied',[0,9,13],'b7519e6ef5f27e338363945085f2a3dd76511fe9d78b52acbd267ad0390679b9'],
  [427,'upper',[0,5,12],'c1ba4363a15d5ecb89beaa93214f5d0e9b5d68f12d29ae9e1840fdda321a83b6'],
  [4444,'varied',[0,7],'4b67a383fa5c3bcd33a04b877321e91389f30d8f72c7ebd2664265e8a2045b52'],
  [4445,'varied',[0,9],'42c6f51e9ffc884616c006cbde3fffcdda6dd250d032967dae5cc8c4c7d07f86'],
  [4446,'varied',[0,6,13,18],'212d7f557ba528e7b54857b11273344cdc4c1f8a1e8a02c3fe1b60ae5ed88e43']
]) {
  const seed='mix-'+n
  const {field}=diffuseField(net,{seed,prompt:promptFor(n),passes:32,guidance:1.5})
  const pair=drawInvention(field,seed,choice)
  assert.deepEqual(pair.layout.levels,levels)
  assert.equal(packInvention(pair,row),undefined)
  assert.equal(createHash('sha256').update(row).digest('hex'),hash,seed)
  if (levels.length>2) {
    pair.b.fill(0)
    assert.equal(packInvention(pair,row),'landing')
  }
}
console.log('Rebuilt the Custom training examples flanking the 5k checkpoint.')
