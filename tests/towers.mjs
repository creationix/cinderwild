// Check both palettes of every underground design, including the 16 landmarks.
// Start on the sill and walk every occupied floor with real head clearance.
import assert from 'node:assert/strict'
import { faceMap } from '../libs/orientation.js'
import { tower,placeTower } from '../libs/towers.js'
import { cities } from '../libs/cities.js'
import { cityPlans } from '../schematics/city-plans.js'
import { blocks as kinds } from '../libs/blocks.js'
import { checkShell } from '../dev/diffusion/check-shell.mjs'

const tile = Object.fromEntries(Object.entries(kinds).map(([name,b]) => [name,((b.index+1)<<5)|24]))
let floors = 0, designs = 0, landmarks = 0
for (const { id } of cities) {
  const outlines = new Set(), ids = new Set()
  assert.equal(cityPlans[id].length,5)
  for (const [i,group] of cityPlans[id].entries()) {
    assert.ok(group.length>=8)
    for (const plan of group) {
      assert.equal(plan.levels.length,i+2)
      assert.equal(plan.r,8)
      assert.ok(!ids.has(plan.id),id+' reused a roof seed')
      ids.add(plan.id)
      if (plan.id<0) landmarks++
      designs++
      for (let paint=0;paint<2;paint++) {
        const made = tower(id,plan,paint), name = [id,plan.id,paint].join(' ')
        // Actual game columns are packed and served one at a time.
        const packed = new Map(), turn = (plan.id+paint)&3
        for (let x=-8;x<=8;x++) for (let z=-8;z<=8;z++)
          placeTower(id,{ plan,paint,turn },x,z,tile,(y,value) => packed.set([x,y,z].join(),value))
        for (const [x,y,z,mat] of made.blocks) {
          if (Math.max(Math.abs(x),Math.abs(z))>8) continue
          const key = [x,y,z].join()
          const value = packed.get(key)
          assert.equal(value>>5,tile[mat]>>5,name+' packing '+key)
          if (mat==='furnaceOn' || mat==='craftingTable') {
            const side = [4,0,5,1][turn]
            assert.equal(faceMap[(value&31)*6+side]&7,mat==='furnaceOn'?5:4,name+' facing '+key)
          } else assert.equal(value&31,24)
          packed.delete(key)
        }
        assert.equal(packed.size,0,name+' packed extra blocks')
        assert.deepEqual([made.entry.x,made.entry.z],plan.door,name+' entrance')
        assert.equal(made.high,plan.h,name+' skyline')
        const outline = check(made,name)
        if (!paint) outlines.add(outline)
      }
    }
  }
  assert.ok(outlines.size>=40,id+' has '+outlines.size+' different silhouettes')
}
assert.equal(landmarks,16)
console.log(designs+' distinct plans in two palettes, '+floors+' upper floors reached on foot')

function check ({blocks,entry,levels,high},name) {
  const lot = blocks.filter(([x,,z]) => Math.abs(x)<=8 && Math.abs(z)<=8)
  for (const [x,y,z,mat] of blocks) {
    assert.ok(kinds[mat],name+' unknown material '+mat)
    // Only the path may spill onto the street. Keep all four corners
    // clear for the lamppost, whichever way the lot faces.
    if (Math.max(Math.abs(x),Math.abs(z))>8)
      assert.ok(!y && Math.abs(x-entry.x)<=1 && z>entry.z,name+' outside lot '+[x,y,z])
    assert.ok(Math.abs(x)!==8 || Math.abs(z)!==8,name+' lamp corner '+[x,y,z])
  }
  assert.ok(high>levels.at(-1) && high<=40,name+' '+high)
  const shell = checkShell(blocks,entry)
  assert.ok(shell.grounded && shell.clear && shell.step && shell.closed,name+JSON.stringify(shell))
  assert.ok(checkShell(lot,entry).grounded,name+' stands within its lot')
  const key = (x,y,z) => y*1024+(z+10)*32+x+10
  const at = new Set(lot.map(b => key(...b))), has = (...p) => at.has(key(...p))
  const seen = new Set(), queue = [[entry.x,0,entry.z]]
  for (const [x,y,z] of queue) {
    const k = key(x,y,z)
    if (seen.has(k) || !has(x,y,z) || has(x,y+1,z) || has(x,y+2,z)) continue
    seen.add(k)
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const c of [0,1,-1]) {
      if (c>0 && has(x,y+3,z) || c<0 && has(x+a,y+2,z+b)) continue
      queue.push([x+a,y+c,z+b])
    }
  }
  for (const [i,y] of levels.slice(0,-1).entries()) {
    const room = lot.filter(([,h]) => h>y && h<levels[i+1])
    assert.ok(room.some(b => ['barrel','loom','bookshelf','craftingTable','hay'].includes(b[3])),name+' furnishings '+y)
    assert.ok(room.some(b => ['aquaLamp','lantern','furnaceOn'].includes(b[3])),name+' light '+y)
  }
  for (const [x,y,z,tile] of lot) {
    if (tile!=='craftingTable' && tile!=='furnaceOn') continue
    const floor = tile==='furnaceOn' ? 0 : y-1
    // Work from the street in front of a forge, or inside at a bench.
    assert.ok(!has(x,floor+1,z+1) && !has(x,floor+2,z+1),name+' blocked '+tile)
    if (floor) assert.ok(seen.has(key(x,floor,z+1)),name+' inaccessible '+tile)
  }
  for (const y of levels.slice(1,-1)) {
    const room = lot.filter(([x,h,z,t]) => h===y && t==='oakPlanks' && !has(x,y+1,z) && !has(x,y+2,z))
    const lost = room.filter(b => !seen.has(key(...b)))
    assert.ok(room.length>=12 && !lost.length,name+' floor '+y+': '+lost.length+' of '+room.length)
    floors++
  }
  const roof = new Uint8Array(17*17)
  for (const [x,y,z] of lot) {
    const i = x+8+17*(z+8)
    roof[i] = Math.max(roof[i],y)
  }
  return roof.join()
}
