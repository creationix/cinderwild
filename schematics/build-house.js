import { houseTreads } from './stairs.js'
import { seededRandom } from '../libs/noise.js'
import { box, construction, grow, rim, sides, tiles, within } from './construction.js'
import { designHouse, houseSource, volume } from './house-geometry.js'
import { porch } from './house-porch.js'
import { format, keyOf } from './format.js'

export const houseStyles={
  slate: { name:'Oak & slate', wall:'quartz',beam:'oakLog',trim:'spruce',base:'stoneBrick',roof:'slateTile',cap:'slateBrick',plant:'leaves' },
  clay: { name:'Limestone & clay', wall:'limestone',beam:'spruce',trim:'oakLog',base:'stoneBrick',roof:'clayTile',cap:'redRock',plant:'leaves' },
  jade: { name:'Marble & jade', wall:'quartz',beam:'spruce',trim:'slateBrick',base:'marble',roof:'jadeTile',cap:'patina',plant:'blossom' },
  straw: { name:'Timber & thatch', wall:'sandstone',beam:'oakLog',trim:'spruce',base:'cobblestone',roof:'thatch',cap:'spruce',plant:'amberLeaves' }
}

// Each wall has its own horizontal coordinate and outward normal. Run
// the same bay, window and gable construction on all four orientations.
function * faces (v) {
  const { left,right,front,back }=v.walls
  for (const [nx,nz] of sides) {
    const x=nx>0 ? right : left,z=nz>0 ? front : back
    const length=nx ? front-back : right-left
    const at=(u,d=0)=>[x+(nz ? u : nx*d),z+(nx ? u : nz*d)]
    yield { at,nx,nz,length,end:v.alongX===!!nx }
  }
}

// Split only the exposed part of each wall. Repeated bays on either side
// of a porch are mirrored, with no half-window at an inside corner.
function * runs (length,exposed) {
  let first
  for (let u=0;u<=length+1;u++) {
    if (u<=length && exposed(u)) first??=u
    else if (first!==undefined) {
      yield [first,u-1]
      first=undefined
    }
  }
}

function bays (start,end,spacing) {
  const width=end-start
  const count=Math.max(1,Math.ceil(width/8),Math.round(width/spacing))
  return Array.from({length:count+1},(_,i)=>start+Math.round(i*width/count))
}

export function * houseSteps (layout,style,structure=false) {
  const { volumes,main,entry,seed,levels }=layout
  const random=seededRandom(seed)
  const options=Object.values(houseStyles)
  const p=houseStyles[style] || options[Math.floor(random(0,1,90)*options.length)]
  const tools=construction()
  const { put,post,stage }=tools
  const spacing=random(1,1,90)<.5 ? 6 : 8
  const top=(x,z)=>Math.max(...volumes.map(v=>within(v.walls,x,z) ? v.roof(x,z) : 0))
  const inside=(x,z)=>!!top(x,z)
  const stairZ=main.walls.back+1
  for (const v of volumes) {
    for (const [x,z] of tiles(v.walls)) {
      const outer=rim(inside,x,z)
      put(x,0,z,outer ? p.base : 'parquet')
      for (let i=1;i<levels.length && levels[i]<v.eave;i++) {
        const y=levels[i],h=y-levels[i-1],lane=stairZ+(i%2 ? 0 : 2)
        const step=(i%2 ? x : -x)+Math.ceil(h/2)
        if (!structure && z>=lane && z<=lane+1 && step>0 && step<h && v===main) continue
        put(x,y,z,outer ? p.beam : 'oakPlanks')
      }
    }
  }
  if (!structure) for (const [x,y,z] of houseTreads(layout)) post(x,z,y-1,y,'spruce')
  yield stage('Floors and foundations')

  const dormers=[]
  for (const v of volumes) for (const face of faces(v)) {
    const { at,length,nz,end }=face
    const center=length/2
    const entrance=nz===1 && v.walls.front===entry.z
    const column=(u,base,high,kind,d=0)=>{
      const [x,z]=at(u,d)
      if (v!==main && within(main.walls,x,z)) return
      post(x,z,base,high,kind)
    }
    for (let u=0;u<=length;u++) {
      const [x,z]=at(u), high=v.roof(x,z)-1
      // When a wing is flush with the gable, the main wall already
      // occupies the common span, including its openings and posts.
      const common=v!==main && within(main.walls,x,z) ? main.roof(x,z) : 0
      const low=Math.max(1,common,top(...at(u,1)))
      const door=entrance && Math.abs(u-center)<=1
      for (let y=low;y<=high;y++) {
        if (door && y<=4-Math.abs(u-center)) continue
        const timber=levels.includes(y) && y<v.eave || !u || u===length
        put(x,y,z,structure ? p.wall : timber ? p.beam : y===1 ? p.base : p.wall)
      }
    }
    if (structure) continue
    for (let i=0;levels[i]<v.eave-1;i++) {
      const floor=levels[i],ceiling=levels[i+1]
      const exposed=u=>{
        if (v!==main && !nz && at(u)[1]<main.walls.front) return false
        return top(...at(u,1))<=floor+1
      }
      for (const [a,b] of runs(length,exposed)) {
        const portal=entrance && (!floor || i===1 && entry.porch==='balcony')
        const parts=portal ? [[a,center-2],[center+2,b]] : [[a,b]]
        for (const [start,last] of parts) {
          // Short returns already have a corner post. Keep a strip of
          // wall between that post and the side of the projecting wing.
          if (last-start<2) continue
          const grid=bays(start,last,spacing)
          for (const [index,u] of grid.entries()) {
            column(u,floor+1,ceiling,p.beam)
            if (index===0) continue
            const from=grid[index-1], width=u-from
            if (width<(portal ? 3 : 4)) continue
            const mid=(from+u)/2, range=width>=7 ? 1.5 : width===4 ? 0 : 1
            for (let w=Math.ceil(mid-range);w<=mid+range;w++) {
              const sill=floor+(ceiling-floor>=8 ? 2 : 1)
              column(w,sill+1,ceiling-2,'glass')
              column(w,sill,sill,p.trim,1)
              column(w,ceiling-1,ceiling-1,p.trim)
            }
            if (!floor && width>=5) {
              for (let w=Math.ceil(mid-range);w<=mid+range;w++) {
                column(w,0,0,p.base,1)
                column(w,1,1,Math.abs(mid-w)<1 ? p.plant : 'leaves',1)
              }
            }
          }
        }
      }
    }
    if (end && v.shape!=='hip') {
      const base=v.eave, high=v.roof(...at(center))-2
      const visible=[-2,0,2].every(i=>top(...at(center+i,1))<base)
      if (visible && high>=base+2) {
        for (let i=-2;i<=2;i++) {
          const limit=v.roof(...at(center+i))-1
          const frame=Math.abs(i)===2
          column(center+i,base+1,frame ? limit : Math.min(limit,base+3),frame ? p.beam : 'glass')
          column(center+i,base,base,p.trim,1)
        }
        column(center,base+4,high,p.beam)
        if (high>=base+6) for (const sign of [-1,1]) {
          for (let i=0;i<=3;i++) column(center+(2+i)*sign,base+3-i,base+3-i,p.beam)
        }
      }
    }
    if (v===main && !end && v.roof(0,0)-v.eave>=7) {
      const inset=v.shape==='hip' ? 8 : 4
      for (const [a,b] of runs(length,u=>u>=inset && u<=length-inset && !top(...at(u,1)))) {
        const n=Math.floor((b-a+9)/12)
        for (let i=0;i<n;i++) {
          const u=n===1 ? Math.round((a+b)/2) : a+1+Math.round(i*(b-a-2)/(n-1))
          const [x,z]=at(u,-1)
          if (volumes.slice(1).some(w=>x>=w.walls.left-4 && x<=w.walls.right+4 && nz>0)) continue
          const base=v.roof(x,z)
          if (base+5>=(nz ? v.roof(x,0) : v.roof(0,z))) continue
          const walls=nz ? box(x-2,x+2,Math.min(z,0),Math.max(z,0)) : box(Math.min(x,0),Math.max(x,0),z-2,z+2)
          dormers.push({ x,z,base,opening:grow(walls,-1),v:volume(walls,!nz,base+3,2/3) })
        }
      }
    }
  }
  yield stage('Openings and timberwork')

  function cover (v) {
    const { bounds,alongX,shape }=v
    for (const [x,z] of tiles(bounds)) {
      const y=v.roof(x,z)
      // Union before rasterizing. A hidden ridge mustn't cut a groove
      // through the adjoining roof or stick out of a gable window.
      // Keep the apron below an overhang. Only cut a hole *inside* the
      // dormer, with the original tiles meeting its sill and side walls.
      if (v===main && dormers.some(d=>within(d.opening,x,z) && d.v.roof(x,z)>y)) continue
      const other=Math.max(0,...volumes.map(w=>w===v ? 0 : w.roof(x,z)))
      if (other>y && (!within(v.walls,x,z) || top(x,z)>y)) continue
      if (other===y && v!==main && main.roof(x,z)===y) continue
      const low=Math.min(y,...sides.map(([dx,dz])=>v.roof(x+dx,z+dz) || y))
      const end=alongX ? x===bounds.left || x===bounds.right : z===bounds.back || z===bounds.front
      const edge=alongX ? z===bounds.back || z===bounds.front : x===bounds.left || x===bounds.right
      const verge=end && shape!=='hip'
      post(x,z,low,y,!structure && verge ? p.beam : p.roof)
      if (structure) continue
      if ((edge || end) && !inside(x,z) && other<y-1) put(x,y-1,z,p.beam)
      const axis=alongX ? 2*z===bounds.back+bounds.front : 2*x===bounds.left+bounds.right
      if (volumes.includes(v) && axis && y===v.ridge && (!other || other<y-1))
        put(x,y,z,p.cap)
    }
  }
  for (const v of volumes) cover(v)
  yield stage('Joined roof planes')
  if (structure) return

  for (const { x,z,base,v } of dormers) {
    for (const [u,w] of tiles(v.walls)) {
      const end=v.alongX ? u===x : w===z
      const frame=Math.abs(v.alongX ? w-z : u-x)===2
      if (!end && !frame) continue
      if (end) put(u,base,w,p.trim)
      const low=main.roof(u,w)+1
      for (let y=low;y<v.roof(u,w);y++) {
        put(u,y,w,frame ? p.beam : y<=base+2 ? 'glass' : p.wall)
      }
    }
    cover(v)
  }

  porch(tools,p,entry,levels[1],levels[2])
  const flueX=main.alongX ? main.walls.left+Math.min(5,main.walls.right-5) : -2
  const flueZ=main.alongX ? -2 : main.walls.back+6
  const stack=main.roof(flueX,flueZ)+4
  for (const [u,w] of tiles(box(flueX,flueX+1,flueZ,flueZ+1))) {
    post(u,w,1,stack-1,'stoneBrick')
    put(u,stack,w,'slateBrick')
  }
  put(flueX,1,flueZ+2,'furnaceOn')
  yield stage('Dormers, porch and chimney')
}

export function houseSchematic (layout,style,structure=false) {
  const cells=new Map()
  for (const [,rows] of houseSteps(layout,style,structure)) {
    for (const row of rows) cells.set(keyOf(...row),row)
  }
  const name={ cross:'Cross-gabled house',parallel:'Double-ridge house',none:'Single-ridge house' }[layout.plan.wing]
  return { format,name,blocks:[...cells.values()],provenance:houseSource }
}

export function generateHouse (seed,explore) {
  return houseSteps(designHouse('',seed,explore ? 1.3 : .8))
}
