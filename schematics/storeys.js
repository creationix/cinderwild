import { seededRandom } from '../libs/noise.js'

export const floorPatterns={
  varied:'Vary each storey',
  grand:'High ground floor',
  upper:'High upper floor',
  fixed:'Even · 6 blocks'
}

// Each value is a walking surface, including the attic floor. Adjacent
// wings use the same elevations so doors, landings and beams line up.
// None of the random draws depend on the number of wings.
export function storeys (seed,count,pattern='fixed',building='house') {
  if (!Object.hasOwn(floorPatterns,pattern)) throw Error('Unknown floor heights.')
  const levels=[0], random=seededRandom(seed ?? '')
  for (let i=0;i<count;i++) {
    let h=6
    if (pattern==='varied') {
      const high=['hall','forge','lodge','shrine'].includes(building)
      const ground=high ? [7,8,9] : building==='snow' ? [5,6,7] : [5,6,7,8,9]
      const above=i>=2 ? [4,5,6] : [4,5,6,7]
      const choices=i ? above.filter(v=>v!==levels[i]-levels[i-1]) : ground
      h=choices[Math.floor(random(i,0,1173)*choices.length)]
    } else if (pattern==='grand') h=i ? (i===1 ? 5 : 4) : 9
    else if (pattern==='upper') h=i===1 ? 7 : i ? 4 : 5
    levels.push(levels[i]+h)
  }
  return levels
}

export const rises=levels=>levels.slice(1).map((y,i)=>y-levels[i])
export function floorMenu (element) {
  for (const [id,name] of Object.entries(floorPatterns)) element.add(new Option(name,id))
}
