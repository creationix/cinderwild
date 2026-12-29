import assert from 'node:assert/strict'
import { chosen, density, levels, graphics, nextGraphics, makePace, stepDown, shapes, toggleShapes } from '../libs/graphics.js'
import { makeDay, dayLength } from '../libs/day.js'

const desktop = { tv:false, xr:false, cores:12, memory:16 }
assert.equal(chosen(null,null,desktop),'beautiful')
assert.equal(chosen(null,null,{ ...desktop, tv:true }),'classic')
assert.equal(chosen(null,null,{ ...desktop, cores:4 }),'classic')
assert.equal(chosen(null,null,{ ...desktop, xr:true }),'classic')
assert.equal(chosen(null,null,{ ...desktop, memory:2 }),'classic')
// Safari and Firefox don't report memory. That alone isn't a small device.
assert.equal(chosen(null,null,{ ...desktop, memory:undefined }),'beautiful')
// Eight cores can sit beside a small graphics chip.
for (const [gpu,level] of [['ANGLE (ARM, Mali-G57, OpenGL ES 3.2)','classic'],['Mali-G57 MC2','classic'],['Adreno (TM) 610','classic'],
  ['Adreno (TM) 740','beautiful'],['Mali-G715','beautiful'],['Mali-G610','beautiful'],['Apple GPU','beautiful'],['','beautiful'],
  ['ANGLE (AMD, AMD Radeon 890M Graphics (radeonsi strix1 ACO), OpenGL ES 3.2)','beautiful']]) assert.equal(chosen(null,null,{ ...desktop, gpu }),level,gpu)
assert.equal(chosen(null,'cinematic',{ ...desktop, tv:true }),'cinematic')
assert.equal(chosen('classic','cinematic',desktop),'classic')
assert.equal(chosen('nonsense','nonsense',desktop),'beautiful')
assert.equal(levels.classic.glow,false)

// The menu goes round, saves the choice, and forgets it on Automatic.
const store = {}
globalThis.localStorage = { getItem:k => store[k] ?? null,setItem:(k,v) => { store[k] = v },removeItem:k => { delete store[k] } }
globalThis.location = { search:'',pathname:'/fly/' }
globalThis.document = { body:{ classList:{ contains:() => false } } }
Object.defineProperty(globalThis,'navigator',{ value:{ hardwareConcurrency:12 },configurable:true })
assert.equal(graphics().automatic,true)
stepDown()
assert.equal(graphics().level,'classic')
assert.deepEqual(store,{})
assert.deepEqual([1,2,3].map(() => nextGraphics().level),['classic','beautiful','cinematic'])
assert.equal(store['craft.graphics'],'cinematic')
// A player's own choice stays, however slow it is.
stepDown()
assert.equal(graphics().level,'cinematic')
assert.equal(nextGraphics().automatic,true)
assert.equal(graphics().level,'beautiful')
assert.deepEqual(store,{})
// Rounded shapes switch off and on, apart from the level.
toggleShapes()
assert.deepEqual([shapes.cubes,store['craft.cubes']+''],[false,'false'])
toggleShapes()
assert.deepEqual([shapes.cubes,store['craft.cubes']+''],[true,'true'])
// Classic can only draw fewer pixels, and only while that helps.
nextGraphics()
assert.equal(graphics().level,'classic')
const cuts = (...times) => times.map(ms => { stepDown(ms); return graphics().sharp })
assert.deepEqual(cuts(50,40,39),[.8,.6,.6])
for (let i=0;i<4;i++) nextGraphics()
assert.deepEqual([graphics().level,graphics().sharp],['classic',1])
assert.deepEqual(cuts(50,49,50),[.8,1,1])
for (let i=0;i<4;i++) nextGraphics()
assert.deepEqual(cuts(23,21,21,40),[.8,.8,.8,1])
for (let i=0;i<4;i++) nextGraphics()
const run = (ms,seconds) => { const pace = makePace(); let hits = 0; for (let t=0;t<seconds*1000;t+=ms) hits += pace(t); return hits }
assert.equal(run(20,60),0)
assert.ok(run(22,12)>=1)
// A television with a small chip starts at 1080p. If that proves slow, it
// draws 720p for the visit, and no fewer. A fast television keeps 1080p.
for (const [name,lean] of [['Mali-G31',true],['Mali-G52',true],['NVIDIA Tegra',false]]) {
  const contains = document.body.classList.contains
  document.body.classList.contains = () => true
  for (const k of ['craft.lean','craft.pixels','craft.graphics']) delete store[k]
  const tv = await import('../libs/graphics.js?'+name)
  tv.rate({ getExtension:() => ({}),getParameter:() => name })
  const { level } = tv.graphics()
  assert.deepEqual([level,tv.graphics().lean,tv.graphics().sharp],['classic',lean,1])
  if (lean) {
    tv.stepDown(60)
    assert.equal(tv.graphics().sharp,2/3)
    tv.stepDown(60)
    assert.equal(tv.graphics().sharp,2/3)
    // The next visit starts at 720p, until a week has gone by.
    const again = async days => {
      store['craft.slow1080'] = Date.now()-days*864e5
      const later = await import(`../libs/graphics.js?${name}${days}`)
      later.rate({ getExtension:() => ({}),getParameter:() => name })
      return later.graphics().sharp
    }
    assert.ok(Date.now()-store['craft.slow1080']<5000)
    assert.deepEqual([await again(6),await again(8)],[2/3,1])
    // It keeps 1080p while frames come at about thirty a second, and asks for 720p below that.
    const run = (ms,seconds) => { const pace = tv.makePace(); let hits = 0; for (let t=0;t<seconds*1000;t+=ms) hits += pace(t); return hits }
    assert.equal(run(30,12),0)
    assert.ok(run(34,12)>=1)
    // The menu picks the picture instead: 1080p, 720p, or the television's own choice, which alone steps down.
    tv.nextPicture()
    assert.equal(store['craft.slow1080'],undefined)
    assert.deepEqual([tv.graphics().pixels,tv.graphics().sharp,tv.graphics().level],['1080p',1,'classic'])
    tv.stepDown(60)
    assert.equal(tv.graphics().sharp,1)
    tv.nextPicture()
    assert.deepEqual([tv.graphics().pixels,tv.graphics().sharp],['720p',2/3])
    tv.nextPicture()
    assert.equal(tv.graphics().pixels,'auto')
    tv.nextGraphics()
    assert.equal(tv.graphics().sharp,1)
    // The plain picture is a choice kept for the player, and choosing it loads the page again.
    let loads = 0
    const here = { search:'?lean', pathname:'/fly/' }
    Object.defineProperty(here,'href',{ get:() => 'https://x/fly/?lean', set:() => loads++ })
    globalThis.location = here
    tv.toggleLean()
    assert.equal(loads,1)
    globalThis.location = { search:'', pathname:'/fly/' }
  } else {
    // A fast television chooses its picture too, and keeps it: no automatic step touches it.
    tv.nextPicture()
    assert.deepEqual([tv.graphics().pixels,tv.graphics().sharp],['1080p',1])
    tv.nextPicture()
    assert.deepEqual([tv.graphics().pixels,tv.graphics().sharp],['720p',2/3])
    tv.stepDown(60)
    assert.equal(tv.graphics().sharp,2/3)
  }
  document.body.classList.contains = contains
  for (const k of ['craft.lean','craft.pixels','craft.graphics']) delete store[k]
}
// `?lean` shows a slow television's picture on any device, with any graphics level asked for.
globalThis.location = { search:'?lean&graphics=cinematic', pathname:'/fly/' }
const shown = await import('../libs/graphics.js?lean')
shown.rate({ getExtension:() => ({}),getParameter:() => 'Apple GPU' })
assert.deepEqual([shown.graphics().lean,shown.graphics().level,shown.graphics().sharp],[true,'cinematic',1])
globalThis.location = { search:'?lean', pathname:'/fly/' }
const plain = await import('../libs/graphics.js?lean-classic')
plain.rate({ getExtension:() => ({}),getParameter:() => 'Apple GPU' })
assert.deepEqual([plain.graphics().lean,plain.graphics().level],[true,'classic'])
globalThis.location = { search:'', pathname:'/fly/' }
// A phone draws sharper than its page counts, and gives that up first.
const phone = () => +density(450,800,3).toFixed(2)
assert.equal(phone(),1)
nextGraphics()
assert.equal(graphics().level,'beautiful')
assert.equal(density(1440,900,2),1)
assert.equal(density(450,800,1),1)
assert.equal(phone(),2.04)
assert.ok(run(20,12)>=1)
stepDown(40)
assert.deepEqual([graphics().level,phone()],['beautiful',1])
nextGraphics()
assert.equal(phone(),2.04)
assert.equal(run(16,60),0)
assert.equal(run(40,8),0)
assert.ok(run(40,12)>=1)
assert.equal(run(400,60),0)

// The air stays in range all day, and mist gathers around sunset.
const day = makeDay(0), damp = []
for (let hour=0;hour<24;hour++) {
  day.update(hour*dayLength/24)
  assert.ok(day.damp>=0 && day.damp<=1)
  damp[hour] = day.damp
}
assert.ok(damp[18]>damp[12]+.4)
assert.ok(damp[18]>damp[0])
day.update(0,12,false,1)
assert.ok(day.damp>damp[12])
console.log('Graphics levels and evening mist passed')
