import assert from 'node:assert/strict'
import { validEdit } from '../libs/coop.js'
import { blocks, blockNames } from '../libs/blocks.js'
import { blastEdit } from '../libs/crater.js'

// A guest takes every block the host can set. One it refused would stop all
// later changes, which is what a chest that fell with its tower once did.
for (const name of blockNames) assert.ok(validEdit([1,20,3,0,blocks[name].index,24]),name)
for (const e of [[1,20,3,0],blastEdit([1,20,3],4),blastEdit([1,20,3],16,true),[...blastEdit([1,20,3],39,true),'m2'],[1,20,3,8,'impact']]) assert.ok(validEdit(e),e.join())
for (const e of [null,[1,20,3],[1,20,3,0,blockNames.length,24],[1,20,3,0,-1,24],[1,20,3,0,1.5,24],[1,20,3,0,2,25],[1.5,20,3,0],[1,20,3,99,'burst'],[1,20,3,1e9,'rough'],[1,20,3,4,'other']]) assert.ok(!validEdit(e),JSON.stringify(e))
console.log('Guests accept every edit a host makes, and no nonsense')
