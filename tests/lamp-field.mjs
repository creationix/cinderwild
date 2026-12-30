import assert from 'node:assert/strict'
import { fillField, makeLampField } from '../libs/firelight.js'
import { blocks } from '../libs/blocks.js'
import { index, layers } from '../libs/height.js'

// Lamplight, worked out by cell, matches the light a fire gives each pixel,
// halfway between facing the lamp and facing away.
const [W,H,D] = [80,40,80], bytes = new Uint8Array(W*H*D*4)
const cell = (i,j,k) => [...bytes.subarray((i+W*(j+H*k))*4,(i+W*(j+H*k))*4+3)]
const lamp = [73.5,37.5,73.5,8,[1,.7,.34],1]
fillField([lamp],bytes)
for (const i of [24,25,26]) {
  const near = 1-(i*3+1.5-73.5)/8, k = near*near*.75*1.9, sum = [k,k*(.7+near*.22),k*(.34+near*.10)]
  cell(i,12,24).forEach((v,n) => assert.ok(Math.abs(v-sum[n]/(1+.32*Math.max(...sum))*127.5)<1.01,'cell '+i))
}
assert.deepEqual(cell(27,12,24),[0,0,0],'nothing past its reach')
// Many together never overflow, and the outer cells stay dark.
fillField(Array.from({ length:48 },() => [1,1,1,13,[1,.7,.34],1.5]),bytes)
assert.ok(cell(1,1,1)[0]>200)
for (let j=0;j<H;j++) for (let k=0;k<D;k++) assert.deepEqual(cell(0,j,k),[0,0,0])

// It's worked out again only when something has moved.
let uploads = 0, shown
const gl = new Proxy({},{ get:(_,name) => name==='texSubImage3D' ? (...a) => { uploads++; shown = a.at(-1) } : /^[A-Z]/.test(name) ? 1 : () => ({}) })
const kinds = new Uint8Array(layers*256)
kinds[index(4,8,4)] = blocks.lantern.index+1
const column = { x:0,z:0,kinds }, game = { flames:new Map(),charges:[] }, field = makeLampField(gl), view = { columns:new Map([['0,0',column]]),dark:1 }
let now = 0, at
const look = eye => { for (let i=0;i<40;i++) at = field.update(game,null,eye,now += 100,view) }
look([4,9,4])
assert.equal(uploads,1)
assert.ok(at.every((n,i) => Math.abs(n-[120,60,120][i])<=6),'the eye is in the middle')
look([5,9,4])
assert.equal(uploads,1,'a step changes nothing')
look([14,9,4])
assert.equal(uploads,2)
// It is lit from far off, in its own color, and only where it shows.
const colors = () => { let gold = 0, teal = 0; for (let i=0;i<shown.length;i+=4) { gold = Math.max(gold,shown[i]-shown[i+2]); teal = Math.max(teal,shown[i+2]-shown[i]) } return [gold>30,teal>30] }
look([94,9,4])
assert.ok(at && uploads===3,'a lamp 90 blocks away is lit')
assert.deepEqual(colors(),[true,false])
kinds[index(9,10,9)] = blocks.aquaLamp.index+1
look([94,9,4])
assert.equal(uploads,3,'nothing is read again until the column says so')
column.relight = true
look([94,9,4])
assert.deepEqual(colors(),[true,true],'gold and teal')
// Going up fifty blocks to a cavern's roof turns nothing on or off.
const glowing = () => shown.reduce((n,v,i) => i%4 ? n : Math.max(n,v),0)
look([94,9,4])
const low = glowing()
look([94,59,4])
assert.ok(low>0 && glowing()===low)
view.dark = 0
look([94,9,4])
assert.equal(at,null,'not by day')
view.dark = 1
kinds.fill(0)
for (const [a,b,d] of [[0,0,0],[1,0,0],[-1,0,0],[0,1,0],[0,0,1],[0,0,-1]]) kinds[index(6+a,5+b,12+d)] = a||b||d ? blocks.stone.index+1 : blocks.magma.index+1
column.relight = true
look([14,9,4])
assert.equal(at,null,'what is buried lights nothing, and there is no lookup')
// A lantern shines however many small lights are nearer.
kinds.fill(0)
for (let i=0;i<layers*256;i+=256) for (let k=0;k<256;k+=17) kinds[i+k] = blocks.magma.index+1
const lone = { x:3,z:0,kinds:new Uint8Array(layers*256),relight:true }
lone.kinds[index(8,8,8)] = blocks.lantern.index+1
for (let i=1;i<9;i++) view.columns.set(i%3+','+Math.floor(i/3),{ x:i%3,z:Math.floor(i/3),kinds })
view.columns.set('3,0',lone)
column.relight = true
look([14,9,4])
const beside = [56.5-14+at[0],at[1],8.5-4+at[2]].map(n => Math.floor(n/3))
assert.ok(shown[(beside[0]+W*(beside[1]+H*beside[2]))*4]>60)
view.columns = new Map([['0,0',column]])
kinds.fill(0)
column.relight = true
look([14,9,4])
// Fires are in it only for a television.
game.flames.set(1,{ p:[8,8,8] })
look([14,9,4])
assert.equal(at,null)
view.burning = true
look([14,9,4])
assert.ok(at)
const began = performance.now()
for (let i=0;i<20;i++) fillField(Array.from({ length:500 },(_,n) => [10+n%200,24+n%70,200-n%175,12,[1,.7,.34],1]),bytes)
console.log('Lamplight matches, and takes '+((performance.now()-began)/20).toFixed(1)+' ms for 500 lamps')
// Magma is fiery on a television too, which shows its tile unpainted.
const { extraTiles } = await import('../libs/tiles.js'), magma = extraTiles[90-32]
for (let i=0;i<magma.length;i+=4) assert.ok(magma[i]>magma[i+1],'no green in magma')
