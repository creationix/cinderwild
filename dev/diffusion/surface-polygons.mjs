// Convert the original CityJSON LoD2.2 polygons or a reduced survey file
// into the same local axes. Positions are relative to the building only.
export function cityFaces ({CityObjects,vertices},scale) {
  const ground=[], roofs=[]
  for (const object of Object.values(CityObjects)) {
    for (const geo of object.geometry || []) {
      if (geo.lod!=='2.2' || geo.type!=='Solid') continue
      for (const [shellIndex,shell] of geo.boundaries.entries()) {
        for (const [faceIndex,face] of shell.entries()) {
          const type=geo.semantics?.surfaces[geo.semantics.values[shellIndex][faceIndex]]?.type
          if (type==='GroundSurface') ground.push(face)
          if (type==='RoofSurface') roofs.push(face)
        }
      }
    }
  }
  // Only relative coordinates matter after centering the building.
  const points=vertices.map(vertex=>vertex.map((value,i)=>value*scale[i]))
  const face=rings=>rings.map(ring=>ring.map(i=>points[i]))
  return [ground.map(face),roofs.map(face)]
}

export function orient ([ground,roofs],resolution,aligned=false) {
  if (!ground.length || !roofs.length) return
  let axisX=0, axisY=0
  for (const [outline] of ground) {
    for (const [i,a] of outline.entries()) {
      const [x,y]=a, [u,v]=outline[(i+1)%outline.length]
      const length=Math.hypot(u-x,v-y), angle=Math.atan2(v-y,u-x)
      axisX+=length*Math.cos(4*angle)
      axisY+=length*Math.sin(4*angle)
    }
  }
  const bearing=aligned ? 0 : Math.atan2(axisY,axisX)/4, sine=Math.sin(bearing), cosine=Math.cos(bearing)
  const rotate=([x,y,z])=>[x*cosine+y*sine,-x*sine+y*cosine,z]
  const bounds=ground.flat(2).map(rotate)
  const limits=axis=>[Math.min(...bounds.map(p=>p[axis])),Math.max(...bounds.map(p=>p[axis]))]
  const [left,right]=limits(0), [back,front]=limits(1), [base]=limits(2)
  const width=right-left, length=front-back, long=Math.max(width,length), short=Math.min(width,length)
  if (short<3.5 || long<6 || long/short>5) return
  const rotation=width>length, unit=resolution(long)
  function local (point) {
    const [x,z,h]=rotate(point)
    const u=(x-(left+right)/2)*unit, v=(z-(back+front)/2)*unit
    return [rotation ? v : u,rotation ? -u : v,(h-base)*unit]
  }
  const floor=ground.map(rings=>rings.map(ring=>ring.map(local)))
  const top=roofs.map(rings=>roofPlane(rings.map(ring=>ring.map(local)))).filter(Boolean)
  return { floor,top,unit,long,short }
}

function roofPlane (rings) {
  const [origin,...points]=rings[0]
  if (!origin) return
  const [x,z,y]=origin
  let best
  for (let i=0;i<points.length;i++) for (let j=i+1;j<points.length;j++) {
    const [a,b,c]=points[i].map((value,k)=>value-origin[k])
    const [d,e,f]=points[j].map((value,k)=>value-origin[k])
    const det=a*e-b*d
    if (Math.abs(det)<1e-6 || best && Math.abs(det)<=Math.abs(best.det)) continue
    best={ det,dx:(c*e-b*f)/det,dz:(a*f-c*d)/det }
  }
  if (best) return { rings,dx:best.dx,dz:best.dz,height:(u,v)=>y+best.dx*(u-x)+best.dz*(v-z) }
}

export function contains (rings,x,z) {
  return rings.reduce((inside,ring)=>{
    let hit=false
    for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
      const [a,b]=ring[i], [c,d]=ring[j]
      if ((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) hit=!hit
    }
    return inside!==hit
  },false)
}
