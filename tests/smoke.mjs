import assert from 'node:assert/strict'
import { makeSmoke, rises, mostSmoke } from '../libs/smoke.js'
import { gatherFires, fireFloats, most } from '../libs/firelight.js'
import { blocks } from '../libs/blocks.js'
import { index, layers } from '../libs/height.js'

// A burning house is one or two columns, not one for each flame.
const smoke = makeSmoke(), flames = new Map()
for (let i=0;i<16;i++) flames.set(i,{ p:[i%4,8+(i>>2),0] })
let now = 1000
const step = (ms,list = flames) => { for (let t=0;t<ms;t+=50) smoke.update(now += 50,list) }
step(3000)
assert.equal(smoke.columns.size,1)
const [c] = smoke.columns.values(), { born } = c
assert.ok(c.ended===Infinity && Math.abs(c.n-16)<1)
// A gap of a few frames doesn't start it over. A dead fire's last puffs climb away.
step(200,new Map())
step(200)
assert.equal(smoke.columns.size,1)
assert.equal([...smoke.columns.values()][0].born,born)
const out = now
step(2000,new Map())
assert.ok(Math.abs(c.ended-out)<=50)
// Lit again, it gets a column of its own, and the old one still leaves.
step(100)
assert.equal(smoke.columns.size,2)
step(rises)
assert.equal(smoke.columns.size,1)
for (let i=0;i<60;i++) flames.set('far'+i,{ p:[i*8,8,40] })
step(100)
const near = smoke.near([0,9,0])
assert.ok(near.length===mostSmoke && near.at(-1).p[0]<8,'nearest is drawn last')
smoke.update(5,new Map())
assert.equal(smoke.columns.size,0,'a clock that starts again clears it')

// More flames together reach further than one.
const game = fires => ({ flames:new Map(fires.map((p,i) => [i,{ p }])),charges:[],heat:0 }), list = new Float32Array(fireFloats)
const one = gatherFires(game([[4,8,4]]),null,[0,9,0],0,list)[3]
const many = gatherFires(game(Array.from({ length:14 },(_,i) => [4+i%4,8+(i>>2)%4,4])),null,[0,9,0],0,list)[3]
assert.ok(one>5 && many>one*1.6,one+' '+many)
// Classic draws fewer, and the last of many has nearly faded.
const row = Array.from({ length:30 },(_,i) => [i*4,8,0])
gatherFires(game(row),null,[0,9,0],0,list,{ count:3 })
assert.ok(list[11]>0 && !list[15] && list[most*4+8]<=list[most*4])

// Lanterns shine at night, in their own color, and only where they show.
const kinds = new Uint8Array(layers*256)
kinds[index(5,10,5)] = blocks.lantern.index+1
kinds[index(9,10,9)] = blocks.aquaLamp.index+1
const buried = [6,5,12]
for (const [a,b,d] of [[0,0,0],[1,0,0],[-1,0,0],[0,1,0],[0,0,1],[0,0,-1]]) kinds[index(buried[0]+a,buried[1]+b,buried[2]+d)] = a||b||d ? blocks.stone.index+1 : blocks.magma.index+1
const columns = new Map([['0,0',{ kinds }]])
const look = dark => { for (let i=0;i<25;i++) gatherFires(game([]),null,[8,11,8],0,list,{ columns,dark }); return list }
assert.ok(!look(0)[3],'not by day')
look(1)
const hues = [0,1].map(i => [...list.slice((most+i)*4,(most+i)*4+3)])
assert.ok(list[3]>5 && list[7]>5 && !list[11])
assert.ok(hues.some(h => h[0]>h[2]) && hues.some(h => h[2]>h[0]),'gold and teal')
kinds[index(5,10,5)] = 0
look(1)
assert.ok(list[3] && !list[7],'a lantern that is gone stops shining')
console.log('Smoke, lamps and larger fires passed')
