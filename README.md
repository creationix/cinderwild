# Cinderwild

Cinderwild, called Craft until December 2026, is a voxel sandbox and adventure game for browsers and WebXR.

**Returning to development?** Start with the [handoff and prioritized tasks](dev/README.md) in the repository. It includes the two-browser high-drop test.

The [Schematic Workshop](dev/schematics.md) generates and compares buildings with Cinderwild’s renderer. See [how to reproduce the experiments](blog/building-houses/methods.md) and the [agent voting guide](blog/building-houses/agent-voting.md).

Chunk meshing is compiled from Encantis (`libs/mesh.ents`) to `libs/mesh.wasm`. Rebuild it with `sh dev/mesh.sh`, which pins the Encantis version (0.9.6).

Revision serves `master` from the `revision` remote at https://cinderwild.com/ and
https://cinderwild.revision.site/. Stored names and the `craft` seed
keep the old name.

The public page at `/` links to the player lobby at `/app/`. Install
Cinderwild there and wait for **Ready offline** before disconnecting.
Revision caches the game, including the worker, WebAssembly and textures.
Solo play uses local saves. Sign-in, sharing and multiplayer need a connection.
Where immersive VR is available the lobby shows a **VR mode** button. It starts
on in headset browsers and off elsewhere, including Android phones, where VR
means Cardboard. The choice lasts for the tab. With it on, Play requests VR
from its own gesture and falls back to screen controls if refused. Direct game links still work.
On a tablet, typing or moving a mouse puts the touch controls away until the
next touch, and the gamepad guide waits for a gamepad's own button or stick.
Chrome on Android before 144 can't capture the mouse, so its movement turns
the view instead, and pushing against a screen edge keeps turning.

## Graphics

The world is cubes, and `libs/style.js` paints every surface from its place in
the world instead of from pixels. On Beautiful and Cinematic `libs/trim.js`
dresses the cubes near a player, in the terrain worker: tufts of leaves break up
the outline of a tree's crown, and a wandering line runs where two kinds of
ground meet. It only adds to the plain mesh.

Explosions are drawn by `libs/boom-view.js`: a flash, fire that cools into
climbing smoke, dust, a shock wave and sparks. Rock throws dust and ice throws
frost. `libs/booms.js` only keeps their times. Damage stays in `libs/blast.js`.

`libs/graphics.js` has three levels: Classic, Beautiful and Cinematic. A TV, a
headset or a device with four cores or less starts on Classic, the rest on
Beautiful. The Pause menu changes it at once, and `?graphics=classic` picks one
for a visit. On Automatic, two slow stretches in a row step down a level until
the next visit. Hide controls (F1) clears the screen for a picture.
Every outdoor shader fades color
through `air` in `libs/gl.js`, so the ground, water and sky meet without a seam,
and `setAir` beside it hands each one the light, haze and lamps of the moment.
`depths` in `libs/day.js` says how far down the ground, the air and the water
grow dark.
Shaders mark what shines in alpha while `gleam` is on. `libs/glow.js` blurs only
that, before the controls are drawn, so snow and pale fur never bloom.

A television with a small graphics chip (a Mali G31, G52 or G57, a Tegra or a
PowerVR, found by `small` in `libs/graphics.js`) is `lean`: `styled()` in
`libs/style.js` defines `LEAN` in every shader. There the ground draws each
block's own pixels instead of painting them, the air fades once into the mist,
firelight is looked up in a small block of cells around the player, no point
lights the ground, water is the sky's color with the sun
laid across it, flowers are pixels, and the sky keeps the sun and the weather
but has no stars, moon or aurora. On the chips in televisions each of those
cost several milliseconds a frame at 1080p. Such a television starts at
1080p and keeps it while frames come at close to sixty a second. If two slow
stretches in a row say that is too many pixels, it draws 720p, and never
fewer. It starts there for a week, then tries 1080p again. The Pause menu decides both: on any television, Picture goes
round that choice, 1080p and 720p, and whichever is chosen stays; everywhere,
Plain picture turns the plain ground, water, flowers and sky on or off, which
loads the world again. Measure it with the bench app: a WebView with debugging on
and `CraftTV` in its user agent, so the game takes its television path,
opened at a live branch. On any device, `?stats` shows the page's frame
rate and intervals, the game's own share of a frame, and the canvas size, and
`?lean` shows the picture a slow television gets.

`libs/pose.js` works out lean, bank, scarf and lingering embers from where a
player was a moment ago, so friends and spectators see them with nothing extra
sent. `libs/firelight.js` picks the nearest eight fires, lamps, comets and held
flames, or three on Classic, to warm the ground, water and creatures around them.

`libs/far.js` keeps tiles of distant ground around the player, sampled from the
same generator every 4, 8 and then 16 blocks by a worker of its own. A tile's
columns give way one by one as the real ones load, and changed columns keep
their shape after they unload. Grass, moss and leafy tips come from the seed in
`libs/world.js` and leave with the block they grow on.

Each land has a great building of its own (`libs/monuments.js`): a gilded tomb in
the dunes and mesas, a pagoda in the blossom and amber woods, a tree of huts in
the meadow and among the giants, a feast hall in the snows, an arena on the
steppe and by the pillars, a ruined abbey on the moor and a foundry in the
cinders. `tests/monuments.mjs` walks into each and climbs its stairs.

New and rebuilt worlds use layout 4: eleven lands, each a few hundred blocks
across, with lakes, brooks, marshes, uneven ponds, rivers and falls.
`libs/lands.js` lists the lands with their ground, trees and shape, and says
which one a spot is in. `libs/waters.js` lays the water. In the cinder land
magma runs down a volcano with a lake of lava in its crater. The layout is
saved per seed (`libs/world-seed.js`), so every older world keeps its ground.

New worlds since then start at a home, and stand 256 blocks tall, from Y=−96
to Y=159. `libs/relief.js` lifts the country by up to 64 blocks and lays the
seas, `libs/underworld.js` digs the passages and lava rivers and says where the
cities lie, `libs/cities.js` builds them, and `libs/height.js` says how tall a world is. The sea is not kept
cell by cell: `world.still` says where it stands, and it floods any hole that
opens into it, up to its own level. Run `node tests/underworld.mjs` and
`node tests/lakeside.mjs`.

There are four kinds of underground city, each in a cavern with its own rock,
plants, light and building style, beside a lake hall about 150 blocks across:
the city of lamps, the city in the roots, the city of kilns with its fall of
lava, and the city on the ice. Neighboring cities always differ. Run
`node tests/cities.mjs`, or name one kind to test only that. Try the
[rooftop tour](/fly/?village=underground&at=roofs&view=8). Each city draws
from 40 fitted roof maps and four hand-designed landmarks, in two palettes.
`libs/towers.js` uses the workshop’s `surfaceSchematic` to build and furnish
them. `node tests/towers.mjs` climbs every floor. See [how the plans are
made](dev/diffusion/README.md#underground-cities).

Run `node tests/lands.mjs` and `node tests/rivers.mjs`. `node dev/flight.mjs <preview> <folder>` flies out and back,
and reports frame times, memory and any ground left uncovered. `dev/eyes.mjs`
draws the VR page through a stand-in headset, one eye on each half.

`dev/scenes.json` keeps each comparison view's seed, spot, camera, hour and
weather. `dev/shots.mjs` takes them from a preview, or times them with `--time`.

## The Shattered Sky

In Survival, open Quests from Craft or press J. In XR press Y then X.
A new world starts at home, in any of the eleven lands or the four kinds of
underground city: pick one, or have one picked for you (`libs/hearths.js`). You
are a star that fell there. The fox that dug you out follows you, naps at home and
growls when something hunts nearby, and nothing can hurt it (`libs/friend.js`).
Pet it with a pumpkin or a gem in your pack and it fights monsters beside you for
ten minutes. Every third bite throws back all of them around it.
Each home has one thing to do on the first morning and a keepsake in its chest
(`libs/morning.js`), which the first villager you talk to asks about. Monsters keep away from it, and you wake there unless a
village you know is nearer. Older worlds start as they always did.

The story starts where you land. The arrow under your
hearts points to the nearest village, about 120 blocks away. Worlds made
before villages spread out keep their village at X 13, Z 15. Shelter, exploration and
five guardian battles lead to a final encounter after three observatories
are lit. Victory unlocks free Survival flight in that world. Gear can be
toggled in the journal after purchase.

Restoring the sky also wakes three sky tyrants, one at a time: the Storm
Roc, the Cloud Serpent and the Eclipse Wraith. Each hovers at Y 88 above
one of the lit domes, 24 blocks over the build limit, so only a flying
player can reach it. The arrow and Story give its position, and it shows
from 130 blocks away. Fly above a gust, get clear of a dive, sidestep
lightning and stay off the dark ring. The reach is 6.5 blocks in the air.
Each win pays three gems to every Survival player. The third earns the
Stormchaser badge. A world that restored its sky earlier gets them too.

No guardian holds still. At rest it paces its lair, or circles its roost.
In a fight each round it rushes to the player's flank, winds up for about a
second while red marks show where the attack lands, strikes, then either
sags, spent, or keeps circling. Every guardian also leaps onto the spot
where the player stood. It stays within 5 to 6.5 blocks of its lair, and
rounds come up to 30% faster as its health falls. A broken shell stays open
for 3.2 seconds and then takes 2.6 seconds to harden before it can break
again. Health runs from 24 for the Treant to 60 for the Star Eater and the
Eclipse Wraith. `tests/campaign.mjs` plays all nine fights with a player
who walks or flies at normal speed and heeds every warning. That player is
never hit.

Pause has a Monsters button with three levels: Easy, Normal and Hard. In
XR it is the last row of Craft. A
hit from a monster or a guardian costs half as many hearts on Easy and
half as many again on Hard. Every warning and opening lasts 35% longer
on Easy and 25% shorter on Hard. Falls, fire, drowning and blasts cost
the same on all three. The level belongs to the player, so two players
in one world can each have their own, and a monster follows the level
of the player it is after. It is saved with the player, and the last
choice on a device starts its next world. Normal is the game as it was.
Run `node tests/monster-level.mjs`.

The host saves story milestones, lit towers and guardian health per world.
Guests report milestones and attacks. Each player simulates the guardian's
movement and attacks locally, so two players can see it in different
places. Spectators see the shared guardian and health at its lair.
Local profiles keep badges across seeds on the device. Remote character
checkpoints include badges and equipment for that hosted world.
Run `node tests/campaign.mjs` for a scripted progression check.

### Villages and The Hollow Bell

Each land has about one village, near its middle, so they lie some 600 blocks
apart and rarely closer than 300. The first is a short walk from the start. Each has a
paved square, up to sixteen houses and six named residents. Older worlds keep
smaller ones, 100 to 200 blocks apart. Run `node tests/village-spacing.mjs`. Walking into a square adds the
village to Town. In Survival, walk up to the smith in any village.
Aim at them and use either Mine or Use to start The Hollow Bell. Choose
a reply, review the last 16 exchanges with Earlier, or say Goodbye.
Five decisions branch into 32 routes,
with the last decision choosing between extra housing and more trade.
Story keeps the next clue. The sky campaign and building remain available
whatever you decide. Villagers also offer a shared favor. After completing its
objective, report to the named resident for two gems and trust.

Each step asks for a kind of person, and any one of them will do. Smiths
and engineers live in villages. A farmer keeps each windmill, a scout each
watchtower, a keeper each forest lodge, a scholar each mountain lookout
and a delver each deep cave vault. Story and the arrow name the nearest
one. Directions say “here in” the village you are standing in, or give a
distance and coordinates. Cave directions give the entrance and the depth.
Anyone can also hand you a letter for the next village or for someone who
lives alone. Delivering it pays two gems and they offer a reply to carry on.

People talk about a wrecked home, their own or a neighbor's. Losing 30% of its
blocks wrecks it, whatever did it. `libs/homes.js` puts it down to the player
who last acted there within a minute, or to the storm, and keeps who had a
clear view of them. The owner confronts someone they saw, repeats what a
neighbor saw, or asks who did it. You can own up, or build walls and a roof on
the same spot. Run `node tests/homes.mjs`.

A home is abandoned when its person dies or its ground is gone. A village
empties when a blast reaches its square or its last resident dies. Story,
the arrow and any letter then move to the next such place further out.
The starter village of an older world survives blasts in its square.

A world records its layout on the device that made it. Worlds from before
this change keep Hearthvale at spawn, with Bran at the market. Rebuild
world moves a solo world to the open layout. Guests follow the host.

Each speaker’s observation has its own follow-up. Story characters ask for
help until their objective is met, then offer a decision. Change the subject
to ask about work, village life or travel. These branches use local events
and the village’s latest news. There is no model, network dialogue service,
free text or saved transcript.

Town shows what a village needs next. Each delivery earns a gem and counts
towards the next building: the granary after two, the watchtower after
three, the guild hall after three and the star beacon after four. The
watchtower strikes one enemy near the square every three seconds. The
beacon starts a lantern festival, and three more deliveries start another.
Buildings show as floating project lights, so player builds stay untouched.
A favor asks for a delivery, a monster defeated near town or a letter
carried from it. Each village makes a new request when one is kept.

The host tracks up to sixteen villages. One site lookup per half second
rotates among explorers. An outlying cottage 80+ blocks from existing
villages can join the road. The host owns decisions and creatures. As with
crafting, each client manages its own pack. Town data is saved alongside
the campaign and shared when it changes. Older saves keep their buildings
and story, and drop the stores, morale and housing they no longer need.

Run `node tests/town.mjs` and `node tests/tactics.mjs` for story and combat checks.

View in a browser with touch or keyboard+mouse or gamepad controls at `/fly/`.

The screen camera orbits independently with the mouse, right stick or
the right touch stick. Your character turns toward travel or tool use. The camera
softens jumps and follows directly behind the player. Press V or F5, click
the right stick (R3), or tap the camera icon to switch to first person.
Add the first query flag (for example /fly/?first) to start there.
The camera retracts at walls. Building and mining still require a clear
path from the character.

View in a WebXR capable browser (such as Oculus Browser) for an immersive view at `/xr/`.

## Streaming worlds

Open `/fly/?seed=meadow` or `/xr/?seed=meadow` to visit the same terrain.
Play starts a random seed on first use. Continue reopens it and New world rolls another seed. The HUD shows the seed beneath the coordinates. Double-tap Space to toggle flight when available. Hold Space to climb or Shift to descend.

The world extends horizontally and spans 256 layers from Y=−96 to Y=159, or
96 from Y=−32 to Y=63 in older worlds.
A worker meshes the nonempty 16³ chunks with a one-block neighbor border and
transfers the vertices to the renderer. Columns load nearest first within
five columns of the camera. With sustained fast frames this expands to
eight and then twelve columns (eight in XR). Devices reporting four GB
or less or fewer than six logical cores keep five. Add `&view=5` through
`&view=12` to override. GPU buffers retire one column beyond the view
radius and voxels two columns beyond it. Fluid simulation stays local.

After a large impact the worker streams damaged columns nearest first.
Each batch stops at 16 columns or after reaching 4 MiB. The renderer checks
a two-millisecond upload budget between columns. Guests preview nearby
terrain on landing. Collision changes when the host confirms the impact,
and the preview expires after 1.5 seconds without confirmation.

Nearby terrain receives sunlight shadows from solid scenery, players and
mobs. One depth map serves both XR eyes. Low uses 512² at up to 9 Hz and
high uses 1024² at up to 20 Hz. Beyond it, a wide map (1024² or 2048²) covers
288 blocks each way, so shade never ends at a line that follows a flying
player. It is redrawn about twice a second, or once on low, an eighth at a
time. XR leaves it out. The extra draw passes stop at night.
Devices reporting four or fewer logical cores or at most 4 GB start with
shadows off. XR defaults to low when enabled. Try `&shadows=off`,
`&shadows=low` or `&shadows=high` to override.

### Feedback

Pause → Send feedback, or Send feedback in the lobby, sends answers
to pick and a rating of one to five stars to Tim’s inbox through Revision’s
`/_revision/feedback.js`. Cinderwild keeps no table of its own. The offline
package posts the same request to cinderwild.com and needs a
connection. After the sky is restored, a Rate Cinderwild button shows for a
minute once the fireworks end. There is no text box,
because children play this. Written feedback goes through
https://testers.revision.site/. The lobby shows Tim’s answers the next time
it opens, until the player taps OK. Headsets have no form yet.
Run `node tests/player-notes.mjs` for the offline request.

### Play data

Each session sends Tim a short summary to fix and balance the game: how
long it ran, quest progress with the time of each step, every guardian
fight (tries, length, hits landed and taken), deaths and their cause, the
frame rate, the screen size, the kinds of input used, the monster level,
places found and lost, and page errors. It holds no name, account or typed text. A typed
seed is sent as "custom". `libs/play-log.js` builds it and sends it when
the page hides and every two minutes, to the `submit_play` entry
(`_server/plays.ver`). The `plays` query reads it, for the owner only:
`node agent.mjs --call craft plays '{"after": 0}'`, then again with the last
row's `updated`.

Sharing is on by default on the website and off in the apps until the
player says yes. An app installed by hand asks once on its menu, with Share
and No thanks. A store build only has the switch, Share play data, in the
pause menu, the lobby and the offline menu. The wrappers add `CraftTest` to
the user agent when installed by hand (iOS: a provisioning profile or a
sandbox receipt; Android: no installer, or the system's).
`CRAFT_VERSION=<commit> bun native/pack.js` stamps the package's version.
Summaries older than 60 days are deleted as new ones arrive.
`privacy.md` is the policy at `/privacy`, and `native/pack.js` puts the same
text in the apps. Change it in the same commit as what's sent.
Run `node tests/play-log.mjs`.

### Exploring the landscape

The seed shapes the forests, open plains, flower meadows and mountain
ridges. Spawn has a patch of dense woods to the west, a
flower meadow to the south and a rocky ridge to the northwest.
Flowers are decorative and do not block movement. Snow, basalt, sand,
fir foliage and crystal blocks are also in the building palette.

Look for a timber arch with two cyan crystals. The stairs lead into
winding passages that change with the seed. Mark forks with blocks as you
go. Some spurs end in bare rock, others open into chambers with ore or
lava. Explore far branches for gold-trimmed chests. Each yields copper
and a gem in Survival and stays empty until a rebuild or new world.

Rare deep junctions open into vaulted halls roughly 40–50 blocks wide. On seed `craft`, enter at X −327, Z 7 and explore toward X −312, Y −28, Z 23.
Climb the limestone ridge to the split gallery above the waterfall. Look for
the shrine at X −327, Y −12, Z 5 and exit at X −304, Z −38. A second entrance
only appears where there is a clear route to a dry surface.

Forests, meadows and mountain ranges grow broader beyond the village.
On seed `craft`, look for giant firs near (−198, 130) and a high snowy
ridge near (−152, −152). Large landmarks are at least 210 blocks apart. Head east to the castle
gate (361, 26) or south to the copper-domed library (21, 366). Walk into the wooden Step blocks inside each tower to follow its
spiral to the rooftop chest. Watchtowers and castle turrets have TNT on
the roof. Some cottages store it inside. The library treasure is at the far
end of the blue carpet. Face uphill to place a Step block in your own build.
Each block has two half-height treads you can climb without jumping.

Lone buildings stand in loose groups, with open country between them. Some
cottages outside the village give way to local buildings with treasure.
On seed `craft` visit the windmill at (127, 21), the copper observatory at
(−122, −58), the snow-roofed chalet at (102, −41) or the raised forest
lodge at (−109, 5). Look for the entrance on the downhill side. Observatories
are at least 224 blocks apart. Some ranges have none.

For the rare target tower fly west to X=−368, Z=25. Its roof is at Y=58.
Hover over the gold center with your feet at Y=91 or higher and double-tap
Jump to stop flying. A direct hit from 32 blocks reaches the first fuse.
The charges are five blocks apart so the chain travels down the tower.

## Player movement

Survival reach is five blocks from your eyes for mining, placement and interactions. Creative reach is 24 blocks.

Use WASD to move and Ctrl to sprint. Press F or choose Fullscreen
from the pause menu to enter game fullscreen. In supported browsers
Cinderwild then captures W so Ctrl+W can sprint without closing the tab.
Exit fullscreen to restore the browser shortcut. Press Space to jump or hold Shift to
sneak along ledges. Double-tap Space to toggle flight when available.
In flight, hold Space to rise or Shift to descend. All movement respects solid
blocks, including glass and foliage. Unloaded columns block movement until
their meshes arrive.

In XR, use the left thumbstick to walk relative to your view, click it to
toggle running, flick the right stick to snap turn 30°, press A to jump
and hold B to sneak. When flight is available, double-tap A to switch it
on or off. Hold A to rise or B to descend in flight. Your gloves follow the controllers and your legs animate from travel. Physical steps
also collide with the terrain. Gravity acts on the virtual floor, so crouching
still changes your eye height.

## Standard gamepads on screen

Press a controller button to let the browser detect it. The on-screen guide
shows the available actions and lights up as you use them. Use the left stick
to move and the right stick to look. Click the left stick (L3) to toggle
running or flight boost. A (Cross) jumps. Hold B (Circle) to sneak and
stay on ledges. Double-tap A to toggle flight when available. While
flying, hold A to ascend or B to descend.

When a new version is out, press Start and choose Update now. The game
reloads where you left off.

## Destruction Playground

Open `/fly/` or `/xr/`. New games and Rebuild start in **Survival**.
Open the crafting menu with C, the mode button, gamepad X or XR Y.
Select the mode row to switch. Survival starts without flight. Walk over mined
blocks to collect them, then choose materials from your pack.
Craft TNT with a cord, three sand and one crystal. Creative has unlimited building
supplies, flight and quarter damage. Up to 320 TNT charges can be present
at once, including starter charges.

In Survival, hold Mine on one block. Releasing or changing targets cancels
the swing. Breaking uses material hardness, a 20 Hz tick and tool speeds
adapted from [Minecraft breaking](https://minecraft.wiki/w/Breaking).
Select a tool in the hotbar to use it. Fire and empty slots mine by hand. Stone and ore require a
pickaxe for drops. Underwater and airborne penalties each multiply time
by five. Creative keeps tap mining at 0.3 seconds or 0.15 with a pickaxe.

Mine an unlit TNT crate to remove it and recover it in Survival.
Place or stack unlit TNT, then use Fire on a red crate to start
a chain reaction. Nearby crates fly outward, bounce off terrain and explode
after 1.2 seconds. Blasts remove blocks within four blocks. TNT between
four and five blocks away lights in place. The bottom layer stays intact.
Each building block destroyed by TNT or a landing blast has a one-in-three chance to drop.
Walk over the little stacks in Survival to collect them within 30 seconds.
The loot magnet works too. In co-op the closest eligible player gets the stack.
After First steps, buy Comet Boots at a village market for three crystals
and three gems. Double-tap Jump to fly for one gem per takeoff. Flight is
free in Creative and after restoring the sky. Release climb to hover or
double-tap Jump again to dive. The boots prevent landing damage without
reducing the crater. Earn Comet strike by dropping at least 32 blocks
onto the gold center of a target tower in Survival.

Creative flight gathers speed while it holds a course, so the high sky
isn't a long wait. It flies at 12 blocks a second for the first second,
then gains 6 more each second up to 60, or 72 with boost. A turn bends the
motion and keeps most of the speed. Letting go coasts for about three seconds
from top speed, and pushing back brakes harder. Below the plain pace flight
stops at once, for careful building. Leaving flight in midair falls onward.
Survival flight has no build-up, and the headset has no momentum either.

Meeting a wall, the ground or a ceiling faster than 26 blocks a second blasts
a crater, with the damage of a fall that ends at the same speed. Only speed
straight into the surface counts, so a graze is harmless. Water has nothing to
hit. Run `node tests/cruise.mjs`.

Flight faster than 26 blocks a second trails comet fire, as a fall of
100 blocks does. A plain boost stays dark and a gathered cruise burns.
The fire streams away from the motion: it starts at the head and runs
down past the boots in a climb, and runs out behind in level flight.
Other players see it too. Run `node tests/comet.mjs`.
In Survival, drops up to three blocks are safe. Four blocks cost half a
heart, five cost one, thirteen cost two and twenty-five cost three. From 18 blocks
the landing blasts a crater, so running down a cave stair never does.
Falls crack the surviving rim of the crater. Stone and masonry become
cobblestone, basalt becomes stone and grass becomes dirt. TNT skips this step.
The crater is wider from 32 blocks. Free fall keeps accelerating.
Beyond 32 blocks, doubling the drop adds six blocks to the radius, with
no hard cap. A 128-block fall blasts a radius of 15. The HUD shows your
feet's X, Y (height) and Z below the hearts. On seed `craft`, drop from
X −122, Y 164, Z −58 to take out the observatory.
A blast hurts by how close and how big it is. TNT costs five hearts beside
it, one and a half at four blocks and nothing past five. A bigger one reaches further and
hits harder, and creatures take more of it, but villagers only run.
A blast also throws you away from it, from up to eight blocks off for TNT and
farther for a bigger one, in Creative and behind a shield too. One underfoot
throws you up. Flyers and swimmers are shoved and drift to rest. Landing from
a throw costs a heart at most. Run `node tests/thrown.mjs`.
Landing blasts hurt monsters and nearby players, ignite wood and set off
TNT. The jumper takes fall damage only. Water cushions falls. A ready shield or
temporary immunity can save your hearts while the ground still explodes.
Craters turn green again but never fill in. After 12 seconds without another
blast nearby, the land's own grass creeps over the bare dirt and rock from the rim, flowers
open and a few saplings grow into trees within half a minute of sprouting. From Y 24 up
snow covers the ground instead, and moon grass grows in the glowing forest beyond the lakes.
A TNT crater takes under two minutes, a 14-block one about six. A block
of leaves set on grass in a crater grows into a tree too. Blocks people placed
stay as they are, and nothing grows under a roof. `libs/regrow.js` runs on the
host, near the host, and changes one chunk at a time. New flowers follow from
the regrown grass, so nothing more is sent or saved. Run `node tests/regrow.mjs`.
The Playground saves buildings, mined blocks, craters and fluid sources
automatically in this browser for each seed, shared between screen and XR.
Each TNT or landing crater saves its center and radius once. Later block edits
record which blast they follow. On reload the terrain worker restores
each column in order, without generating new loot or debris. The host
sends joining players the same compact sequence.
Builds, inventory and position use IndexedDB. Existing local saves move when opened, after the database write succeeds. Rebuild erases this seed's solo save. Clearing site data removes local builds.
The game saves your position, velocity, flight, view, hotbar, health, burn
and breath timers, time of day, mode, collected blocks, gems and equipped
gear. When a signed-in or paired player joins someone else's Playground,
Cinderwild saves their character and inventory together on Revision every 1.5
seconds when changed, and on leaving. Choose the same player and join that
host's world to resume on another device. Only the most recent session can
save that character in that world. The host's builds stay on the host device.
Loose drops, lit or placed TNT, world flames and creatures are temporary.

Scroll the mouse wheel to cycle through all nine hotbar items.
Keys 1–8 select configurable slots. Key 9 selects Fire. In Survival,
collected blocks and TNT stack in place or fill the first empty slot.
If the bar is full, open your pack with E to swap an item into the active slot.
Tap a selected slot again or press E to choose a tool or block. Each slot remembers its choice. Right-click or tap a face to add a block there. The outline shows
where it will go. The bottom rests against the clicked face, so clicking
a wall mounts a barrel sideways. Furnaces and benches turn toward the camera
in quarter turns around that face. Stack walls, add glass windows, then fly up to lay a roof.
Use Mine to remove mistakes. New wood can catch fire.

- Mouse — click once to capture or press M. Press M again to release the
  cursor without pausing. In free cursor mode drag to look and click to
  aim at a block. The mouse button below the camera shows the current
  state. Inventory, crafting and pause restore your previous mode.
  Left-click mines with any item selected. Right-click uses the selected
  tool or places a block. Middle-click picks a matching block. Q drops a
  block from inventory or a free copy in Creative. Press E for
  inventory and Esc to pause or resume. In menus, Esc backs out one step.
  Canceling a rebuild returns to pause without erasing anything.
  If the browser blocks mouse capture, drag to look and aim with the cursor.
- Touch — use the left half to move and the right half to aim. The sticks
  appear under your thumbs. Tap a block
  to use the selected item, or tap an enemy to attack it. Hold on a block to mine.
  Sliding off the block cancels mining. Push a little to sneak, farther to walk,
  or past the dashed ring to sprint. Tap Sneak to lock or unlock crouching.
  Double-tap Jump or Rise in Creative to change flight. Hold Rise or
  Lower and slide the finger off the button to boost straight up or down. Tap Pause for
  the lobby or to rebuild.
- Gamepad — aim with the right stick. LB/RB (L1/R1) cycle through all nine
  hotbar items. RT (R2) mines regardless of selection. LT (L2) uses the
  selected tool or places a block. Y (Triangle) opens the
  pack. LB/RB choose the destination slot while the pack is open.
  Navigate menus with the D-pad or left stick, press A to confirm or B
  to close. Start opens pause. Hold View (Share) for 1.2 seconds to
  open the rebuild confirmation.
- XR — aim with the right hand. Right trigger mines or attacks. Right grip
  uses the selected item. Left trigger cycles forward through TNT, Fire and
  all building materials. Left grip cycles backward. Press X to copy the
  targeted block. Hold the right stick button for 1.2 seconds to rebuild.
  Look at the left controller for health, air, coordinates, the selected
  item and room code. Both eyes see the same hand-directed panel at a
  virtual depth of 1.8 m. Menus and dialogue stay independent of the hand.
  Press Y then right grip for Pack. Right grip changes group, the left
  stick navigates and the right trigger equips. X returns to Craft.
  In Craft, confirm a missing part to open its recipe. Making it returns
  to the recipe that needed it.

The Fire tool (9, gamepad LT with Fire selected or XR right grip with Fire selected) ignites wood, leaves and TNT.
Fire melts snow and ice into a block of water each.
A flame on another nonflammable surface lasts one second without damaging the
block. Touching the flame or a burning block ignites players and mobs.
Wood fires spread to blocks sharing a face every 0.75 seconds. Burning wood
lights touching TNT and burns away after about 3.5 seconds. Mining removes
the burning block. Blasts can start new fires just outside the crater.


### Water and lava

Craft a bucket with one cord and three copper, then choose it in your pack.
Use it on a source, then use the filled bucket on a face to pour.
Creative also has free buckets, unlimited Water and Lava, and direct source
mining. In Survival mining passes through fluids to the solid surface.

Water is a real amount. A bucket holds one block of it, and connected water
is one pool with one smooth surface. Break a pond's bank and it rushes out
through the gap, pulling swimmers along, until the pond and whatever it fills
are level. Water finds its way underground and up the other side too.
Building in a pool pushes water aside. Puddles up to a quarter of a block
deep dry up. Rain slowly refills drained ponds to their old level and leaves
small lakes in the bottom of craters, both below Y 24. TNT and landing craters
throw the water they catch into the air. It lands as real water, and the rest
pours in. Dives and blasts send rings across the surface that push swimmers.
`libs/splash.js` runs both. Run `node tests/splash.mjs`.

Rivers are fed by springs in their beds, and carry off whatever rises above
their own level. Break a bank and the river floods the hole, runs low, then
recovers. Dig out the ground under every spring that feeds a stretch, or build
over them, and it runs dry until one is put back. A generator lists a column's
river slots separately for this. An untouched river costs nothing, and its falls
are only for show. Run `node tests/springs.mjs`.

`libs/liquids.js` counts eight units to a block. A pool at rest costs nothing.
A disturbed one moves units from its highest water to the lowest place it
reaches, a limited number each tick. Saves and guests get the amount in each
changed cell. Run `node tests/pools.mjs`.

Lava is a real amount too, but thick. It creeps downhill in tongues, stands in
a mound on level ground, and once it stops for 15 to 24 seconds it hardens to
glowing magma, then to basalt a minute or so later. So every flow builds land.
A full pool with walls on every side stays molten for good. Dark plates of crust
grow over it as it cools, and it lights what is near it. Wading in it is slow, and
jumping climbs out. Where it meets water it turns to basalt in a burst of steam
that lifts anyone in it. Lakes of forty blocks or more well up again after they
are drained, up to a limit. TNT takes out the lava in its reach and spatters
the rest about. `libs/lava.js` runs it on the host. Lava placed before this
counts as one full block. Run `node tests/lava.mjs`.

Volcanoes erupt for about half a minute every eleven minutes, after a warning.
They throw lava bombs that dig in and burn, and lava breaks out on one side
below the rim. TNT in the crater sets one off at once. The clock decides, so
guests feel it too, but only the host throws anything, and only while the
crater is loaded. `libs/volcano.js` runs it.

Water touching wood puts out flames and protects the wet block. Lava lights
wood and TNT. Lava sets players and mobs on fire.
Water puts them out immediately. Burning continues for 3.4 seconds after
leaving lava or fire. The first damage tick comes after 0.65 seconds, then every
1.5 seconds. Currents push players and mobs downhill. Water moves them
faster than lava. Falling streams push down.

Playground ponds have stepped banks and centers up to four blocks deep.
The nearest pond is east of spawn around x=21, z=21.
When your eyes go underwater you have ten seconds of air. After that,
you lose hearts until you surface. Hold Space, A or the upward touch
control to swim toward the surface. Breathing air refills the meter.

### Beyond the glowing lakes

About a third of the ponds glow at night, always including the one near
where you start, at X −9, Z −7. Run out of air in one while it glows and you
wake somewhere else instead of losing hearts. It is always night there. The
only ways back are to drown in one of its pools, which returns you to the
shore you left, or to die, which returns you to the cottage. By day a glowing
pond is only a pond.

Five lands blend into each other, each about 140 blocks across, with its own
ground, plants, sky and creatures:

| Land | What grows there | Friendly | Hostile |
| --- | --- | --- | --- |
| The glowing forest | Giant mushrooms, moonwood | Moth | Sporeling: splits in two when beaten |
| The singing spires | Leaning violet needles on terraces | Stilt, moth | Shardback: small hits glance off until it opens |
| The cinder waste | Lava lakes, vents, basalt columns | Newt | Cinderling: lava can't hurt it, and it bursts into stinging sparks |
| The hushed peaks | Ice spikes, snowy pines | Puff | Howler: its breath throws you back |
| The dry reef | Coral in every color | Crab, stilt | Drifter: floats over walls and water |

**Nothing explodes there.** Magic from home doesn't obey its owner. TNT, a
long fall or a crash at comet speed makes flowers and a shape of light
instead of a crater, falls don't hurt, and the ground throws you back up.
Every launcher but the bow casts something harmless: butterflies, paper
lanterns, sparks, koi that swim through the air, flowers or a fizzle. The
heavy ones shoot a koi. None of it uses up shots. Creatures close by float
for three seconds in a daze, unhurt, so swords and bows do the
fighting. `libs/wonders.js` draws it all. Run `node tests/wonders.mjs`.

The caves are as deep as those at home, timbered in moonwood, with growth
from the land above. A stalker down there stands still while anyone looks at
it and runs at you when nobody does. Most pools in the cinder waste are lava
and don't lead home. Look for a chest between four crystals.

This is all part of the same world, two million blocks east, so saves,
building and shared games work there. The coordinates on screen leave that
distance out. `libs/realm-place.js` says where it is, `libs/realm-biomes.js`
lays out the lands, `libs/realm.js` grows them, `libs/realm-mobs.js` holds the
creatures and `libs/dream.js` moves players. Run `node tests/realm.mjs` and
`node tests/realm-life.mjs`.

### Liquid limits

The simulation processes a bounded queue per liquid and caps active liquid
at 3,072 cells. Unloaded terrain keeps its water as it was until it streams back.


### Villages and clock

Older worlds have ten wooden cottages around the starter meadow. A day lasts 12 real
minutes (two game minutes per second of play), starting at 08:00. Use
/fly/?hour=17.9 for a sunset in three seconds or /xr/?hour=21
for immediate night. Shared worlds follow the host's clock.

The moon takes 28 days to go round, about five and a half hours of play.
It falls a little further behind the sun each day, and is lit on the side
that faces the sun. A new world's first midnight has a full moon opposite
the sun. A week later a half moon rises at midnight, after two weeks the
new moon rides unseen beside the sun, and a young crescent then hangs in
the evening sky. By day the moon is pale. The saved clock and the host's
clock carry the moon's age. The `hour` option always starts at a full
moon. Night light on the ground does not change with the moon.

From 06:00 direct sunlight sets monsters on fire. In shade the flames
burn for up to 3.4 more seconds. Water puts them out immediately. At 18:00 friendly creatures walk away and disappear once
out of view. Monsters start spawning while they leave. Co-op stays peaceful.

### Weather

The seed and the clock decide the weather, so everyone in a shared world
sees the same sky without extra messages. It repeats every 28 days. Days
here are game days of 12 real minutes.

Weather is local. Each spell is a front about 500 blocks across that drifts
over the land, so flying out from under one brings back a clear sky, and
players far apart have different weather. From outside, a front is a dark bank
low on that side of the sky. The times below are for the land around the
start. Every other region has a calendar of its own.

- **Rain** comes every 3 to 5 days for about four minutes. The sky darkens,
  puddles spread in dips and over level ground, and ponds and rivers rise a
  little over their banks. It takes 45 seconds to soak the ground and a bit
  over a minute to drain. This water is only for show, so it never floods a
  build or carries anybody off. From Y 24 up the
  ground turns to snow and ponds to ice, and stays that way. Rain puts out
  fire under open sky or trees, but not lava. No animal or monster appears until it
  clears.
- **Thunderstorms** come every 4 to 6 days. They do what rain does under a
  darker sky, but monsters come out, even by day. A strike on bare stone
  leaves a crystal. On soil it may wake storm wraiths or, rarely, leave a
  treasure chest. Lightning keeps at least seven blocks from players.
- **The land decides what falls.** The same front changes as it crosses a
  border. Over the white reach it brings snow, or a blizzard, and water freezes
  at any height. Over the dunes and the red mesas it is blowing dust, or a dust
  storm, whose lightning turns sand to glass. Over the cinder land ash and
  embers drift down. Dust and ash leave no puddles and put out no fires.
  Blizzards and dust storms hide what is far off and push anyone in the open,
  but not under a roof, and a blizzard has no lightning. From outside, the bank
  on the horizon takes the color of what is in it. Worlds from before the lands
  have rain everywhere. `libs/climate.js` holds the table.
- **Anything cut off from the ground falls.** Trees and towers tip over
  whole, away from the last block that held them or into the hole a blast left.
  Squat houses drop as they stand. What survives turns back into real blocks: a
  trunk on its side, or a ruin. On flat ground a tower keeps about 70% of its
  blocks and dents the turf, which greens over like a crater. Uneven ground
  breaks more of it, and glass and leaves mostly shatter. Half of what breaks
  can be picked up. It costs a player underneath two hearts and kills most
  monsters. A chest rides down, never breaks and is
  solid again where it lands. Pieces over 11,000 blocks count as ground, as do
  hills over 1,500, and never fall.
  `libs/ruins.js` decides how a piece lands. Run `node tests/ruins.mjs`.
  This is checked where a block has just been removed. Bits of up to 120 blocks
  left in the air near a player also come down by themselves, and so does
  loose TNT. Anything placed by hand may float, and a larger build that already
  floats stays until someone digs into it.
- **Tornadoes** come only in a storm. Once five days have passed since the
  last one, the next storm brings one for about 75 seconds. It crosses the
  ground in a random direction, rips up trees and buildings, and lifts
  monsters, animals and people before it throws them far in a high arc. Whole
  pieces of trees and houses circle the funnel, then fly off, explode where
  they land and leave some of their blocks to pick up. A
  player is caught from ten blocks away, flying or not, and thrown about a
  hundred blocks. That landing blasts a crater but costs
  one heart at most, and so does hitting something on the way. The wind leaves ground, rock and chests
  alone, but lightning strikes around it with small explosions, and those
  fires hold out against the rain for a while. Take cover under a roof or
  below ground. Trees don't count. The sky turns green and the tornado
  howls like a distant freight train, louder as it nears and muffled indoors.
  Both start and end with the funnel: anywhere they reach, about 230 blocks,
  it is drawn, however thick the haze, and the display points to it. The funnel (`libs/twister-view.js`) reaches down out of
  the cloud, carries planks and whole trees, and thins to a rope as it dies.
  `libs/twister.js` holds its shape, and only its looks: the wind's reach is in
  `libs/weather.js`.

The display counts down the last minute before rain or a storm and the last
30 seconds before a tornado. Storms and tornadoes chime as well.

Creative can set the weather in the crafting menu: Natural, Clear, Rain,
Thunderstorm or Tornado. It covers the land around whoever
sets it, for everyone in a shared world, and stays there. Clear applies
everywhere. The forecast returns when that player leaves or switches to
Survival. Open /fly/?weather=clear, `rain`, `storm` or `tornado` to start that
way.

Ponds and springs at Y 24 and up freeze within 15 to 30 seconds in any weather,
so melted ice comes back. Glowing lakes stay open. With reduced motion set,
lightning doesn't light up the sky. The lands beyond the lakes have no weather.
`libs/forecast.js` is the calendar, `libs/climate.js` what it brings where, `libs/weather.js` runs it on the host and
`libs/weather-view.js` draws it. `libs/weather-audio.js` makes the rain and
the howl. `libs/puddles.js` is the water it leaves standing. Run
`node tests/weather.mjs` and `node tests/puddles.mjs`.

### Animals

During daylight, look for foxes away from spawn. Each 96×96 region
has at most one candidate area. Pet a fox and follow the gold sparks.
It waits if you fall behind. Dig through four to seven blocks under the X.
The trail lasts a minute or until someone mines the chest. In Survival,
mine your marked chest during the trail for a coil and a gem.
Each player has their own fox and trail in co-op. The treasure is shared.

Pigs, sheep and chickens wander near the cottage and spawn on exposed
grass and dirt as you explore. Aim at one and use Mine to pet it. It hops
and shows a heart, restoring up to half a heart once per animal per minute. Release before
petting again. Select Grass in the building palette to lead nearby
animals, then switch items to let them wander. They flee nearby blasts
without taking damage. Animals are temporary and repopulate as you travel.
The playground draws up to 14 friendly creatures and five hostiles
in one instanced batch per view.

During the day look for straw hats in a village square or at the door of
a lonely mill, tower, lodge or lookout. Name tags show each person’s name
and trade. The delver stays in the cave at night. Aim at a villager
and use Mine or Use to talk and recover up to half a heart. Villagers share a
one-minute healing cooldown.
How they talk depends on the land they live in, and each kind of underground
city has ways of its own (`libs/manners.js`).

Wreck three homes in one village and its people come after you with swords and
bows, in Creative too. They have 30 health, hit for two hearts, and leave other
players alone. Build homes back on the same spots until fewer than three are
wrecked and they make peace. Blow up the square without that and they leave.

### Combat and gems

In Creative, enemies leave you alone unless you hit them or wreck a village. Only the
creature you hurt gets angry. Anger lasts across mode changes until
the mob dies or unloads. In Survival, enemies attack on sight and
angry ones chase faster, pursue farther and recover sooner between attacks.
An orange ! means the enemy has committed to an attack. A rested sword
strike in the last 260 ms of a windup parries it. Strike a winding-up
bandit from behind or interrupt an archer or shaman from any angle.
Sidestep a shot, build cover, or lure another enemy across its path.
Shamans heal allies and can summon a hopper. Injured bandits flee
before they attack again.
Step outside a hopper’s landing ring, sidestep a ram or snapper, or
back out of a bandit’s sword arc. Snappers stop chasing on dry land.

Use Mine to attack. Let go during the warning. If the enemy misses, a
green target marks a 1.4-second opening. Your first swing deals triple
damage if you have rested for at least 0.65 seconds since your last swing.
A sword doubles damage, so one counter can defeat a hopper or snapper.
Bandits have eight health and rams have ten. Blasts can interrupt attacks.

Red Ember beetles brace up close with a 2.1-second fuse. Blue Streak
beetles mark a lane, rush straight ahead and light a 1.65-second fuse.
Get outside the four-block ring, soak the beetle in water or strike the
green latch from behind. Disarming opens a counter window. A beetle
that explodes leaves no gem, but its blast triggers TNT and drops blocks.

Each enemy you defeat has a 35% chance to drop loot. A ram has a 12% chance of a
cache with two gems, included in that 35%. Other drops are a single gem.
Walk over a gem to restore one missing heart. After losing all five hearts,
you return to the cottage with five seconds of protection. Your buildings
and gem count survive. Reloading resumes where you left off.


Lost hearts darken the edges of the view. Taking damage or standing near
an explosion briefly shakes the screen. XR and reduced-motion displays
keep the camera steady. Supported controllers also vibrate on impacts.
TNT hits directly, even without fire. In Survival it costs three hearts
within 1.5 blocks, two within three blocks and one out to four blocks.
The closest simultaneous blast counts. Shields and hit immunity still apply.

### Gear and crafting

Mine logs or planks for wood and stone or cobblestone for stone. Walk over
gems from defeated enemies to collect them. Rams sometimes drop a gold chest.
Survival chests and ram caches give copper and a gem. Copper and patina
from roofs count as copper, as do copper blocks in cave floors. Mine blue
crystals underground. Leaves, fir and hay count as fiber. For a first pickaxe,
gather five wood and three fiber, then craft cord, a handle and the pickaxe.
Components stay in the pack between sessions. Creative keeps unlimited
building and tools, with the shield costing three stone and one gem and
the magnet costing two gems.

Open Craft with C, the on-screen mode button or gamepad X (Square).
Choose a recipe by clicking or tapping it. On gamepad use the D-pad and
A (Cross) to craft, B (Circle) to close. In VR, press Y to open or close
crafting, use left trigger/grip to choose and the right trigger to craft.

| Gear | Survival cost | Effect |
|---|---|---|
| Cord | 3 fiber | Bind handles, buckets, shears and TNT |
| Handle | 1 cord and 2 wood | Make a handled tool |
| Coil | 2 copper and 1 crystal | Power shields or magnets |
| Pickaxe | 1 handle + 3 wood | Harvest stone and metals |
| Axe | 1 handle + 4 stone | Cut wood twice as fast |
| Shovel | 1 handle + 2 wood | Dig soil twice as fast |
| Shears | 1 cord + 2 copper | Cut leaves and fabric five times faster |
| Bucket | 1 cord + 3 copper | Move a liquid source |
| TNT | 1 cord + 3 sand + 1 crystal | Place an explosive charge |
| Stone sword | 1 handle + 5 stone + 1 copper | Deal two damage per hit |
| Gem shield | 1 coil + 6 stone + 3 gems | Block a hit every seven seconds |
| Loot magnet | 2 coils + 4 gems | Collect gems and chests within five blocks |

Shield and magnet are passive. Select a pickaxe, sword, axe, shovel or
shears from your pack and assign it to a slot. In Survival, the number
on the tool counts down from 64. Each completed block or successful
attack costs one use. Craft a replacement after the tool breaks.
Creative tools last indefinitely. Supplies and gear survive respawning.
Rebuilding clears them.

### Launchers

Bows, cannons, wands and staffs each throw something you can watch fly.
In Survival craft them like any other tool. Each holds a number of shots,
then breaks. In Creative they come first in the pack and never run out.
Mine or use shoots, and holding it keeps shooting. A press on somebody
friendly talks to them or pets them instead, unless you were already firing.
A shot at a distance still flies past the fox, so it can fight beside you.

| Launcher | Survival cost | Shots | Range | Effect |
|---|---|---|---|---|
| Bow | 2 cords + 3 wood | 48 | 144 | Arrows arc far and break glass, ice and leaves |
| Fire crossbow | 2 cords + 1 handle + 1 copper | 32 | 132 | Burning bolts set what they hit on fire |
| Hand cannon | 1 handle + 4 copper + 2 sand | 20 | 120 | Heavy balls blast rock and dirt apart |
| Rocket launcher | 1 coil + 5 copper + 4 sand + 1 gem | 10 | 180 | A huge fiery blast. Stand well back |
| Mud mortar | 2 copper + 3 wood + 2 sand | 24 | 96 | Lobs a mound of dirt for walls and bridges |
| Drill gun | 1 handle + 1 coil + 4 copper | 24 | 108 | Bores a tunnel ten blocks deep |
| Fireball wand | 1 handle + 2 crystals + 1 gem | 24 | 288 | Bursts into flames and burns what is near |
| Magic missile | 1 handle + 2 crystals + 2 gems | 32 | 288 | Flies straight and chases monsters |
| Frost wand | 1 handle + 3 crystals | 32 | 288 | Freezes water, lava, fire and monsters |
| Blizzard staff | 1 handle + 1 coil + 3 crystals + 1 gem | 14 | 288 | A big ice blast that leaves a frozen crater |
| Lava staff | 1 handle + 1 coil + 2 copper + 4 stone | 12 | 240 | Pours three blocks of lava that creep downhill and cool to rock |
| Water staff | 1 handle + 2 crystals + 3 fiber | 16 | 240 | Drops three blocks of water where it lands |
| Gust wand | 1 handle + 6 fiber + 1 gem | 32 | 225 | Throws monsters. Aim at your feet to leap |
| Rainbow wand | 1 handle + 1 crystal + 2 gems | 40 | 288 | Paints the world in stripes of color |
| Tree wand | 1 handle + 4 fiber + 4 wood | 16 | 240 | Grows a tree that suits the land where it lands, or a branch from a wall, trunk or ceiling |
| Meteor staff | 1 handle + 2 coils + 3 crystals + 4 gems | 6 | 336 | Calls a meteor down from the sky on what it touches, or on whatever is above that |

Cannonballs, arrows and thrown liquids arc. Pure magic flies straight. Wands and
staffs reach much further than cannons. Shots fade at the end of their range, in blocks. They count against guardian
shells: fire as Fire, water and ice as Water, drills and rock as Pickaxe.

In a shared world the shooter's device decides what a shot hits and the
host applies it, so everyone sees the same change. Explosions change the
ground at any distance. Far hills show the crater once you come closer. Water,
lava, fire and frost that land more than about 96 blocks from the host wait
until the host comes near. Other magic only waits on ground that isn't drawn yet. Add a launcher
as one row in `libs/launchers.js`. `libs/volley.js` flies them and
`libs/volley-view.js` draws them. Run `node tests/launchers.mjs`.

### Sound credits

The compressed sound bank uses trimmed, level-adjusted CC0 clips by Kenney
from [Impact Sounds](https://kenney.nl/assets/impact-sounds),
[RPG Audio](https://kenney.nl/assets/rpg-audio) and
[Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds), via the
[Open Game SFX Index](https://github.com/Mcamento8/open-game-sfx-index).

## Profiles and live games

Sign in with Revision on a phone or laptop. On a TV, a tablet or anything
else that can't sign in, choose **Sign in with a phone** in the lobby. It
shows a code: scan it with a signed-in phone, or type it at
app.revision.studio/devices/approve, and approve the device as a guest.
Cinderwild lets guest devices in (`"guests": true` in `revision-config.json`).

A guest device plays as the account and manages nothing. It can select,
rename and dress the account's players, host, play, watch and carry a
character between hosted worlds. Adding a player needs a device signed in
to the account. Devices and friends are managed on app.revision.studio,
under Devices and Friends, which the lobby links to (inside the apps and on
a TV it shows the address to open on a phone). A guest lasts 30 days after
it was last used, or until it's removed there. An already open room or a
shared room code continues to work until the host closes that room.

On a fully signed-in device, under Switch player,
choose Add player to create a profile or select an existing player. Each
tab remembers who is playing. On a new device, accounts with several
players open the picker. New tabs start with the device’s last choice.
Choose Edit avatar to change a nickname, jacket, trim, headwear or backpack.
An account new to Cinderwild starts with Pip, Sol and Kit.

For a family game, start a Playground on one device. On the others, select
different players and choose Play or Watch beside the host under Family & friends.
Names and outfits follow the account. Signed-in players, guest devices included, can resume
a character on another device by selecting that player and rejoining the same
hosted world. Signed-out guest progress stays on the device. The host provides
the shared world. Offline-only games stay local. Online family discovery works across networks.

Friends pair on app.revision.studio, under Friends: one shows a code and the
other scans it. Either can end it there, which stops discovery. Cinderwild lists
a friend once they have played Cinderwild too, by their first player's name.
Previously shared room codes remain usable until that session ends.

Family & friends lists your own sessions and paired friends’ sessions. Each
hosted Playground offers Play and Watch. Play follows the lobby’s VR mode. A guest’s own perspective
offers Watch only. The game list refreshes every
five seconds and entries expire after a minute without a heartbeat.
Cinderwild's server code is Verso, in `_server/`: players, character saves in
hosted worlds, live game listings and shared play summaries. Revision keeps
the account, its devices and its friends. Solo and host saves stay in browser storage.
Preview and production have separate sign-ins and databases.
Run `node tests/server.mjs` (it needs `verso.mjs` at the repository's root:
`curl -fsSLO https://revision.studio/_revision/verso.mjs`).

## Watching and building together

Choose Play or Watch beside a game in Family & friends. Guests can
use Join with a code instead. Anyone with the game code can edit the world.
Watch renders the world locally, including when following a VR headset.
A game code starts on the host. A guest listing starts on that guest.
Use the on-screen arrows, keyboard arrows or LB/RB to cycle through players.
Drag or use the right stick to orbit. Double-click or press R3 to recenter.
When the followed player leaves, the camera returns to the host.
Spectators send no pose or edits and do not join the player count.
Watching a guest uses a read-only room so the guest's friends never
receive the host's editable game code.

Choose Play now to start or resume your Playground. Signed-in games
appear automatically for your other devices and friends. Signed-out
players can choose Host by code from the pause menu. In VR the game
code appears automatically when online. Friends’ edits persist in
the host's world. The host orders terrain edits
and runs the simulation. Stay near the host for fire, fluids and TNT.
The host simulates nearby creatures for everyone. World resets are disabled
while other players are connected. Each player chooses
Creative or Survival in their own crafting menu. The screen menu also
shows the other players’ modes. Flight, damage, inventory, hotbar and
position are personal. Signed-out guest tabs use separate local save slots
when Web Locks are available, with the room seat as a fallback.
Opening a room from a solo session continues that local build. Starting
directly with `?coop=new` uses a separate hosted save for the seed.
Pausing the host pauses simulation but still services incoming edits.
Closing the host ends the room. Reopen the same save on the host device
to continue with a new room code.
