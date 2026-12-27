---
description: How close can Cinderwild get to its title art? A plan for playable sunsets, a flying scarf and mountains you can reach.
image: /landing/title-comet.webp
---

# Can we play the title picture?

Imagine diving into this valley. The fox looks up as you pass. Your scarf whips around as you bank, sparks skip across the river, and the treetops briefly light up gold. Pick a peak on the horizon and you can fly all the way there.

![Title art of Pip flying over a river valley, trailing fire beneath an aurora](../landing/title-comet.webp)

**The goal is to take both title pictures as screenshots inside Cinderwild.** Leave off the lettering, hide the controls and capture a frame. Then turn the controls back on and keep playing.

## Where the work pays off

**Start with the sky, lighting and mist.** They change nearly every outdoor view. A day or two spent giving distant hills distinct layers of color could make the valley feel deeper before we draw a single extra mountain.

These are the original priorities and rough estimates in developer days. Visual impact means how much closer each change should bring ordinary gameplay to the title art.

| Priority | Effort | Visual impact |
| --- | --- | --- |
| 1. Sky, sunsets, auroras and stars | 1–3 days | Huge |
| 2. Directional lighting and colored shadows | 2–4 days | Huge |
| 3. Bloom, glowing materials and color grading | 2–4 days | Huge |
| 4. Atmospheric perspective and layered fog | 1–2 days | Huge |
| 5. Distant terrain and mountain silhouettes | 4–8 days | Huge |
| 6. Grass, flowers, foliage and trees | 3–6 days | High |
| 7. Rivers, waterfalls and reflective water | 4–8 days | High |
| 8. Pip’s scarf, poses and flight animation | 2–4 days | High |
| 9. Expressive animal animation | 2–4 days | High |
| 10. Comet fire, sparks and drifting particles | 2–4 days | High |
| 11. Material detail and subtle block edge highlights | 2–5 days | Medium |
| 12. Performance tuning and device compatibility | 5–10 days | Essential |

The first playable scenes below try several ideas together. Their estimates cover a first pass, so they overlap with the work in the table. Performance testing starts with the first sunset.

## What the game already gets right

<div class="shots">
  <figure><img src="../landing/fox-dig.webp" alt="Pip and the fox among flowers beside a gold X"><figcaption>Gameplay · Pip and the fox on the treasure trail.</figcaption></figure>
  <figure><img src="../landing/tower.webp" alt="Sol over a bullseye at sunset with the ground fading into peach mist"><figcaption>Gameplay · A sunset flight above the tower.</figcaption></figure>
</div>

Pip's teal hood, the fox's white muzzle and those little square flowers already look at home in the artwork. Look past the tower, though, and the landscape quickly disappears into peach mist. In the title picture you can trace the river through several layers of hills. That view is the hardest part of the plan.

The second picture asks a different question. Can a tiny flame make the fox feel close, even with a thunderstorm rolling in across the valley?

![Title art of Pip holding a flame beside the fox, with a waterfall and a distant comet](../landing/title-flame.webp)

## 1. Get one evening right

**3–5 days for a first playable scene.** Start with a flowered hillside overlooking water. Record the world seed, location, camera angle, time, weather and graphics settings so every change can be compared from the same spot.

Use the existing sky, sun, shadow maps and block shading. Tune the light across terrain, water, Pip and the fox together. Give sunlit edges a touch of gold and keep violet color in the shadows. Let mist warm toward the setting sun and cool toward the opposite horizon. Bring out the stars and aurora as daylight fades.

Try a soft glow around the brightest sparks and crystals at reduced resolution. Keep the controls sharp and check that white snow, pale fur and the sun still have distinct edges.

**First check:** Turn a full circle at sunset, then watch dusk settle. The sky and terrain should meet without a seam, and the fox should stay easy to spot against the grass.

## 2. Give Pip and the fox a performance

**3–6 days for the first animation pass.** Build on the jointed block characters. Give Pip a segmented scarf that follows a turn a fraction of a second late. Blend between running, jumping, diving, banking and landing. Let the fox follow Pip with its head, prick its ears and settle its tail when Pip lands.

Use the existing comet trail to drive a bright core, tumbling cubes and smaller embers that linger after a turn. Add a short reach of warm light to the flame in Pip's hand and to the moving comet. Limit how many lights can affect a surface at once.

**First check:** Film a low pass from the hillside and from behind Pip. A spectator should see the scarf and the fox's reaction. The pilot should see the landing spot through the sparks, even with the hotbar visible.

## 3. Make the horizon reachable

**2–4 weeks for terrain, vegetation and water.** Keep the current block mesher for nearby terrain. It already merges adjacent faces and shades the corners where blocks meet. The expensive problem is drawing a much wider world while players are digging, building and flying through it.

- **Near the player**, keep full editable blocks. Draw small details such as petals, grass, moss and leaf clusters in batches. Place them consistently from the world seed and remove them when their supporting block disappears.
- **Beyond the loaded chunks**, sample the same terrain at progressively wider intervals. Start with simplified ridges and groups of trees. Blend them into detailed chunks as they load. Test the transition during fast flight before extending the horizon further.
- **Across the valley**, follow the terrain with winding water, pools and falls. Start with sky reflections, sun glints, foam and spray. Keep flowing water and swimming consistent with what players see.

Test taller mountains and new river shapes in new worlds first. Keep existing saves and player builds intact. If the current world height proves limiting, estimate that migration separately before changing the save format.

**First check:** Pick a distant peak, fly to it, land, dig and fly back. Watch for sliding ridges, sudden changes in silhouette, holes at chunk boundaries and disappearing edits.

## 4. Keep it playable on smaller screens

**1–3 weeks for integration and device testing.** Measure each stage as it lands. Start with three proposed settings and let players turn expensive effects down independently of their world or character.

- **Classic** keeps the new palette, poses and scarf, with sparse decoration and an inexpensive sky.
- **Beautiful** adds soft shadows, richer forests, reduced-resolution glow and nearby firelight.
- **Cinematic** extends the horizon and adds denser particles, better reflections and atmospheric light shafts where the device can sustain them.

Compare frame times, memory use and pauses during chunk loading against the current game on the same route. Test an older tablet, an Android TV, a modern phone, a desktop browser and a headset. Check both eyes in VR. Respect reduced motion and keep flight effects clear of the player's view.

## What counts as finished?

Capture the **comet dive** and the **flame on the ridge** at the same wide framing as the title art. Save the camera settings and short clips alongside the screenshots so future changes can be checked in motion. Use ordinary game rendering throughout, without painting over the frames.

Then repeat the flight in another seed, in rain, at noon and after dark. Join a friend and watch them fly past. The best proof is finding a third picture worth keeping somewhere nobody planned a shot.

Allow roughly **6–12 developer weeks** for the full effort, including visual iteration and performance work. These are planning estimates. The first sunset and the first long flight should tell us how much work remains.

[Explore Cinderwild](../app/)
