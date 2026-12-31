import { plaza } from '../../libs/regional.js'

// A made-up land with a village at X 13, Z 15 and whatever else a test puts
// around it, by region as `sites` returns them.
export function village (lots = {},more = []) {
  const squares = [{ x:13,y:8,z:15 },...more].map(p => ({ type:-2,turn:0,build:plaza,...p }))
  const region = (i,j) => squares.filter(s => Math.round((s.x-8)/64)===i && Math.round((s.z-8)/64)===j)
  return { home:{ x:13,z:15 },homes:() => [],squares:region,
    site:() => ({ x:1e9,z:1e9,type:-1 }),
    sites:(i,j) => [...region(i,j),...lots[i+','+j] || []],
    market:(x,z) => squares.find(s => Math.hypot(s.x-x,s.z-z)<18) }
}
