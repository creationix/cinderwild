// Shared by the full-lot trainer and the browser. Learn one set of
// architectural roles, then let a player swap palettes without retraining.
import { houseStyles } from './build-house.js'
import { keyOf,width,height } from './format.js'

export const lotSize=width*width*height
export const palette=p=>['air',p.wall,p.base,'oakPlanks',p.beam,p.roof,'glass',
  p.trim,p.plant,'lantern',p.cap,'parquet']
export const lotMaterials=palette(houseStyles.slate)
const ids=new Map(lotMaterials.map((name,i)=>[name,i]))
ids.set('furnaceOn',9)

export function lotTokens (rows) {
  const data=new Uint8Array(lotSize)
  for (const [x,y,z,material] of rows) {
    const kind=ids.get(material)
    if (!kind) throw Error('Unknown training material '+material)
    data[keyOf(x,y,z)]=kind
  }
  return data
}
