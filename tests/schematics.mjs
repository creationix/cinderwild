import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { generate, typeFor, types } from '../schematics/generate.js'
import { format, readBlocks, readSchematic } from '../schematics/format.js'
import { readSponge } from '../schematics/sponge.js'
import { encodeBallot, decodeBallot } from '../schematics/ballot.js'
import { finishRoof } from '../schematics/finish-roof.js'
import { planDenoiser } from '../schematics/plan-diffusion.js'
import { fitCityRoof } from '../dev/diffusion/fit-city-roof.mjs'
import { blocks } from '../libs/blocks.js'
import { index } from '../libs/height.js'
import { lotFloor } from '../libs/lot.js'
import { createWorld } from '../libs/world.js'

const design = (type,seed) => [...generate(type,seed,true)].flatMap(([,rows])=>rows)
for (const type of types) {
  const rows = readBlocks(design(type,'hill'))
  assert.ok(rows.length>100,`${type} should produce a building`)
  assert.deepEqual(rows,design(type,'hill'))
  assert.notDeepEqual(rows,design(type,'vale'))
  assert.deepEqual(readSchematic(JSON.stringify({ format,name:type,blocks:rows })).blocks,rows)
}
assert.ok(types.includes(typeFor('hill')))
assert.equal(new Set(types).size,types.length)
assert.throws(()=>readBlocks([[0,48,0,'stone']]),/exceed/)
assert.throws(()=>readBlocks([[0,0,0,'constructor']]),/Unknown/)
assert.deepEqual(readBlocks([[0,0,0,null]],true),[[0,0,0,null]])

const world = createWorld('workshop',()=>null,undefined,false,true), eye = [0,lotFloor,0]
const edits = [[0,lotFloor,0,0,blocks.stair.index,10]]
const shown = world(eye,edits,0)
assert.equal(shown.kinds[index(0,lotFloor-1,0)],blocks.grass.index+1)
assert.equal(shown.stairs.get(index(0,lotFloor,0)),10)
assert.equal(world(eye,[[0,lotFloor,0,0]],0).kinds[index(0,lotFloor,0)],0)

const number = (size,n) => { const data=Buffer.alloc(size); data.writeIntBE(n,0,size); return data }
const utf = str => Buffer.concat([number(2,Buffer.byteLength(str)),Buffer.from(str)])
const tag = (kind,name,data) => Buffer.concat([Buffer.from([kind]),utf(name),data])
const compound = (name,...data) => tag(10,name,Buffer.concat([...data,Buffer.from([0])]))
const nbt = version => {
  const palette = compound('Palette',tag(3,'minecraft:air',number(4,0)),tag(3,'minecraft:stone_bricks',number(4,129)))
  const voxels = tag(7,version===3 ? 'Data' : 'BlockData',Buffer.from([0,0,0,3,0,129,1]))
  const fields = [tag(3,'Version',number(4,version)),tag(2,'Width',number(2,2)),tag(2,'Height',number(2,1)),tag(2,'Length',number(2,1))]
  return version===3 ? compound('',compound('Schematic',...fields,compound('Blocks',palette,voxels))) : compound('Schematic',...fields,palette,voxels)
}
for (const version of [2,3]) {
  const file = new File([gzipSync(nbt(version))],'test.schem')
  assert.deepEqual(await readSponge(file),{ name:'test',blocks:[[0,0,0,'stoneBrick',undefined]],changed:0 })
}
await assert.rejects(readSponge(new File([nbt(3).subarray(0,-4)],'broken.schem')),/Truncated/)

const recorded = { mode:'single',answer:'good',at:'2026-12-29T12:00:00.000Z',
  builds:[{ format,name:'Gabled cottage',design:'cottage',seed:'hill',experimental:true,blocks:design('cottage','hill') }] }
const wire = await encodeBallot(recorded)
assert.deepEqual(await decodeBallot(wire),{ ...recorded,reviewer:'human' })
assert.equal((await encodeBallot({ ...recorded,reviewer:'human' })).id,wire.id)
assert.notEqual((await encodeBallot({ ...recorded,reviewer:'agent' })).id,wire.id)
await assert.rejects(decodeBallot({ ...wire,answer:'bad' }),/metadata/)

const roof=[]
for (let z=-3;z<=3;z++) for (let x=-3;x<=3;x++) roof.push([x,7-Math.abs(x),z,'slateTile'])
roof.push([1,8,0,'slateTile'],[-1,8,0,'slateTile'],[0,1,0,'stoneBrick'])
const raw=finishRoof(roof,'raw')
assert.equal(raw.blocks,roof)
const refined=finishRoof(roof,'balanced',x=>x<0)
assert.ok(refined.changed>0)
assert.deepEqual(refined.blocks.filter(row=>row[0]<0),roof.filter(row=>row[0]<0))
assert.ok(refined.blocks.some(row=>row[3]==='stoneBrick'))
assert.ok(!refined.blocks.some(([x,y,z])=>x===1 && y===8 && z===0))

const fromCaption=planDenoiser(JSON.parse(readFileSync(new URL('../schematics/plan-model.json',import.meta.url))))
const gateCaption='Wide long tall stone gatehouse with a steep slate roof, large windows, broad towers and an uncovered entrance'
const slateGate=fromCaption(gateCaption,'42')
const redGate=fromCaption(gateCaption.replace('slate roof','red roof'),'42')
assert.equal(slateGate.name,'Gatehouse')
assert.ok(slateGate.blocks.some(row=>row[3]==='slateTile'))
assert.ok(redGate.blocks.some(row=>row[3]==='clayTile'))
assert.deepEqual(redGate.blocks.map(([x,y,z,kind])=>[x,y,z,kind==='clayTile' ? 'slateTile' : kind]),slateGate.blocks)
assert.deepEqual(fromCaption(gateCaption,'42'),slateGate)
assert.equal(fromCaption('octagonal pavilion with whitewashed walls, jade tiles and a wide cupola','42').name,'Rotunda')

const roofField=Buffer.alloc(48*48)
for (let z=15;z<31;z++) {
  for (let x=17;x<27;x++) roofField[z*48+x]=8+Math.min(x-17,26-x)
  if (z>=22 && z<28) roofField.fill(6,z*48+27,z*48+33)
}
roofField[23*48+22]=32
const fittedCityRoof=fitCityRoof(roofField.toString('hex'),48,'pitched')
const fittedRoofBytes=Buffer.from(fittedCityRoof.heights,'hex')
assert.equal(fittedCityRoof.rooms.length,2)
assert.ok(fittedRoofBytes[23*48+22]<20)
assert.ok(fittedRoofBytes[24*48+31]>0)
const credited=readSchematic(JSON.stringify({ format,blocks:[],provenance:{
  credit:'© 3DBAG by tudelft3d and 3DGI',license:'https://docs.3dbag.nl/en/copyright/',
  source:'javascript:alert(1)',changes:'Rasterized geometry'
} }))
assert.equal(credited.provenance.credit,'© 3DBAG by tudelft3d and 3DGI')
assert.equal(credited.provenance.source,undefined)
