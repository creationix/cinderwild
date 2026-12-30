# Schematic Workshop

Open the [Schematic Workshop](https://cinderwild.com/schematics/). The workshop uses the game’s terrain worker, WebAssembly mesher, block palette, and WebGL renderer. The workshop stays separate from game worlds and saves.

## Invent a building

[Pick a land](https://cinderwild.com/schematics/?invent=free&land=dunes&seed=25) to get a local suggestion or supply your own combination of tags. Each seed begins with noise on a 24 × 24 grid. The four-channel roof model predicts an outline and surface. The builder fits planes, adds the floors and dresses the building in local materials. The recognizable words, model and fitting controls are in the link. Under **When I shuffle**, try **Closest of 4 roofs** or **Find all tags**. The latter stops at the first complete match or shows the closest of 64. A shared link runs the selected seed directly. **Shuffle** starts another search.

[Try a roof that matches irregular, tiered and hipped](https://cinderwild.com/schematics/?invent=free&seed=hip-47&prompt=irregular+tiered+hipped&heights=varied&passes=32&guidance=1.5&search=64). It has a nine-block ground floor and six- and four-block upper storeys. The six shortcuts for this prompt are tested on the original workshop lot with these settings. A change to land, heights, roof model, guidance or pass count can change the fit.

Both halves of a split preview share one camera and one clearing. **Scenery** toggles the environment. It stays out of the saved block list. A saved land ID restores it on import. The [article gallery](../blog/building-houses/index.html#lands) covers all eleven lands and an underground city. [Original workshop lot](https://cinderwild.com/schematics/?invent=78) keeps the original unrestricted survey rules.

## Floor spacing

[Compare floor heights](https://cinderwild.com/schematics/?geometry=sky&seed=sky&storeys=3&heights=grand&compare=heights) on a fixed three-storey plan. Each rise measures from one slab to the next. **Vary each storey** draws 5–9 blocks for the ground floor, 4–7 for the second and 4–6 above. It adjusts the range by building type and skips the previous rise. The high ground and high upper presets use 9/5/4 and 5/7/4. The even option uses six throughout. [Compare the two builders](https://cinderwild.com/schematics/?invent=free&seed=78&prompt=irregular+tiered+hipped&style=slate&passes=32&compare=builder&heights=9-4-6-4-6&guidance=1.5&floor=1) to see the same setting applied to both interpretations of a roof map. Adjacent wings share landing heights. In [a cutaway](https://cinderwild.com/schematics/?geometry=sky&seed=sky&storeys=3&heights=grand&compare=heights&floor=1), **Ground floor** hides the slab and rooms above the hall. The same control switches both buildings together in a vote. A saved design link includes the floor number. Historical shared URLs without the new parameter keep their old plan spacing.

## Design a house

Start in the [gallery](https://cinderwild.com/schematics/?geometry=gallery&heights=varied). Pick a house, edit the shape description or shuffle its seed. Try “long two storey house with a parallel wing” or “compact gabled cottage with a steep roof.” **Shape and variation** lets you set the storey count, main roof, pitch and wing. **Model choice** leaves an attribute to the generator. Pick the materials separately.

**Another seed** compares two arrangements of the same brief. **Open B** makes the second one the current design. **The bare structure** shows the main roof and wing without the finishing details. Use **Front** or **Roof** to check the entrances and junctions. You can export either house as JSON. **Save PNG** captures the displayed view. **Link to this design** contains the description, seed and options. The exported JSON preserves the blocks even if the model later changes.

The house model learns geometry from surveyed 3DBAG roofs. Facades, stairs made of full blocks, porches, and planting come from construction rules. [Training and evaluation](./diffusion/README.md#design-houses-from-measured-geometry)

Choose **Set each floor** in the floor height menu to pick the rises in blocks. The ground storey can be 5–9 blocks, the second 4–7 and higher ones 4–6. [Try 8, 4 and 6 blocks](https://cinderwild.com/schematics/?geometry=sky&seed=sky&storeys=3&heights=8-4-6&compare=heights&floor=1). Use **Same plan, different heights** to pick the floor heights for both houses. [Move just the middle floor](https://cinderwild.com/schematics/?geometry=sky&seed=lot-1&text=steep&wing=parallel&variation=1.45&style=slate&heights=5-7-6&compare=heights&againstHeights=8-4-6&floor=1) with the roofline held still. Design links remember up to three rises per side. Regional inventions remember five, including the upper levels of underground buildings. Only the levels in the generated plan get built.

[Compare live network outputs](https://cinderwild.com/schematics/?diffusion=live&grid=64&network=varied-50000&mode=details&seed=bramble&heights=5-7-6&againstHeights=8-4-6&compare=heights&protect=0&passes=8) with the same seed, floor plan, model and pass count. Use **Compare with → Same plan, different heights**. The values on each view show the actual rises from the ground up. In **Invent a building**, [compare two fits of one roof map](https://cinderwild.com/schematics/?invent=free&land=underground&heights=9-7-6-6-6&seed=25&compare=heights&againstHeights=5-4-4-5-6&passes=16). The number of storeys may change. [Original Custom inventions](https://cinderwild.com/schematics/?invent=78&seed=78&prompt=irregular+tiered+hipped&heights=9-4-6-4-6&compare=heights&againstHeights=5-7-6-4-6) also accept up to four storeys. Older Custom links without a height setting keep their six-block floors. Use **Save left JSON** and **Save right JSON** for the full buildings. A floor cutaway affects the picture only.

[Use a voxel model on a freshly invented building](https://cinderwild.com/schematics/?invent=78&land=blossom&seed=78&prompt=irregular+tiered+hipped&heights=8-4-6-4-6&compare=learned&network=varied-50000&passes=16&detail=8&temperature=0.45&protect=1&stairs=1&floor=1). Choose **Voxel finish on this shell**. The left side uses construction rules. Detail passes, temperature and the sampling options control the network on the right. The progress meter counts roof and detail passes together. A direct vote still rates the original on the left.

## Inspect voxel training

[Compare the two 50k finishes](https://cinderwild.com/schematics/?invent=free&seed=hip-47&prompt=irregular+tiered+hipped&heights=varied&passes=32&guidance=1.5&search=64&compare=finishes&network=varied-50000&againstNetwork=mixedv-50000&detail=16&temperature=0.55&air=1.4&sampler=revise&protect=0&style=jade) on a 9 / 6 / 4 house. The left side learned from generated plans. The right side learned from plans and Custom inventions. [Vote on fresh pairs](https://cinderwild.com/schematics/?view=votes&family=finishes&step=50000) with stairs and shell protection enabled on both models. The labels stay hidden during the vote.

[Compare two voxel models on a Custom invention](https://cinderwild.com/schematics/?invent=free&seed=hold-226&prompt=irregular+tiered+hipped&heights=varied&style=slate&roofs=survey&passes=32&guidance=1.5&compare=finishes&network=varied-5000&againstNetwork=varied-50000&detail=12&temperature=0.6&sampler=posterior&air=1&protect=0). Choose **Two voxel models on this shell**. Select a different checkpoint on each side. The worker generates the roof once, fits the floor heights once and starts each finish with the same seed. To inspect what each network did on its own, uncheck **Keep shell and door clear**. The preview still removes floating blocks. You can save either result or share the complete comparison with the link. Direct ratings are hidden here because both sides are network outputs.

[Recorded comparisons](https://cinderwild.com/schematics/?checkpoints=latest) use six fixed held-out cases per test set. Scrub the checkpoint, pick a seed and switch between finishing a bare shell, starting from noise, or redrawing the top or side. [Hold 5k on the right](https://cinderwild.com/schematics/?checkpoints=varied&step=50000&task=details&seed=lot-1&against=step-5000&test=floors) to see what changed with more training. Choose **Previous checkpoint** to move both sides together. [Compare the height training sets](https://cinderwild.com/schematics/?checkpoints=varied&test=floors&step=5000&task=details&seed=lot-1&against=attention). The architecture, metrics and sample policy are in the [reproduction guide](../blog/building-houses/methods.md#full-lot).

[Run new samples](https://cinderwild.com/schematics/?diffusion=live&grid=64&network=varied-50000&heights=grand&mode=details&passes=8&seed=bramble&compare=original) in a browser worker. A checkpoint with the same number of updates can be trained on different examples. Keep the model name in links. On a dedicated preview with FP32 weights, `network=latest` selects the last staged release. The progress bar includes weight loading, sampling and final lighting. Local weight files stay on the device and disable link sharing.

[See what the model corrects](https://cinderwild.com/schematics/?diffusion=live&grid=64&network=varied-50000&mode=details&passes=16&seed=sky&heights=9-4-6&compare=revision&protect=0). In **Live voxel diffusion** choose **Compare with → Before revisiting uncertain blocks** with at least four passes. The left side finishes the run. The right side stops before the final quarter of passes. Both views use the same sampled draft and the same cleanup settings. Disable shell protection to judge the network. The count is the number of different cells between the two visible buildings, including additions and removals. Use the two Save buttons to export them separately.

[Inspect access to the upper floor](https://cinderwild.com/schematics/?diffusion=live&grid=64&mode=details&network=varied-50000&seed=bramble&heights=grand&stairs=1&compare=raw&passes=8). **Fit stairs after voxel generation** is optional in the protected shell mode and the invented-house voxel comparison. The fitter uses the shell layout and the sampled blocks. It clears an interior route to the first step if the way is blocked, then reports its edit count separately. Remove `stairs=1` to keep the original guard or use `protect=0` to disable both. Recorded samples and votes against the builder omit the stair pass. [Blind votes comparing two voxel models](https://cinderwild.com/schematics/?view=votes&family=finishes) apply it to both sides.

## Other generators

Generate a design by seed, inspect its layers, or import a Cinderwild JSON file or Sponge v2/v3 `.schem` file. Minecraft materials and shapes outside Cinderwild’s palette are approximated or omitted. Choose a building family or **Any building** to pick the family by seed. Experimental forms include barns with silos, roofed gatehouses, taller stilt lodges, and multi-tier shrines.

Open **Model samples** to inspect saved experiments with the same renderer. **Compare with source** puts an edited draft beside its procedural source at a shared angle and scale. [Correction experiments](https://cinderwild.com/schematics/?pilot=repair-rooms-1) include three methods on the same four first drafts. Lower **Visible layers** to inspect the entrances.

**Live voxel diffusion** runs WebAssembly on a worker. Try an arbitrary seed, a temperature between 0.30 and 1.20 and 8 to 1,024 denoising passes. For **Redraw a wing** and **Redraw a roof**, protected cells include empty space. **Stop** restores the previous preview. **Saved diffusion runs** compares earlier PyTorch results from a fixed grid of settings. See the [training and reproduction guide](../blog/building-houses/methods.md).

The covered bridge, watermill, glasshouse and lighthouse are procedural families inspired by measured architectural records. [Architectural sources](./building-references.md)

## Connecting another generator

Use **Watch a generator stream** with an HTTP endpoint that sends one JSON record per line. A remote endpoint must allow the workshop origin through CORS. Use HTTPS when the workshop itself is on HTTPS. Flush after each record to see progress. The first record starts a fresh build, and subsequent records modify it.

```ndjson
{"name":"Hillside workshop","stage":"Footing","blocks":[[0,0,0,"stoneBrick"],[1,0,0,"stoneBrick"]]}
{"stage":"Entry","blocks":[[0,1,0,"stair",10],[1,0,0,null]]}
```

Coordinates are relative to the display lot. X and Z range from −32 to 31, and Y ranges from 0 to 47. A block row is `[x,y,z,material,rotation]`. Material names come from `libs/blocks.js`. Rotation is optional and uses `libs/orientation.js`. Use `null` for material to erase a cell, or send `"reset":true` to clear the build before applying the record. The workshop’s JSON exports use the same block rows under `{"format":"cinderwild-schematic-1","name":"…","blocks":[…]}`.

## Votes

[Vote by land](https://cinderwild.com/schematics/?view=votes&family=field) compares two inventions with the same brief. [Floor votes](https://cinderwild.com/schematics/?view=votes&family=heights) compare one plan at two different floor spacings. [Finish votes](https://cinderwild.com/schematics/?view=votes&family=lot&network=varied-50000&heights=varied) compare a voxel model with the builder. Select the model and height setting before voting. A custom weight file cannot be used in this shared experiment.

Choose **Vote on houses** or open [model house voting](https://cinderwild.com/schematics/?view=votes&geometry=1) to get a fresh stream of houses. This stream samples new seeds independently of your workshop prompt. Choose **All building types** to include the procedural families. House votes preserve the generated blocks and source credit, without sending the text you entered into the workshop. Server payloads store compact coordinate differences and a material palette. Exports contain ordinary block rows.

A browser saves each vote on-device first and syncs it to the Revision database for that workshop address. Old votes saved by that browser sync when **Vote on builds** is next opened. The owner can use **Shared vote collection → Export all votes**. Different previews and deployed addresses have separate collections. **Export votes** still saves this browser's history, including votes waiting to sync.

[Vote blind on the two voxel models](https://cinderwild.com/schematics/?view=votes&family=finishes). One training set uses varied plans, the other mixes in Custom roofs. The order is random on every round. Try [Blossom Hills](https://cinderwild.com/schematics/?view=votes&family=finishes&land=blossom) or the unrestricted lot. Both sides finish a single new roof on the same floor layout with 16 passes, shell protection and fitted stairs. A shared training step comes from the live catalog, so older pairs remain available as long as both models do. These votes use `field-finish`. The `diffusion` settings describe the roof and `finish.network` names the exact voxel checkpoint. The preview labels leave this out until you export.

The `cinderwild-building-votes-1` JSON export includes each response and the complete geometry, type, and seed of each presented candidate. In a comparison, `a` and `b` refer to the two builds in display order, and `tie` records no preference. In land, floor and finish comparisons, `neither` rejects both. Single ratings are `good` or `bad`. Skips create no training label. The generator collection cycles through every building family before reshuffling and pairs variants of the same family. Keep raw vote exports outside the served checkout.

In **Side by side**, orbiting or zooming in either half moves the shared camera. Choose **One at a time** to give a variant the full viewport.

Run `node dev/diffusion/rank-votes.mjs /private/path/votes.json` on a private export to [test a preference model](../blog/building-houses/methods.md#learning-from-votes). Optionally pass one schematic JSON for a keep estimate or two for a comparison. This local experiment holds out related designs and separates human choices, agent choices and single ratings. It prints aggregate checks and optional estimates. It saves no ballots or model file. Keep the source file outside the site.

For automated visual reviews, follow the [agent voting guide](./agent-voting.md).
