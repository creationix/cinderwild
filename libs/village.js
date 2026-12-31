import { localStyles } from './house-styles.js'
import { villagePlans } from '../schematics/village-plans.js'
import { turned } from './orientation.js'
import { grid } from './noise.js'

// Distances are in world blocks. A street is a string of centre points with
// links back towards the market, so residents can walk the same curves.
const gap=(p,x,z)=>Math.max(Math.abs(p.x-x),Math.abs(p.z-z))
const axis=(i,u,v)=>turned(u,v,i)
const span=160, half=span/2

export function village (square,land,random,clear) {
  const {x,z,y}=square, lots=[square], streets=[], walks=[]
  const rand=(i,n)=>random(x+i,z,1220+n)
  const offset=(i,n,r)=>Math.floor(rand(i,n)*(2*r+1))-r
  const at=(side,u,v)=>{
    const [a,b]=axis(side,u,v)
    return {x:x+a,z:z+b}
  }
  // A shallow bend instead of a straight spoke. Sample densely so a
  // diagonal street stays at least three blocks wide around the join.
  function curve (from,to,bend,width) {
    const a=to.x-from.x,b=to.z-from.z,d=Math.hypot(a,b)||1
    const count=Math.ceil(Math.max(d*1.5,d+Math.abs(bend)*Math.PI))
    const points=[]
    for (let j=1;j<=count;j++) {
      const t=j/count,k=Math.sin(t*Math.PI)*bend/d
      const p={x:Math.round(from.x+a*t+b*k),z:Math.round(from.z+b*t-a*k),width}
      if (gap(points.at(-1)||from,p.x,p.z)) points.push(p)
    }
    return points
  }
  function extend (from,to,bend,width) {
    const path=curve(from,to,bend,width)
    for (let k=4;k<path.length+5;k+=9) {
      const p=path[Math.min(k,path.length-1)] || from
      if (!clear(p.x,p.z,6)) return
    }
    let parent=from
    for (const p of path) {
      p.parent=parent
      streets.push(p)
      parent=p
    }
    return parent
  }

  // A through street, a narrower cross street, and lanes around the blocks
  // between them. A missing corner beside water leaves two short streets.
  const main=rand(0,0)<.5 ? 0 : 1
  const side=(main+1+(rand(1,0)<.5?2:0))%4
  const layout=Math.floor(rand(2,0)*4)
  const ends=[]
  const arms=[]
  for (const i of [main,main+2,side,(side+2)%4]) {
    const reach=39+offset(i,1,5)
    const tip=at(i,offset(i,2,8),reach)
    const cross=i%2!==main
    // A T junction, two green courts, or a fork off the high street.
    const court=layout>0 && i===side || layout===2 && cross
    const width=cross?2:3
    let start
    const join=layout===3 && cross && !court && arms[rand(i,10)<.5?main:main+2]
    if (join) {
      // Round the outside of the awning, leaving room for a full lane.
      const [a,b]=axis(i,0,12)
      start=extend(join,{x:join.x+a,z:join.z+b},offset(i,11,1),width)
    } else if (!court) start=extend(square,at(i,0,12),0,width)
    arms[i]=start
    const end=start && extend(start,tip,offset(i,3,4),width)
    ends[i]={end,reach,tip}
  }
  for (let i=0;i<4;i++) {
    const p=ends[i], q=ends[(i+1)%4]
    const [from,to]=p.end ? [p,q] : [q,p]
    if (!from.end) continue
    const corner=at(i,q.reach-4+offset(i,4,3),p.reach-4+offset(i,5,3))
    const mid=extend(from.end,corner,offset(i,6,4),2)
    if (!mid) continue
    if (to.end) extend(to.end,mid,offset(i,7,4),2)
    else to.end=extend(mid,to.tip,offset(i,7,4),2)
  }
  const plans=villagePlans[land].slice()
  function add (point,turn,plan) {
    const {r,door}=plan, hx=point.x,hz=point.z
    if (gap(square,hx,hz)+r>=half || lots.some(s=>gap(s,hx,hz)<r+(s.plan?.r||6)+4)) return
    if (streets.some(p=>gap(p,hx,hz)<r+p.width) || walks.some(p=>gap(p,hx,hz)<r+2)) return
    if (!clear(hx,hz,r)) return
    // The frontage can be on a projecting wing, well off centre. Start
    // directly outside the porch and turn only after clearing the lot.
    const front=v=>{
      const [u,w]=axis(turn,door[0],v)
      return {x:hx+u,z:hz+w}
    }
    const sill=front(door[1]+5),gate=front(Math.max(r+2,door[1]+5))
    let closest, best=19
    for (const p of streets) {
      const d=Math.hypot(p.x-gate.x,p.z-gate.z)
      if (d<best) { best=d;closest=p }
    }
    if (!closest) return
    const path=curve(closest,gate,best>8?offset(hx,hz,2):0,1)
    if (path.some(p=>gap(p,hx,hz)<=r+1)) return
    path.push(...curve(gate,sill,0,1))
    if (path.some(p=>lots.some(s=>gap(s,p.x,p.z)<=(s.plan?.r||8)+1))) return
    if (best>5 && !clear(Math.round((closest.x+gate.x)/2),Math.round((closest.z+gate.z)/2),5)) return
    walks.push(...path)
    lots.push({x:hx,z:hz,y,turn,plan,land,village:true,type:0})
    plans.splice(plans.indexOf(plan),1)
    return true
  }
  // Small buildings on the inside of the loop, large halls at the ends of
  // long views. Draw without replacement throughout a village.
  for (let i=0;i<4;i++) {
    const pos=at(i,Math.round(ends[(i+1)%4].reach/2),Math.round(ends[i].reach/2))
    const turns=[(i+2)%4,(i+3)%4]
    if (rand(i,8)<.5) turns.reverse()
    for (const plan of plans.slice(0,6).sort((a,b)=>rand(a.id,i+9)-rand(b.id,i+9)))
      if (turns.some(turn=>add(pos,turn,plan))) break
  }
  for (let k=0;k<3;k++) for (let i=0;i<4;i++) {
    const {end,reach}=ends[i]
    if (!end) continue
    const index=i+4*k
    const choices=plans.slice().sort((a,b)=>rand(a.id,20+index)-rand(b.id,20+index))
    if (!k) choices.sort((a,b)=>b.r-a.r)
    for (const plan of choices) {
      const along=k ? (k===1?1:-1)*(31+offset(index,14,2)) : offset(i,15,3)
      const out=reach+plan.r+(k?4:6)+offset(index,16,2)
      if (add(at(i,along,out),(i+2)%4,plan)) break
    }
  }
  // When a river or the boundary takes a lot, look for a bend with
  // space in front of it. A house may face sideways into the lane.
  const target=13+Math.floor(rand(1,16)*4)
  for (let k=0;k<48 && lots.length<=target && plans.length;k++) {
    const i=k%4, p=ends[i].end
    if (!p) continue
    const along=offset(k,35,46), out=ends[i].reach+offset(k,36,6)
    const plan=plans[k%Math.min(4,plans.length)]
    const point=at(i,along,out+plan.r+5)
    if (!add(point,(i+2)%4,plan) && Math.abs(along)>30)
      add(point,(i+(along>0?3:1))%4,plan)
  }
  // Where a cross street was left out, the footpath can split around a
  // well and meet again at the far end of the green.
  let well
  if (layout && ends[side].end) {
    const centre=at(side,0,20), fork=at(side,0,12), join=at(side,0,28)
    const paths=[...curve(square,fork,0,1),...curve(fork,join,5,1),
      ...curve(fork,join,-5,1),...curve(join,ends[side].end,0,1)]
    if (![...streets,...walks].some(p=>gap(p,centre.x,centre.z)<5+p.width) &&
        paths.every(p=>lots.every(s=>!s.plan || gap(s,p.x,p.z)>s.plan.r+1)) &&
        clear(centre.x,centre.z,7)) {
      well={...centre,turn:side}
      walks.push(...paths)
    }
  }
  // Search once from the bell after laying *all* the paths. This finds
  // the shorter way round each loop, and lets walkers step straight onto
  // a curved path at the first junction without doubling back.
  const key=p=>p.x+span*p.z
  const nodes=new Map([...streets,...walks].map(p=>[key(p),p]))
  const queue=[square]
  nodes.delete(key(square))
  for (const p of queue) {
    const j=key(p)
    for (const [a,b] of grid(1)) {
      const q=nodes.get(j+a+b*span)
      if (!q || q.back) continue
      q.back=p
      queue.push(q)
    }
  }
  for (const s of lots) if (s.plan) {
    const [a,b]=axis(s.turn,s.plan.door[0],s.plan.door[1]+5)
    const route=s.route=[]
    for (let p=nodes.get(s.x+a+span*(s.z+b));p!==square;p=p.back) route.push([p.x+.5,p.z+.5])
    route.reverse()
  }
  square.land=land
  // Cache only for villages visited up close. A distant search for a
  // villager doesn't need a raster of the actual streets.
  let map
  function road (a,b) {
    const u=a-x+half,v=b-z+half
    if (u<0 || u>=span || v<0 || v>=span) return 0
    map??=pave(square,streets,walks,lots)
    return map[u+v*span]
  }
  return {x,z,y,land,lots,road,well}
}

// A packed street plan. 1 is a doorstep path, 2 a lane, 3 the stone
// market road, 4 a lamp. Larger values feather the verge into the hillside.
const brush=[]
for (const [a,b] of grid(7)) {
  const distance=Math.round(Math.sqrt(a*a+b*b))
  if (distance<=7) brush.push({distance,offset:a+b*span})
}
function pave (square,streets,walks,lots) {
  const map=new Uint8Array(span*span)
  const index=(x,z)=>x-square.x+half+(z-square.z+half)*span
  for (const {x,z,width} of [...streets,...walks]) {
    const centre=index(x,z)
    for (const {distance,offset} of brush) {
      const i=centre+offset, edge=distance-(width===3?2:1)
      const value=edge<=0 ? width : edge+4
      if (!map[i] || (value<5 && (map[i]>4 || map[i]<value)) || (map[i]>4 && map[i]>value)) map[i]=value
    }
  }
  for (let i=10;i<streets.length;i+=19) {
    const p=streets[i],q=p.parent
    const n=(i%2?1:-1)*(p.width===3?3:2)
    const x=p.x+n*(p.z-q.z),z=p.z-n*(p.x-q.x)
    const j=index(x,z)
    if (map[j]===5 && lots.every(s=>gap(s,x,z)>(s.plan?.r||7)+1)) map[j]=4
  }
  return map
}

// An open belfry over the crossroads. Keep the axes open, with the
// merchants in the corners so that residents can cross the square.
export function market (land,u,v,put,t) {
  const a=Math.abs(u),b=Math.abs(v),r=Math.max(a,b),p=localStyles[land]
  const desert=land==='mesas' || land==='dunes'
  const post=t[p.beam], trim=t[p.trim], base=t[p.base]
  const roof=desert ? trim : t[p.roof]
  if (r>8) return
  put(0,r===5 || r===1 ? trim : (a+b)%3 ? base : desert ? t.sandstone : t.cobblestone)
  if (a>=5 && b>=5) {
    // Canvas awnings, produce and tools. The counter faces the bell.
    const dye=u>0 ? desert?t.teal:t.ruby : desert?t.tangerine:t.blue
    const awning=5-(a===5 || a===8)
    put(awning,(b+Number(v<0))%2?dye:t.quartz)
    if (awning===5) put(4,(b+Number(v<0))%2?dye:t.quartz)
    if (a===8 && (b===5 || b===8) || a===5 && b===8) {
      for (let y=1;y<=3;y++) put(y,post)
    } else if (a===6) {
      put(1,b===7 ? t.barrel : t.oakPlanks)
      if (b===6 || b===8) put(2,v>0 ? u>0 ? t.pumpkin : t.hay : u>0 ? t.loom : t.bookshelf)
    } else if (a===5 && b===5) put(3,t.lantern)
    return
  }
  if (r>4) return
  if (a===3 && b===3) {
    put(1,base)
    for (let y=2;y<=6;y++) put(y,post)
  }
  if (r===3) put(6,trim)
  if (r===4 && a+b===4) put(6,t.lantern)
  // The bell hangs high enough to pass under.
  if (!r) { put(4,t.copper);put(5,t.gold);put(6,t.gold);put(7,post);put(8,post) }
  else if (r===1) { put(5,t.gold);put(6,t.copper) }
  const top=7+Math.min(2,4-r)
  put(top,r===4?trim:roof)
  if (r<4) put(top-1,roof)
  if (r>2) return
  if (a===1 && b===1) for (let h=10;h<13;h++) put(h,post)
  if (!r) put(10,t.lantern)
  put(15-r,r ? roof : t.gold)
  if (r<2) put(14-r,roof)
  if (!r) { put(16,post);put(17,t.lantern) }
}

// A sheltered well at a fork in the path. The inside holds ordinary
// water that players can scoop out. Turn the gable towards the market.
export function wellHouse (land,u,v,put,fill,t) {
  const p=localStyles[land], a=Math.abs(u), b=Math.abs(v), r=Math.max(a,b)
  const base=t[p.base], beam=t[p.beam], trim=t[p.trim]
  if (b>2) return
  put(0,r<2 ? base : t.cobblestone)
  if (r<2) fill()
  if (r===2) put(1,a+b===4 ? trim : base)
  if (a===2 && !b) for (let h=2;h<=5;h++) put(h,beam)
  if (!b) put(5,trim)
  if (!r) { put(4,t.copper);put(3,t.barrel) }
  if (!a && b===2) put(5,t.lantern)
  const h=7-a
  put(h,a===3 || !a ? trim : t[p.roof])
  if (a<3) put(h-1,beam)
}
