const roofForms = [
  [() => 0,0],
  [(_x,z,_width,depth) => Math.min(z,depth-1-z),.05],
  [(x,_z,width) => Math.min(x,width-1-x),.05],
  [(x,z,width,depth) => Math.min(x,z,width-1-x,depth-1-z),.12],
  [(x,_z,width) => width-1-x,.28],
  [(_x,z,_width,depth) => depth-1-z,.28],
  [x => x,.28],
  [(_x,z) => z,.28]
]

export function fitCityRoof (hex,side,type) {
  const source=Buffer.from(hex,'hex')
  const remaining=Uint8Array.from(source,height=>Number(height>0))
  const result=Buffer.alloc(source.length)
  const rooms=[]
  // Fill a single missing cell between opposite neighbors before fitting boxes.
  for (let z=1;z<side-1;z++) for (let x=1;x<side-1;x++) {
    const i=z*side+x
    if (source[i-1] && source[i+1] || source[i-side] && source[i+side]) remaining[i]=1
  }
  while (rooms.length<3) {
    const room=largestRoom(remaining,result,side,rooms.length>0)
    if (!room || room.area<(rooms.length ? Math.max(12,rooms[0].area*.08) : 24)) break
    paint(room,source,result,side,type,rooms.length===0)
    rooms.push(room)
    for (let z=room.z;z<room.z+room.depth;z++) remaining.fill(0,z*side+room.x,z*side+room.x+room.width)
  }
  return { heights:rooms.length ? result.toString('hex') : hex,rooms }
}

function largestRoom (mask,built,side,attach) {
  let best
  const minimum=attach ? 3 : 4
  for (let back=0;back+minimum<=side;back++) {
    const columns=mask.slice(back*side,(back+1)*side)
    for (let front=back+1;front<side;front++) {
      for (let x=0;x<side;x++) columns[x]&=mask[front*side+x]
      let width=0
      for (let x=0;x<side;x++) {
        width=columns[x] ? width+1 : 0
        if (front-back+1<minimum || width<minimum || columns[x+1]) continue
        const left=x-width+1, depth=front-back+1, area=width*depth
        if (best && area<=best.area) continue
        if (attach && !touches(built,side,left,x,back,front)) continue
        best={ x:left,z:back,width,depth,area }
      }
    }
  }
  return best
}

function touches (built,side,left,right,back,front) {
  for (let x=left;x<=right;x++) {
    if (built[(back-1)*side+x] || built[(front+1)*side+x]) return true
  }
  for (let z=back;z<=front;z++) {
    if (left>0 && built[z*side+left-1] || right+1<side && built[z*side+right+1]) return true
  }
  return false
}

function paint ({ x,z,width,depth },source,result,side,type,main) {
  const measures=[]
  for (let v=0;v<depth;v++) for (let u=0;u<width;u++) {
    const h=source[(z+v)*side+x+u]
    if (h>0) measures.push([u,v,h])
  }
  const options=type==='flat' ? roofForms.slice(0,1) : roofForms.slice(1,main ? 4 : undefined)
  let best
  for (const [shape,penalty] of options) {
    for (const pitch of type==='flat' ? [0] : [.45,.65,.85,1,1.2]) {
      const residual=measures.map(([u,v,h])=>h-pitch*shape(u,v,width,depth)).sort((a,b)=>a-b)
      const eave=Math.max(4,Math.round(residual[residual.length>>1]))
      const error=measures.reduce((sum,[u,v,h])=>sum+Math.abs(h-(eave+pitch*shape(u,v,width,depth))),0)/measures.length+penalty
      if (!best || best.error>error) best={ shape,pitch,eave,error }
    }
  }
  for (let v=0;v<depth;v++) for (let u=0;u<width;u++) {
    const rise=best.pitch*best.shape(u,v,width,depth)
    result[(z+v)*side+x+u]=Math.min(42,best.eave+Math.round(rise))
  }
}
