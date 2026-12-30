import assert from 'node:assert/strict'
import { measureBuilding } from '../dev/diffusion/measure-roofs.mjs'
import { designHouse, layoutHouse, volume } from '../schematics/house-geometry.js'
import { housePlan, houseSizes } from '../schematics/house-plan.js'
import { box, tiles, within } from '../schematics/construction.js'
import { houseSchematic } from '../schematics/build-house.js'
import { encodeBallot, decodeBallot, readBallot } from '../schematics/ballot.js'
import { height, width, keyOf, readBlocks } from '../schematics/format.js'

// A 12 m long ridge, 8 m across, with two opposed 45 degree slopes.
// Rotating it in plan and translating it should leave the metrics unchanged.
const feature={
  vertices:[[0,0,80],[120,0,80],[120,40,40],[0,40,40],[0,-40,40],[120,-40,40],
    [0,-40,0],[0,40,0],[120,40,0],[120,-40,0]],
  CityObjects:{ part:{ geometry:[{ lod:'2.2',type:'Solid',
    boundaries:[[[[6,7,8,9]],[[0,1,2,3]],[[1,0,4,5]]]],
    semantics:{ values:[[0,1,2]],surfaces:[{type:'GroundSurface'},
      {type:'RoofSurface',b3_hellingshoek:45,b3_azimut:0},
      {type:'RoofSurface',b3_hellingshoek:45,b3_azimut:180}] }
  }] } }
}
const measure=f=>measureBuilding(f,{ scale:[.1,.1,.1] })
const measured=measure(feature)
assert.equal(measured.width,8)
assert.equal(measured.length,12)
assert.equal(measured.eave,4)
assert.equal(measured.pitch,45)
assert.equal(measured.taper,0)
assert.deepEqual(measure({ ...feature,vertices:feature.vertices.map(([x,z,y])=>[300-z,200+x,y+80]) }),measured)
assert.equal(measure({ ...feature,CityObjects:{} }),undefined)

for (const shape of ['gable','clipped','hip']) {
  const v=volume(box(-12,12,-8,8),true,7,1.25,shape)
  for (const [x,z] of tiles(v.bounds)) {
    assert.equal(v.roof(x,z),v.roof(-x,z))
    assert.equal(v.roof(x,z),v.roof(x,-z))
    if (z>0) assert.ok(v.roof(x,z-1)>=v.roof(x,z))
  }
  assert.equal(v.roof(0,10),0)
}

const deltas=[1,-1,width,-width,width*width,-width*width]
function check (layout) {
  const { entry,seed,main,volumes }=layout
  const { blocks }=houseSchematic(layout)
  const occupied=new Set(readBlocks(blocks).map(b=>keyOf(...b)))
  assert.equal(occupied.size,blocks.length,seed+' has duplicate blocks')
  assert.ok(blocks.every(row=>row.length===4 && row[3]!=='stair'))
  assert.ok(volumes.every(v=>v.ridge<=main.ridge))
  for (let dx=-1;dx<=1;dx++) for (let dz=-1;dz<=6;dz++) {
    const x=entry.x+dx,z=entry.z+dz
    assert.ok(occupied.has(keyOf(x,0,z)),seed+' has a missing doorstep')
    for (let y=1;y<=3;y++) assert.ok(!occupied.has(keyOf(x,y,z)),seed+' has a blocked entry')
  }
  // Traverse the blocks from ground level using only shared faces.
  const floating=new Set(occupied)
  const stack=blocks.filter(b=>!b[1]).map(b=>keyOf(...b))
  for (const cell of stack) floating.delete(cell)
  while (stack.length) {
    const index=stack.pop()
    for (const step of deltas) if (floating.delete(index+step)) stack.push(index+step)
  }
  assert.equal(floating.size,0,seed+' contains floating blocks')

  // Seal only the front door, then flood the interior with air. This also
  // catches holes under overhangs that a top-down height check misses.
  for (let dx=-1;dx<=1;dx++) for (let y=1;y<=4;y++) occupied.add(keyOf(entry.x+dx,y,entry.z))
  const queue=[keyOf(0,2,0)]
  assert.ok(!occupied.has(queue[0]))
  occupied.add(queue[0])
  for (const cell of queue) {
    const x=cell%width-width/2,z=Math.floor(cell/width)%width-width/2
    assert.ok(cell>0 && cell<width*width*height && volumes.some(v=>within(v.walls,x,z)),
      seed+' has an opening into the street or sky')
    for (const step of deltas) if (!occupied.has(cell+step)) {
      occupied.add(cell+step)
      queue.push(cell+step)
    }
  }
}

const prompt='two storeys with a parallel wing'
const example=designHouse(prompt,'example')
assert.equal(example.plan.wing,'parallel')
assert.deepEqual(example.plan,designHouse(prompt,'example').plan)
assert.throws(()=>designHouse(prompt,'example',1,{wing:'floating'}),/Unsupported house/)
assert.throws(()=>housePlan(houseSizes),/Invalid house dimension/)
const locks={ wing:'cross',storeys:3,roof:'hip' }
const fixed=designHouse('simple gable','locked',1.4,locks)
for (const [field,value] of Object.entries(locks)) assert.equal(fixed.plan[field],value)
check(fixed)
for (const wing of ['none','parallel','cross']) for (const roof of ['gable','hip','clipped']) {
  for (const lower of [true,false]) {
    const plan={span:10,length:14,storeys:2,pitch:.5,wing,roof,lower,wingSpan:16,reach:12,offset:1,wingPitch:1.25}
    check(layoutHouse(plan,roof+wing+lower))
  }
}
const prompts=['','two storeys','steep clipped cross wing','hipped cottage','parallel wing',
  'long wide three floors cross wing deep extension','steep gable with a side addition']
const count=Number(process.argv[2] || 28)
const plans=new Set()
for (let i=0;i<count;i++) {
  const layout=designHouse(prompts[i%prompts.length],'test'+i,1.35)
  check(layout)
  plans.add(JSON.stringify(layout.plan))
}
console.log(count,'houses checked,',plans.size,'distinct sampled plans')

const builds=['test327','test264'].map(seed=>{
  const layout=designHouse(prompts[5],seed,1.35,{span:22,length:38,storeys:3,wingSpan:16,reach:12,wing:'cross',pitch:1.25})
  return { ...houseSchematic(layout),design:'house',seed }
})
const ballot={mode:'pair',answer:'a',reviewer:'agent',at:'2026-12-29T12:00:00Z',builds}
const encoded=await encodeBallot(ballot)
assert.ok(encoded.payload.length<=48000)
assert.deepEqual(await decodeBallot(encoded),readBallot(ballot))
console.log('Large pair',builds.map(b=>b.blocks.length),'encoded in',encoded.payload.length,'characters')
