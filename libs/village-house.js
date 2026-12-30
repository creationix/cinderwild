import { surfaceSchematic } from '../schematics/build-field.js'
import { stairRotation } from './orientation.js'
import { localStyles } from './house-styles.js'
import { box, volume } from './roof.js'

// The expensive step (sampling and fitting each roof) happens offline. Share
// the actual builder with the workshop. A village search only reads the radius
// and entrance in a plan. Construct a house when a chunk first needs it.
export function villageHouse (land,plan) {
  const volumes=plan.parts.map(([l,r,b,f,alongX,eave,pitch,shape])=>
    volume(box(l,r,b,f),!!alongX,eave,pitch,shape))
  const {building,levels,id}=plan
  const made=surfaceSchematic({volumes,building,levels,land},'travel-'+id,'')
  // Centre the lot on the whole building, including porches and galleries.
  const {blocks,entry}=made
  const centre=i=>{
    const values=blocks.map(row=>row[i])
    return Math.floor((Math.min(...values)+Math.max(...values))/2)
  }
  const dx=centre(0),dz=centre(2)
  for (const b of blocks) { b[0]-=dx; b[2]-=dz }
  entry.x-=dx
  entry.z-=dz
  if (plan.fittings) plan.fittings.forEach(([x,z],i)=>{
    blocks.push([x,1,z,furniture[i]])
  })
  return made
}

export const furniture=['craftingTable','furnaceOn','furnaceOn','barrel','barrel','bookshelf','bookshelf','pumpkin','pumpkin']
const built=new Map()
export function placeHouse (site,u,v,put,tile,path) {
  const {plan,land}=site, size=plan.r*2+1
  let rows=built.get(plan)
  if (!rows) {
    rows=new Array(size*size)
    for (const [x,y,z,name] of villageHouse(land,plan).blocks) {
      const i=(z+plan.r)*size+x+plan.r
      const col=rows[i]??=[]
      col.push(y,tile[name])
    }
    built.set(plan,rows)
  }
  const col=rows[(v+plan.r)*size+u+plan.r]
  if (col) {
    for (let i=0;i<col.length;i+=2) {
      let block=col[i+1]
      if (block===tile.craftingTable || block===tile.furnaceOn) {
        // The bench texture faces +Z, a furnace faces -Z. Aim them
        // towards the free space beside the workstation, then turn the lot.
        const fit=plan.fittings.find(([a,b])=>u===a && v===b)
        const [a,b]=fit?.length===4 ? fit.slice(2) : [0,1]
        const sign=block===tile.furnaceOn?-1:1
        block=(block&~31)|stairRotation(sign*[a,b,-a,-b][site.turn],sign*[b,-a,-b,a][site.turn])
      }
      put(col[i],block)
    }
    return
  }
  // Dress unused frontage, never the walk or the builder's porch. One
  // side might keep a kitchen garden, the other a bench or a woodpile.
  const [x,z]=plan.door, a=Math.abs(u-x), end=Math.abs(u)===plan.r-2
  if (path || a<4 || Math.abs(u)>plan.r-2 || v<z+4 || v>z+6) return
  const p=localStyles[land], kind=(site.x+site.z+plan.id+(u>x?1:0))&3
  if (kind===0) return
  if (kind===1) {
    if (v===z+5) put(1,end ? tile[p.base] : tile[p.beam])
    if (v===z+4 && (end || a===4)) put(1,tile.barrel)
    return
  }
  put(0,tile.dirt)
  if (v===z+6 || end || a===4) {
    put(1,tile[p.trim])
    if (end && v===z+6) put(2,tile.lantern)
  } else {
    const crop=kind===2 ? tile[p.plant] : land==='cinder' ? tile.basalt : tile.hay
    put(1,crop)
    if (v===z+4 && a%3===0) put(2,crop)
  }
}
