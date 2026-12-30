// Geometric checks for *this* cottage corpus, whose rooms contain (0,1,0),
// front faces +Z, doorway is 1x2 and main ridge crosses z=0. These tests
// make no sense for an open pavilion or a lodge raised on stilts.
import { readFile,writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { repairNetwork,voxelNetwork } from '../../schematics/wasm-models.js'
import { voxelSample } from '../../schematics/voxel-sampler.js'
import { roofing } from '../../libs/blocks.js'

const tiles=new Set(roofing.split(' '))
const id=(x,y,z)=>(y*32+z+16)*32+x+16
const horizontal=[1,-1,32,-32], adjacent=[...horizontal,1024,-1024]

export function cottageChecks (blocks) {
  const grid=new Uint8Array(24*1024), top=new Uint8Array(1024)
  for (const [x,y,z,name] of blocks) {
    grid[id(x,y,z)]=1
    const i=id(x,0,z)
    if (tiles.has(name)) top[i]=Math.max(y,top[i])
  }
  // Air reaches the edge of the grid through a hole, even if the hole
  // is underneath an overhang. Use six faces, as for the plan compiler.
  const seen=new Uint16Array(grid.length), queue=new Uint16Array(grid.length)
  let trial=0
  function encloses (minY,slice=false) {
    const start=id(0,Math.max(1,minY),0)
    if (grid[start]) return false
    seen[start]=++trial
    queue[0]=start
    let tail=1
    for (let head=0;head<tail;head++) {
      const p=queue[head]
      if (p<1024 || !(p&31) || (p&31)===31 || !(p&992) || (p&992)===992 || p>=23*1024) return false
      for (const d of slice ? horizontal : adjacent) {
        const n=p+d
        if (n>=minY*1024 && seen[n]!==trial && !grid[n]) {
          seen[n]=trial
          queue[tail++]=n
        }
      }
    }
    return true
  }
  // Can a two-block-tall player reach the outside from the centre? The
  // surrounding lot is walkable. A breach counts here, hence the plug test.
  function canLeave () {
    const start=id(0,1,0)
    if (grid[start] || grid[start+1024]) return false
    seen[start]=++trial
    queue[0]=start
    let tail=1
    for (let head=0;head<tail;head++) {
      const p=queue[head]
      if (!(p&31) || (p&31)===31 || !(p&992) || (p&992)===992) return true
      for (const d of horizontal) {
        const n=p+d
        if (seen[n]!==trial && !grid[n] && !grid[n+1024]) {
          seen[n]=trial
          queue[tail++]=n
        }
      }
    }
    return false
  }
  const band=encloses(3,true), upper=band && encloses(3), exits=canLeave()
  // A sealed box fails. A random gap can still look like an entrance.
  let closed=false
  if (upper && exits) {
    outer:for (let z=1;z<15;z++) for (let x=-14;x<=14;x++) {
      const door=id(x,1,z)
      if (grid[door] || grid[door+1024] || !grid[door-1024] || !grid[door+2048]) continue
      if (!grid[door-1] || !grid[door+1] || !grid[door+1023] || !grid[door+1025]) continue
      grid[door]=grid[door+1024]=1
      closed=encloses(0)
      grid[door]=grid[door+1024]=0
      if (closed) break outer
    }
  }
  const ridge=Array.from({length:9},(_,i)=>top[id(i-4,0,0)])
  const level=ridge[0]>0 && ridge.every(h=>h===ridge[0])
  return { band,upper,exits,closed,level,blocks:blocks.length }
}

export function report (rows) {
  const scores={n:rows.length}
  for (const name of Object.keys(rows[0])) {
    const sum=rows.reduce((total,row)=>total+Number(row[name]),0)
    scores[name]=typeof rows[0][name]==='boolean' ? sum : Math.round(sum/rows.length)
  }
  return scores
}

async function main () {
  const [count='24',steps='32',modes='whole,roof,wing',out,repair='off',rounds='3']=process.argv.slice(2)
  const n=Number(count)
  if (!Number.isInteger(n) || n<1 || n>48) throw Error('Choose 1 to 48 cottage seeds.')
  const net=await voxelNetwork(await readFile('schematics/voxel.wasm'),await readFile('schematics/voxel-model.bin'))
  const corrector=repair==='off' ? null :
    await repairNetwork(await readFile('schematics/repair.wasm'),await readFile('schematics/repair-model.bin'))
  const saved={}
  for (const mode of modes.split(',')) {
    const results=[], originals=[],drafts=[]
    for (let i=0;i<n;i++) {
      const options={ mode,seed:String(i),passes:Number(steps),family:'cottage',finish:'raw',temperature:.6,repair,rounds:Number(rounds) }
      const {blocks,source,draft}=voxelSample(net,options,null,corrector)
      if (source) originals.push(cottageChecks(source))
      if (draft) drafts.push(cottageChecks(draft))
      results.push(cottageChecks(blocks))
      if (out && out!=='-') (saved[mode]??=[]).push(blocks)
    }
    if (originals.length) console.log('source',report(originals))
    if (drafts.length) console.log(mode,steps,'draft',report(drafts))
    console.log(mode,steps,repair,report(results))
    if (out && out!=='-') await writeFile(out,JSON.stringify(saved))
  }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main()
