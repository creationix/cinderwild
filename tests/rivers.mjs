import assert from 'node:assert/strict'
import terrain, { index } from '../libs/chunk-data.js'
import { slotY } from '../libs/height.js'
import { liquidLimit } from '../libs/liquids.js'

// Build a wide area once and check that every river holds its water.
for (const layout of [3,4]) {
let flowing = 0, cells = 0, falls = 0, most = 0
for (const [seed,cx,cz] of [['valley',20,20],['ember',-24,18],['craft',22,-22]]) {
  const make = terrain(seed,layout), columns = new Map(), water = new Set(), counts = new Map()
  const R = 12
  for (let i=-R;i<=R;i++) for (let j=-R;j<=R;j++) {
    const ponds = [], running = []
    const X = cx+i, Z = cz+j
    columns.set(X+','+Z,make(X,Z,ponds,[],[],running))
    assert.ok(running.every(slot => ponds.includes(slot)))
    flowing += running.length
    counts.set(X+','+Z,ponds.length)
    for (const slot of ponds) if (slotY(slot)>=0) water.add([X*16+(slot&15),slotY(slot),Z*16+(slot>>4&15)].join())
  }
  const solid = (x,y,z) => { const c = columns.get((x>>4)+','+(z>>4)); return !c || !!c[index(x,y,z)] }
  let leaks = 0
  for (const id of water) {
    const [x,y,z] = id.split(',').map(Number)
    if (solid(x,y,z)) continue
    cells++
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      if (solid(x+a,y,z+b) || water.has([x+a,y,z+b].join())) continue
      // The only way out is over a fall, onto the river below.
      let h = y
      while (h>y-5 && !solid(x+a,h,z+b) && !water.has([x+a,h,z+b].join())) h--
      if (water.has([x+a,h,z+b].join())) falls++
      else leaks++
    }
  }
  assert.ok(leaks<=2,seed+' layout '+layout+' leaks '+leaks)
  // The water near a player has to fit the simulation, wherever they stand.
  for (let i=-6;i<=6;i++) for (let j=-6;j<=6;j++) {
    let n = 0
    for (let a=-6;a<=6;a++) for (let b=-6;b<=6;b++) if (Math.hypot(a,b)<=6) n += counts.get((cx+i+a)+','+(cz+j+b))
    most = Math.max(most,n)
  }
}
assert.ok(cells>2000,'rivers exist')
assert.ok(flowing>1500,'river slots are told apart from ponds')
assert.ok(falls>10,'and fall')
assert.ok(most<liquidLimit*.8,'most water nearby: '+most)
console.log('Layout',layout,'holds its water:',cells,'cells,',falls,'falls, at most',most,'nearby')
}

// No river comes near the start, and only the third layout has any at all.
const near = terrain('valley',3), before = terrain('valley',true)
for (let i=-10;i<=10;i++) for (let j=-10;j<=10;j++) {
  const ponds = [], plain = [], a = before(i+20,j+20,plain,[],[])
  near(i,j,ponds,[],[])
  assert.ok(ponds.length<=220)
  assert.equal(a.length,96*256)
}
// The fourth layout brings water close to the start, but never to it, nor to
// a guardian, a castle or anybody's house. Every seed still has its villages.
for (const seed of ['valley','ember','craft','a1b2c3d4']) {
  const make = terrain(seed,4), third = terrain(seed,3)
  let wet = 0, homes = 0, before = 0, big = 0, castles = 0
  for (let i=-14;i<=14;i++) for (let j=-14;j<=14;j++) {
    const running = []
    make(i,j,[],[],[],running)
    for (const slot of running) {
      if (slotY(slot)<0) continue
      wet++
      const x = i*16+(slot&15), z = j*16+(slot>>4&15)
      assert.ok(Math.hypot(x-12,z-15)>46,'dry start')
      for (let k=0;k<5;k++) assert.ok(Math.hypot(x-make.sky.home(k)[0],z-make.sky.home(k)[2])>10.4 || make.sky.home(k)[1]<0,seed+' guardian '+k+' stands dry')
      const s = make.site(x,z)
      if (s.type>=0) assert.ok(Math.max(Math.abs(x-s.x),Math.abs(z-s.z))>(s.type>=3 ? 18 : 6),seed+' house at '+[s.x,s.z]+' stands dry')
    }
  }
  assert.ok(wet>1500,seed+' has water near the start: '+wet)
  for (let i=-12;i<=12;i++) for (let j=-12;j<=12;j++) {
    homes += make.sites(i,j).length
    before += third.sites(i,j).length
    castles += make.sites(i,j).filter(s=>s.type>=3).length
    big += third.sites(i,j).filter(s=>s.type>=3).length
  }
  console.log(seed,'places',homes,before,'castles',castles,big)
  assert.ok(homes>before*.7 && castles>=big*.6,seed+' keeps its places: '+[homes,before,castles,big])
}
console.log('The new water keeps clear of the start, guardians, castles and houses')
