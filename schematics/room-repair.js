// The network assigns logits for outdoor air, six block roles, indoor air
// and a doorway. First choose one entrance. Then find the cheapest shell
// separating indoor and outdoor air, with that entrance temporarily shut.
const area=32*32, cells=24*area
const inside=7, door=8

// A minimum s-t cut with nonnegative integer costs. Capacities in each
// pair share a residual edge. The last BFS marks the source side.
function cutGraph (size) {
  const source=size, sink=size+1
  const heads=new Int32Array(size+2).fill(-1), level=new Int32Array(size+2)
  const cursor=new Int32Array(size+2), queue=new Int32Array(size+2)
  // Per cell: two unary terms, self, six neighbours, at most two locks.
  const dest=new Int32Array(22*cells), next=new Int32Array(dest.length), cost=new Int32Array(dest.length)
  let length=0
  function add (a,b,w) {
    dest[length]=b
    cost[length]=w
    next[length]=heads[a]
    heads[a]=length++
  }
  function edge (a,b,w) {
    add(a,b,w)
    add(b,a,0)
  }
  function levels () {
    level.fill(-1)
    level[source]=0
    queue[0]=source
    let tail=1
    for (let head=0;head<tail;head++) {
      const a=queue[head]
      for (let e=heads[a];e!==-1;e=next[e]) {
        const b=dest[e]
        if (cost[e] && level[b]===-1) {
          level[b]=level[a]+1
          queue[tail++]=b
        }
      }
    }
    return level[sink]!==-1
  }
  function send (a,n) {
    if (a===sink) return n
    for (let e=cursor[a];e!==-1;e=cursor[a]=next[e]) {
      const b=dest[e]
      if (!cost[e] || level[b]!==level[a]+1) continue
      const sent=send(b,Math.min(n,cost[e]))
      if (sent) {
        cost[e]-=sent
        cost[e^1]+=sent
        return sent
      }
    }
    return 0
  }
  function solve () {
    if (length>dest.length) throw Error('Too many room constraints.')
    while (levels()) {
      cursor.set(heads)
      while (send(source,1e9)) {}
    }
    return node=>level[node]!==-1
  }
  return { edge,source,sink,solve }
}

// The corpus faces +Z. Score complete two-high openings instead of picking
// each voxel independently. The roundhouse uses a wider porch entrance.
function entrance (scores,kind,grid,locked) {
  const half=kind===1 ? 1 : 0
  let best=-Infinity, at
  for (let y=1;y<=10;y++) for (let z=17;z<30;z++) for (let x=2+half;x<30-half;x++) {
    const p=y*area+z*32+x
    let score=0
    for (let dx=-half;dx<=half;dx++) {
      const i=p+dx
      for (const k of [i,i+area]) {
        if (locked[k] && grid[k] || locked[k-32] && grid[k-32] || locked[k+32] && grid[k+32]) score=-Infinity
        let alternative=scores[k*9]
        for (let j=1;j<door;j++) alternative=Math.max(alternative,scores[k*9+j])
        score+=scores[k*9+door]-alternative
      }
      if (locked[i-area] && !grid[i-area] || locked[i+2*area] && !grid[i+2*area]) score=-Infinity
    }
    if (score>best) { best=score; at=p }
  }
  const openings=new Set(), frame=new Set(), room=new Set(), path=new Set()
  if (at!==undefined) for (let dx=-half;dx<=half;dx++) {
    const p=at+dx
    frame.add(p-area)
    frame.add(p+2*area)
    for (const k of [p,p+area]) {
      openings.add(k)
      room.add(k-32)
      path.add(k+32)
    }
  }
  return { openings,frame,room,path }
}

// Two Boolean variables per cell encode three states. A is true for
// block or room, B for room only. B implies A here and next door, so
// outside air can never directly touch a room through a shared face.
// The two changes in negative log-likelihood give the costs of A and B.
export function enclose (scores,kind,grid,locked) {
  const { openings,frame,room,path }=entrance(scores,kind,grid,locked)
  const { edge,source,sink,solve }=cutGraph(2*cells)
  const hard=1e9
  const material=new Uint8Array(cells)
  function term (id,diff) {
    const cost=Math.round(Math.max(-100,Math.min(100,diff))*100)
    if (cost>0) edge(id,sink,cost)
    else if (cost<0) edge(source,id,-cost)
  }
  for (let i=0;i<cells;i++) {
    const p=i*9, a=i,b=i+cells
    let k=1
    for (let j=2;j<=6;j++) if (scores[p+j]>scores[p+k]) k=j
    material[i]=k
    term(a,scores[p]-scores[p+k])
    term(b,scores[p+k]-scores[p+inside])
    edge(b,a,hard)
    if (i&31) edge(b,a-1,hard)
    if ((i&31)<31) edge(b,a+1,hard)
    if (i&992) edge(b,a-32,hard)
    if ((i&992)<992) edge(b,a+32,hard)
    if (i>=area) edge(b,a-area,hard)
    if (i<cells-area) edge(b,a+area,hard)
    if (openings.has(i) || (locked[i] ? grid[i] : frame.has(i))) {
      edge(source,a,hard)
      edge(b,sink,hard)
    } else if (room.has(i)) edge(source,b,hard)
    else if (path.has(i)) edge(a,sink,hard)
    else if (i<area || i>=cells-area || !(i&31) || (i&31)===31 || !(i&992) || (i&992)===992) {
      // The outside face of the box borders open air.
      edge(b,sink,hard)
      if (locked[i]) edge(a,sink,hard)
    } else if (locked[i]) edge(a,b,hard)
  }
  const selected=solve()
  for (let i=0;i<cells;i++) if (!locked[i])
    grid[i]=selected(i) && !selected(i+cells) && !openings.has(i) ? material[i] : 0
}

// Re-run the repair network on a complete draft, allowing any unlocked
// block (including air) to change. Each pass reads a consistent snapshot.
export function revise (net,kind,grid,locked,seal) {
  net.tokens.set(grid)
  const scores=net.predict(kind)
  if (seal) return enclose(scores,kind,grid,locked)
  for (let i=0;i<cells;i++) if (!locked[i]) {
    const p=i*9
    let k=0
    for (let j=1;j<9;j++) if (scores[p+j]>scores[p+k]) k=j
    grid[i]=k>=inside ? 0 : k
  }
}
