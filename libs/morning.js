import { friendId } from './friend.js'

// The first morning at home, and what it leaves behind. Each has a few lines
// to open with, one small thing to do, and a keepsake in the chest by the bed.
const stories = {
  meadow:{
    open:['One night a star fell into the clover, and it was you.','A fox dug you out. Flowers grew where you landed, and you made a home in the rim.','Your hands have been warm ever since. Nobody has ever told you why.'],
    task:'Catch the fox · It has your breakfast', done:['The fox drops your breakfast and grins. Half of it is gone.','Today, let’s find out who else lives out here.'],
    keep:['🍀','A clover that never wilts','It was under you when the fox dug you out'], gifts:[['Pumpkin',2],['Lantern',2]]
  },
  snows:{
    open:['One night a star fell on the ice and melted a hollow in it.','A white fox came in to get warm. It found you, and it never left.','A storm blew all night. This morning there’s no door, only snow.'],
    task:'Clear the doorway · Melt it with Fire, or dig', done:['The snow runs away from your fingers. The fox has seen this before.','You’ve always been warm. Maybe somebody out there knows why.'],
    keep:['❄️','A snowflake that won’t melt','Not even in your hands'], gifts:[['Log',4],['Lantern',2]]
  },
  dunes:{
    open:['One night a star fell and turned the sand to glass. You were lying in the middle.','A fox with enormous ears heard you breathing and dug you out.','You two drink the dew that gathers in the glass. This morning there isn’t any.'],
    task:'Dig in the sand where the fox is listening', done:['Water! The fox heard it under the sand all along.','There must be others out there who drink from it too.'],
    keep:['🔮','A bead of star glass','It’s warm, like your hands'], gifts:[['Log',8],['Leaves',6],['Lantern',2]]
  }
}
const lineTime = 5200, off = (a,b) => Math.hypot(a[0]-b[0],a[2]-b[2])
// Where the fox runs with your breakfast, from the gate.
const dash = [[0,-5],[6,1],[-4,5],[-6,-3]]

export function makeMorning (game,world,home) {
  const { gear } = game, story = stories[home.id], { record } = gear
  const at = (u,v) => [home.x+u+.5,0,home.z+v+.5]
  let lines = [], shown = 0, leg = 0, puff = 0, here
  const fox = () => game.mobs.animals.find(m => m.home===friendId)
  const say = (list,now) => { lines = list; shown = now }
  // What has to happen: the fox caught, the way out open or the water found.
  const tasks = {
    meadow (feet) {
      const m = fox()
      if (!m) return
      const [u,v] = dash[leg], ground = world.roof?.(home.x+u,home.z+v)
      m.small = true
      api.errand = { p:at(u,v).map((n,i) => i===1 ? (ground ?? 7)+1 : n) }
      api.goal = m.p
      if (off(feet,m.p)>2.7 || off(m.p,api.errand.p)>1.6 && leg<dash.length-1) return
      if (++leg<dash.length) return
      m.small = false
      return true
    },
    snows () {
      api.goal = home.door
      api.errand = { p:[home.x+1.5,9,home.z-12.5] }
      return [-1,0,1].some(u => [-10,-9].every(v => !world.solid(home.x+u,9,home.z+v) && !world.solid(home.x+u,10,home.z+v)))
    },
    dunes () {
      api.goal = [home.x+4,6,home.z+3]
      api.errand = { p:[home.x+4.5,6,home.z-.5] }
      for (let u=3;u<6;u++) for (let v=2;v<5;v++) if (!world.solid(home.x+u,4,home.z+v)) return true
    }
  }
  function tick (now,feet) {
    here = feet
    if (lines.length && now-shown>lineTime) { lines = lines.slice(1); shown = now }
    api.goal = api.errand = null
    if (home.spring && off(feet,home.spring)<20 && now>puff && game.liquids.get(...home.spring.map((n,i) => i===1 ? n-1 : n))) {
      puff = now+4200
      game.booms.add(home.spring,.3,now,'steam')
    }
    if (!record.morning) {
      if (!world.loaded(feet[0],feet[2])) return
      if (home.inside(feet)) say(story.open,now)
      // Friends who join later find the morning over.
      record.morning = game.guest ? 2 : 1
      gear.save()
    }
    if (record.morning!==1) return
    if (off(feet,[home.x,0,home.z])>55) { record.morning = 2; return gear.save() }
    // The story comes first, then the task.
    if (lines.length>1 && home.inside(feet) && home.id==='meadow') return
    if (!tasks[home.id](feet)) return
    api.errand = null
    record.morning = 2
    say(story.done,now)
    gear.quest?.event('morning')
    gear.save()
  }
  // Until the chest is open, it's the next thing to do.
  function lead () {
    if (!gear.survival || !here || off(here,[home.x,0,home.z])>40) return
    if (record.morning===1) return { title:story.task,p:api.goal }
    if (!record.keepsake && !game.guest && world.solid(...home.chest)) return { title:'Open the chest by your bed',p:home.chest }
  }
  function open (p,now) {
    if (!p || home.chest.some((n,i) => n!==p[i])) return false
    record.keepsake = true
    if (gear.survival) for (const [name,n] of story.gifts) gear.collect(name,now,n)
    const [icon,name,effect] = story.keep
    gear.reward = { icon,name,effect,quest:true }
    gear.rewardUntil = now+5200
    gear.save()
    return true
  }
  const api = { tick,lead,open,goal:null,errand:null,keep:story.keep,
    get line () { return lines[0] }, get dark () { return lines===story.open },
    reset () { lines = []; leg = 0 } }
  return api
}
