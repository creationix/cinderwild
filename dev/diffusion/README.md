# Cinderwild building experiments

Read [how the houses are made](../../blog/building-houses/index.html), [the floor-height experiment](../../blog/moving-the-floor/index.html), [reproduction commands](../../blog/building-houses/methods.md) and [measured checkpoint log](../../blog/building-houses/runs.md). Run large experiments on ryze in an isolated directory. Serve only the website and selected browser assets. Keep source data, checkpoints and private votes outside the served checkout.

## Current experiments

- [Invented buildings](../../blog/building-houses/methods.md#surfaces) use the 24 × 24 roof network, a separate builder and the in-game renderer. The [historic and game mixes](../../blog/building-houses/methods.md#medieval-roofs) supply some of the local traditions.
- [Full lots](../../blog/building-houses/methods.md#full-lot) train on paired shells and finishes, with checks for leaked rotations, held-out samples and matched model sizes. The [height study](../../blog/building-houses/methods.md#varied-floor-heights) rebuilds the same plans before placing the walls. Test with `node tests/storeys.mjs 120`.
- [Live browser weights](../../blog/building-houses/methods.md#browser-models-and-passes) must pass `check-lot.mjs` against the matching PyTorch checkpoint. For large runs stage the public subset and the FP32 parts in `detail/wasm-preview` on ryze. Run `sh dev/diffusion/preview-lab.sh NAME` on the Mac, with NAME the directory under `~/work/` holding that preview. This opens a loopback connection and prints the URL. It is a static test server with local storage only. Use the Revision workshop for shared voting.
- [How to vote](../agent-voting.md) explains reviewer labels and where to store exports privately. We never mix held-out checkpoint examples with the voting deck.

## From the workshop to a village

Open [a meadow village](/fly/?village=meadow) or [the street plan of the moor](/fly/?village=moor&at=map) on a running checkout. The tour loads an ordinary seeded world in creative flight. It skips saves and hosting. Pause to switch views, cycle through four villages in the same land, visit the next land or invent another house. Add `&visit=2` to share a particular example. The workshop's **Invent a building** view links back to the village for the chosen land.

The game uses the workshop's **roof diffusion** experiment. The heavier full-volume voxel models are still research. There are two stages.

1. On ryze, [village-plans.mjs](village-plans.mjs) samples 64 roofs per surface land with the shipped WebAssembly networks. The [land settings](../../schematics/regions.js) choose the training mix, building type and prompt. Each 24 × 24 sample takes 32 passes. Reproduce a candidate with `regionalOptions(land,'travel-'+id,'cue-'+(id>>1))`. The fitter scales the resulting planes, keeps the pitches, limits the height to two storeys and varies the floor spacing. The selector checks enclosure, the street entrance, stairs, usable upstairs space and access to furnishings. It chooses 16 different silhouettes per land across three lot sizes. Votes inform the design choices. The script reads no votes or private exports.
2. At play time [settlements.js](../../libs/settlements.js) finds space away from spawn and landmarks. [village.js](../../libs/village.js) lays out the square and streets, picks plans without replacement, connects the actual porch positions, then finds short walks to the bell. [village-house.js](../../libs/village-house.js) calls the same block builder as the workshop, caches the result by plan and rotates each lot into the world. The game needs only the [176 fitted plans](../../schematics/village-plans.js) and builder code. It downloads no model weights. The underlying survey and model credits are in that file and the [methods](../../blog/building-houses/methods.md#surfaces).

This changes surface villages in the current 256-block worlds. The available terrain sets the number of houses, up to 16. There are still six named residents. Starter homes and isolated buildings have their own builders. Existing edits are not migrated if the terrain beneath them changes.

Run from the repository root on ryze. The first command regenerates the committed catalog. Give it an alternate output path for a comparison. An optional second path caches raw samples for repeating selection. Use a fresh path after changing prompts, weights or sampling.

```sh
node dev/diffusion/village-plans.mjs
node tests/villages.mjs
node tests/villages.mjs 264
```

The normal test covers every plan, all 44 tour worlds and specific regression seeds. It checks the final chunks, including water, entrances, bridges, lamps and resident movement. The number replaces the regression seeds with that many additional worlds. Check the live views too, especially junctions, the fronts of houses and transitions to hills.

## Underground cities

Open the [city of lamps](/fly/?village=underground&at=roofs&visit=1&view=8), [roots](/fly/?village=underground&at=roofs&visit=2&view=8), [kilns](/fly/?village=underground&at=roofs&visit=3&view=8) or [ice](/fly/?village=underground&at=roofs&visit=4&view=8). Pause to move between the docks, overlook, roofs and square. The tour visits ordinary game worlds. A new underground start keeps its own starter home and fox.

[city-plans.mjs](city-plans.mjs) draws 256 roof maps per city using the workshop's 24 × 24 field model, 32 passes and guidance 1.5. Lamps and kilns use survey weights, roots use the guild mix and ice uses historic roofs. The `studies` table gives the prompts and building profiles. Map seeds are the city ID, a hyphen and the nonnegative plan ID. For example, seed `roots-17` uses the second cue and third profile. The fitter preserves the relative ridges and wings, scales the footprint to a 17 × 17 plot and maps its steps onto one to five storeys of varying height.

The selector checks the closed shell, doorway, stairs and floor space. It scores setbacks visible from the street and differences from the nearest selected roof, keeping eight plans for each storey count without repeating a seed. Negative IDs preserve the four hand-designed landmarks per city, with their porches and eaves fitted to the same plots. The resulting [176 plans](../../schematics/city-plans.js) include their entrance and height. The game can place them without running a model. [cities.js](../../libs/cities.js) leaves space for the stair shaft, square, pillars and lava fall. [towers.js](../../libs/towers.js) builds a house when a chunk needs it and caches only its packed columns.

Run from the repository root on ryze. The first command regenerates the catalog. For a comparison, pass an alternate output filename and optionally a raw sample cache path as the second argument. Use a fresh cache after a change to the weights, prompts or sampler.

```sh
node dev/diffusion/city-plans.mjs
node tests/towers.mjs
node tests/cities.mjs
node tests/city-tour.mjs
```

The tower test walks every design in both palettes. The city test compares the placed blocks in eight actual worlds against their schematics and walks from home to every doorway and occupied floor. The tour test checks all four viewpoints and town discovery.

## Design houses from measured geometry

Open the [house gallery](https://cinderwild.com/schematics/?geometry=gallery&heights=varied) in the workshop. **Design a house** runs a masked denoiser in the browser. **Compare with → The bare structure** draws the same plan before and after detailing. **Another seed** keeps the description and settings, samples a second plan and synchronizes the two cameras. See [methods and reproduction](../../blog/building-houses/methods.md) for the WebAssembly workers, model checks, repair experiments and compute measurements.

The house model predicts discrete dimensions and relationships. It learns span, length, estimated storeys, pitch, end shape, and whether there is a perpendicular or parallel wing. A wing also has a width, reach, placement, height difference and pitch. Houses without a wing contribute no loss on those five fields. Training balances the three wing classes. At sampling time a locked field is visible to the model while it fills the remaining masks.

`measure-roofs.mjs` finds a shared high edge of two pitched faces sloping in opposite directions. It measures adjacent roof volumes in the ridge's local coordinate frame before any conversion to blocks. Captions use terms derived from these measurements, with a mix of short and complete descriptions. The text encoder recognizes trained words without tracking word order. Storeys are inferred from the eave height. This experiment represents a main ridge and at most one attached wing. It cannot recover an actual building's rooms or windows from the roof surveys.

The compiler intersects planes for gables, clipped gables and hips. It limits the secondary ridge at the junction, keeps tiles under overhanging edges and projects each connected volume onto the Cinderwild block grid. The compiler supplies the window bays, porch, stair flights, chimney, planting and material palette. All generated cells are ordinary blocks. Human and agent votes remain separate from the roof model's training data.

**Source and evaluation.** [© 3DBAG by tudelft3d and 3DGI](https://docs.3dbag.nl/en/copyright/), release v20250903, CC BY 4.0. The two harvests below cover 20 regions and 7,495 distinct buildings. They yielded 3,923 usable roof plans, including 367 with a measured wing. The training split contains 3,332 buildings. The remaining 591 come from Leiden, Bloemendaal and Dwingeloo. The 3,400-step model predicted 83.2% of known fields with all geometry masked and a full generated caption, compared with 46.2% without a caption. The score measures attribute recovery. Use rendered comparisons to judge appearance.

Run the following on ryze in a scratch directory with Node and CPU PyTorch. The harvester reuses cached pages. Keep the raw data and corpus there. Copy only the resulting model into the workshop.

```sh
node dev/diffusion/harvest-city.mjs city-data - 400
node dev/diffusion/harvest-city.mjs towns dev/diffusion/towns.json 400
node dev/diffusion/geometry-corpus.mjs roofs.json city-data towns
python -u dev/diffusion/train-plans.py roofs.json schematics/house-model.js --steps 3400
node tests/house-geometry.mjs 2000
node tests/schematics.mjs
```

The geometry test seals the doorway temporarily, flood-fills the interior and verifies that it cannot escape the walls and roof. It also checks face connectivity to ground, clear approaches, dimensional constraints, symmetry, block types and the round trip of a large paired vote. The test does not measure beauty, interior usability or playability.

After the live preview serves the updated model and compiler, refresh the eight example thumbnails on ryze using Chrome and Playwright. Set `PLAYWRIGHT_CORE_MODULE` to the installed module path when needed. The output pairs each screenshot with a native schematic and records descriptions, materials, and links in `index.json`. Copy just the eight JPEGs back to `schematics/houses/`. The chooser loads these images on demand and uses the original prompt and seed to generate the selected house.

```sh
node dev/diffusion/house-gallery.mjs https://cinderwild---deep.revision.site house-gallery
```

## Direct voxel experiment

The pilot learns to fill masked voxels on a 32-by-32 lot, up to 24 blocks high. Its training examples are Cinderwild’s procedural cottages, roundhouses, and stilt lodges. The corpus keeps each occupied shape in one split even when the same shape has different colors. Human and agent votes stay separate from the training corpus.

`pilot.py` learns categorical voxel values for air, stone, planks, timber, roofing, glass, and stairs. Training includes ordinary random masks, erased roofs and sides, and fully masked volumes. The sampler starts with either an erased region or an empty set of known voxels, then resolves the masks in stages. It preserves the exact source blocks in an inpainted build and drops newly generated components that never connect to the lot.

## Train and sample on ryze

Sync the checkout into a scratch directory on ryze. Use an isolated Python environment with [CPU PyTorch](https://pytorch.org/get-started/locally/) and Node for the corpus exporter. Keep the corpus, weights, and sample runs there.

```sh
node dev/diffusion/corpus.mjs data 400 48
python -u dev/diffusion/pilot.py --threads 6 train data run --steps 3000 --batch 8
python dev/diffusion/pilot.py --threads 6 sample data run/model.pt samples --mode roof
python dev/diffusion/pilot.py --threads 6 sample data run/model.pt samples --mode wing
python dev/diffusion/pilot.py --threads 6 sample data run/model.pt samples --mode whole
```

The trainer reports occupied-voxel intersection over union inside the erased region on held-out builds. Use it to track reconstruction. Use the workshop views to assess readability, entrances, roof joins, and whether the variants differ in ways worth keeping.

The sampler uses confidence-guided reveals for roof and wing edits. Whole-building generation uses stochastic reveals. In the pilot, confidence-guided sampling from a fully masked lot frequently left only foundations. Use `--sampler`, `--temperature`, and `--air-bias` to reproduce or test a sampling setup.

Samples use the workshop’s native schematic JSON. To show a small reviewed subset with its sources, use the showcase exporter and serve its output as `/schematics/pilot-samples.json`.

```sh
node dev/diffusion/showcase.mjs data schematics/pilot-samples.json samples/roof-cottage-01.json
```

In the workshop, open **Model samples** and choose **Compare with source**. Both sides share one camera. The initial whole-building voxel samples have one view.

## Explore the same seeds at different temperatures

Open the workshop with `?diffusion=1`. **Saved diffusion runs** offers four seeds, three temperatures, three building families and two starting points. These samples were generated offline with PyTorch. For new samples use `?diffusion=live`. Each model runs in a WebAssembly worker on the current device. Choose from 8 through 1,024 passes or compare two pass counts for one seed.

**Smooth roof** repairs short spikes and isolated gaps in the highest roof surface. **Smooth and align symmetry** also aligns small height differences across an inferred axis when much of the upper roof already matches. **Fit roof profile** estimates height bands around a roundhouse center or along a gable ridge, then adjusts the upper roof toward those bands. All three preserve the known side of a wing redraw. **Compare with Raw output** shows the effect on the same sample.

```sh
python dev/diffusion/sweep.py data run/model.pt sweep
node dev/diffusion/explorer.mjs data sweep schematics/diffusion-settings.json
```

## Compare denoising pass counts

The workshop has 32- and 128-pass pairs for the cottage, roundhouse, and stilt lodge. The model checkpoint, initial seed, temperature, and sampler are shared. The pass schedule changes the sequence of sampled states. In these three pairs the extra passes changed shapes, and the longer runs still left irregular rooflines, missing wall sections, or awkward entrances.

```sh
for passes in 32 128; do
  python dev/diffusion/pilot.py --threads 6 --seed 42 sample data run/model.pt "step$passes" \
    --mode whole --steps "$passes" --sampler posterior --air-bias 0 --temperature .60 --per-family 1
done
node dev/diffusion/compare-passes.mjs step32 step128 pass-comparisons.json
```

## Generate a building from text

Open **Describe a building** in the workshop. A small text encoder marks vocabulary present in the description. The denoiser learns the connection between those words and ten masked plan fields from examples. It samples a plan on the device and compiles it to blocks on the 64 × 48 × 64 schematic lot. The plan compiler supplies the geometry for footings, wall bays, openings, rooflines, and structural joins. Compare two descriptions with the same seed and creativity to inspect changes.

Try a **wide red brick hall with a slate roof and a deep porch**, an **octagonal whitewashed pavilion with jade tiles and a wide cupola**, or a **tall stone gatehouse with broad towers and a steep roof**. A complete description gives the model more constraints. Unspecified attributes can vary with seed. The vocabulary recognizes words from the synthetic captions and learns associations from co-occurrence. It has limited support for paraphrases and no representation of word order.

```sh
node dev/diffusion/plan-corpus.mjs plans.json
python -u dev/diffusion/train-plans.py plans.json schematics/plan-model.json
```

The corpus contains 7,500 unique training plans and 600 held-out plans, each with three captions of different lengths. Plan accuracy measures whether the model recovers tagged attributes. Visual quality and preference need workshop comparisons. This checkpoint learns from synthetic plans.

For a corpus of community builds, keep each editable schematic paired with rendered views, a description, structured architectural tags, source, and permission information. Keep variants of the same original together when splitting training and evaluation data. Screenshots can help describe and assess designs. Paired editable geometry gives a 3D generator the actual walls, roof, and interior to learn from.

## Learn from measured footprints and roofs

The CityJSON harvester queries the pinned 3DBAG release for six Dutch regions. It caches each page on disk and writes a manifest with region and source URLs. The 2,189 returned records yielded 1,448 training profiles and 318 validation profiles from Leiden. Each example keeps its original record URL, region, roof tag, and construction year. The 48 × 48 rasterizer aligns each building, preserves the relative height of its roof, and rejects extreme aspect ratios and poorly covered footprints. Footprints and roof geometry come from LoD2.2 surfaces. **© 3DBAG by tudelft3d and 3DGI.** [Data license and required credit](https://docs.3dbag.nl/en/copyright/)

Three experiments use that corpus:

1. A statistical model draws nearby points in a learned 32-dimensional shape space and blends them.
2. A denoiser generates footprint and height values directly on the 48 × 48 field. At a fixed noise level it recovered 94.1% footprint IoU and 3.50 blocks mean absolute roof-height error over the first 64 held-out profiles. This measures reconstruction at that noise level.
3. A compact denoiser generates coefficients in the learned shape space. This keeps more of the structure already present in the fields and controls less detail per draw.

Direct sampling still produced broken ridges and jagged edges. The shape-space samples often had cleaner massing. The fitting pass picks up to three connected rectangles and estimates each roof’s pitch and form from the generated field. It discards some irregular extensions and creates straighter edges. The façade compiler supplies all window, door, and material choices. The wing shapes and source comparisons are visible in the workshop under **Model samples**.

```sh
node dev/diffusion/harvest-city.mjs city-data - 400
node dev/diffusion/city-corpus.mjs city-data city-profiles.json
python -u dev/diffusion/roof-field.py train city-profiles.json roof-field.pt
python -u dev/diffusion/roof-field.py sample city-profiles.json roof-field.pt --count 24 --output city-samples.json
node dev/diffusion/build-roof-field.mjs city-samples.json review.json --compare-raw \
  roof-field-latent-pitched-19 roof-field-diffusion-pitched-21
node dev/diffusion/render-gallery.mjs https://cinderwild---deep.revision.site/schematics/ review.json city-views
```

Run the batch commands on ryze. The renderer uses Chrome and `playwright-core`. If Playwright is installed outside the checkout, set `PLAYWRIGHT_CORE_MODULE` to its absolute module path. Each rendered build gets two PNG views and a manifest entry linking the caption, source credit, and filenames. Omit `--compare-raw` to pair a fitted sample with the nearest training profile to its original field.
