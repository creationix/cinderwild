// Dimensions are distances between the two outermost posts, in blocks.
// Even distances put the ridge and the middle of a bay on a block center.
export const houseFields = {
  span: [10,12,14,16,18,20,22],
  length: [14,18,22,26,30,34,38],
  storeys: [1,2,3],
  pitch: [.5,2/3,1,1.25],
  roof: ['gable','clipped','hip'],
  wing: ['none','cross','parallel'],
  wingSpan: [8,10,12,14,16],
  reach: [4,6,8,10,12],
  offset: [0,.5,1],
  lower: [false,true],
  wingPitch: [.5,2/3,1,1.25]
}
export const houseSizes=Object.values(houseFields).map(options=>options.length)

export function housePlan (tokens) {
  const plan={}
  for (const [i,[field,values]] of Object.entries(houseFields).entries()) {
    const value=values[tokens[i]]
    if (value===undefined) throw Error('Invalid house dimension for '+field)
    plan[field]=value
    if (field==='wing' && value==='none') break
  }
  return plan
}
