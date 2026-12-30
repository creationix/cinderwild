// The tall houses of the cities under the ground: whole, closed, and every floor of them reached on foot.
import assert from 'node:assert/strict'
import { tower, count } from '../libs/towers.js'
import { cities } from '../libs/cities.js'
import { blocks as kinds } from '../libs/blocks.js'
import { checkShell } from '../dev/diffusion/check-shell.mjs'

const outlines = new Set()
let floors = 0
for (const { id } of cities) for (let n=0;n<count;n++) {
  const { blocks,entry,levels,high } = tower(id,n), name = id+' '+n
  const at = new Set(blocks.map(b => b.slice(0,3).join())), has = (...p) => at.has(p.join())
  assert.ok(blocks.every(b => kinds[b[3]]) && high>=20 && high<=40,name+' '+high)
  // What reaches past its lot is left out, so nothing in there may hang on it.
  const lot = blocks.filter(([x,,z]) => Math.abs(x)<=8 && Math.abs(z)<=8), check = checkShell(blocks,entry)
  assert.ok(check.grounded && check.clear && check.step && check.closed,name+JSON.stringify(check))
  assert.ok(checkShell(lot,entry).grounded,name+' stands within its lot')
  const seen = new Set(), queue = [[entry.x,0,entry.z]]
  for (const [x,y,z] of queue) {
    const k = [x,y,z].join()
    if (seen.has(k) || !has(x,y,z) || has(x,y+1,z) || has(x,y+2,z)) continue
    seen.add(k)
    for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const c of [0,1,-1]) {
      if (c>0 && has(x,y+3,z) || c<0 && has(x+a,y+2,z+b)) continue
      queue.push([x+a,y+c,z+b])
    }
  }
  for (const y of levels.slice(1,-1)) {
    const room = blocks.filter(b => b[1]===y && b[3]==='oakPlanks' && !has(b[0],y+1,b[2]) && !has(b[0],y+2,b[2]))
    const lost = room.filter(b => !seen.has(b.slice(0,3).join()))
    assert.ok(room.length>=12 && lost.length<=room.length/10,name+' floor '+y+': '+lost.length+' of '+room.length)
    floors++
  }
  const top = {}
  for (const [x,y,z] of blocks) top[x+','+z] = Math.max(top[x+','+z] ?? 0,y)
  outlines.add(id+JSON.stringify(Object.entries(top).sort()))
}
assert.ok(outlines.size>=16,'different outlines: '+outlines.size)
console.log(outlines.size+' towers, '+floors+' upper floors reached on foot')
