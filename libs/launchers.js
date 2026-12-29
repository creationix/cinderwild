// Everything that throws something into the world. `speed` is in blocks a
// second, `drop` the pull of gravity (magic ignores it), `range` the blocks
// a shot flies before it fades and `wait` the milliseconds between shots.
// `does` names what happens where it lands, `r` how far that reaches and
// `hit` the damage to a monster it strikes. In Survival each one holds
// `uses` shots, then has to be crafted again.
export const launchers = [
  { id:'bow', name:'Bow', icon:'🏹', uses:48, effect:'Arrows arc far and break glass, ice and leaves', cost:{cord:2, wood:3},
    does:'pierce', hit:3, speed:59, drop:12, range:144, wait:480, form:'arrow', color:0xe8d6ae, core:0xb16936, sound:'bow' },
  { id:'crossbow', name:'Fire crossbow', icon:'🎯', uses:32, effect:'Burning bolts set what they hit on fire', cost:{cord:2, handle:1, copper:1},
    does:'ignite', hit:2, hot:true, speed:73, drop:7, range:132, wait:700, form:'arrow', color:0xff8a1e, core:0xffe36b, sound:'bow' },
  { id:'cannon', name:'Hand cannon', icon:'💣', uses:20, effect:'Heavy balls blast rock and dirt apart', cost:{handle:1, copper:4, sand:2},
    does:'rock', r:3, hit:4, speed:47, drop:20, range:120, wait:900, form:'ball', size:.42, color:0x3b4350, core:0x9aa4b0, sound:'cannon' },
  { id:'rocket', name:'Rocket launcher', icon:'🚀', uses:10, effect:'A huge fiery blast · Stand well back', cost:{coil:1, copper:5, sand:4, gems:1},
    does:'fire', r:6, hit:5, speed:52, drop:0, range:180, wait:1400, form:'rocket', color:0xe7473c, core:0xffd75a, sound:'cannon' },
  { id:'mortar', name:'Mud mortar', icon:'🟤', uses:24, effect:'Lobs a mound of dirt for walls and bridges', cost:{copper:2, wood:3, sand:2},
    does:'mud', r:2.3, hit:1, speed:36, drop:20, range:96, wait:650, form:'ball', size:.5, color:0x805034, core:0x5f9140, sound:'cannon' },
  { id:'drill', name:'Drill gun', icon:'🔩', uses:24, effect:'Bores a tunnel ten blocks deep', cost:{handle:1, coil:1, copper:4},
    does:'drill', r:1.5, hit:3, speed:45, drop:0, range:108, wait:900, form:'rocket', color:0xffbc4b, core:0xbfe9f5, sound:'cannon' },
  { id:'fireball', name:'Fireball wand', icon:'🔥', uses:24, effect:'Bursts into flames and burns what is near', cost:{handle:1, crystal:2, gems:1},
    does:'fire', r:2, hit:3, hot:true, speed:62, drop:4, range:288, wait:650, form:'ball', size:.5, color:0xff6a14, core:0xffe364, sound:'cast' },
  { id:'missile', name:'Magic missile', icon:'✨', uses:32, effect:'Flies straight and chases monsters', cost:{handle:1, crystal:2, gems:2},
    does:'rock', r:1, hit:4, seek:true, speed:59, drop:0, range:288, wait:480, form:'ball', size:.3, color:0xb45cff, core:0xf6dcff, sound:'cast' },
  { id:'frost', name:'Frost wand', icon:'❄', uses:32, effect:'Freezes water, lava, fire and monsters', cost:{handle:1, crystal:3},
    does:'frost', r:2.7, hit:2, wet:true, speed:80, drop:0, range:288, wait:480, form:'shard', color:0x8fe8ff, core:0xffffff, sound:'frost' },
  { id:'blizzard', name:'Blizzard staff', icon:'🌨', uses:14, effect:'A big ice blast that leaves a frozen crater', cost:{handle:1, coil:1, crystal:3, gems:1},
    does:'ice', r:4, hit:4, wet:true, speed:66, drop:3, range:288, wait:1100, form:'ball', size:.6, color:0x5cc6ff, core:0xeafcff, sound:'frost' },
  { id:'lavastaff', name:'Lava staff', icon:'🌋', uses:12, effect:'Pours lava that creeps downhill and cools to rock', cost:{handle:1, coil:1, copper:2, stone:4},
    does:'lava', hit:3, speed:54, drop:9, range:240, wait:900, form:'ball', size:.46, color:0xff4a12, core:0xffc02e, sound:'cast' },
  { id:'waterstaff', name:'Water staff', icon:'💧', uses:16, effect:'Drops three blocks of water where it lands', cost:{handle:1, crystal:2, fiber:3},
    does:'water', hit:1, speed:57, drop:9, range:240, wait:700, form:'ball', size:.46, color:0x2f8cff, core:0xa6dcff, sound:'pour' },
  { id:'gust', name:'Gust wand', icon:'🌪', uses:32, effect:'Throws monsters · Aim at your feet to leap', cost:{handle:1, fiber:6, gems:1},
    does:'gust', r:5, hit:1, speed:83, drop:0, range:225, wait:600, form:'ball', size:.4, color:0xd4fff0, core:0x8ff0d2, sound:'gust' },
  { id:'rainbow', name:'Rainbow wand', icon:'🌈', uses:40, effect:'Paints the world in stripes of color', cost:{handle:1, crystal:1, gems:2},
    does:'paint', r:2.7, hit:1, speed:73, drop:0, range:288, wait:400, form:'rainbow', size:.34, color:0xff5a9d, core:0xffe364, sound:'cast' },
  { id:'treewand', name:'Tree wand', icon:'🌳', uses:16, effect:'Grows a tree, or a branch from a wall', cost:{handle:1, fiber:4, wood:4},
    does:'tree', hit:1, speed:54, drop:9, range:240, wait:700, form:'ball', size:.3, color:0x54b84c, core:0xd8ff8a, sound:'cast' },
  { id:'meteor', name:'Meteor staff', icon:'☄', uses:6, effect:'Calls a meteor down on what it touches', cost:{handle:1, coil:2, crystal:3, gems:4},
    does:'call', next:'star', hit:1, speed:87, drop:0, range:336, wait:2200, form:'ball', size:.24, color:0xffcb68, core:0xffffff, sound:'cast' }
]
// Nobody holds these. Another shot sets them off.
const called = [
  { id:'star', does:'fire', r:16, hit:16, speed:30, drop:0, range:130, form:'ball', size:1.5, color:0xff5a14, core:0xfff1a0, sound:'roar' },
  // What a volcano throws out, and what a blast throws out of lava.
  // `lava` is how much each carries, where 8 fill a block. Clots only splash: they leave no crater, and each one lands without a bang.
  // There are hundreds, so every device throws its own to look at.
  { id:'bomb', does:'bomb', r:2, lava:24, hit:8, speed:74, drop:14, range:1000, form:'ball', size:1.4, color:0xff4a12, core:0x3a2220, sound:'cannon' },
  { id:'clot', does:'bomb', lava:12, hit:5, quiet:true, speed:74, drop:14, range:1000, form:'ball', size:1, color:0xff5a14, core:0xffc02e },
  { id:'spatter', does:'bomb', lava:3, hit:3, speed:12, drop:16, range:60, form:'ball', size:.4, color:0xff5a14, core:0xffc02e, sound:'fire' }
]
const byId = new Map([...launchers,...called].map(s => [s.id,s]))
export const launcher = id => byId.get(id)
export const held = id => launchers.includes(byId.get(id)) ? byId.get(id) : undefined
