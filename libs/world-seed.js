import { hearths } from './hearths.js'
import { lands } from './lands.js'
import { cities, lairs, underground } from './cities.js'
import { lastLook, special } from './profile.js'

// Some come from somewhere else, and keep worlds apart from everybody's.
const lair = () => { const who = special(lastLook()); return lairs.find(l => l.who===who) }
const last = () => { const own = lair(); return 'craft.lastSeed'+(own ? '.'+own.id : '') }

export function lastSeed () {
  try {
    const saved = localStorage.getItem(last())
    if (saved || lair()) return saved
    // Before random worlds, Play always opened the craft seed.
    if (Object.keys(localStorage).some(k=>k.startsWith('craft.player.1.["craft","solo"') ||
      k.startsWith('craft.build.1.["craft",false]'))) return 'craft'
  } catch {}
}

// Worlds made before villages spread out keep their village at spawn, so
// saved builds still fit the ground. The second layout
// is `true` everywhere. The third is 3, and adds rivers and higher peaks. The
// fourth is 4, and adds lakes, brooks and marshes, much nearer the start. The
// fifth adds a home, in any land. New and rebuilt worlds get it, and no other
// world ever changes.
// From 5 on, the number says which land the world starts in, by its place in
// lands.js. Only lands with a home of their own can be picked.
// Worlds from the first of them have no trails to the lairs, so new ones count on from there.
// The third round of them stands 256 blocks tall, with seas and cities. Four more
// rounds start in a city, one for each kind, under the land that the number says.
const first = 5+2*lands.length
export const beginnings = [...lands.filter(l => hearths.includes(l.id)),...cities]
const layout = (seed,shared) => 'craft.layout.'+JSON.stringify([seed,shared])
export function openLayout (seed,shared) {
  try { const kept = localStorage.getItem(layout(seed,shared)); return Number(kept)>=3 ? Number(kept) : kept==='2' } catch { return false }
}
export function markOpen (seed,shared,start = pickStart()) {
  try { localStorage.setItem(layout(seed,shared),String(first+start)) } catch {}
}

function pickStart (id) {
  const pick = lair() ?? beginnings.find(l => l.id===id) ?? beginnings[Math.floor(Math.random()*beginnings.length)]
  const city = underground.indexOf(pick)
  return city<0 ? lands.indexOf(pick) : (city+1)*lands.length+(pick.land ? lands.findIndex(l => l.id===pick.land) : Math.floor(Math.random()*lands.length))
}

export function worldSeed (params) {
  const role = params.get('coop')
  if (role!==null && role!=='new') return // The room supplies the guest's seed.
  let seed = params.get('seed') || (!role && !params.has('new') && lastSeed())
  if (!seed) {
    seed = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0')
    const start = pickStart(params.get('land'))
    markOpen(seed,false,start)
    markOpen(seed,true,start)
  }
  params.delete('new')
  params.delete('land')
  params.set('seed',seed)
  if (location.protocol!=='file:') history.replaceState(history.state,'','?'+params+location.hash)
  if (!role) {
    try { localStorage.setItem(last(),seed) } catch {}
  }
  return seed
}
