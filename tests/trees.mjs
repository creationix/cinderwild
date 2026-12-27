import assert from 'node:assert/strict'
import { makeBlast } from '../libs/blast.js'
import { blocks } from '../libs/blocks.js'
import { growBranch, growTree } from '../libs/trees.js'
import { rotations } from '../libs/orientation.js'
import { lands } from '../libs/lands.js'
import { materials } from '../libs/materials.js'

const { oakLog,strippedOak,birch,cactus,spruce,moonwood,leaves,fir,blossom,amberLeaves,scarletLeaves,stone,grass,sand,snow } = blocks
const wood = new Set([oakLog,strippedOak,birch,cactus,spruce,moonwood])
const near = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
let dice = 7
const random = () => (dice = dice*16807%2147483647)/2147483647

// Everything hangs on the root through its neighbors, with leaves close enough
// to wood that topple.js leaves them up.
function whole (cells,root) {
  const all = new Map(cells.map(c=>[c.slice(0,3).join(),c[3]])), from = new Map([[root.join(),0]]), queue = [root]
  while (queue.length) {
    const p = queue.shift(), d = from.get(p.join())
    for (const [a,b,c] of near) {
      const q = [p[0]+a,p[1]+b,p[2]+c], id = q.join()
      if (!all.has(id)) continue
      const far = wood.has(all.get(id)) ? 0 : d+1
      if (d && !far || from.has(id) && from.get(id)<=far) continue
      from.set(id,far)
      queue.push(q)
    }
  }
  for (const [id,block] of all) assert.ok(from.has(id) && from.get(id)<=6,'loose at '+id+' '+from.get(id)+' '+[...wood].includes(block))
}
const sorts = new Map(), looks = new Set()
let last
for (let i=0;i<400;i++) {
  const { sort,cells } = growTree([0,0,0],random,40,'',last)
  assert.notEqual(sort,last)
  last = sort
  sorts.set(sort,Math.max(sorts.get(sort) ?? 0,...cells.map(c=>c[1])))
  looks.add(cells.map(c=>c.slice(0,3).join()).sort().join(' '))
  whole(cells,[0,0,0])
  assert.ok(cells.length<900 && cells.every(c=>c[1]>=0 && materials.some(m=>m.kind===c[3].index)))
}
assert.ok(sorts.size>=8 && looks.size>340,'varied '+looks.size)
assert.ok(sorts.get('giant')>14)
for (let i=0;i<40;i++) {
  assert.equal(growTree([0,0,0],random,40,'sand').sort,'palm')
  whole(growTree([0,0,0],random,40,'sand').cells,[0,0,0])
  assert.equal(growTree([0,0,0],random,40,'snow').sort,'pine')
  assert.equal(growTree([0,0,0],random,6).sort,'oak','a small one under a roof')
}
for (let i=0;i<200;i++) for (const way of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0]]) {
  const cells = growBranch([0,0,0],way,random,i%2 ? spruce.index : oakLog.index)
  whole(cells,[0,0,0])
  assert.ok(cells.every(c=>!wood.has(c[3]) || c[3]===(i%2 ? spruce : oakLog)))
  // Logs along the branch lie along it, end grain out.
  const [,,,,turn] = cells.find(c=>c.slice(0,3).join()==='0,0,0')
  if (way[1]) assert.equal(turn,24)
  else assert.deepEqual([...rotations[turn].slice(3,6)].map(n=>n+0),way)
}

// Each land grows its own, in its own leaves, on whatever ground.
const own = { dunes:/cactus|palm/,mesas:/cactus|snag/,steppe:/umbrella|spreading/,snows:/pine|fir/,moor:/birch|willow|snag|fir/,giants:/redwood|pine|giant/,cinder:/snag/ }
const green = { blossom:[blossom,leaves],amber:[amberLeaves,scarletLeaves],snows:[fir],giants:[fir],cinder:[],mesas:[] }
const lantern = blocks.lantern
for (const { id } of lands) {
  const seen = new Set(), used = new Set(), arms = new Set()
  for (let i=0;i<150;i++) {
    const { sort,cells } = growTree([0,0,0],random,[40,40,9,4][i&3],['','young'][+(i%5===0)],undefined,id)
    whole(cells,[0,0,0])
    assert.ok(cells.length<1100 && cells.every(c=>c[1]>=0 && materials.some(m=>m.kind===c[3].index)),id+' '+cells.length)
    if (i&2 || i%5===0) continue
    seen.add(sort)
    if (own[id]) assert.match(sort,own[id],id)
    for (const c of cells) if (!wood.has(c[3])) used.add(c[3])
  }
  if (green[id]) assert.ok([...used].every(b=>b===lantern || green[id].includes(b)) && used.size>=green[id].length,id)
  else assert.ok(used.has(leaves) || used.has(fir),id)
  for (let i=0;i<60;i++) for (const way of [[1,0,0],[0,0,-1],[0,-1,0]]) {
    const cells = growBranch([0,0,0],way,random,stone.index,id)
    whole(cells,[0,0,0])
    for (const c of cells) arms.add(c[3])
  }
  if (id==='cinder') assert.deepEqual([...arms],[oakLog],'bare')
  if (id==='dunes') assert.deepEqual([...arms],[cactus])
  if (id==='amber') assert.ok(arms.has(amberLeaves) && arms.has(scarletLeaves))
}
assert.equal(growTree([0,0,0],random,40,'sand',undefined,'blossom').sort,'palm','a beach')
assert.notEqual(growTree([0,0,0],random,40,'sand',undefined,'snows').sort,'palm')
// A trunk outweighs the land.
assert.ok(growBranch([0,0,0],[1,0,0],random,spruce.index,'amber').every(c=>c[3]===spruce || c[3]===fir))

// The wand itself: a wall grows a branch, the ground and a step in it a tree.
function stage () {
  const cells = new Map(), key = (...p)=>p.join()
  const at = (x,y,z) => cells.get(key(x,y,z)) ?? (y<10 ? grass.index : -1)
  const world = { edits:[],loaded:()=>true,solid:(x,y,z)=>at(x,y,z)>=0,kindAt:at,flammable:()=>false,roof:()=>10,
    place:(x,y,z,k)=>cells.set(key(x,y,z),k),melt:(x,y,z)=>cells.set(key(x,y,z),-1) }
  const game = makeBlast(world)
  game.now = 1000
  return { land:id=>{ game.land = () => ({ id }) },has:b=>[...cells.values()].includes(b.index),cells,at,put:(x,y,z,b)=>cells.set(key(x,y,z),b.index),shoot:(p,near)=>game.volley.strike({ id:'treewand',p,near }),
    low:()=>Math.min(...[...cells].filter(([,k])=>[...wood].some(w=>w.index===k)).map(([p])=>+p.split(',')[1])) }
}
let s = stage()
for (let y=10;y<30;y++) for (let z=-3;z<4;z++) s.put(0,y,z,stone)
s.shoot([0,20,0],[1,20,0])
assert.ok([oakLog.index].includes(s.at(1,20,0)) && s.at(2,20,0)===oakLog.index)
assert.equal(s.low(),20,'nothing below it')
s = stage()
s.put(0,30,0,stone)
s.shoot([0,30,0],[0,29,0])
assert.ok(s.at(0,29,0)===oakLog.index && s.at(0,10,0)<0,'hangs from a ceiling')
s = stage()
s.land('blossom')
for (let i=0;i<4;i++) s.shoot([i*20,9,0],[i*20,10,0])
assert.ok(s.has(blossom),'the land around counts')
s = stage()
s.put(0,10,0,grass)
s.shoot([0,10,0],[1,10,0])
assert.equal(s.low(),10)
assert.ok([...wood].some(w=>w.index===s.at(1,12,0)),'a step in the ground gets a tree')
console.log('Varied trees and branches: ok',Object.fromEntries(sorts))
