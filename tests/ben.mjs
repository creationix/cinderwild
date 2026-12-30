import assert from 'node:assert/strict'
import { appearance, isBen, benTall } from '../libs/profile.js'
import { explorer } from '../libs/avatar.js'

for (const name of ['ben','Ben','BEN',' Ben ']) assert.ok(isBen(appearance({ name })),name)
for (const name of ['Benny','Reuben','Be n','']) assert.ok(!isBen(appearance({ name })),name)
assert.ok(!isBen(undefined))
const draw = (look,eye = 1.62) => {
  const boxes = []
  explorer((...b)=>boxes.push(b),{ feet:[0,0,0],eye:[0,eye,0],seat:0,yaw:0,look:appearance(look),phase:.3,tool:'pick' },0,false,{ phase:.5,amount:.45 })
  return boxes
}
const glowing = boxes => boxes.filter(b=>b[4]<0).length, top = boxes => Math.max(...boxes.map(b=>b[1]+Math.abs(b[4])/2))
for (let hair=0;hair<9;hair++) for (let hat=0;hat<9;hat++) {
  const look = { hair,hat,pack:4,outfit:6 }, ben = draw({ ...look,name:'Ben' })
  assert.equal(glowing(ben),glowing(draw({ ...look,name:'Pip' }))+10,'fire for hair, whatever is worn')
  assert.ok(ben.length<=58 && ben.flat().every(Number.isFinite))
}
assert.ok(top(draw({ name:'Ben' },1.62*benTall))>top(draw({ name:'Pip' }))+.5)

// Fireworks tidy up after themselves, and stay away when motion is unwelcome.
let next, reduced = false, now = 0
const canvas = { style:{},setAttribute () {},remove () { this.gone = true },getContext:() => new Proxy({},{ get:() => () => {},set:() => true }) }
Object.assign(globalThis,{ matchMedia:() => ({ matches:reduced }),requestAnimationFrame:f => next = f,innerWidth:800,innerHeight:600,document:{ body:{ append:c => c.shown = true } } })
Object.defineProperty(globalThis,'performance',{ value:{ now:() => now } })
const { fireworks } = await import('../app/fireworks.js')
reduced = true
fireworks(canvas)
assert.ok(!canvas.shown)
reduced = false
fireworks(canvas)
for (let k=0;k<400 && !canvas.gone;k++) next(now += 16)
assert.ok(canvas.shown && canvas.gone && now<6000)
console.log('Ben is tall, on fire and well celebrated')
