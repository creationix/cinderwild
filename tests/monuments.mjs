// The great buildings of each land: whole, within reach, and open to walk in.
import assert from 'node:assert/strict'
import { Worker } from 'node:worker_threads'
import { monuments } from '../libs/monuments.js'
import { blocks, blockNames } from '../libs/blocks.js'
import { lands } from '../libs/lands.js'
import { makePlayer } from '../libs/player.js'
import { stairRotation } from '../libs/orientation.js'
import terrain from '../libs/chunk-data.js'

const tile = Object.fromEntries(blockNames.map(n => [n,(blocks[n].index+1)<<5|24]))
const kind = v => (v>>5)-1
const steps = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const doors = { dunes:17,mesas:17,blossom:13,amber:13,snows:17,steppe:18,pillars:18,moor:18,cinder:16 }
const built = {}
for (const { id } of lands) {
  assert.ok(monuments[id],id+' has a great building')
  const cells = new Map()
  for (let u=-18;u<=18;u++) for (let v=-18;v<=18;v++) monuments[id](u,v,(y,b,du=0,dv=-1) => {
    assert.ok(Number.isInteger(y) && y>=0 && y<=50 && Number.isInteger(b),id+' at '+[u,y,v])
    if (b) cells.set([u,y,v].join(),b===tile.stair ? b&~31|stairRotation(du,dv) : b)
    else cells.delete([u,y,v].join())
  },tile)
  built[id] = cells
  // Falling buildings are followed up to 11000 blocks.
  assert.ok(cells.size>1500 && cells.size<10000,id+' '+cells.size)
  assert.ok([...cells.values()].some(b => kind(b)===blocks.treasure.index),id+' holds treasure')
  const held = [...cells.keys()].filter(k => +k.split(',')[1]<2), seen = new Set(held)
  while (held.length) {
    const [x,y,z] = held.pop().split(',').map(Number)
    for (const [a,b,c] of steps) {
      const k = [x+a,y+b,z+c].join()
      if (cells.has(k) && !seen.has(k)) { seen.add(k); held.push(k) }
    }
  }
  assert.deepEqual([...cells.keys()].filter(k => !seen.has(k)),[],id+' has loose blocks')
}
function visit (id,x,y,z) {
  const at = (a,b,c) => built[id].get([a,b,c].join()) || (b<=0 ? tile.stone : 0)
  const solid = (a,b,c) => at(a,b,c)>0
  solid.step = (a,b,c) => kind(at(a,b,c))===blocks.stair.index && at(a,b,c)&31
  const player = makePlayer(solid,x+.5,y,z+.5)
  player.walk = (dx,dz) => { for (let i=0;i<16;i++) player.move(1/60,dx/16,dz/16,false) }
  return player
}
// Straight in through each door.
for (const [id,from] of Object.entries(doors)) {
  const p = visit(id,0,1,from)
  for (let i=0;i<from-5;i++) p.walk(0,-1)
  assert.ok(p.feet[2]<7,id+' lets you in, reached '+p.feet)
}
// Up each winding stair, following the treads.
const spiral = (await import('../libs/landmarks.js')).spiral
for (const [id,x,z,from,to] of [['blossom',0,0,2,29],['moor',11,-11,1,18]]) {
  const p = visit(id,x+spiral[0][0],from+1,z+spiral[0][1])
  for (let y=from+1;y<=to;y++) {
    const a = spiral[(y-from)%16], b = spiral[(y-from+15)%16]
    p.walk(a[0]-b[0],a[1]-b[1])
    assert.equal(Math.round(p.feet[1]),y+1,id+' step '+y+' at '+p.feet)
  }
}
// Around the trunk to the highest hut, jumping where a step is a whole block.
{
  const p = visit('giants',5,2,1), at = y => { const t = (y-.5)/16*2*Math.PI; return [4.9*Math.cos(t)+.5,4.9*Math.sin(t)+.5] }
  let best = 0
  for (let i=0;i<8000 && best<30;i++) {
    const y = Math.max(1,Math.floor(p.feet[1]+.01)), [x,z] = at(y), dx = x-p.feet[0], dz = z-p.feet[2], d = Math.hypot(dx,dz)||1
    p.move(1/60,dx/d*Math.min(d,.07),dz/d*Math.min(d,.07),i%20<3)
    best = Math.max(best,Math.floor(p.feet[1]+.01))
  }
  assert.ok(best>=30,'climbed the tree to '+best)
}
// They stand in the world, each in its own land, with the fixed three unmoved.
// Every tile is on its own, so four workers share them.
const search = `import { parentPort, workerData as first } from 'node:worker_threads'
import terrain from '${new URL('../libs/chunk-data.js',import.meta.url)}'
const gen = terrain('valley',4), found = new Set()
let tiles = 0
for (let i=first-60;i<=60;i+=4) for (let j=-60;j<=60;j++,tiles++) for (const s of gen.sites(i,j)) if (s.type===6) found.add(gen.land(s.x,s.z).id)
parentPort.postMessage([tiles,...found])`
const parts = await Promise.all([0,1,2,3].map(first => new Promise((done,fail) => {
  new Worker(new URL('data:text/javascript,'+encodeURIComponent(search)),{ workerData:first }).on('message',done).on('error',fail)
})))
assert.equal(parts.reduce((n,p) => n+p[0],0),121*121)
const gen = terrain('valley',4), found = new Set(parts.flatMap(p => p.slice(1)))
assert.ok(found.size>=9,'found in '+[...found])
assert.equal(gen.sites(-6,0).find(s => s.type>=3).type,5)
assert.equal(gen.sites(6,0).find(s => s.type>=3).type,3)
assert.equal(gen.sites(0,6).find(s => s.type>=3).type,4)
console.log('Checked '+lands.length+' great buildings, their doors and their stairs')
