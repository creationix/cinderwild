import { inRealm } from './realm-place.js'

// What a front brings depends on the land under it. The same storm is a
// blizzard over the white reach and a dust storm over the dunes, and it
// changes as it crosses the border between them.
const lands = { snows:'snow', dunes:'dust', mesas:'dust', cinder:'ash' }
export const forms = {
  rain:{ icons:['🌧','⛈'], names:['Rain','Thunderstorm'], soon:['Rain','Storm'],
    tips:['Fires go out and puddles fill','Watch where lightning strikes'] },
  snow:{ icons:['🌨','❄️'], names:['Snow','Blizzard'], soon:['Snow','Blizzard'],
    tips:['Fires go out and water freezes','The wind shoves anyone in the open'] },
  dust:{ icons:['💨','🏜'], names:['Blowing dust','Dust storm'], soon:['Dust','Dust storm'],
    tips:['The far hills fade','The wind shoves, and lightning turns sand to glass'] },
  ash:{ icons:['🌋','🌋'], names:['Falling ash','Ash storm'], soon:['Ash','Ash storm'],
    tips:['Cinders drift down','Watch where lightning strikes'] }
}
// How thick the air gets, and what a front's dark bank looks like from outside.
export const thickness = { rain:[0,0], snow:[.004,.03], dust:[.007,.026], ash:[.005,.015] }
export const walls = { rain:[1,1,1], snow:[1.7,1.75,1.7], dust:[2.1,1.45,.8], ash:[1.05,.8,.72] }
// How hard the wind of a storm pushes, in blocks a second.
export const gale = { rain:0, snow:1.7, dust:2, ash:0 }

// `land(x,z)` may be missing, as in worlds from before the lands.
export function makeClimate (land) {
  // One answer for every four blocks is plenty for what falls from the sky.
  const kept = new Map()
  return (x,z) => {
    if (!land || inRealm(x)) return 'rain'
    const i = Math.floor(x/4), j = Math.floor(z/4), id = i*0x2000000+j
    let form = kept.get(id)
    if (!form) {
      if (kept.size>6000) kept.clear()
      kept.set(id,form = lands[land(i*4+2,j*4+2)?.id] || 'rain')
    }
    return form
  }
}
