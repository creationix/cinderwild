import { slotY } from './height.js'
import { observatory } from './regional.js'

// Every seed has one home for each guardian. Survey small areas lazily,
// so generating the starter village doesn't search the whole map.
const regions = [[-104,72],[112,-64],[32,154],[112,142],[-158,-102],[0,0]]
export function skyMap (random,height,woodland,landmark,sites,pondsNear,banks,busy,reserved) {
  const search=reserved ? 114 : 30
  const homes = []
  function home (i) {
    if (homes[i]) return homes[i]
    const [a,b] = regions[i]
    if (i===5) return homes[i]=[11,-23,18]
    let best=-Infinity
    // Look further when everywhere so far is wet.
    // A whole survey area can now lie inside a village. Expand the
    // search instead of digging a guardian arena through somebody's home.
    // If random candidates all fell inside other places, scan a grid
    // before giving up. The region must have a home on every seed.
    for (let k=0;k<20 || best<-150 && k<(reserved ? 200 : 80) || !homes[i] && k<200+38*38;k++) {
      const radius=reserved && k>=20 ? search : 30
      const x=a+(k<200 ? Math.floor(random(i,k,821)*2*radius) : (k-200)%38*6)-radius
      const z=b+(k<200 ? Math.floor(random(i,k,822)*2*radius) : Math.floor((k-200)/38)*6)-radius
      if (reserved && (reserved(x,z,12) || Math.hypot(x-14,z-20)<54 ||
          regions.some(([u,v],n)=>n!==i && Math.hypot(u-x,v-z)<Math.hypot(a-x,b-z)+25))) continue
      const s=landmark(x,z), ground=height(x,z)
      const pond = pondsNear(x-8,z-8).some(p=>Math.hypot(p.x-x,p.z-z)<18) || banks(x,z,9)
      const slope = Math.max(...[[10,0],[-10,0],[0,10],[0,-10]].map(([a,b])=>Math.abs(height(x+a,z+b)-ground)))
      const score = (pond ? -200 : 0) - slope*(busy ? 1.5 : .6) + (i===3 ? ground : i===0 ? woodland(x,z)*20-ground*.3 : -ground) -
        (Math.hypot(s.x-x,s.z-z)<24 ? 100 : 0)
      if (score<=best) continue
      best=score
      homes[i]=[x,i===2 || i===4 ? -22 : ground+1,z]
    }
    return homes[i]
  }
  // The way up to each lair that stands in the open: the direction that needs
  // the least digging, and how high the trail is at every step from the ring.
  const trails=[], open=[0,1,3], near=10, far=66
  function survey (i) {
    if (trails[i]) return trails[i]
    const [x,y,z]=home(i)
    let least=Infinity
    for (let k=0;k<24;k++) {
      const u=Math.sin(k*Math.PI/12), v=Math.cos(k*Math.PI/12), line=[]
      let h=y-1, cost=0, gap=0
      for (let s=near;s<=far;s++) {
        const a=Math.round(x+u*s), b=Math.round(z+v*s), ground=height(a,b)
        // Level with the arena until it's clear of the ring.
        if (s>near+1) h=Math.max(h-1,Math.min(h+1,ground))
        gap=Math.abs(ground-h)
        cost+=gap+(reserved?.(a,b,3) ? 10000 : busy(a,b) ? 60 : 0)
        if (cost>=least) break
        line.push(h)
      }
      // One that ends in a ledge is no use to anybody.
      cost+=(gap>1)*4000
      if (cost<least) { least=cost; trails[i]={x,z,u,v,line} }
    }
    return trails[i]
  }
  // The trail within `width` of a place, as its height there and how far along
  // and to the side that is.
  function trail (x,z,width) {
    if (busy) for (const i of open) {
      const [a,b]=regions[i]
      if (Math.abs(x-a)>search+far || Math.abs(z-b)>search+far) continue
      // The fallback search is wide. Only survey trails that can
      // actually reach the chunk being generated.
      const [u,,v]=home(i)
      if (Math.abs(x-u)>far+width+1 || Math.abs(z-v)>far+width+1) continue
      const t=survey(i), p=x-t.x, q=z-t.z
      const s=Math.round(p*t.u+q*t.v), side=p*t.v-q*t.u
      if (s>=near && s<=far && Math.abs(side)<width) return { h:t.line[s-near],s,side }
    }
  }
  // Steps cut into the hill or built up from it, with a lantern now and then.
  function steps (left,back,put,t,water,lava,ceiling) {
    for (let x=left;x<left+16;x++) for (let z=back;z<back+16;z++) {
      const at=trail(x,z,2.6)
      if (!at || reserved?.(x,z,0)) continue
      const { h,s,side }=at, edge=Math.abs(side)>1.6
      for (const sources of [water,lava]) if (sources) for (let j=sources.length-1;j>=0;j--) {
        if ((sources[j]&15)===x-left && (sources[j]>>4&15)===z-back && slotY(sources[j])>=0) sources.splice(j,1)
      }
      for (let y=Math.min(h,height(x,z));y<h;y++) put(x,y,z,t.stone)
      put(x,h,z,edge ? t.stone : t.cobblestone)
      for (let y=h+1;y<Math.min(ceiling,h+7);y++) put(x,y,z,0)
      if (edge && side>0 && s%8===4) {
        put(x,h+1,z,t.oakLog)
        put(x,h+2,z,t.lantern)
      }
    }
  }
  const gates=[]
  function gate (i) {
    if (gates[i]) return gates[i]
    const [x,,z]=home(i)
    return gates[i]=[x,height(x,z)+1,z]
  }
  function arenas (left,back,put,t,water,lava,slot) {
    for (let i=0;i<regions.length;i++) {
      const [a,b]=regions[i]
      if (Math.abs(left+8-a)>search+22 || Math.abs(back+8-b)>search+22) continue
      const [x,y,z]=home(i)
      if (Math.abs(left+8-x)>20 || Math.abs(back+8-z)>20) continue
      const underground=y<0
      // Keep natural springs outside the arena. Retain wet caves that
      // pass above or below it.
      for (const sources of [water,lava]) if (sources) {
        for(let j=sources.length-1;j>=0;j--) {
          const n=sources[j], h=slotY(n)
          if (Math.hypot(left+(n&15)-x,back+((n>>4)&15)-z)<10.5 &&
              (underground ? h>=y-2 && h<y+13 : h>=0)) sources.splice(j,1)
        }
      }
      const rock=[t.oakLog,t.patina,t.granite,t.snow,t.basalt,t.slateBrick][i]
      for (let u=left;u<left+16;u++) for (let v=back;v<back+16;v++) {
        const dx=u-x,dz=v-z,r=Math.round(Math.hypot(dx,dz))
        if (r>10) continue
        const set = (h,block)=>put(u,y+h,v,block)
        if (i===2 || i===4) {
          const level=height(x,z)+1
          if (r<=2) {
            for(let h=level;h<level+5;h++) put(u,h,v,0)
            put(u,level-1,v,r===0 ? t.starTile : t.slateBrick)
          }
        }
        const pit = (i===1 || i===4) && r>=4 && r<=7 && Math.min(Math.abs(dx),Math.abs(dz))>1
        const depth=pit ? i===1 ? 4 : 2 : 1
        for(let h=underground ? -depth : -y;h<-depth;h++) set(h,t.stone)
        set(-depth,r===0 ? t.starTile : r===8 ? t.gold : rock)
        for(let h=1-depth;h<(underground ? 8+Math.floor((10-r)/2) : 64-y);h++) {
          set(h,0)
          if (h<0) (i===1 ? water : lava)?.push(slot(u,y+h,v))
        }
        // A lamp on every side, but none where the trail comes in.
        if (r===9 && (!dx || !dz || Math.abs(dx)===Math.abs(dz)) && !trail(u+Math.sign(dx),v+Math.sign(dz),2)) {
          for(let h=0;h<=4;h++) set(h,h===3 ? t.aquaLamp : rock)
        }
      }
    }
  }
  const towers=[]
  let ring=0
  function tower (i) {
    while (towers.length<=i && ring<30) {
      for(let a=-ring;a<=ring;a++) for(let b=-ring;b<=ring;b++) {
        if (Math.max(Math.abs(a),Math.abs(b))!==ring) continue
        for(const s of sites(a,b)) if(s.build===observatory) towers.push([s.x,s.y+1,s.z])
      }
      ring++
    }
    return towers[i]
  }
  // The sky tyrants hover over the three domes, well above the build limit.
  const roost = i => {
    const t=tower(i)
    return t && [t[0],88,t[2]]
  }
  return {home,arenas,steps,trail,tower,gate,roost}
}
