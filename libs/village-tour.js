import { lands } from './lands.js'

// Ordinary worlds chosen for a variety of streets, climates and roofs.
// The tour uses the same town as a player walking out from home.
// Four different junctions per land. Link to a particular one with
// ?village=meadow&visit=2. The regular game uses the player's world seed.
const examples={
  dunes:[22,6,5,4], mesas:[9,4,7,6], steppe:[1,5,7,6], pillars:[12,6,4,1],
  blossom:[11,0,1,7], snows:[21,1,3,7], moor:[20,0,1,4], giants:[18,1,0,6],
  amber:[4,6,1,2], cinder:[27,18,11,21], meadow:[6,5,4,1]
}
export function villageTour (params) {
  const i=lands.findIndex(l=>l.id===params.get('village'))
  if (i<0 || params.has('coop')) return
  const land=lands[i], choices=examples[land.id], n=Number(params.get('visit'))
  const visit=Number.isInteger(n) && n>=1 && n<=choices.length ? n : 1
  const seed='hamlet-'+choices[visit-1], open=5+2*lands.length+i
  const at=params.get('at')
  const tour={land,seed,open,visit,visits:choices.length,next:lands[(i+1)%lands.length],arrive(gen) {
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
