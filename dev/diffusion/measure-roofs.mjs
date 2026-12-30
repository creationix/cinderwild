// Work in metres in the local frame of each shared roof ridge. A ridge has
// two pitched faces with opposing downhill directions and a common high edge.
function extent (values) {
  return Math.max(...values)-Math.min(...values)
}

function measureRidge (a,b,first,second,ground) {
  const vx=b[0]-a[0], vz=b[1]-a[1], ridgeLength=Math.hypot(vx,vz)
  if (ridgeLength<1.5 || Math.abs(a[2]-b[2])>.15*ridgeLength) return
  const dx=vx/ridgeLength, dz=vz/ridgeLength
  const along=([x,z])=>(x-a[0])*dx+(z-a[1])*dz
  const across=([x,z])=>(z-a[1])*dx-(x-a[0])*dz
  const top=(a[2]+b[2])/2
  const faces=[...first.points,...second.points]
  const run=faces.map(along), widths=faces.map(across)
  const left=-Math.min(...widths), right=Math.max(...widths)
  const length=extent(run), width=left+right
  if (width<2.8 || length<2.8 || Math.min(left,right)<.65 || Math.min(left,right)<.12*width) return
  const low=faces.map(point=>point[2])
  if (Math.max(...low)>top+.75 || top-Math.min(...low)<.8) return
  const height=top-ground
  const pitch=(first.pitch+second.pitch)/2
  const eave=Math.max(Math.min(...low)-ground,height-Math.tan(pitch*Math.PI/180)*width/2)
  if (height<3 || eave<1.5 || eave>24 || length>45 || width>32) return
  const start=Math.min(...run), end=Math.max(...run)
  const center=(start+end)/2
  const x=a[0]+center*dx, z=a[1]+center*dz
  return { x,z,dx,dz,length,width,eave,pitch,height,ridgeLength,
    score:width*Math.min(length,ridgeLength*2),along:point=>along(point)-center,across }
}

function ridgesOf ({ vertices,CityObjects },scale) {
  const points=vertices.map(row=>row.map((value,i)=>value*scale[i]))
  const ridges=[]
  for (const part of Object.values(CityObjects)) {
    const solid=part.geometry?.find(geo=>geo.lod==='2.2' && geo.type==='Solid')
    if (!solid) continue
    const faces=solid.boundaries[0], { values,surfaces }=solid.semantics
    const surface=i=>surfaces[values[0][i]]
    const footprint=faces.flatMap(([ring],i)=>surface(i)?.type==='GroundSurface' ? ring : [])
    if (!footprint.length) continue
    const ground=Math.min(...footprint.map(i=>points[i][2]))
    const edges=new Map()
    for (const [index,[ring]] of faces.entries()) {
      const info=surface(index), pitch=info?.b3_hellingshoek
      if (info?.type!=='RoofSurface' || !(pitch>=15 && pitch<=70)) continue
      const face={ points:ring.map(i=>points[i]),pitch,azimuth:info.b3_azimut }
      for (const [j,u] of ring.entries()) {
        const v=ring[(j+1)%ring.length]
        const other=edges.get(v+','+u)
        edges.set(u+','+v,face)
        if (!other || Math.abs(Math.abs(face.azimuth-other.azimuth)-180)>22) continue
        const ridge=measureRidge(points[u],points[v],face,other,ground)
        if (ridge) ridges.push(ridge)
      }
    }
  }
  return ridges.sort((a,b)=>b.score-a.score)
}

function extension (main,ridge) {
  const cosine=Math.abs(main.dx*ridge.dx+main.dz*ridge.dz)
  if (cosine>.28 && cosine<.92) return
  const cross=cosine<.28, center=[ridge.x,ridge.z]
  const along=Math.abs(main.along(center)), across=Math.abs(main.across(center))
  const length=cross ? ridge.width : ridge.length
  const width=cross ? ridge.length : ridge.width
  const overlap=(main.length+length)/2-along
  const projection=across+(width-main.width)/2
  if (overlap<2 || projection<1.2 || across>(width+main.width)/2+1) return
  if (length>1.3*main.length || length<.16*main.length || ridge.height>main.height*1.35) return
  return { cross,length,projection,offset:2*along/main.length,eave:ridge.eave,pitch:ridge.pitch }
}

export function measureBuilding (feature,transform) {
  const [main,...others]=ridgesOf(feature,transform.scale)
  if (!main || main.width<4 || main.length<4 || main.width*main.length<28 || main.length>main.width*4) return
  const wing=others.map(ridge=>extension(main,ridge)).find(Boolean)
  return { width:main.width,length:main.length,eave:main.eave,pitch:main.pitch,
    taper:(main.length-main.ridgeLength)/main.width,wing }
}
