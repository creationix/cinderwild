import { inRealm, across } from './realm-place.js'

// Some lakes glow at night. Whoever runs out of air in one wakes in the
// glowing forest, and only drowning or dying there leads home again.
export function dreams (game,gen) {
  const { gear } = game
  const { stats } = game.mobs
  const pools = new Map()
  let dry, hinted = 0
  function lakes (x,z) {
    const id = (x>>4)+','+(z>>4)
    if (!pools.has(id)) {
      if (pools.size>400) pools.clear()
      pools.set(id,gen.lakes(((x>>4)<<4)+8,((z>>4)<<4)+8))
    }
    return pools.get(id)
  }
  // Is this cell of water part of a glowing lake?
  const glows = (x,z) => lakes(x,z).some(p=>Math.hypot((x-p.x)*p.stretch,z-p.z)<p.r+.5)
  const lit = (x,z) => inRealm(x) || (game.night && glows(Math.floor(x),Math.floor(z)))
  function tick (now,feet,solid) {
    const [x,y,z] = feet.map(Math.floor)
    if (inRealm(x)) return
    // Come back to the last dry step before the water.
    if (!stats.swimming && solid(x,y-1,z) && !game.liquids.get(x,y,z)) dry = [x,y,z]
    if (game.night && now-hinted>120000 && lakes(x,z).some(p=>Math.hypot(p.x-x,p.z-z)<p.r+7 && Math.abs(p.y-y)<8)) {
      hinted = now
      gear.notice('This lake glows · What lies beneath?',now)
    }
  }
  function under (now,feet) {
    if (!inRealm(feet[0]) && lit(feet[0],feet[2])) gear.notice('A light calls from below · Stay under',now)
  }
  // Called when the air runs out. False means it is ordinary water.
  function drown (now,feet) {
    if (!gear.quest || !lit(feet[0],feet[2])) return false
    const away = inRealm(feet[0])
    if (away) {
      gear.quest.warp = gear.record.shore || [14,12,23]
      gear.reward = {icon:'🌅',name:'You wake up',effect:'Back beside the glowing lake',quest:true}
    } else {
      gear.record.shore = dry || [Math.floor(feet[0]),Math.floor(feet[1])+5,Math.floor(feet[2])]
      gear.quest.warp = gen.arrive(across(Math.floor(feet[0])),Math.floor(feet[2]))
      gear.quest.event('dream')
      gear.reward = {icon:'🌌',name:'The glowing forest',effect:'Drown or die here to wake up',quest:true}
    }
    gear.rewardUntil = now+4200
    gear.save()
    stats.airUntil = null
    stats.air = 1
    stats.immune = now+4000
    stats.burning = 0
    game.soft = now+4000
    return true
  }
  return { lakes,glows,lit,tick,under,drown }
}
