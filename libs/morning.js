import { friendId, off } from './friend.js'
import { causeway } from './hearths.js'
import { street } from './cities.js'

// The first morning at home, and what it leaves behind. Each has a few lines
// to open with, one small thing to do, and a keepsake in the chest by the bed,
// which the first villager you meet asks about.
const lanterns = ['Lantern',2]
const stories = {
  meadow:{
    open:['One night a star fell into the clover, and it was you.','A fox dug you out. Flowers grew where you landed, and you made a home in the rim.','Your hands have been warm ever since. Nobody has ever told you why.'],
    task:'Catch the fox · It has your breakfast', run:[[0,-5],[6,1],[-4,5],[-6,-3]], food:true,
    done:['The fox drops your breakfast and grins. Half of it is gone.','Today, let’s find out who else lives out here.'],
    keep:['🍀','A clover that never wilts','It was under you when the fox dug you out'], gifts:[['Pumpkin',2],lanterns],
    said:'That clover is green in the middle of winter. My mother told us about a night when the meadow lit up.'
  },
  giants:{
    open:['One night a star fell through the tallest tree and burned it hollow. You were at the bottom.','A dark fox came up through the roots and curled around you until morning.','The tree lived, and so did you. It’s been home ever since.'],
    task:'A branch has blocked the door · Chop it away', clear:[-6],
    done:['Out you go. The fox was already outside. It knows every tunnel in these roots.','The forest is wide, and somebody out there keeps a fire going at night.'],
    keep:['🌰','A seed that hums','It fell with you, and it has never sprouted'], gifts:[['Leaves',4],lanterns],
    said:'Listen, it hums! The old trees hummed like that the night the sky burned.'
  },
  amber:{
    open:['One autumn night a star came down in the woods, and it was you.','The leaves around you never fell. They have stayed gold ever since.','A copper fox dug you out. It hides things. This morning it has hidden your axe.'],
    task:'Dig in the leaf pile where the fox is waiting', dig:[6,10,5,7.5,2.5], tool:'axe',
    done:['There’s your axe, under the leaves. The fox looks very pleased.','It keeps looking down the path, too. What’s out there?'],
    keep:['🍁','The leaf that never fell','Gold on one side, warm on the other'], gifts:[['Leaves',4],lanterns],
    said:'Where did you get that leaf? There’s a grove the seasons walk around. We don’t go there.'
  },
  blossom:{
    open:['You grew up in an orchard that somebody forgot, in a hut with two chairs.','You always thought the keeper would come back. The pale fox sleeps on the other chair.','This morning it won’t stop scratching at the chest by your bed.'],
    task:'See what the fox wants in the chest', chest:true,
    done:['A letter, in handwriting you don’t know: “For the village. The child fell from the sky. Be kind.”','The keeper never got to deliver it. You could.'],
    keep:['💌','The keeper’s letter','“The child fell from the sky. Be kind.”'], gifts:[['Pumpkin',2],lanterns],
    said:'I know that handwriting. The orchard keeper! We wondered who they were always cooking for.'
  },
  moor:{
    open:['Travelers tell of a strange light out on the bog. They follow it, and they get lost.','The light is you. You fell here one night, and a grey fox led you to dry ground.','You’d like to meet one of those travelers. First you have to get across.'],
    task:'Follow the fox · It knows the dry way', run:[-6,1,7,13,17].map(v => [causeway(v),v]),
    done:['Dry feet! The fox shakes out its tail as if there was never any doubt.','The fog is thin today. Maybe this time you can find them.'],
    keep:['🕯️','A light without a flame','It shines a little brighter near people'], gifts:[['Log',4],lanterns],
    said:'That light! It was you out there? I followed you for half a night. I lost a boot.'
  },
  pillars:{
    open:['Old carvings show twelve stones, and a star coming down between them.','A fox with white paws dug you out of the ground there. You live up on the ledge.','Every dawn it goes down and sits in front of the same stone.'],
    task:'Climb down · See what the fox is looking at', reach:[8,8],
    done:['Twelve stones, one star, and a small person with a fox beside them.','Somebody carved this long before you fell. Who knew you were coming?'],
    keep:['🗿','A chip of the thirteenth stone','It fits your hand exactly'], gifts:[['Log',4],lanterns],
    said:'Thirteen? Everyone knows there are twelve stones. Hold on, let me look at you.'
  },
  steppe:{
    open:['Where you landed the grass burned in a perfect circle, and it never grew back.','The herders keep away from it. A long-legged fox did not.','It taught you to run. This morning it’s standing very still.'],
    task:'See what the fox has found', reach:[4,3],
    done:['One green shoot, in the middle of the burned ground. It’s leaning toward you.','If this can change, maybe the herders can too.'],
    keep:['🌾','A blade of the first grass','Burned black, and still bending in the wind'], gifts:[['Log',5],['Leaves',3],lanterns],
    said:'You came out of the circle? We thought nothing could live in there. We never went to look. I’m sorry.'
  },
  dunes:{
    open:['One night a star fell and turned the sand to glass. You were lying in the middle.','A fox with enormous ears heard you breathing and dug you out.','You two drink the dew that gathers in the glass. This morning there isn’t any.'],
    task:'Dig in the sand where the fox is listening', dig:[4,4,3,4,-1], well:true,
    done:['Water! The fox heard it under the sand all along.','There must be others out there who drink from it too.'],
    keep:['🔮','A bead of star glass','It’s warm, like your hands'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'Glass like that takes a hotter fire than any of us can make. Where did you say you were from?'
  },
  mesas:{
    open:['People built this house in the cliff, and they were gone before you fell.','A rust-red fox was living in it. It let you have the other half.','Every morning it barks at the canyon and the canyon barks back. Today something else answered.'],
    task:'Climb the red rock with the fox · Listen', reach:[8,9],
    done:['There it is again, far away. That isn’t an echo. That’s somebody calling.','You call back. For a while it’s quiet. Then they answer.'],
    keep:['🏺','A cup from the empty house','There’s a star painted at the bottom'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'So you’re the one who shouts back! And that cup… my grandmother’s people made those.'
  },
  snows:{
    open:['One night a star fell on the ice and melted a hollow in it.','A white fox came in to get warm. It found you, and it never left.','A storm blew all night. This morning there’s no door, only snow.'],
    task:'Clear the doorway · Melt it with Fire, or dig', clear:[-10,-9],
    done:['The snow runs away from your fingers. The fox has seen this before.','You’ve always been warm. Maybe somebody out there knows why.'],
    keep:['❄️','A snowflake that won’t melt','Not even in your hands'], gifts:[['Log',4],lanterns],
    said:'It isn’t melting. You’re holding it, and it isn’t melting! Come in, come in. Aren’t you cold?'
  },
  lamps:{
    open:['One night something fell through the roof of the world and into the lake. It was you.','Nobody here has ever seen a star. They thought you were a lamp that had come loose.','They pulled you out, and a violet fox moved in with you. Down here, that’s how you get a family.','Lately the great lamps are going out, one by one. You’re the only light that’s getting brighter.'],
    task:'Follow the fox to the end of the pier', reach:[10,28],
    done:['Another lamp goes out, far across the water. The fox looks up, not out.','That’s where you came from. Somebody in the square must know a way.'],
    keep:['🏮','A lamp that was never lit','It fell with you, and it has never gone out'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'That lamp! I was on the pier the night you fell. The long stair goes up to where you came from. None of us ever dared to look.'
  },
  roots:{
    open:['The great root shook one night, and something bright came sliding down it. It was you.','A mossy fox found you curled up in a hollow, with new leaves all around you.','Things grow where you sleep. The people here noticed, and they gave you a house.','But the oldest root has begun to wither, from the top down.'],
    task:'Catch the fox · It has your breakfast', run:[[0,-5],[6,1],[-5,3],[-6,-3]], food:true,
    done:['The fox drops your breakfast beside the root. A shoot comes up between the crumbs.','Whatever is hurting the tree is up there. Ask in the square how to climb.'],
    keep:['🌱','A leaf from the top of the tree','Nobody here has ever seen one so green'], gifts:[['Log',4],['Pumpkin',2],lanterns],
    said:'A leaf from the top! We only know the tree by its feet. Take the long stair, and tell us what it looks like.'
  },
  kiln:{
    open:['One night the great oven cracked, and there you were in the coals, fast asleep.','You weren’t burned. You weren’t even warm. The glassmakers wrote it down as a very odd batch.','A fox the color of embers sits by you and won’t let anyone sweep you up.','The fall of lava gets thinner every week. Without it the kilns go cold.'],
    task:'Dig in the ash heap where the fox is waiting', dig:[6,street,3,4,3],
    done:['Something round and clear, with a tiny blue sky inside. Nobody here makes blue.','Show it to somebody in the square.'],
    keep:['🔵','A bead with a sky in it','There’s a cloud in it, and the cloud moves'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'Blue! We’ve tried to make blue for two hundred years. There’s more of it at the top of the long stair, so they say.'
  },
  // Nobody but Harrison ever reads this one.
  hollow:{
    open:['Nothing fell from the sky on the night you came. Something climbed up from underneath.','All the lamps in the hollow went out. When they came back on, you were sitting in the chair.','A black fox walked in and lay down at your feet. It has never blinked.'],
    task:'Follow the fox to the end of the pier · Something is waiting', reach:[10,28],
    done:['The skull has been looking at you the whole time. It knows you.','Up there, they sleep with the lights on. The long stair goes all the way.'],
    keep:['👁️','An eye that stays open','It looks wherever you are not looking'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'Please put that away. It’s looking at me. You came up the long stair? Nobody comes up the long stair.',
    alone:true, outside:['So much light. It hurts a little.','They all have faces here, and every one of them is warm.','The fox is smiling. You didn’t know it could.']
  },
  // Nor this one, but for Jess.
  court:{
    open:['Four hundred years ago the desert swallowed a palace in one night, in the middle of the last dance.','The guests turned to stone. You only fell asleep. When you woke up it was very quiet, and you had wings.','You learned to like the dark, and you kept the lamps lit in case anybody came back.','Last night somebody did. A fennec heard you humming, with those ears, and dug all the way down.'],
    task:'Follow the fennec to the end of the pier · It has found the moon', reach:[10,28],
    done:['It’s the last lamp of the ball. It has only ever burned while you were awake.','The fennec isn’t impressed. It has seen a bigger one, at the top of the long stair.'],
    keep:['🥀','A rose that opens at night','You’ve watered it for four hundred years'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'A black rose! My grandmother sang about a court under the dunes. She said that if you put your ear to the sand, you can still hear them dancing.',
    alone:true, outside:['The sky is so much bigger than the ceiling was.','All this sand used to be a garden. You remember where the gate stood.','The fennec was born up here. It runs ahead, and looks back to see if you’re coming.']
  },
  rime:{
    open:['One night a light came down and melted a hole in the lake. You climbed out of it.','It was the first open water in a thousand years. People brought their children to see it.','A pale blue fox came up behind you, shook itself, and stayed.','The hole froze over again. Since then the ice has been creeping up the streets.'],
    task:'Cross the ice with the fox · Find where you came up', reach:[18,32],
    done:['The ice is thinner here, and warm under your hand. It remembers you.','If one of you made a hole that big, what’s up there where the rest are?'],
    keep:['💧','A drop that never froze','It has been in this chest for years, and it’s still warm'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'It’s wet! It’s really wet! You have to take the long stair. Whatever thawed the lake came down from there.'
  },
  cinder:{
    open:['The year you fell, everything here burned. The village blames the mountain.','You were in the middle of it without a mark on you. So was a black fox with ember ears.','You’ve never told anyone. The rock closed over your door last night.'],
    task:'Wait for the mountain', quake:[-8,-7],
    done:['The whole mountain shook, and the way is open again.','It felt like somebody knocking. The fox wants to go and see.'],
    keep:['🌋','An ember that never goes out','It doesn’t burn you. It never has'], gifts:[['Log',8],['Leaves',6],lanterns],
    said:'Put that down, it’s burning! It isn’t? Not you, anyway. You’d better sit and tell me everything.'
  }
}
// What a city start says once the player first comes out under the sky.
const outside = ['There’s no roof. It just keeps going up.','So this is where you fell from. It was a long way.','The fox has already picked a direction.']
const lineTime = 5200

export function makeMorning (game,world,home) {
  const { gear } = game, story = stories[home.id], { record } = gear, floor = home.wake[1]
  const at = (u,v,y = floor) => [home.x+u+.5,y,home.z+v+.5]
  // Three blocks wide, as every way out is.
  const cells = (rows,heights) => rows.flatMap(v => heights.flatMap(y => [-1,0,1].map(u => [home.x+u,y,home.z+v])))
  const solid = p => world.solid(...p)
  let lines = [], shown = 0, opening = false, leg = 0, puff = 0, here
  const say = (list,now) => { lines = list; shown = now; opening = list===story.open }
  const turn = now => { lines = lines.slice(1); shown = now }
  // What has to happen. Each answers whether it has, and says where to look
  // and where the fox should be.
  const kinds = {
    run (list,feet) {
      const m = game.mobs.animals.find(m => m.home===friendId)
      if (!m) return
      api.errand = { p:at(...list[leg]) }
      api.goal = m.p
      m.small = story.food
      if (off(feet,m.p)>2.7 || off(m.p,api.errand.p)>1.6 || ++leg<list.length) return
      m.small = false
      return true
    },
    clear (rows) {
      api.goal = home.door
      api.errand = { p:[home.x+1.5,floor,home.wake[2]+.5] }
      return [0,1,2].some(k => cells(rows,[floor,floor+1]).every((p,i) => i%3!==k || !solid(p)))
    },
    dig ([u,y,v,a,b]) {
      api.goal = at(u,v,y)
      api.errand = { p:at(a-.5,b-.5,y) }
      const holes = cells([v-1,v,v+1],[y]).map(([x,h,z]) => [x+u,h,z]).filter(p => !solid(p))
      // The water wells up, so whoever dug straight down floats out again.
      if (story.well) for (const [x,h,z] of holes) for (const k of [h,h+1]) game.apply('pour',[x,k,z],'water')
      return holes.length
    },
    reach ([u,v],feet) {
      api.goal = at(u,v,home.below ? floor : 9)
      api.errand = { p:api.goal }
      return off(feet,api.goal)<2.6
    },
    chest () {
      api.goal = home.chest
      api.errand = { p:at(2-home.x+home.chest[0],home.chest[2]-home.z+1) }
      return record.keepsake
    },
    // The way out opens by itself once the story is told.
    quake (rows,feet,now) {
      api.goal = home.door
      if (lines.length) return
      for (const p of cells(rows,[floor,floor+1,floor+2])) if (solid(p)) game.apply('mine',p)
      game.booms.add(home.door,2,now,'rock')
      return true
    }
  }
  const kind = Object.keys(kinds).find(k => story[k])
  function tick (now,feet) {
    here = feet
    if (lines.length && !api.asking && now-shown>Math.max(lineTime,lines[0].length*75)) turn(now)
    api.goal = api.errand = null
    if (home.spring && off(feet,home.spring)<20 && now>puff && game.liquids.get(home.spring[0],floor-1,home.spring[2])) {
      puff = now+4200
      game.booms.add(home.spring,.3,now,'steam')
    }
    if (home.below && !record.sky && record.morning===2 && feet[1]>0) {
      record.sky = true
      say(story.outside ?? outside,now)
      gear.save()
    }
    if (!record.morning) {
      if (!world.loaded(feet[0],feet[2])) return
      if (home.inside(feet)) say(story.open,now)
      // Friends who join later find the morning over.
      record.morning = game.guest ? 2 : 1
      gear.save()
    }
    if (record.morning!==1) return
    const left = off(feet,[home.x,0,home.z])>55
    // A chase waits until the story has been told.
    if (!left && (api.asking || story.food && lines.length>1 || !kinds[kind](story[kind],feet,now))) return
    api.errand = null
    record.morning = 2
    if (story.tool) gear.durability[story.tool] = 64
    if (!left) say(story.done,now)
    gear.save()
  }
  // Until the chest is open, it's the next thing to do.
  function lead () {
    if (!gear.survival || !here || off(here,[home.x,0,home.z])>(home.below ? 90 : 40)) return
    if (record.morning===1) return { title:story.task,p:api.goal }
    if (!record.keepsake && !game.guest && solid(home.chest)) return { title:'Open the chest by your bed',p:home.chest }
    // Somebody in the city knows the way up. Then it's a long climb.
    if (!home.below || record.sky || here[1]>0) return
    const { x,z,stair } = home.city()
    return record.shown || story.alone ? { title:'Climb the long stair · See where you came from',p:[stair.x+.5,floor,stair.z+.5] } : { title:'Talk to somebody in the square',p:[x+.5,floor,z-2.5] }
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
  const api = { tick,lead,open,goal:null,errand:null,kind,story,keep:story.keep,
    // What the first villager says about the keepsake, once.
    get remark () {
      if (!record.keepsake || record.shown) return
      record.shown = true
      gear.save()
      return story.said
    },
    // Where the page can ask, each opening line waits until it has been read. A
    // second press right after the first doesn't skip one.
    asks:false, get asking () { return api.asks && opening && lines.length>0 },
    next (now) { if (api.asking && now-shown>400) turn(now) },
    get line () { return lines[0] }, get dark () { return lines===story.open },
    reset () { lines = []; leg = 0 } }
  return api
}
