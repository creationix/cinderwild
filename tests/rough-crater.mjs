import assert from 'node:assert/strict'
import { blastEdit, blastSize, crater, craterRows, restoreImpact } from '../libs/crater.js'
import { index } from '../libs/height.js'

const cells = edit => { const hole = new Set(), rim = new Set(); crater(edit,(...c)=>{ const shell = c.pop(); (shell ? rim : hole).add(c.join()) }); return { hole,rim } }
for (let r=1;r<5000;r++) assert.equal(blastSize(blastEdit([0,0,0],r,true)),r)

// Craters in saves from before are the same balls they always were.
for (const r of [2,5,9]) {
  const { hole } = cells([3,20,-7,r,'impact'])
  let n = 0
  for (let a=-r;a<=r;a++) for (let b=-r;b<=r;b++) for (let c=-r;c<=r;c++) if (a*a+b*b+c*c<=r*r) { n++; assert.ok(hole.has([3+a,20+b,c-7].join())) }
  assert.equal(hole.size,n)
}

// New ones are lumpy, about as big as asked, never past their reach, and no
// two places give the same hole.
const shapes = new Set()
for (const r of [2,4,8,16]) {
  let total = 0
  for (let i=0;i<12;i++) {
    const p = [i*37-200,30,i*91-400], edit = blastEdit(p,r,true), { hole } = cells(edit)
    total += hole.size
    assert.ok(hole.has(p.join()))
    shapes.add([...hole].map(c=>c.split(',').map((n,k)=>n-p[k]).join()).join(';'))
    for (const c of hole) assert.ok(Math.hypot(...c.split(',').map((n,k)=>n-p[k]))<=edit[3]+1e-9)
  }
  const ball = cells([0,30,0,r]).hole.size
  assert.ok(total/12>ball*.75 && total/12<ball*1.35,r+' '+total/12/ball)
}
assert.ok(shapes.size>=46,shapes.size)

// Loading a column digs the hole that the live blast dug.
const edit = blastEdit([15,20,1],8,true), { hole } = cells(edit)
for (let cx=-1;cx<3;cx++) for (let cz=-2;cz<2;cz++) {
  const data = new Uint16Array(index(15,63,15)+1).fill(32)
  restoreImpact(data,cx,cz,edit)
  for (let a=0;a<16;a++) for (let c=0;c<16;c++) for (let b=8;b<33;b++) assert.equal(!data[index(a,b,c)],hole.has([cx*16+a,b,cz*16+c].join()))
}
console.log('Old craters stay round, new ones are lumpy, bounded and the same after loading')
