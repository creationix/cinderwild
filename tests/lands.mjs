// The lands of new worlds: large, all within reach, each with its own ground.
import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { lands, crater, first } from '../libs/lands.js'
import { blocks, blockNames } from '../libs/blocks.js'
import { farTile } from '../libs/far-mesh.js'
import { layers, slotY } from '../libs/height.js'

const sum = {}
for (const seed of ['valley','ember','q7']) {
  const make = terrain(seed,first+10), near = new Map()
  assert.equal(make.land(12,15).id,'meadow')
  let turns = 0, last
  for (let x=-1800;x<=1800;x+=24) for (let z=-1800;z<=1800;z+=24) {
    const { id } = make.land(x,z), d = Math.hypot(x,z)
    if (!(near.get(id)?.d<d)) near.set(id,{ d,x,z })
    if (z>-1800 && id!==last) turns++
    last = id
    // Sand and snow never meet.
    if (id==='dunes') for (const [a,b] of [[24,0],[0,24],[-24,0],[0,-24]]) assert.notEqual(make.land(x+a,z+b).id,'snows',seed)
  }
  assert.equal(near.size,lands.length,seed+' has every land')
  for (const [id,{ d }] of near) assert.ok(d<1700,seed+' has '+id+' at '+d)
  assert.ok(3600*151/turns>260,'lands are large: '+3600*151/turns)
  for (const [id,{ x,z }] of near) {
    // Its middle, from the edge that was found: walk on until it is all around.
    let spot
    for (let r=0;r<800 && !spot;r+=20) for (let a=0;a<6.28 && !spot;a+=.3) {
      const u = Math.round(x+Math.sin(a)*r), v = Math.round(z+Math.cos(a)*r)
      if ([[0,0],[50,0],[-50,0],[0,50],[0,-50]].every(([p,q]) => make.land(u+p,v+q).id===id && make.height(u+p,v+q)>4)) spot = [u,v]
    }
    assert.ok(spot,seed+' '+id)
    const count = {}
    for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) {
      const water = [], lava = [], data = make((spot[0]>>4)+i,(spot[1]>>4)+j,water,[],lava,[])
      assert.equal(data.length,layers*256)
      for (let s=index(0,1,0);s<data.length;s++) if (data[s]) { const n = blockNames[(data[s]>>5)-1]; count[n] = (count[n] || 0)+1 }
    }
    const land = lands.find(l => l.id===id), top = blockNames[(land.top>>5)-1]
    assert.ok(count[top]>400,seed+' '+id+' shows its ground: '+count[top])
    for (const [n,c] of Object.entries(count)) (sum[id] ??= {})[n] = (sum[id][n] || 0)+c
    const far = farTile(make,spot[0]>>6,spot[1]>>6,8)
    assert.ok(far.vertices.length && far.vertices.every(Number.isFinite))
  }
}
for (const [id,name] of [['dunes','cactus'],['mesas','redRock'],['steppe','leaves'],['pillars','limestone'],['blossom','blossom'],['snows','fir'],['giants','oakLog'],['amber','amberLeaves'],['amber','scarletLeaves'],['amber','birch'],['cinder','basalt']]) {
  assert.ok(sum[id][name]>30,id+' has '+name+': '+sum[id][name])
}

// A volcano holds its lava: every cell stands on rock, with rock or lava beside it.
{
  const make = terrain('valley',first+10), lake = new Set(), columns = new Map()
  for (let i=-3;i<=3;i++) for (let j=-3;j<=3;j++) {
    const lava = [], cx = 46+i, cz = 2+j
    columns.set(cx+','+cz,make(cx,cz,[],[],lava,[]))
    for (const s of lava) if (slotY(s)>20) lake.add([cx*16+(s&15),slotY(s),cz*16+(s>>4&15)].join())
  }
  const solid = (x,y,z) => !!columns.get((x>>4)+','+(z>>4))[index(x,y,z)]
  assert.ok(lake.size>300 && lake.size<=4*crater*crater,'lava lake '+lake.size)
  for (const id of lake) {
    const [x,y,z] = id.split(',').map(Number)
    assert.ok(solid(x,y-1,z) && !solid(x,y,z))
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) assert.ok(solid(x+a,y,z+b) || lake.has([x+a,y,z+b].join()),'lava stays in at '+id)
  }
  // Magma runs down its sides.
  let magma = 0
  for (const data of columns.values()) for (const v of data) if (v>>5===blocks.magma.index+1) magma++
  assert.ok(magma>200,'magma '+magma)
}
console.log('Every land is large, distinct and within reach, and the volcano holds its lava')
