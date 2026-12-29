import assert from 'node:assert/strict'
import * as mat4 from '../vendor/gl-matrix-3.3.0/mat4.js'
import { lands } from '../libs/lands.js'
import { setHeight, index, word, bit, surface, maskSize, layers } from '../libs/height.js'
import * as height from '../libs/height.js'
import { visible } from '../libs/gl.js'
import { makeFar } from '../libs/far.js'
import { farTile } from '../libs/far-mesh.js'
import terrain from '../libs/chunk-data.js'
import { blocks } from '../libs/blocks.js'
import { seaTop } from '../libs/liquid-view.js'

const tall = 5+2*lands.length
setHeight(tall)

// What was built in the high country is remembered by its own kind of block.
let sent
globalThis.Worker = class { postMessage (m) { sent = m } terminate () {} }
const far = makeFar({},{ seed:'valley',open:tall },400,0)
const occupancy = new Uint32Array(maskSize), kinds = new Uint8Array(layers*256)
for (let i=0;i<256;i++) {
  const y = i===3+5*16 ? 120 : 30, slot = index(i&15,y,i>>4)
  occupancy[word(slot)] |= bit(slot)
  kinds[slot] = (y===120 ? blocks.marble : blocks.grass).index+1
}
far.remember({ x:0,z:0,occupancy,kinds },surface)
far.update([0,40,0])
assert.equal(sent.edits[0].tops[3+5*16],120)
assert.equal(sent.edits[0].kinds[3+5*16],blocks.marble.index)
assert.equal(sent.edits[0].kinds[0],blocks.grass.index)

// A distant tile knows how tall it is, so its peaks stay when only they show.
const edits = new Map([['0,0',{ tops:sent.edits[0].tops,kinds:sent.edits[0].kinds }]])
const { high,vertices } = farTile(terrain('valley',tall),0,0,4,edits)
assert.ok(high===121 && vertices.every((v,i) => i%4!==1 || v<=high))
const look = mat4.lookAt(mat4.create(),[0,0,0],[0,1,1],[0,1,0])
const vp = mat4.multiply(mat4.create(),mat4.perspective(mat4.create(),.8,1,.1,900),look)
assert.ok(!visible(vp,-32,-40,70,64),'The first 64 blocks are out of view')
assert.ok(visible(vp,-32,-40,70,64,160),'What rises above them is not')
assert.equal(visible(vp,-32,-40,-140,64,160),false)

// The sea's top is found where water has no water over it, in every layer.
const { floorY,ceiling } = height
function plain (c,kindAt) {
  const found = [], wet = (x,y,z) => y<ceiling && !!(c.still[word(index(x,y,z))] & bit(index(x,y,z)))
  for (let y=floorY;y<ceiling;y++) for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
    if (!wet(x,y,z) || c.kinds[index(x,y,z)] || wet(x,y+1,z) && !c.kinds[index(x,y+1,z)]) continue
    let shore = 0
    for (const [k,[a,b]] of [[0,1],[0,-1],[1,0],[-1,0]].entries()) if (kindAt(c.x*16+x+a,y,c.z*16+z+b)>=0) shore |= 1<<k
    found.push([x+c.x*16,y,z+c.z*16,shore].join())
  }
  return found.sort()
}
const c = { x:-2,z:3,still:new Uint32Array(maskSize),kinds:new Uint8Array(layers*256) }
const wet = (x,y,z) => { const s = index(x,y,z); c.still[word(s)] |= bit(s) }
for (let z=0;z<16;z++) for (let x=0;x<16;x++) {
  for (let y=-40;y<=8;y++) wet(x,y,z)
  for (const y of [63,64,159,floorY]) if ((x*7+z*3)%5) wet(x,y,z)
}
for (let i=0;i<900;i++) c.kinds[index(i*7,-41+i%50,i*5>>2)] = 1+i%9
const kindAt = (x,y,z) => x>>4===c.x && z>>4===c.z ? c.kinds[index(x,y,z)]-1 : -1
for (const distant of [false,true]) for (const rocks of [true,false]) {
  if (!rocks) c.kinds.fill(0)
  const list = seaTop(c,kindAt,distant), found = []
  for (let i=0;i<list.length;i+=5) {
    const [x,y,z,size,shore] = list.slice(i,i+5)
    for (let k=0;k<size*size;k++) found.push([x+k%size,y,z+Math.floor(k/size),shore].join())
  }
  assert.deepEqual(found.sort(),plain(c,kindAt))
  if (distant && !rocks) assert.ok(list.some((n,i) => i%5===3 && n===16),'Open water goes in one piece')
}
console.log('Tall hills far away and the top of the sea passed')
