import assert from 'node:assert/strict'
import { findStreams,reach } from '../libs/streams.js'
import terrain from '../libs/chunk-data.js'

const dry = () => false
const middle = s => s.cells.filter(c=>c.level>0)
// A valley that falls along X: the water gathers at its floor and runs its length.
const valley = (x,z) => 30+Math.floor(Math.abs(z)/3)-Math.floor(x/9)
let list = findStreams({ground:valley,water:dry},0,0)
const main = middle(list[0])
assert.ok(main.length>40,'goes on '+main.length)
assert.ok(main.at(-1).x>reach-3)
assert.ok(main.slice(-30).every(c=>Math.abs(c.z)<=3),'keeps to the floor')
assert.ok(main.at(-1).level>main[0].level,'grows on the way')
assert.ok(list[0].open)

// It goes on when somebody follows it, from exactly where it stopped.
const next = findStreams({ground:valley,water:dry},30,0,[list[0].open])
const on = next.find(s=>s.after)
assert.ok(on && Math.abs(on.cells[0].x-list[0].open[0])+Math.abs(on.cells[0].z-list[0].open[2])===1)
assert.ok(on.cells.at(-1).x>70)

// Flat ground makes none. A hollow collects a pool at its bottom.
assert.equal(findStreams({ground:()=>8,water:dry},0,0).length,0)
list = findStreams({ground:(x,z)=>8+Math.floor(Math.hypot(x,z)/6),water:dry},0,0)
assert.ok(list.length)
assert.ok(list.some(s=>s.cells.filter(c=>c.way===undefined && c.y===8).length>8),'a pool')

// On real ground every stream touches the land, never climbs and joins up.
let longest = 0, count = 0
for (const seed of ['craft','a','lantern','77']) {
  const g = terrain(seed), ground = (x,z) => { const y = g.height(x,z)+1; return y<24 ? y : undefined }
  for (const [cx,cz] of [[12,15],[150,-90]]) {
    const start = performance.now(), found = findStreams({ground,water:dry},cx,cz)
    assert.ok(performance.now()-start<400)
    const wet = new Set(found.flatMap(s=>s.cells.map(c=>c.x+','+c.y+','+c.z)))
    for (const s of found) {
      count++
      longest = Math.max(longest,middle(s).length)
      let last
      for (const c of s.cells) {
        const y = ground(c.x,c.z)
        assert.ok(c.y>=y,'not in the ground')
        assert.ok(c.y===y || wet.has(c.x+','+(c.y-1)+','+c.z),'not in the air')
        if (c.level>0 && c.way!==undefined) {
          if (last) assert.ok(c.y<=last.y+1,'never climbs')
          last = c
        }
      }
    }
  }
}
assert.ok(count>16 && longest>60,count+' streams, longest '+longest)
console.log('Streams gather in the valleys and run on')
