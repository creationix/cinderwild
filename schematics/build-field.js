import { surfaceTreads } from './stairs.js'
// A shell builder for overlapping roof sections. Interior, outside and
// step walls follow the union of all sections. No main rectangle is needed.
import { seededRandom } from '../libs/noise.js'
import { box,sides,tiles,within } from './construction.js'
import { houseStyles } from '../libs/house-styles.js'
import { porch } from './house-porch.js'
import { timberBay,gableFrame,gabledEntry,dormers } from './timber.js'
import { towerBay,masonryBay,portico,localFeatures,chimney } from './regional-detail.js'
import { regions } from './regions.js'
import { format,keyOf,width } from './format.js'

export const surfaceSource={
  credit:'© 3DBAG by tudelft3d and 3DGI · Bayerische Vermessungsverwaltung – www.geodaten.bayern.de · Low Poly City Kit (CC0)',
  license:'https://creativecommons.org/licenses/by/4.0/',
  source:'https://cinderwild.com/blog/building-houses/methods.md#surfaces',
  changes:'Ground and roof polygons converted to distance, height and slope grids. Generated roofs fitted to planes. Walls and details by Cinderwild. CC BY 4.0 · https://creativecommons.org/licenses/by/4.0/'
}
export function roofSource (roofs='survey') {
  if (roofs==='survey') return surfaceSource
  const credit=roofs==='historic' ? '© 3DBAG by tudelft3d and 3DGI' :
    surfaceSource.credit+' · Medieval CC0 models by Kay Lousberg, Quaternius and Felix Muñoz'
  return {...surfaceSource,credit,source:'https://cinderwild.com/blog/building-houses/methods.md#medieval-roofs'}
}
const location=(x,z)=>keyOf(x,0,z)
const stages=['Foundation','Walls','Roof','Details','Bare structure']

// A front-facing wall with a clear approach all the way to the street.
function doorway (sections,random) {
  const z=Math.max(...sections.map(v=>v.walls.front))
  let best
  for (const v of sections) {
    if (v.walls.front!==z) continue
    const {left,right}=v.walls, radius=(right-left)/2
    if (best && best.radius>=radius) continue
    const x=(left+right)/2, n=random(x,z,177)
    const kind=v.shape==='flat' ? 'canopy' : radius<5 || n<.36 ? 'gable' :
      v.eave>=13 && n>.65 ? 'balcony' : 'veranda'
    best={ x,z,radius,porch:kind }
  }
  return best
}

function * spans (start,end,matches) {
  let from
  for (let i=start;i<=end+1;i++) {
    if (i<=end && matches(i)) from??=i
    else if (from!==undefined) {
      yield [from,i-1]
      from=undefined
    }
  }
}

function connected (cells) {
  // Trim ornamental fragments that lost their attachment at an overlap.
  const keep=new Set(), queue=[]
  for (const [key,row] of cells) if (!row[1]) { keep.add(key); queue.push(key) }
  const next=[1,-1,width,-width,width*width,-width*width]
  for (const key of queue) for (const step of next) {
    const j=key+step
    if (!keep.has(j) && cells.has(j)) { keep.add(j);queue.push(j) }
  }
  return [...cells.values()].filter(row=>keep.has(keyOf(...row)))
}

export function surfaceStyle (seed,style) {
  if (Object.hasOwn(houseStyles,style)) return style
  const options=Object.keys(houseStyles)
  return options[Math.floor(seededRandom(seed)(1,0,366)*options.length)]
}
export function surfaceSchematic ({volumes,building='survey',land='',levels,colors},seed,style,stage=3) {
  const bare=stage===4
  const village=building!=='survey', stone=building==='keep'
  // Original survey samples also decorated high gables on the six-block
  // grid. Preserve those exact rows for the published training fixtures.
  const legacy=!village && levels.every((y,i)=>y===6*i)
  const bases=legacy ? [0,6,12,18,24,30] : levels.slice(0,-1)
  const masonry=['keep','terrace','mesa','city','forge'].includes(building)
  const cells=new Map(),random=seededRandom(seed)
  const p=colors || (land && !style ? regions[land].p : houseStyles[surfaceStyle(seed,style)])
  const entry=doorway(volumes,random)
  if (village) entry.porch=masonry && !stone ? 'portico' : 'gable'
  const put=(x,y,z,material)=>cells.set(keyOf(x,y,z),[x,y,z,material])
  const post=(x,z,start,end,kind)=>{ for (let y=start;y<=end;y++) put(x,y,z,kind) }
  const slab=(r,y,kind)=>{ for (const [x,z] of tiles(r)) put(x,y,z,kind) }
  const roof=(r,f,kind)=>{ for (const [x,z] of tiles(r)) {
    const y=f(x,z)
    post(x,z,Math.min(y,...sides.map(([u,v])=>f(x+u,z+v)||y)),y,kind)
  } }
  const columns=new Map()
  const at=(x,z)=>columns.get(location(x,z))
  const height=(x,z)=>at(x,z)?.y || 0
  for (const v of volumes) for (const [x,z] of tiles(v.walls)) {
    // The highest ridge can belong to a low wing. Keep every floor
    // of the taller adjoining wing under it, including stair landings.
    const y=v.roof(x,z),prior=at(x,z)
    if (!prior || y>prior.y) columns.set(location(x,z),{
      x,z,y,v,eave:legacy ? v.eave : Math.max(v.eave,prior?.eave || 0)
    })
    else if (!legacy) prior.eave=Math.max(prior.eave,v.eave)
  }
  for (const c of columns.values()) {
    const {x,z,y,eave}=c
    const [r,l,f,b]=sides.map(([dx,dz])=>height(x+dx,z+dz))
    c.outer=!(r && l && f && b)
    c.corner=(!r || !l) && (!f || !b)
    c.base=Math.max(1,Math.min(r,l,f,b))
    put(x,0,z,c.outer ? p.base : 'parquet')
    if (!stage) continue
    for (const y of levels) if (y && y<eave) put(x,y,z,c.outer ? p.trim : 'oakPlanks')
    for (let h=c.base;h<y;h++) {
      const trim=levels.includes(h) && h<eave
      const material=village && (stone || h<levels[1]) ? p.base : c.corner || trim ? p.beam : h===1 ? p.base : p.wall
      put(x,h,z,bare ? p.wall : material)
    }
  }
  const result=()=>({format,name:stage===3 ? 'Generated building · '+seed : stages[stage],
    blocks:connected(cells),provenance:surfaceSource,entry})
  if (!stage) return result()

  // Work from the exposed wall runs on each floor, even where one roof
  // rises out of another. The windows never cut through the envelope.
  const spacing=(village ? 7 : 5)+Math.floor(random(3,5,366)*3)
  if (!bare) for (const [dx,dz] of sides) {
    const point=(u,line,d=0)=>dz ? [u,line+dz*d] : [line+dx*d,u]
    for (let line=-24;line<=24;line++) {
      for (const [floor,base] of bases.entries()) {
        const rise=legacy ? 6 : levels[floor+1]-base
        const exposed=u=>{
          const c=at(...point(u,line))
          return c && c.y>=base+rise && (!village || c.v.eave>base+1) && height(...point(u,line,1))<=base+1
        }
        for (const [lo,hi] of spans(-24,24,exposed)) {
          const door=dz===1 && entry.z===line && entry.x>=lo && entry.x<=hi &&
            (base===0 || base===levels[1] && entry.porch==='balcony')
          const parts=door ? [[lo,entry.x-2],[entry.x+2,hi]] : [[lo,hi]]
          for (const [first,last] of parts) {
            if (last<=first) continue
            const count=Math.max(1,Math.round((last-first)/spacing))
            const col=(u,d,low,high,kind)=>{
              const [x,z]=point(u,line,d)
              if (d && height(x,z)>base) return
              post(x,z,base+low,base+high,kind)
            }
            let left=first
            col(left,0,1,rise-1,p.beam)
            for (let k=1;k<=count;k++) {
              const right=first+Math.round(k*(last-first)/count)
              if (village) {
                const decorate=!masonry ? timberBay : land==='lamps' || land==='kiln' ? towerBay : masonryBay
                decorate({col,random,p,building,land,line,base,rise,floor,left,right,side:dx+2*dz})
                left=right
                continue
              }
              col(right,0,1,rise-1,p.beam)
              if (right-left>=4) {
                const width=right-left
                const trim=width>6 ? 2 : width===4 ? 2 : 1
                for (let u=left+trim;u<=right-trim;u++) {
                  if (at(...point(u,line)).corner) continue
                  col(u,0,2,rise-2,'glass')
                  col(u,0,rise-1,rise-1,p.trim)
                  col(u,1,1,1,p.trim)
                  if (stage===3 && !base && width>4 && random(left,line,586)>.43) {
                    col(u,1,0,0,p.base)
                    col(u,1,1,1,u===(left+right)/2 ? p.plant : 'leaves')
                  }
                }
              }
              left=right
            }
          }
        }
      }
    }
  }
  if (village && !bare) gableFrame({volumes,at,put,post,p,building})
  function open () {
    const {x,z}=entry
    for (let u=x-1;u<=x+1;u++) for (let w=z;w<=z+7;w++) {
      for (let y=1;y<=(w===z ? 4-Math.abs(u-x) : 3);y++) cells.delete(keyOf(u,y,w))
    }
  }
  open()
  if (stage===1) return result()

  // Follow the highest adjacent roof and fill the short vertical risers.
  // The taller step walls above terraces were built with the facade.
  for (const {x,z,y,v} of columns.values()) {
    const flat=v.shape==='flat', ridge=!flat && v.ridge===y
    const low=Math.min(y,...sides.map(([u,w])=>v.roof(x+u,z+w) || y))
    post(x,z,low,y,flat && stone && !bare ? p.base : p.roof)
    if (ridge && !bare) put(x,y,z,p.cap)
    const edge=sides.some(([u,w])=>height(x+u,z+w)<y-2)
    if (flat && edge && !bare) {
      put(x,y+1,z,stone ? p.base : masonry ? p.cap : p.trim)
      if (stone) {
        if ((x+z)%3!==0) put(x,y+2,z,p.base)
      } else if (masonry) {
        if ((x+z)%6===0) put(x,y+2,z,land==='lamps' ? p.trim : building==='city' ? 'aquaLamp' : p.beam)
      } else if (stage===3 && random(x,z,312)<.26) put(x,y+2,z,p.plant)
    }
  }
  for (const v of volumes) if (v.shape!=='flat') for (const [x,z] of tiles(v.bounds)) {
    if (within(v.walls,x,z)) continue
    const y=v.roof(x,z)
    if (height(x,z)>=y-2) continue
    const adjacent=sides.some(([u,w])=>at(x+u,z+w)?.v===v)
    if (!adjacent) continue
    const end=v.alongX ? x===v.bounds.left || x===v.bounds.right : z===v.bounds.back || z===v.bounds.front
    const low=Math.min(y,...sides.map(([u,w])=>v.roof(x+u,z+w) || y))
    post(x,z,low,y,!bare && end && v.shape!=='hip' ? p.beam : p.roof)
    if (!bare && low===y) put(x,y-1,z,p.trim)
  }
  if (stage===2 || bare) return result()

  if (village) {
    if (['house','hall','lodge','snow'].includes(building)) dormers({volumes,at,post,put,p,random})
    if (land) localFeatures({volumes,columns,at,height,put,post,p,entry,land,building,random,levels})
    if (entry.porch==='portico') portico({p,entry,put,post,slab,building,rise:levels[1]})
    else gabledEntry({put,post,slab,roof},p,entry,building,random)
  }
  else if (entry.porch==='canopy') {
    const {x,z}=entry
    slab(box(x-3,x+3,z+1,z+4),0,p.base)
    slab(box(x-1,x+1,z+1,z+7),0,'stoneBrick')
    slab(box(x-3,x+3,z+1,z+4),5,p.cap)
    for (const u of [x-3,x+3]) {
      post(u,z+4,1,4,p.trim)
      put(u,3,z+5,'lantern')
      post(u,z+1,0,1,p.plant)
    }
  } else porch({put,slab,post,roof},p,entry,levels[1],levels[2])
  // Put each stair flight wholly inside an occupied upper storey.
  const stairs=new Set()
  for (const [x,y,z] of surfaceTreads({volumes,building,levels},stairs)) {
    if (!legacy) {
      post(x,z,y-1,y,'spruce')
      for (let i=1;i<=3;i++) if (levels.includes(y+i)) cells.delete(keyOf(x,y+i,z))
    } else {
      cells.delete(keyOf(x,Math.ceil(y/6)*6,z))
      post(x,z,y-1,y,'spruce')
    }
  }
  const flues=[...columns.values()].filter(({x,y,z,v})=>v.pitch && y>=v.ridge-2 && y<=41 &&
    !stairs.has(location(x,z)) && sides.every(([a,b])=>at(x+a,z+b)?.v===v))
  if (building!=='shrine' && building!=='steppe') chimney({flues,put,post,building,random})
  open()
  return result()
}
