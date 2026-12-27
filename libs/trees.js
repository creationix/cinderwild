import { blocks } from './blocks.js'

// Trees and branches as lists of [x,y,z,block,turn], wood before leaves.
// Whoever plants one leaves out the cells that are taken.
const { oakLog,strippedOak,spruce,moonwood,leaves,fir,glowLeaves,lantern } = blocks
const sides = [[1,0],[-1,0],[0,1],[0,-1]]
// The turn that lays a log along a direction, in the order orientation.js makes them.
const lying = ([a,b,c]) => a ? (a>0 ? 0 : 4) : b ? 24 : c>0 ? 16 : 20
const near = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
const soft = [leaves,fir,glowLeaves,lantern]

function sketch (random) {
  const cells = new Map()
  const put = (x,y,z,block,turn=24) => {
    const id = x+','+y+','+z, old = cells.get(id)
    if (!old || soft.includes(old[3]) && !soft.includes(block)) cells.set(id,[x,y,z,block,turn])
  }
  const int = (a,b) => a+Math.floor(random()*(b-a+1))
  // A rounded clump with a ragged edge.
  function clump (x,y,z,r,tall=r,block=leaves) {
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
  return { put,int,clump,trunk,limb,list }
}

const kinds = {
  oak ({ int,trunk,clump },x,y,z) {
    const tall = int(4,7)
    trunk(x,y,z,tall,oakLog)
    clump(x,y+tall,z,2.6,2.2)
  },
  birch ({ int,trunk,clump },x,y,z) {
    const tall = int(6,9)
    trunk(x,y,z,tall,strippedOak)
    clump(x,y+tall-1,z,1.9,3.2)
  },
  pine ({ int,trunk,put },x,y,z) {
    const tall = int(8,13)
    trunk(x,y,z,tall,spruce)
    for (let b=2;b<=tall+1;b++) {
      const r = b>tall ? 0 : Math.min(3,(tall-b)*.32+.7)*(b%2 ? .62 : 1)
      for (let a=-3;a<=3;a++) for (let c=-3;c<=3;c++) if (Math.hypot(a,c)<=r) put(x+a,y+b,z+c,fir)
    }
  },
  spreading ({ int,trunk,clump,limb },x,y,z) {
    const tall = int(5,8)
    trunk(x,y,z,tall,oakLog)
    clump(x,y+tall,z,2.4,1.8)
    for (const way of sides) clump(...limb(x,y+int(2,tall-2),z,way,int(2,4),oakLog),2.2,1.5)
  },
  moon ({ int,trunk,clump,limb },x,y,z) {
    const tall = int(4,6)
    trunk(x,y,z,tall,moonwood)
    clump(x,y+tall,z,2.6,1.7,glowLeaves)
    for (const way of sides.slice(int(0,1),4)) clump(...limb(x,y+tall-2,z,way,int(2,3),moonwood,.6),2,1.4,glowLeaves)
  },
  willow ({ int,trunk,clump,put },x,y,z) {
    const tall = int(6,8)
    trunk(x,y,z,tall,oakLog)
    clump(x,y+tall,z,3.7,1.7)
    for (let a=-3;a<=3;a++) for (let c=-3;c<=3;c++) {
      const d = Math.hypot(a,c)
      if (d>2.2 && d<3.7 && (a+c)%2) for (let b=int(2,4);b>=0;b--) put(x+a,y+tall-b,z+c,leaves)
    }
  },
  lantern ({ int,trunk,clump,limb,put },x,y,z) {
    const tall = int(5,7)
    trunk(x,y,z,tall,oakLog)
    clump(x,y+tall,z,2.8,1.8)
    for (const way of sides) {
      const [a,b,c] = limb(x,y+tall-2,z,way,int(2,3),oakLog,0)
      put(a,b-1,c,lantern)
    }
  },
  giant ({ int,trunk,clump,limb },x,y,z) {
    const tall = int(11,15)
    for (const a of [0,1]) for (const c of [0,1]) trunk(x+a,y,z+c,tall-(a+c),oakLog)
    // Roots.
    for (const [a,c] of [[2,int(0,1)],[-1,int(0,1)]]) trunk(x+a,y,z+c,int(1,2),oakLog)
    for (const [a,c] of [[int(0,1),2],[int(0,1),-1]]) trunk(x+a,y,z+c,int(1,2),oakLog)
    clump(x,y+tall,z,4,2.6)
    for (const way of sides) for (const at of [.45,.75]) {
      const from = [x+(way[0]>0),y+Math.floor(tall*at)+int(0,1),z+(way[1]>0)]
      clump(...limb(...from,way,int(2,4),oakLog),2.5,1.7)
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
  }
}
// The room each needs above the ground. What fits is picked from.
const need = { oak:6,birch:9,pine:11,spreading:8,moon:7,willow:9,lantern:8,giant:16,palm:10 }
const meadow = ['oak','birch','pine','spreading','spreading','moon','moon','willow','willow','lantern','giant']
const sorts = { sand:['palm'],snow:['pine'],young:['oak','oak','birch'] }

// `ground` is the name of the block below and `last` the sort grown before,
// which never comes twice in a row if anything else fits.
export function growTree (at,random,room=Infinity,ground,last) {
  const list = (sorts[ground] ?? meadow).filter(k=>need[k]<=room), fresh = list.filter(k=>k!==last)
  const from = fresh.length ? fresh : list.length ? list : ['oak']
  const sort = from[Math.floor(random()*from.length)], s = sketch(random)
  kinds[sort](s,...at)
  return { sort,cells:s.list() }
}

// Out of a wall, trunk or cliff at `at`, away from it along `way`, or hanging
// from a ceiling. It takes after the wood it grows from.
export function growBranch (at,way,random,from) {
  const s = sketch(random), pine = from===spruce.index
  const wood = pine ? spruce : from===strippedOak.index ? strippedOak : oakLog, green = pine ? fir : leaves
  const [x,y,z] = at, [a,b,c] = way
  if (b) {
    const long = s.int(1,3)
    for (let i=0;i<long;i++) s.put(x,y-i,z,wood)
    s.clump(x,y-long,z,1.9,1.4,green)
    for (const [i,k] of sides) for (let n=s.int(1,4);n>=0;n--) s.put(x+i,y-long-n,z+k,green)
    return s.list()
  }
  // The first step is the cell that was hit.
  const start = [x-a,y,z-c], first = s.int(2,3)
  const fork = s.limb(...start,[a,c],first,wood,.3)
  s.clump(...s.limb(...fork,[a,c],s.int(1,3),wood,.6),2.2,1.6,green)
  for (const side of [1,-1]) if (random()<.75) s.clump(...s.limb(...fork,[c*side,a*side],s.int(1,3),wood,.5),1.8,1.3,green)
  return s.list()
}
