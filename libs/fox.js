import { placeOf } from './height.js'
import { blocks, turf, ofKind } from './blocks.js'
import { coats } from './friend.js'
import { compass } from './noise.js'

const ground = ofKind(turf+' snow stone sand redSand ash')

// Search on a pet, never on a render tick. Keep both headroom and support
// in the search. Only target covered chests, never a landmark’s visible loot.
export function findTrail (world,liquids,p) {
  const goals = new Map()
  for (const c of world.columns.values()) {
    if (!c.treasures) continue
    for (const slot of c.treasures) {
      const [x,y,z] = placeOf(slot,c.x,c.z)
      const d = Math.hypot(x-p[0],y-p[1],z-p[2])
      if (d>38 || d<5 || !world.loaded(x,z) || world.kindAt(x,y,z)!==blocks.treasure.index) continue
      let surface = y+1
      while (surface<=y+7 && world.solid(x,surface,z)) surface++
      const cover = world.kindAt(x,surface-1,z)
      if (surface<y+5 || !ground.has(cover)) continue
      if (world.solid(x,surface,z) || world.solid(x,surface+1,z) || liquids.get(x,surface,z)) continue
      goals.set([x,surface,z].join(),{y,d:Math.abs(d-26)})
    }
  }
  if (!goals.size) return
  // One bounded flood fill finds reachable alternatives behind steep slopes.
  const {solid,loaded} = world
  const start = p.map(Math.floor)
  let best, score = Infinity
  const queue = [start], parents = [-1]
  const seen = new Set([start.join()])
  for (let i=0;i<queue.length && i<4200;i++) {
    const [x,y,z] = queue[i]
    for (const [dx,dz] of compass) {
      const a = x+dx, b = z+dz
      if (!loaded(a,b)) continue
      const floor = solid(a,y,b) ? y+1 : solid(a,y-1,b) ? y : y-1
      const key = a+','+floor+','+b
      if (seen.has(key)) continue
      if ((floor>y && solid(x,y+2,z)) || (floor<y && solid(a,y+1,b))) continue
      seen.add(key)
      if (!solid(a,floor-1,b) || solid(a,floor,b) || solid(a,floor+1,b) ||
          liquids.get(a,floor,b)) continue
      const goal = goals.get(key)
      if (goal && goal.d<score) {
        const path = [[a,floor,b]]
        for (let j=i;j>=0;j=parents[j]) path.push(queue[j])
        if (path.length<=80) {
          best = {path:path.reverse(),chest:[a,goal.y,b],step:1,depth:floor-goal.y-1}
          score = goal.d
          if (score<5) return best
        }
      }
      queue.push([a,floor,b])
      parents.push(i)
    }
  }
  return best
}

// Draws everything `by` nearer the ground.
const lower = (box,within,by) => [(x,y,...rest) => box(x,y-by,...rest),within && (([x,y,z],...rest) => within([x,y-by,z],...rest))]

// `gaze` turns the head, `perk` raises the ears and tail, and `settle` lays
// the tail around its feet after a landing.
// A nap is lower, with its legs tucked in. `m.small` is something to eat in
// its mouth.
export function fox (box,m,wave,blink,now,gaze = { yaw:0,pitch:0,perk:0,settle:0 },within,[ginger,cream,dark,ears] = coats.meadow) {
  if (m.still) {
    gaze = { yaw:.7,pitch:.3,perk:0,settle:1 }
    blink = true
    ;[box,within] = lower(box,within,.22)
  }
  if (!ears) return fennec(box,m,wave,blink,now,gaze,within,ginger,cream,dark)
  const { perk,settle } = gaze
  const wag = Math.sin(now*(m.petUntil>now ? .021 : .005+.003*perk)+m.x)*.26*(1-settle)+.95*settle
  const lift = .42+.75*perk*(1-settle)-.2*settle
  box(0,.45,0,.5,.42,.82,ginger)
  box(0,.44,.34,.42,.4,.2,cream)
  const tail = () => {
    box(0,.5,-.6,.26,.26,.49,ginger)
    box(0,.5,-.93,.245,.25,.24,cream)
  }
  if (within) within([0,.5,-.38],lift,wag,0,tail)
  else tail()
  const head = () => {
    box(0,.73,.36,.61,.45,.5,ginger)
    box(0,.62,.63,.34,.17,.22,cream)
    box(0,.68,.749,.126,.085,.064,dark)
    if (m.small) box(0,.6,.8,.34,.13,.13,0xf0a040)
    for (const side of [-1,1]) {
      const h = (.15+.09*perk)*ears, out = .045*(1-perk)
      box(side*(.21+out),.915+h/2,.3,.16,h,.13,dark)
      box(side*(.21+out),.905+h*.38,.38,.112,h*.62,.05,0xffb483)
      box(side*.177,.762,.619,.071,blink ? .015 : .085+.02*perk,.025,dark)
      box(side*.219,.636,.606,.159,.092,.055,cream)
    }
  }
  if (within) within([0,.6,.2],gaze.pitch,gaze.yaw,0,head)
  else head()
  if (!m.still) for (const side of [-1,1]) {
    for (const end of [-1,1]) {
      const step = side*end*wave
      const lift = .09*Math.max(0,step)
      box(side*.16,.258+lift,end*.24+.105*step,.133,.255,.135,ginger)
      box(side*.16,.091+lift,end*.24+.105*step,.145,.167,.16,dark)
    }
  }
}

// Jess's friend is all ears: a slim little body on long thin legs, a small
// pointed face and a brush of a tail.
function fennec (box,m,wave,blink,now,{ yaw,pitch,perk,settle },within,sand,cream,dark) {
  // Its legs are longer than the rest of it is high.
  const leg = box
  ;[box,within] = lower(box,within,.07)
  const wag = Math.sin(now*(m.petUntil>now ? .021 : .004)+m.x)*.22*(1-settle)+.95*settle
  box(0,.44,-.04,.27,.27,.6,sand)
  box(0,.36,-.02,.2,.14,.5,cream)
  box(0,.5,.24,.2,.3,.16,cream)
  const tail = () => {
    box(0,.47,-.42,.13,.13,.24,sand)
    box(0,.47,-.62,.21,.21,.3,sand)
    box(0,.47,-.8,.15,.15,.18,dark)
  }
  const head = () => {
    box(0,.72,.32,.36,.29,.3,sand)
    box(0,.65,.45,.24,.13,.14,cream)
    box(0,.645,.55,.13,.09,.14,cream)
    box(0,.675,.625,.06,.055,.04,dark)
    if (m.small) box(0,.6,.6,.24,.09,.09,0xf0a040)
    for (const side of [-1,1]) {
      // Each ear is a tall leaf that leans outwards, pink inside.
      for (let k=0;k<5;k++) {
        const w = [.2,.25,.23,.16,.08][k], x = side*(.135+(.03-.012*perk)*k), y = .87+.068*k
        box(x,y,.27,w,.095,.07,sand)
        if (k<4) box(x,y,.308,w*.6,.085,.02,0xf2a68c)
      }
      box(side*.135,.735,.475,.075,blink ? .015 : .1+.02*perk,.03,dark)
      if (!blink) box(side*.12,.765,.492,.022,.025,.01,0xffffff)
      box(side*.15,.66,.44,.09,.08,.08,cream)
    }
  }
  if (within) {
    within([0,.46,-.32],.5+.6*perk*(1-settle)-.35*settle,wag,0,tail)
    within([0,.6,.22],pitch,yaw,0,head)
  } else { tail(); head() }
  if (!m.still) for (const side of [-1,1]) for (const end of [-1,1]) {
    const step = side*end*wave, up = .08*Math.max(0,step), z = end*.2+.03+.1*step
    leg(side*.09,.19+up,z,.08,.24,.085,sand)
    leg(side*.09,.045+up,z+.015,.085,.09,.11,cream)
  }
}
