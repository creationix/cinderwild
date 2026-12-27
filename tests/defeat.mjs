import assert from 'node:assert/strict'
import { makeMobs } from '../libs/mobs.js'
import { dying, farewell, topple } from '../libs/defeat.js'

const sounds = []
const { stats, hurtPlayer } = makeMobs({solid:()=>false,loaded:()=>true,edits:[]},{},undefined,undefined,s=>sounds.push(s))
hurtPlayer(1000,1,'fall')
assert.ok(!stats.respawn)
hurtPlayer(5000,99,'archer','howler')
assert.equal(stats.respawn,5000+dying)
assert.deepEqual(sounds,['ouch','defeat'])
assert.deepEqual(farewell(stats,'Testholm'),['A howler got you','Waking up in Testholm · You keep everything'])
assert.equal(farewell({cause:'ember'})[0],'An ember beetle got you')
assert.equal(farewell({cause:'archer'})[0],'An archer got you')
assert.equal(farewell({cause:'fall'})[0],'You fell too far')
assert.equal(farewell({cause:'mob'})[0],'The monsters got you')
assert.equal(topple(0),0)
assert.equal(topple(9000),1)
console.log('What defeat says, how long it lasts and how the body falls passed')
