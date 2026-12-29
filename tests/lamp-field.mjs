import assert from 'node:assert/strict'
import { fillField, makeLampField } from '../libs/firelight.js'
import { blocks } from '../libs/blocks.js'
import { index, layers } from '../libs/height.js'

// A television's lamplight, worked out by cell, matches the light other devices
// work out for each pixel, halfway between facing the lamp and facing away.
const [W,H,D] = [48,24,48], bytes = new Uint8Array(W*H*D*4)
const cell = (i,j,k) => [...bytes.subarray((i+W*(j+H*k))*4,(i+W*(j+H*k))*4+3)]
const lamp = [49,25,49,8,[1,.7,.34],1]
fillField([lamp],bytes)
for (const i of [24,25,26,27]) {
  const near = 1-(i*2+1-49)/8, k = near*near*.75*1.9, sum = [k,k*(.7+near*.22),k*(.34+near*.10)]
  cell(i,12,24).forEach((v,n) => assert.ok(Math.abs(v-sum[n]/(1+.32*Math.max(...sum))*127.5)<1.01,'cell '+i))
}
assert.deepEqual(cell(28,12,24),[0,0,0],'nothing past its reach')
// Many together never overflow, and the outer cells stay dark.
fillField(Array.from({ length:48 },() => [1,1,1,13,[1,.7,.34],1.5]),bytes)
assert.ok(cell(1,1,1)[0]>200)
for (let j=0;j<H;j++) for (let k=0;k<D;k++) assert.deepEqual(cell(0,j,k),[0,0,0])

// It's worked out again only when something has moved.
let uploads = 0
const gl = new Proxy({},{ get:(_,name) => name==='texSubImage3D' ? () => uploads++ : /^[A-Z]/.test(name) ? 1 : () => ({}) })
const kinds = new Uint8Array(layers*256)
kinds[index(4,8,4)] = blocks.lantern.index+1
const game = { flames:new Map(),charges:[] }, field = makeLampField(gl), view = { columns:new Map([['0,0',{ kinds }]]),dark:1 }
let now = 0, at
const look = eye => { for (let i=0;i<40;i++) at = field.update(game,null,eye,now += 100,view) }
look([4,9,4])
assert.equal(uploads,1)
assert.ok(at.every((n,i) => Math.abs(n-[48,24,48][i])<=4),'the eye is in the middle')
look([5,9,4])
assert.equal(uploads,1,'a step changes nothing')
look([14,9,4])
assert.equal(uploads,2)
kinds[index(4,8,4)] = 0
look([14,9,4])
assert.equal(at,null,'no lamp, no lookup')
const began = performance.now()
for (let i=0;i<20;i++) fillField(Array.from({ length:48 },(_,n) => [20+n,24,20+n,12,[1,.7,.34],1]),bytes)
console.log('Lamplight for televisions matches, and takes '+((performance.now()-began)/20).toFixed(1)+' ms for 48 lamps')
// Magma is fiery on a television too, which shows its tile unpainted.
const { extraTiles } = await import('../libs/tiles.js'), magma = extraTiles[90-32]
for (let i=0;i<magma.length;i+=4) assert.ok(magma[i]>magma[i+1],'no green in magma')
