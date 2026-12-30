import { seededRandom } from '../libs/noise.js'

export const floorPatterns={
  varied:'Vary each storey',
  grand:'High ground floor',
  upper:'High upper floor',
  fixed:'Even · 6 blocks'
}

// Links keep all three design heights or five regional heights so that
// changing the number of storeys does not lose the other choices.
const manual=/^[5-9]-[4-7]-[4-6](-[4-6]-[4-6])?$/
export function validHeights (pattern,regional=false) {
  return typeof pattern==='string' && (Object.hasOwn(floorPatterns,pattern) ||
    manual.test(pattern) && pattern.length===(regional ? 9 : 5))
}

// Each value is a walking surface, including the attic floor. Adjacent
// wings use the same elevations so doors, landings and beams line up.
// None of the random draws depend on the number of wings.
export function storeys (seed,count,pattern='fixed',building='house') {
  const values=typeof pattern==='string' && manual.test(pattern) ? pattern.split('-').map(Number) : null
  if (!validHeights(pattern,values?.length===5) || values && values.length<count)
    throw Error('Unknown floor heights.')
  const levels=[0], random=seededRandom(seed ?? '')
  for (let i=0;i<count;i++) {
    let h=values?.[i] ?? 6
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

// Keep the two sets of controls independent. In automatic mode the
// second side provides an even reference for any custom first side.
export function heightControls (get,regional=false) {
  const left=get('heights'),right=get('against')
  const first=floorMenu(left,regional),second=floorMenu(right,regional)
  return {
    read (query,initial) {
      first(query.get('heights') || initial)
      second(query.get('againstHeights'))
    },
    update (compare,count) {
      right.parentElement.hidden=compare!=='heights'
      left.labels[0].textContent=compare==='heights' ? 'A · Floor heights' : 'Floor heights'
      first(undefined,count)
      second(undefined,count)
      const even=left.value==='fixed'
      right.options[0].textContent=even ? 'Automatic · Varied floors' : 'Automatic · Even floors'
      return right.value || (even ? 'varied' : 'fixed')
    },
    save (link,compare) {
      if (compare==='heights' && right.value) link.searchParams.set('againstHeights',right.value)
    }
  }
}

export function floorMenu (element,regional=false) {
  for (const [id,name] of Object.entries(floorPatterns)) element.add(new Option(name,id))
  const option=new Option('Set each floor…',regional ? '8-4-6-5-4' : '8-4-6')
  element.add(option)
  const box=document.createElement('div')
  box.className='floor-sizes'
  box.hidden=true
  element.after(box)
  const picks=option.value.split('-').map((value,i)=>{
    const label=document.createElement('label'), pick=document.createElement('select')
    label.textContent=['Ground','Second','Third','Fourth','Fifth'][i]
    pick.id=element.id+'-'+i
    for (let n=i ? 4 : 5;n<=[9,7,6,6,6][i];n++) pick.add(new Option(n,n))
    pick.value=value
    label.append(pick)
    box.append(label)
    return pick
  })
  function refresh () {
    box.hidden=!option.selected || element.hidden
  }
  element.addEventListener('change',refresh)
  box.addEventListener('change',event=>{
    event.stopPropagation()
    option.value=picks.map(pick=>pick.value).join('-')
    element.dispatchEvent(new Event('change',{bubbles:true}))
  })
  return (value,count=picks.length)=>{
    if (validHeights(value,regional)) {
      if (manual.test(value)) {
        option.value=value
        value.split('-').forEach((n,i)=>{picks[i].value=n})
      }
      element.value=value
    }
    picks.forEach((pick,i)=>{pick.parentElement.hidden=i>=count})
    refresh()
  }
}
