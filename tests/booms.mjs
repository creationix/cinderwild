// Explosions keep their looks for a while, light the ground and then go.
import assert from 'node:assert/strict'
import { makeBooms, mostBooms, lasts } from '../libs/booms.js'
import { gatherFires, fireFloats } from '../libs/firelight.js'

const booms = makeBooms()
booms.add([1,2,3],4,1000,'fire')
assert.deepEqual(booms.list[0].p,[1.5,2.5,3.5])
assert.ok(booms.light(booms.list[0],1000)===1 && booms.light(booms.list[0],1500)<.5 && booms.light(booms.list[0],2200)===0)
booms.add([0,0,0],3,1000,'rock')
booms.add([0,0,0],3,1000,'ice')
booms.add([0,0,0],3,1000)
assert.deepEqual(booms.list.map(b=>b.look),[0,1,2,0])
assert.equal(booms.light(booms.list[1],1000),0,'dust gives no light')
// The nearest few light the ground, never more than the shaders hold.
const list = new Float32Array(fireFloats), game = { booms,flames:new Map(),charges:[] }
gatherFires(game,null,[0,0,0],1000,list)
assert.ok(list[3]>10 && list.every(Number.isFinite))
for (let i=0;i<40;i++) booms.add([i,0,0],5,1100)
assert.equal(booms.list.length,mostBooms)
booms.update(1100+lasts)
assert.equal(booms.list.length,mostBooms)
booms.update(1101+lasts)
assert.equal(booms.list.length,0)
// A clock that starts again clears what came before it.
booms.add([0,0,0],5,9000)
booms.update(10)
assert.equal(booms.list.length,0)
