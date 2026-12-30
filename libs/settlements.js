import { mill, lodge, observatory, chalet, plaza } from './regional.js'
import { simplex2 } from './noise.js'
import { village as marketVillage } from './village.js'
import { fade } from './hearths.js'

const empty = { x:Infinity, z:Infinity, type:-1 }
const distance = (s,x,z) => Math.max(Math.abs(x-s.x),Math.abs(z-s.z))
const face = (x,z) => Math.abs(x)>Math.abs(z) ? x>0 ? 1 : 3 : z>0 ? 0 : 2

// Districts only index candidates. Lots compete across district boundaries,
// even if their neighbor hasn't streamed in yet.
// The open layout has no village at spawn. Each keeps inside a 192-block cell,
// from about 100 blocks out, with a square and its own lanes. The smaller ones
// of older layouts fill nearly every cell. Tall worlds have one to a patch of land.
const cell = 192
export function settlements (random,ridge,woodland,grand,pondsNear,open,banks,home,base = () => 0,region,patch,suitable) {
  const village = open ? [] : [{x:8,z:8,y:8,type:0,turn:0,village:true}]
  const count = 7+Math.floor(random(0,0,510)*5)
  const wet = (x,z,r) => pondsNear(x-8,z-8).some(p=>distance(p,x,z)<r) || banks(x,z,open>=4 ? r-5 : r)
  // By cell, and in tall worlds by patch of land too.
  const clusters = new Map()
  const margin=region ? 78 : 32
  // A square needs dry, fairly level ground away from spawn and landmarks.
  function level (x,z,riverbank) {
    if (Math.hypot(x-14,z-20)<100 || wet(x,z,riverbank ? 14 : 20)) return
    const i=Math.round((x-8)/64), j=Math.round((z-8)/64)
    for (let u=i-1;u<=i+1;u++) for (let v=j-1;v<=j+1;v++) {
      if (grand(u,v) && Math.max(Math.abs(8+u*64-x),Math.abs(8+v*64-z))<88) return
    }
    const slopes=[ridge(x,z),ridge(x,z+16),ridge(x+16,z),ridge(x,z-16),ridge(x-16,z)]
    const y=Math.round(slopes[0])
    if (y-base(x,z)<=16 && Math.max(...slopes)-Math.min(...slopes)<=9) return y
  }
  function plan (x,y,z) {
    const a=Math.floor(x/cell),b=Math.floor(z/cell)
    const square={x,z,y,type:-2,turn:0,village:true,build:plaza}
    let grade=y
    const clear=(u,v,r)=>{
      const p=u-a*cell,q=v-b*cell
      if (Math.min(p,q,cell-1-p,cell-1-q)<r+5 || home.span(u,v)<r+14) return false
      const i=Math.round((u-8)/64),j=Math.round((v-8)/64)
      for (let m=i-1;m<=i+1;m++) for (let n=j-1;n<=j+1;n++)
        if (grand(m,n) && Math.max(Math.abs(8+m*64-u),Math.abs(8+n*64-v))<r+44) return false
      const dry=suitable(u,v,r,y)
      if (dry===undefined) return false
      grade=Math.max(grade,dry)
      return true
    }
    const town=marketVillage(square,region(x,z),random,clear)
    // Streets keep a level walking surface even over running water.
    town.y=grade
    for (const lot of town.lots) lot.y=grade
    return town
  }
  // Try the entire street plan before committing to a starting point.
  // A clearing big enough for the bell can leave no room for the houses.
  let nearest
  function first () {
    if (nearest!==undefined) return nearest
    nearest=null
    let trials=0
    for (let k=0;k<(region ? 1200 : home ? 400 : 40);k++) {
      const angle=random(k,0,534)*Math.PI*2, r=112+random(k,0,535)*60
      const x=Math.round(14+Math.sin(angle)*r), z=Math.round(20+Math.cos(angle)*r)
      const u=x-Math.floor(x/cell)*cell, v=z-Math.floor(z/cell)*cell
      // In wet country keep the market dry and let bridges carry the lanes.
      const riverbank=region && k>=160
      const border=riverbank ? k<480 ? 64 : 50 : margin
      if (Math.min(u,v)<border || Math.max(u,v)>cell-border) continue
      const y=level(x,z,riverbank)
      if (y===undefined) continue
      if (!region) return nearest={x,z,y}
      const candidate=plan(x,y,z)
      if (!nearest || nearest.lots.length<candidate.lots.length) nearest=candidate
      trials++
      if (nearest.lots.length>=12 || trials>=4 && nearest.lots.length>=9 || trials>=12) break
    }
    return nearest
  }
  const inside = (v,a,b) => Math.floor(v?.x/cell)===a && Math.floor(v.z/cell)===b
  // The kth place to try in a cell, and the village there if it is any good.
  function attempt (a,b,k) {
    const x=a*cell+margin+Math.floor(random(a,b,530+8*k)*(cell-2*margin))
    const z=b*cell+margin+Math.floor(random(a,b,531+8*k)*(cell-2*margin))
    const y=level(x,z)
    if (y===undefined) return
    const town=region ? plan(x,y,z) : {x,z,y}
    if (!region || town.lots.length>=8) return town
  }
  function scattered (a,b) {
    if (inside(first(),a,b)) return first()
    let town
    if (random(a,b,532)<.88) for (let k=0;k<4 && !town;k++) town=attempt(a,b,k)
    return town
  }
  // The one nearest the start, which the first morning leads to.
  let start
  const far = v => Math.hypot(v.x-14,v.z-20)
  // The village of the patch of land around a point. Every cell in the patch
  // asks for the same one, so it doesn't matter which comes first. It stands as
  // near the middle as the ground allows, well inside the border.
  function villageOf (at) {
    const {of}=at
    start??=[[-1,-1],[-1,0],[0,-1],[0,0]].map(p=>scattered(...p)).filter(Boolean).sort((p,q)=>far(p)-far(q))[0] || null
    if (!of.id || start && patch(start.x,start.z).of.id===of.id) return start
    if (clusters.has(of.id)) return clusters.get(of.id)
    const cells=[], i=Math.floor(of.x/cell), j=Math.floor(of.z/cell)
    for (let a=i-2;a<=i+2;a++) for (let b=j-2;b<=j+2;b++) {
      const here=patch((a+.5)*cell,(b+.5)*cell)
      if (here.of.id===of.id && here.edge>140) cells.push({a,b,edge:here.edge})
    }
    cells.sort((p,q)=>q.edge-p.edge)
    let found=null
    for (let k=0;k<4*cells.length && !found;k++) {
      const {a,b}=cells[k%cells.length], town=attempt(a,b,Math.floor(k/cells.length))
      if (town && patch(town.x,town.z).edge>=220 && !(start && distance(start,town.x,town.z)<300)) found=town
    }
    clusters.set(of.id,found)
    return found
  }
  function cluster (a,b) {
    const id=a+','+b
    if (clusters.has(id)) return clusters.get(id)
    if (clusters.size>=512) clusters.delete(clusters.keys().next().value)
    clusters.set(id,null)
    const v=region ? villageOf(patch((a+.5)*cell,(b+.5)*cell)) : scattered(a,b)
    const town=region ? [start,v].find(v=>inside(v,a,b)) : v
    if (!town) return null
    if (region) {
      clusters.set(id,town)
      return town
    }
    const {x,z,y}=town
    const square={x,z,y,type:-2,turn:0,village:true,build:plaza}
    const lots=[square]
    const tracks=new Set()
    const homes=5+Math.floor(random(a,b,533)*4)
    for (let k=0;k<120 && lots.length<=homes;k++) {
      const hx=x+Math.floor(random(a,b,600+2*k)*61)-30, hz=z+Math.floor(random(a,b,601+2*k)*61)-30
      const d=Math.hypot(hx-x,hz-z)
      if (d<13 || d>30 || wet(hx,hz,12) || lots.some(s=>distance(s,hx,hz)<14)) continue
      const turn=face(x-hx,z-hz)
      lots.push({x:hx,z:hz,y,type:0,turn,village:true,variant:1+Math.floor(random(hx,hz,92)*3)})
      const dx=hx+[0,5,0,-5][turn], dz=hz+[5,0,-5,0][turn]
      const bend=random(dx,dz,513)*6-3
      for (let n=0;n<=40;n++) {
        const t=n/40, curve=bend*Math.sin(t*Math.PI)
        const u=Math.round(dx+(x-dx)*t+curve), v=Math.round(dz+(z-dz)*t-curve)
        for (const [p,q] of [[0,0],[1,0],[0,1]]) tracks.add((u+p)+','+(v+q))
      }
    }
    const result={x,z,y,lots,tracks}
    clusters.set(id,result)
    return result
  }
  // Every lot of a cluster stays inside its own cell.
  const clusterAt = (x,z) => open ? cluster(Math.floor(x/cell),Math.floor(z/cell)) : null
  function villageLots (i,j,reach) {
    if (!open) return reach || (!i && !j) ? village : []
    const lots=[]
    const X=8+i*64, Z=8+j*64, r=32+(reach ? 64 : 0)
    for (let a=Math.floor((X-r)/cell);a<=Math.floor((X+r)/cell);a++) {
      for (let b=Math.floor((Z-r)/cell);b<=Math.floor((Z+r)/cell);b++) {
        for (const s of cluster(a,b)?.lots || []) {
          if (reach || (Math.round((s.x-8)/64)===i && Math.round((s.z-8)/64)===j)) lots.push(s)
        }
      }
    }
    return lots
  }
  for (let k=0;k<140 && !open && village.length<count;k++) {
    const x = Math.floor(random(k,0,511)*60)-15
    const z = Math.floor(random(k,0,512)*54)-12
    if (Math.hypot(x-12,z-15)>32 || Math.hypot(x-11,z-20)<11 ||
        wet(x,z,12) || village.some(s=>distance(s,x,z)<14)) continue
    village.push({x,z,y:8,type:0,turn:face(11-x,16-z),village:true,
      variant:1+Math.floor(random(x,z,92)*3)})
  }
  const tracks = new Set()
  for (const s of village) {
    const x = s.x+[0,5,0,-5][s.turn], z = s.z+[5,0,-5,0][s.turn]
    const bend = random(x,z,513)*8-4
    for (let k=0;k<=48;k++) {
      const t=k/48, curve=bend*Math.sin(t*Math.PI)
      const a=Math.round(x+(11-x)*t+curve), b=Math.round(z+(17-z)*t-curve)
      for (const offset of [0,1,-1,128,-128]) tracks.add(a+b*128+offset)
    }
  }
  const road=(x,z)=>clusterAt(x,z)?.road(x,z) || 0
  const lane = region ? (x,z)=>{ const n=road(x,z); return n<5 ? n : 0 } : open ? (x,z) => !!clusterAt(x,z)?.tracks.has(x+','+z)
    : (x,z) => Math.abs(x)<60 && Math.abs(z)<60 && tracks.has(x+z*128)
  const shift = random(0,0,514)*1000
  const cache = new Map()
  function district (i,j) {
    const id=i+','+j
    if (cache.has(id)) return cache.get(id)
    if (cache.size>=256) cache.delete(cache.keys().next().value)
    const lots = []
    cache.set(id,lots)
    const type = grand(i,j)
    const X=8+i*64, Z=8+j*64
    if (type) {
      const x=X+Math.floor(random(i,j,515)*47)-23
      const z=Z+Math.floor(random(i,j,516)*47)-23
      lots.push({x,z,y:8+Math.round(base(x,z)),type,turn:type===3 ? 3 : 2,priority:2})
      return lots
    }
    const density = simplex2(X/165+shift,Z/165)
    const attempts = Math.floor(Math.max(0,1.6+3*density+random(i,j,517)*1.6))
    for (let k=0;k<attempts;k++) {
      const x=X-32+Math.floor(random(i,j,520+k*2)*64)
      const z=Z-32+Math.floor(random(i,j,521+k*2)*64)
      if (Math.hypot(x-12,z-15)<53 || wet(x,z,17)) continue
      const slopes = [ridge(x,z+9),ridge(x+9,z),ridge(x,z-9),ridge(x-9,z)]
      const y = Math.round(ridge(x,z))
      if (Math.max(...slopes)-Math.min(...slopes)>19 || y-base(x,z)>46) continue
      const type = random(x,z,3)<.13 ? 1 : random(x,z,305)<.8 ? 0 : 2
      const s = {x,y,z,type,turn:slopes.indexOf(Math.min(...slopes)),
        variant:Math.floor(random(x,z,92)*4),priority:random(x,z,518)}
      if (type===0) {
        const woods = woodland(x,z)
        if (y-base(x,z)>=19) s.build = observatory
        else if (woods>.28) s.build = lodge
        else if (woods<-.08 && random(x,z,311)<.62) s.build = mill
        if (!s.build) s.powder = random(x,z,310)<.25
      }
      lots.push(s)
    }
    return lots
  }
  // A cluster owns the whole street network, including the empty
  // courtyards between the houses. Keep roadside cottages outside it.
  function spacingFrom (s) {
    if (s.type>=3) return 39
    if (s.plan) return s.plan.r+12
    if (s.type===-2 && s.land) return 64
    return 19
  }
  function localLots (i,j) {
    const lots = district(i,j)
    if (lots.accepted) return lots.accepted
    const nearby = villageLots(i,j,true).slice()
    for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) nearby.push(...district(a,b))
    const accepted = lots.filter(s=>!nearby.some(t=>
      (t.village || t.priority>s.priority || (t.priority===s.priority && (t.x<s.x || t.x===s.x && t.z<s.z))) &&
      distance(t,s.x,s.z)<spacingFrom(t)))
    accepted.push(...villageLots(i,j))
    return lots.accepted = accepted
  }
  // Compare the original mountain lots, never the results of neighboring
  // decisions. The winner is independent of chunk streaming order.
  const spacing = 224
  const reach = Math.ceil(spacing/64)
  function mountainBuild (s,cx,cz) {
    let nearest = spacing
    for (let i=cx-reach;i<=cx+reach;i++) {
      for (let j=cz-reach;j<=cz+reach;j++) {
        for (const t of localLots(i,j)) {
          if (t.build!==observatory || t.priority<s.priority) continue
          if (t.priority===s.priority && (t.x>s.x || t.x===s.x && t.z>=s.z)) continue
          nearest = Math.min(nearest,Math.hypot(t.x-s.x,t.z-s.z))
          if (nearest<64) return
        }
      }
    }
    if (nearest===spacing) return observatory
    if (random(s.x,s.z,519)<.5) return chalet
  }
  function sites (i,j) {
    const lots = localLots(i,j)
    if (lots.final) return lots.final
    const result = []
    for (const s of lots) {
      if (s.build!==observatory) result.push(s)
      else {
        const build = mountainBuild(s,i,j)
        if (build) result.push({...s,build})
      }
    }
    return lots.final = result
  }
  const chunks = new Array(64)
  function nearby (x,z) {
    const cx=x>>4, cz=z>>4, slot=(cx&7)+(cz&7)*8
    let entry=chunks[slot]
    if (!entry || entry.cx!==cx || entry.cz!==cz) {
      const lots=[]
      const i=Math.round((cx*16-1)/64), j=Math.round((cz*16-1)/64)
      for (let a=i-1;a<=i+1;a++) for (let b=j-1;b<=j+1;b++) {
        for (const s of sites(a,b)) if (distance(s,cx*16+8,cz*16+8)<45) lots.push(s)
      }
      entry=chunks[slot]={cx,cz,lots}
    }
    return entry.lots
  }
  function landmark (x,z) {
    let best=21, result=empty
    for (const s of nearby(x,z)) {
      const d=distance(s,x,z)-(s.type>=3 ? 12 : s.plan ? s.plan.r-6 : s.type===-2 && s.land ? 2 : 0)
      if (d<best) { best=d; result=s }
    }
    return result
  }
  // Blend neighboring clearings together instead of switching elevation
  // abruptly at the midpoint. Keep foundations and doorways level.
  function height (x,z) {
    const spawn = home ? home.span(x,z)+14 : Math.hypot(x-15,z-19)
    if (spawn<=14) return home ? Math.round(8+home.rise(x-home.x,z-home.z)) : 8
    let total = 1, sum = ridge(x,z)
    if (region) {
      const town=clusterAt(x,z)
      if (town) {
        const n=town.road(x,z)
        // Feather the edge of the green as well as the edge of each lane.
        const d=Math.min((distance(town,x,z)-34)/16,n ? (n-6)/6 : 1)
        if (d<=0) return town.y
        if (d<1) {
          const w=((1-d)/d)**2
          sum+=town.y*w
          total+=w
        }
      }
    }
    if (home) {
      const t = Math.min(1,(spawn-14)/fade)
      sum = 8+(sum-8)*t*t*(3-2*t)
    } else
    if (spawn<28) {
      const w = ((28-spawn)/(spawn-14))**2
      sum += 8*w
      total += w
    }
    for (const s of nearby(x,z)) {
      const gap = distance(s,x,z)-(s.build===plaza ? 11 : s.type>=3 ? 18 : s.build ? 8 : s.plan?.r ?? 6)
      if (gap<=0) return s.y
      if (gap>=13) continue
      const w = ((13-gap)/gap)**2
      total += w
      sum += s.y*w
    }
    return Math.round(sum/total)
  }
  // Survey across cell edges too. A guardian just over the line can
  // have a ring twelve blocks wide on this side of it.
  function reserved (x,z,pad) {
    const town=clusterAt(x,z)
    return town && distance(town,x,z)<52+pad ||
      nearby(x,z).some(s=>s.village && distance(s,x,z)<=(s.plan?.r??7)+pad)
  }
  return {sites,squares:(i,j)=>villageLots(i,j).filter(s=>s.type===-2),landmark,lane,height,clusterAt,reserved:region ? reserved : undefined}
}
