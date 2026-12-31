import assert from 'node:assert/strict'
import { appearance, special, tallness, tallest as benTall } from '../libs/profile.js'
import { explorer } from '../libs/avatar.js'

// They blink now and then. Here nobody does.
performance.now = () => 1000

for (const name of ['ben','Ben','BEN',' Ben ']) assert.ok(special(appearance({ name }))==='ben',name)
for (const name of ['Benny','Reuben','Be n','']) assert.ok(special(appearance({ name }))!=='ben',name)
assert.ok(special(undefined)!=='ben')
const draw = (look,eye = 1.62,time = 0) => {
  const boxes = []
  explorer((...b)=>boxes.push(b),{ feet:[0,0,0],eye:[0,eye,0],seat:0,yaw:0,look:appearance(look),phase:.3,tool:'pick' },time,false,{ phase:.5,amount:.45 })
  return boxes
}
const glowing = boxes => boxes.filter(b=>b[4]<0).length, top = boxes => Math.max(...boxes.map(b=>b[1]+Math.abs(b[4])/2))
const ben = draw({ name:'Ben' },1.62*benTall)
assert.deepEqual(draw({ name:'Ben',hair:6,hat:1,pack:4,outfit:6,dye:2 },1.62*benTall),ben,'a lumberjack, whatever is worn')
assert.ok(ben.length<=90 && ben.flat().every(Number.isFinite))
assert.ok(top(draw({ name:'Ben' },1.62*benTall))>top(draw({ name:'Pip' }))+.5)

// Norah is one dragon, whatever is worn, with wings that beat.
for (const name of ['norah','Norah',' NORAH ','Nora']) assert.ok(special(appearance({ name }))==='norah' && special(appearance({ name })),name)
for (const name of ['Norahs','Eleanora','Ben','']) assert.ok(special(appearance({ name }))!=='norah',name)
assert.ok(special({ name:'Ben' }) && !special({ name:'Pip' }) && !special(undefined))
const nora = draw({ name:'Norah' })
assert.ok(nora.length<=80 && nora.flat().every(Number.isFinite))
assert.deepEqual(draw({ name:'Norah',hair:5,hat:5,pack:4,outfit:6,skin:3,coat:2,trim:7 }),nora)
const wide = boxes => Math.max(...boxes.map(b=>Math.abs(b[0]))), orange = b => b[6]===0xff7a1c
assert.ok(wide(nora)>wide(draw({ name:'Pip' }))+.3 && nora.filter(orange).length>10)
const later = draw({ name:'Norah' },1.62,500)
assert.notDeepEqual(later.filter(orange),nora.filter(orange))

// Harrison keeps still legs, a face turned to you and far too many eyes.
for (const name of ['harrison','Harrison']) assert.ok(special(appearance({ name }))==='harrison' && special(appearance({ name })),name)
for (const name of ['Harris','Harrisons','George Harrison']) assert.ok(!special(appearance({ name })),name)
assert.equal(tallness({ name:'Harrison' }),benTall)
assert.equal(tallness({ name:'Pip' }),1)
const harrison = draw({ name:'Harrison' },1.62*benTall,900)
assert.ok(harrison.length<=100 && harrison.flat().every(Number.isFinite))
assert.ok(glowing(harrison)>4)

// Molly is a small turtle, whatever is worn.
const molly = draw({ name:'Molly' },1.62*tallness({ name:'Molly' }),900)
assert.ok(molly.length<=136 && molly.flat().every(Number.isFinite))
assert.ok(top(molly)<top(draw({ name:'Pip' })))

// Lily hovers on wings.
const lily = draw({ name:'Lily' },1.62*tallness({ name:'Lily' }),900)
assert.ok(lily.length<=136 && lily.flat().every(Number.isFinite))
assert.ok(wide(lily)>.8)

// Peter carries everything, and wears a scarf like any explorer.
const peter = draw({ name:'Peter' })
assert.deepEqual(draw({ name:'Peter',hair:5,hat:5,pack:4,outfit:6,skin:3,coat:2,trim:7 }),peter)
assert.ok(peter.length<=140 && peter.length>=80 && peter.flat().every(Number.isFinite))

// Jess is a vampire who flies on wide wings, clear of the ground.
const jess = draw({ name:'Jess' },1.62,900)
assert.deepEqual(draw({ name:'Jess',hair:5,hat:5,pack:4,outfit:6,skin:3,coat:2,trim:7 },1.62,900),jess)
assert.ok(jess.length<=140 && jess.flat().every(Number.isFinite),jess.length)
assert.ok(wide(jess)>1.2 && glowing(jess)>4)
assert.ok(!special({ name:'Jessica' }))

// Fireworks tidy up after themselves, and stay away when motion is unwelcome.
let next, reduced = false, now = 0
const canvas = { style:{},setAttribute () {},remove () { this.gone = true },getContext:() => new Proxy({},{ get:() => () => ({ addColorStop () {} }),set:() => true }) }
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

// What comes for Harrison and for Jess goes away again too.
const { bats } = await import('../app/bats.js')
const { watchers } = await import('../app/watchers.js')
for (const party of [watchers,bats]) {
  const dark = { ...canvas,gone:false,shown:false }
  party(dark)
  for (let k=0;k<600 && !dark.gone;k++) next(now += 16)
  assert.ok(dark.shown && dark.gone,party.name)
}
console.log('Everybody with a name of their own is dressed for it')
