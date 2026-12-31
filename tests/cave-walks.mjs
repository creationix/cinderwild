// The caves under every kind of land can be walked: from the mouth to the
// chests, over the passages below and under the lakes above.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import terrain, { index } from '../libs/chunk-data.js'
import { blocks } from '../libs/blocks.js'
import { slotY } from '../libs/height.js'
import { first } from '../libs/lands.js'

// Each world takes a while, so they are walked at the same time.
const [,file,seed,start] = process.argv
if (!seed) {
  const codes = await Promise.all([['craft',4],['valley',10],['q7',7],['comet',4]].map(([seed,start]) =>
    new Promise(done => spawn(process.execPath,[file,seed,start],{ stdio:'inherit' }).on('close',done))))
  assert.ok(codes.every(c => c===0))
  process.exit()
}
const gen = terrain(seed,first+Number(start)), size = 112, columns = new Map(), lava = new Set()
const kind = (x,y,z) => {
  const X = x>>4, Z = z>>4, key = X+','+Z
  if (!columns.has(key)) {
    const pool = []
    columns.set(key,gen(X,Z,[],[],pool,[],[]))
    for (const s of pool) lava.add([X*16+(s&15),slotY(s),Z*16+(s>>4&15)].join())
  }
  return (columns.get(key)[index(x,y,z)]>>5)-1
}
let caves = 0, chests = 0, open = 0
for (let i=-2;i<=2;i++) for (let j=-2;j<=2;j++) {
  const cave = gen.cave(i*size,j*size)
  if (!cave) continue
  caves++
  const left = i*size-48, back = j*size-48, queue = [[cave.x,9,cave.z]], seen = new Set([queue[0].join()])
  const mouths = [cave,...cave.exit ? [cave.exit] : []]
  for (const [x,y,z] of queue) for (const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]) for (const h of [y,y-1,y+1]) {
    const u = x+a, v = z+b, key = [u,h,v].join()
    if (seen.has(key) || h>9 || h<-34 || u<left || v<back || u>=left+size || v>=back+size ||
      h>0 && mouths.every(m => Math.hypot(u-m.x,v-m.z)>17) ||
      kind(u,h-1,v)<0 || kind(u,h,v)>=0 || kind(u,h+1,v)>=0 || lava.has(key)) continue
    seen.add(key)
    queue.push([u,h,v])
  }
  for (let s=0;s<size*size;s++) if (cave.kind[s]===5) {
    const x = left+s%size, z = back+Math.floor(s/size), y = cave.floor[s]+1
    if (kind(x,y,z)!==blocks.treasure.index) continue
    chests++
    if ([[1,0],[-1,0],[0,1],[0,-1]].some(([a,b]) => [y-1,y,y+1].some(h => seen.has([x+a,h,z+b].join())))) open++
  }
}
console.log(seed,start,caves,'caves,',open,'of',chests,'chests can be walked to')
assert.ok(caves>=15 && chests>20 && open>=chests*.8,seed+' '+open+' of '+chests)
