import { lands } from './lands.js'

// Ordinary worlds chosen for a variety of streets, climates and roofs.
// The tour uses the same town as a player walking out from home.
const examples={dunes:22,mesas:9,steppe:1,pillars:12,blossom:11,snows:21,moor:20,giants:18,amber:4,cinder:27,meadow:6}
export function villageTour (params) {
  const i=lands.findIndex(l=>l.id===params.get('village'))
  if (i<0 || params.has('coop')) return
  const land=lands[i], example=examples[land.id]
  const seed='hamlet-'+example, open=5+2*lands.length+i
  const at=params.get('at')
  const tour={land,seed,open,next:lands[(i+1)%lands.length],arrive(gen) {
    const squares=[]
    for (let a=-3;a<=3;a++) for (let b=-3;b<=3;b++) {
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
