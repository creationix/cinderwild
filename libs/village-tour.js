import { lands } from './lands.js'
import { cities } from './cities.js'
import { grid } from './noise.js'

// Ordinary worlds chosen for a variety of streets, climates and roofs.
// The tour uses the same town as a player walking out from home.
// Four different junctions per land. Link to a particular one with
// ?village=meadow&visit=2. The regular game uses the player's world seed.
const underground={id:'underground',name:'The underground city'}
const examples={
  dunes:[22,6,5,4], mesas:[9,4,7,6], steppe:[1,5,7,6], pillars:[12,6,4,1],
  blossom:[11,0,1,7], snows:[21,1,3,7], moor:[20,0,1,4], giants:[18,1,0,6],
  amber:[4,6,1,2], cinder:[27,18,11,21], meadow:[6,5,4,1],
  underground:[6,24,8,9]
}
export function villageTour (params) {
  const id=params.get('village'), city=id===underground.id
  const i=lands.findIndex(l=>l.id===(city ? 'meadow' : id))
  if (i<0 || params.has('coop')) return
  const land=city ? underground : lands[i], choices=examples[land.id], n=Number(params.get('visit'))
  const visit=Number.isInteger(n) && n>=1 && n<=choices.length ? n : 1
  // Each visit below is to another kind of city, right under the start.
  const seed='hamlet-'+choices[visit-1], open=5+(city ? 2+visit : 2)*lands.length+i
  const at=params.get('at')
  const next=city ? lands[i] : lands[(i+1)%lands.length]
  const tour={land,city,seed,open,visit,visits:choices.length,next,arrive(gen) {
    if (city) {
      // Its roof is well below sea level, so look in from the lake.
      const c=tour.square=gen.home.city()
      land.name=cities.find(k=>k.id===c.kind).name
      tour.count=gen.homes(c.x,c.z).length
      const [u,h,v,pitch,tx=0,tz=-8]=at==='street' ? [0,1,30,7] : at==='map' ? [2,1,5,10] :
        at==='roofs' ? [-6,20,17,-11,-2,-18] : [19,26,29,-22]
      tour.yaw=Math.atan2(u-tx,v-tz)*180/Math.PI
      tour.pitch=pitch
      tour.feet=[c.x+u+.5,c.y+h,c.z+v+.5]
      return
    }
    const squares=[]
    for (const [a,b] of grid(3)) {
      for (const s of gen.sites(a,b)) if (s.type===-2 && gen.land(s.x,s.z).id===land.id)
        squares.push(s)
    }
    const dist=s=>Math.hypot(s.x-14,s.z-20)
    const square=squares.sort((a,b)=>dist(a)-dist(b))[0]
    tour.square=square
    const {x,y,z}=square
    tour.count=gen.homes(x,z).length
    // Look along the high street. A side street might face a well.
    const street=gen.street(x,z+10)===3 ? [1,1,22,9] : [22,1,1,9]
    const [u,h,v,pitch]=at==='street' ? street : at==='map' ? [0,146,0,-90] : [21,31,39,-30]
    tour.yaw=Math.atan2(u,v)*180/Math.PI
    tour.pitch=pitch
    tour.feet=[x+u+.5,y+h,z+v+.5]
  }}
  return tour
}
