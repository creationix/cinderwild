import { sides as near } from './height.js'
import { blocks } from './blocks.js'
import { grid } from './noise.js'

// Trees and branches as lists of [x,y,z,block,turn], wood before leaves.
// Whoever plants one leaves out the cells that are taken.
const { oakLog,strippedOak,birch,cactus,spruce,moonwood,leaves,fir,glowLeaves,amberLeaves,scarletLeaves,blossom,lantern } = blocks
const sides = [[1,0],[-1,0],[0,1],[0,-1]]
// The turn that lays a log along a direction, in the order orientation.js makes them.
const lying = ([a,b,c]) => a ? (a>0 ? 0 : 4) : b ? 24 : c>0 ? 16 : 20
const soft = [leaves,fir,glowLeaves,amberLeaves,scarletLeaves,blossom,lantern]

// Rows of needles round a trunk. `wide` is how far a row reaches, and `inside`
// which of its corners belong to it.
function needles (put,x,y,z,tall,wide,inside) {
  for (let b=2;b<=tall+1;b++) {
    const r = b>tall ? 0 : wide(b)
    for (const [a,c] of grid(Math.ceil(r))) if (inside(r,a,c)) put(x+a,y+b,z+c,fir)
  }
}
function sketch (random,leaf=leaves,bark=strippedOak) {
  const cells = new Map()
  const put = (x,y,z,block,turn=24) => {
    const id = x+','+y+','+z, old = cells.get(id)
    if (!old || soft.includes(old[3]) && !soft.includes(block)) cells.set(id,[x,y,z,block,turn])
  }
  const int = (a,b) => a+Math.floor(random()*(b-a+1))
  // A rounded clump with a ragged edge.
  function clump (x,y,z,r,tall=r,block=leaf) {
    for (let b=-Math.ceil(tall);b<=tall;b++) for (let a=-Math.ceil(r);a<=r;a++) for (let c=-Math.ceil(r);c<=r;c++) {
      const d = Math.hypot(a/r,b/tall,c/r)
      if (d<=1 && (d<.75 || random()<.75)) put(x+a,y+b,z+c,block)
    }
  }
  function trunk (x,y,z,tall,block) { for (let b=0;b<tall;b++) put(x,y+b,z,block) }
  // Out from a cell, climbing now and then. Every step shares a face with the last.
  function limb (x,y,z,[a,c],long,wood,climb=.45) {
    for (let i=0;i<long;i++) {
      x += a; z += c
      put(x,y,z,wood,lying([a,0,c]))
      if (i && random()<climb) put(x,++y,z,wood)
    }
    return [x,y,z]
  }
  // What hangs on the first cell, leaves no further from wood than topple.js
  // lets them hang. The rest, cut off by a ragged edge, is left out.
  function list () {
    const [root] = cells.keys(), far = new Map([[root,0]]), queue = [root]
    for (const id of queue) {
      const [x,y,z] = cells.get(id), d = far.get(id)
      for (const [a,b,c] of near) {
        const next = (x+a)+','+(y+b)+','+(z+c), cell = cells.get(next)
        if (!cell) continue
        const n = soft.includes(cell[3]) ? d+1 : d ? 7 : 0
        if (n>5 || far.get(next)<=n) continue
        far.set(next,n)
        queue.push(next)
      }
    }
    return [...far.keys()].map(id=>cells.get(id)).sort((a,b)=>soft.includes(a[3])-soft.includes(b[3]) || a[1]-b[1])
  }
  return { put,int,clump,trunk,limb,list,leaf,bark,log:oakLog }
}

const kinds = {
  oak ({ int,trunk,clump,log },x,y,z) {
    const tall = int(4,7)
    trunk(x,y,z,tall,log)
    clump(x,y+tall,z,2.6,2.2)
  },
  birch ({ int,trunk,clump,bark },x,y,z) {
    const tall = int(6,9)
    trunk(x,y,z,tall,bark)
    clump(x,y+tall-1,z,1.9,3.2)
  },
  pine ({ int,trunk,put },x,y,z) {
    const tall = int(8,13)
    trunk(x,y,z,tall,spruce)
    needles(put,x,y,z,tall,b => Math.min(3,(tall-b)*.32+.7)*(b%2 ? .62 : 1),(r,a,c) => Math.hypot(a,c)<=r)
  },
  spreading ({ int,trunk,clump,limb,log },x,y,z) {
    const tall = int(5,8)
    trunk(x,y,z,tall,log)
    clump(x,y+tall,z,2.4,1.8)
    for (const way of sides) clump(...limb(x,y+int(2,tall-2),z,way,int(2,4),log),2.2,1.5)
  },
  moon ({ int,trunk,clump,limb },x,y,z) {
    const tall = int(4,6)
    trunk(x,y,z,tall,moonwood)
    clump(x,y+tall,z,2.6,1.7,glowLeaves)
    for (const way of sides.slice(int(0,1),4)) clump(...limb(x,y+tall-2,z,way,int(2,3),moonwood,.6),2,1.4,glowLeaves)
  },
  willow ({ int,trunk,clump,put,log,leaf },x,y,z) {
    const tall = int(6,8)
    trunk(x,y,z,tall,log)
    clump(x,y+tall,z,3.7,1.7)
    for (const [a,c] of grid(3)) {
      const d = Math.hypot(a,c)
      if (d>2.2 && d<3.7 && (a+c)%2) for (let b=int(2,4);b>=0;b--) put(x+a,y+tall-b,z+c,leaf)
    }
  },
  lantern ({ int,trunk,clump,limb,put,log },x,y,z) {
    const tall = int(5,7)
    trunk(x,y,z,tall,log)
    clump(x,y+tall,z,2.8,1.8)
    for (const way of sides) {
      const [a,b,c] = limb(x,y+tall-2,z,way,int(2,3),log,0)
      put(a,b-1,c,lantern)
    }
  },
  giant ({ int,trunk,clump,limb,log },x,y,z) {
    const tall = int(11,15)
    for (const a of [0,1]) for (const c of [0,1]) trunk(x+a,y,z+c,tall-(a+c),log)
    // Roots.
    for (const [a,c] of [[2,int(0,1)],[-1,int(0,1)]]) trunk(x+a,y,z+c,int(1,2),log)
    for (const [a,c] of [[int(0,1),2],[int(0,1),-1]]) trunk(x+a,y,z+c,int(1,2),log)
    clump(x,y+tall,z,4,2.6)
    for (const way of sides) for (const at of [.45,.75]) {
      const from = [x+(way[0]>0),y+Math.floor(tall*at)+int(0,1),z+(way[1]>0)]
      clump(...limb(...from,way,int(2,4),log),2.5,1.7)
    }
  },
  palm ({ int,limb,put },x,y,z) {
    const [a,c] = sides[int(0,3)], tall = int(6,9), bend = int(2,tall-3)
    for (let b=0;b<tall;b++) {
      put(x,y+b,z,strippedOak)
      if (b===bend || b===tall-2) { x += a; z += c; put(x,y+b,z,strippedOak) }
    }
    y += tall
    put(x,y,z,leaves)
    for (const [i,k] of [...sides,[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const long = i && k ? 2 : 4
      for (let n=1;n<=long;n++) {
        if (i && k) put(x+i*n,y,z+k*(n-1),leaves)
        put(x+i*n,y-(n>2),z+k*n,leaves)
        if (n===3) put(x+i*n,y,z+k*n,leaves)
      }
    }
  },
  // Small enough for a crater.
  fir ({ int,trunk,put },x,y,z) {
    const tall = int(4,6)
    trunk(x,y,z,tall,spruce)
    needles(put,x,y,z,tall,b => b===tall ? 1 : 2-(tall-b)%2,(r,a,c) => a*a+c*c<=r*r+(r>1))
  },
  // Two blocks thick, bare below and narrow above.
  redwood ({ int,trunk,put },x,y,z) {
    const tall = int(16,19), low = int(5,7)
    for (const a of [0,1]) for (const c of [0,1]) trunk(x+a,y,z+c,tall-a-c,spruce)
    for (let b=low;b<=tall+1;b++) {
      const r = b>tall ? 1 : Math.min(4,(tall-b)*.4+1.2)*(b%3 ? 1 : .6)
      for (let a=-4;a<=5;a++) for (let c=-4;c<=5;c++) if (Math.hypot(a-.5,c-.5)<=r) put(x+a,y+b,z+c,fir)
    }
  },
  // A flat crown over a leaning trunk.
  umbrella ({ int,trunk,put,clump,log },x,y,z) {
    const [a,c] = sides[int(0,3)], tall = int(5,8)
    trunk(x,y,z,tall-1,log)
    trunk(x+a,y+tall-2,z+c,3,log)
    put(x+a*2,y+tall,z+c*2,log)
    clump(x+a,y+tall+1,z+c,4.3,1)
  },
  cactus ({ int,trunk },x,y,z) {
    const tall = int(3,7), from = int(0,3)
    trunk(x,y,z,tall,cactus)
    for (let n=tall<4 ? 0 : int(1,3);n--;) {
      const [a,c] = sides[(from+n)&3], at = y+int(1,tall-3)
      trunk(x+a,at,z+c,1,cactus)
      trunk(x+a*2,at,z+c*2,int(2,3),cactus)
    }
  },
  // Dead and bare.
  snag ({ int,trunk,limb,log },x,y,z) {
    const tall = int(4,7), from = int(0,3)
    trunk(x,y,z,tall,log)
    for (let n=int(1,3);n--;) limb(x,y+int(2,tall-1),z,sides[(from+n)&3],int(1,3),log,.6)
  }
}
// The room each needs above the ground. What fits is picked from.
const need = { oak:6,birch:9,pine:11,spreading:8,moon:7,willow:9,lantern:8,giant:16,palm:10,fir:7,redwood:20,umbrella:9,cactus:4,snag:5 }
const meadow = { grow:['oak','birch','pine','spreading','spreading','moon','moon','willow','willow','lantern','giant'],young:['oak','oak','birch'] }
// What the wand grows in each land, and in which leaves. The rest are like the meadows.
const local = {
  dunes:{ grow:['cactus','palm'],young:['cactus'],branch:cactus },
  mesas:{ grow:['cactus','snag'],young:['cactus'],branch:cactus },
  steppe:{ grow:['umbrella','umbrella','spreading'],young:['oak'] },
  blossom:{ grow:['oak','spreading','spreading','willow','willow','lantern','giant'],young:['oak'],leaf:[blossom,blossom,blossom,blossom,leaves] },
  snows:{ grow:['pine','fir'],young:['fir'],leaf:[fir],branch:spruce },
  moor:{ grow:['birch','willow','snag','fir'],young:['birch','fir'],bark:birch },
  giants:{ grow:['redwood','redwood','pine','giant'],young:['fir'],leaf:[fir],branch:spruce },
  amber:{ grow:['oak','birch','birch','spreading','spreading','giant'],young:['oak','birch'],leaf:[amberLeaves,scarletLeaves],bark:birch },
  cinder:{ grow:['snag'],young:['snag'],bare:true }
}
const pick = (list,random) => list.length>1 ? list[Math.floor(random()*list.length)] : list[0]

// `ground` is what lies below: sand, snow, or young for a small tree. `last` is
// the sort grown before, which never comes twice in a row if anything else
// fits, and `land` the name of the land around.
export function growTree (at,random,room=Infinity,ground,last,land) {
  const here = local[land] ?? meadow
  const all = ground==='young' ? here.young : ground==='sand' && !['dunes','snows','cinder'].includes(land) ? ['palm'] : ground==='snow' && land!=='snows' ? ['pine'] : here.grow
  const list = all.filter(k=>need[k]<=room), fresh = list.filter(k=>k!==last)
  const sort = pick(fresh.length ? fresh : list.length ? list : [here.young[0]],random)
  const s = sketch(random,pick(here.leaf ?? [leaves],random),here.bark)
  kinds[sort](s,...at)
  return { sort,cells:s.list() }
}

// Out of a wall, trunk or cliff at `at`, away from it along `way`, or hanging
// from a ceiling. It takes after the wood it grows from, or else the land.
export function growBranch (at,way,random,from,land) {
  const here = local[land] ?? meadow
  const wood = [spruce,strippedOak,birch,cactus,oakLog].find(w=>w.index===from) ?? here.branch ?? oakLog
  const green = wood===cactus || here.bare ? null : wood===spruce ? fir : here.leaf && here.branch!==spruce ? pick(here.leaf,random) : leaves
  const s = sketch(random), clump = (...p) => { if (green) s.clump(...p,green) }
  const [x,y,z] = at, [a,b,c] = way
  if (b) {
    const long = s.int(1,3)
    for (let i=0;i<long;i++) s.put(x,y-i,z,wood)
    clump(x,y-long,z,1.9,1.4)
    if (green) for (const [i,k] of sides) for (let n=s.int(1,4);n>=0;n--) s.put(x+i,y-long-n,z+k,green)
    return s.list()
  }
  // The first step is the cell that was hit.
  const start = [x-a,y,z-c]
  if (wood===cactus) {
    s.trunk(...s.limb(...start,[a,c],s.int(1,2),wood,0),s.int(2,4),wood)
    return s.list()
  }
  const fork = s.limb(...start,[a,c],s.int(2,3),wood,.3)
  clump(...s.limb(...fork,[a,c],s.int(1,3),wood,.6),2.2,1.6)
  for (const side of [1,-1]) if (random()<.75) clump(...s.limb(...fork,[c*side,a*side],s.int(1,3),wood,.5),1.8,1.3)
  return s.list()
}
