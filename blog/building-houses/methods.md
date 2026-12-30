# How to reproduce the house experiments

You can [build a house](/schematics/?geometry=bramble&compare=structure), [run voxel diffusion](/schematics/?diffusion=live&seed=42&passes=32), or [inspect the saved experiments](/schematics/?diffusion=1) without installing anything. The live models run on your device. The workshop uses the same block palette, terrain worker, WebAssembly mesher, lighting and WebGL 2 renderer as Cinderwild. Its 64 × 48 × 64 display lot is separate from saved game worlds.

## Which generator am I looking at?

- The [**game tours**](#plans-in-the-game) use a collection of fitted roof plans. The game picks a different plan for each plot in a settlement.
- [**Invent a building**](/schematics/?invent=7&compare=surface) starts with noise. A model draws a roof map, then a builder fits intersecting planes and supplies the walls and details.
- **Design a house** uses the masked plan model trained on Dutch roof geometry. Choose a preset, edit the words or lock dimensions. The builder supplies the individual blocks.
- [**Compare training runs**](/schematics/?checkpoints=latest) opens recorded EMA samples. Choose any of six fixed seeds, four tasks, a checkpoint and a comparison. Drag one view to rotate both. Each side has its own JSON export. Save PNG captures the current view.
- [**Live voxel diffusion**](/schematics/?diffusion=live&grid=64&seed=bramble&mode=details&compare=original) runs the full-lot 3D model in a WebAssembly worker. It can start with a blank lot, use a bare structure or replace the top or side of an existing build. [The earlier pilot](/schematics/?diffusion=live&grid=32&seed=42) offers cottages, roundhouses and stilt lodges. Both grids offer 8 to 1,024 passes. Higher temperatures make less likely blocks more common. A longer run reveals smaller groups of blocks on each pass.
- **Saved diffusion runs** loads 72 precomputed PyTorch samples. The controls cover four seeds, three temperatures, three families and two starting conditions. The browser can apply different roof finishes to these samples.
- **Model samples** includes the [32 and 128 pass comparison](/schematics/?pilot=passes-cottage) and [the height-field fit](/schematics/?pilot=roof-field-latent-pitched-04). Both views use one camera. These are fixed examples.
- **Describe a building** uses a separate model trained on synthetic plans for halls, rotundas and gatehouses. [Try a gatehouse](/schematics/?prompt=tall+stone+gatehouse+with+a+steep+roof&seed=42).
- **Generate live** runs the selected building generator in stages. Sixteen families use procedural rules, from cottages to watermills. **Model house** uses the learned plan generator. The architectural surveys in `dev/building-references.md` informed several of the procedural designs.

## Tools and source

Start in a scratch checkout of [creationix/cinderwild](https://github.com/creationix/cinderwild). Run commands from its root. The code for the experiments is in `dev/diffusion/`. Browser code and trained weights live in `schematics/`. Use a spare machine for training and browser benchmarks. Keep the downloaded records, generated corpora, checkpoints and private ballot exports outside the public website.

The recorded runs used Linux, Node 22.22.1, Python 3.14.4, CPU PyTorch 2.16.0 and Chrome 159. The scripts use standard Node modules and PyTorch. Browser automation additionally needs Chrome and Playwright Core in the development environment. The public site has no package installation or build step.

```sh
mkdir -p work
python3 -m venv work/venv
. work/venv/bin/activate
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
```

## Harvest and measure the roofs

The harvester reads the pinned 3DBAG release `v20250903`. The first command queries six regions, the second another fourteen. It asks for up to 400 buildings per region, follows pagination, pauses between requests, retries failed pages and caches successful responses. Each manifest records the source URL, region, split and local filename. Run again from the same directory to reuse cached pages.

```sh
node dev/diffusion/harvest-city.mjs work/cities - 400
node dev/diffusion/harvest-city.mjs work/towns dev/diffusion/towns.json 400
node dev/diffusion/geometry-corpus.mjs work/roofs.json work/cities work/towns
```

The cache held 77 pages, about 53.1 MiB. We counted each building ID once. Of 7,495 records, 3,923 passed the pitched roof filters and 367 had a usable wing. We held out whole regions, with 591 examples from Leiden, Bloemendaal and Dwingeloo. The other 3,332 buildings yielded 1,146 distinct combinations of plan fields. Similar dimensions can occur on both sides of the split.

The inputs are [CityJSON](https://docs.3dbag.nl/en/delivery/cityjson/) LoD2.2 solids and their [surface attributes](https://docs.3dbag.nl/en/schema/attributes/). The code in `measure-roofs.mjs` reads the ground surface and roof faces with slopes of 15° to 70°. It pairs faces that share an edge, point downhill in nearly opposite directions and rise to a nearly level ridge. Then it measures span, length, pitch, eaves and end taper in the ridge’s own coordinate frame. A compatible second ridge can become a parallel or perpendicular wing. Small, excessively narrow and implausibly tall shapes are filtered out.

The [Giethoorn example](https://archive.3dbag.nl/v20250903/api/features/collections/pand/items/NL.IMBAG.Pand.1708100000011658) in the post uses the measured record directly. Its main section is 11.92 m by 7.93 m, with a slope of 43.85° and estimated eaves at 3.25 m. The wing projects about 5.66 m. We rotated and traced the roof faces in plan, then decoded the following zero-based choices for the block reconstruction.

```json
[3, 2, 0, 2, 0, 1, 3, 4, 1, 0, 2]
```

## Turn geometry into training examples

The scale is usually two blocks per metre. Large roofs use a smaller scale down to 1.5. We round to the nearest supported value. The [plan field definitions](/schematics/house-plan.js) specify the order. Widths and lengths measure distances between outer post centres. Count both end blocks when reading the rendered dimensions.

| Field | Possible values |
| --- | --- |
| Main span | 10 to 22 blocks in steps of 2 |
| Main length | 14 to 38 in steps of 4 |
| Storeys | 1, 2 or 3, estimated at eave thresholds of 4.5 m and 9.5 m |
| Pitch | Rise per block of ½, ⅔, 1 or 1¼ |
| Roof ends | Gable, clipped gable or hip |
| Wing | None, cross or parallel |
| Wing span | 8 to 16 in steps of 2 |
| Reach beyond the main wall | 4 to 12 in steps of 2 |
| Offset | Central, partway to an end or at an end |
| Lower eaves | Yes if the measured difference exceeds 1.65 m |
| Wing pitch | Same four choices as the main pitch |

Absent wings carry five `-1` targets. The loss ignores them. The training split has 3,021 plain roofs, 207 cross wings and 104 parallel wings. Sampling with inverse group weights gives each group the same expected representation in a batch. The resulting mix deliberately overrepresents wings relative to this survey.

Eight captions per building come from those measurements. Some are complete and others drop terms or use synonyms. We use 67 binary word indicators, without word order. Words outside that vocabulary are ignored. Captions describe coarse categories and leave some measurements ambiguous. Screenshots, voter preferences and descriptions people type in the workshop are separate from the training set.

## Train and compare the plan models

```sh
python dev/diffusion/train-plans.py work/roofs.json work/house-model.js --steps 3400
python dev/diffusion/train-plans.py work/roofs.json work/direct.json --steps 3400 --caption-only
cmp work/house-model.js schematics/house-model.js
node dev/diffusion/evaluate-geometry.mjs work/roofs.json work/direct.json
node tests/house-geometry.mjs 2000
node tests/schematics.mjs
```

The evaluator imports the [workshop weights](/schematics/house-model.js). The comparison above checks whether you reproduced them. Different libraries and hardware can change the last digits. To evaluate a new model, point the evaluator’s model import at your export in a scratch checkout.

The denoiser takes the 67 word indicators and 57 plan inputs. Each field has one position per value and one for a mask. Two 96-unit layers use ReLU. The final layer produces 46 scores split across 11 categorical choices. That gives 25,774 trainable parameters. We used a PyTorch seed of 2027, AdamW at 0.002, batches of 96 and four CPU threads.

A quarter of training rows are explicitly assigned a full mask. The rest use a randomly selected masking probability. Captions are dropped 8% of the time. Only hidden, applicable fields contribute to cross-entropy. The direct classifier gets words alone and predicts every applicable field in one call.

At inference the [sampler](/schematics/plan-diffusion.js) pre-fills locked fields. It shuffles the six main choices ahead of the five wing choices. For each unknown it computes scores with the words and with a blank caption, keeping known fields the same. It uses 1.2 times the first score minus 0.2 times the second, plus seeded Gumbel noise. **Variation** scales that noise by 0.55, 1 or 1.45. The sampler stops after the main fields if no wing is present.

## What the scores measure

The held-out test draws three seeds per building. We use the last generated caption for the full test and the fourth caption, which keeps about half the terms on average, for the shorter test. Eleven shorter captions produced no search match. We exclude those for all methods. Retrieval chooses the closest training caption by cosine similarity of binary TF-IDF vectors, breaking ties between buildings. Both one-pass neural tests use the same guidance and per-field noise as the workshop at medium variation.

| Method | Full captions | Short captions |
| --- | --- | --- |
| Nearest caption | 8,568 / 11,478 | 6,680 / 11,280 |
| Direct classifier | 9,423 / 11,478 | 6,857 / 11,280 |
| All masks at once | 9,403 / 11,478 | 6,896 / 11,280 |
| Sequential workshop sampler | 9,380 / 11,478 | 6,969 / 11,280 |

The denominator counts applicable target fields. A missing predicted wing loses its target fields. Matching every field of a whole plan is harder. The workshop matched 21.6% of complete plans on full captions and 4.2% on shorter captions. Respectively 16.8% and 21.6% of the sampled combinations were absent from the training split. This is a limited measure of recombination. It cannot establish visual novelty or preference.

The training script also reports a separate, deterministic check. With all fields masked, one forward pass and the highest score for each field, accuracy was 83.2% with a full caption and 46.2% with no text. This check has no sampling noise or extra caption guidance.

## Build and test ordinary blocks

[House geometry](/schematics/house-geometry.js) intersects sloping planes, keeps a ridge centred on a block, limits the wing’s rise at the join and provides a one-block overhang. The [builder](/schematics/build-house.js) and [porch rules](/schematics/house-porch.js) add floors, walls, windows, stairs built from cubes, dormers, doors, trim and planting. The doorway remains open. Materials and decoration are procedural.

The post shows the ground layer alone in the footprint view. Later views include all layers constructed by that point. Counts refer to occupied cells after overlapping edits have been resolved.

| House and seed | Footprint | Walls | Roof | Details |
| --- | --- | --- | --- | --- |
| [Bramble](/schematics/?geometry=bramble) | 717 | 3,867 | 5,577 | 5,895 |
| [June](/schematics/?geometry=june) | 337 | 1,345 | 2,183 | 2,409 |
| [Sky](/schematics/?geometry=sky) | 403 | 3,136 | 3,862 | 4,238 |

The geometry test rotates and translates a known survey, checks ideal roof symmetry and exercises extreme wing settings. Its larger sweep cycles seven prompts and 2,000 seeds at variation 1.35. It checks the lot bounds, unique cells, cube materials, ridge heights, entrance clearance and a face-connected route from every block to the ground. It plugs the doorway temporarily and flood-fills from inside, looking for leaks. All 2,000 passed. There were 1,398 distinct sampled field combinations before layout adjustments. These checks don’t prove that every room is reachable or pleasant to play in.

## Reproduce the direct voxel pilot

```sh
node dev/diffusion/corpus.mjs work/data 400 48
python dev/diffusion/pilot.py --threads 6 train work/data work/run --steps 3000 --batch 8
for passes in 32 128
do
  python dev/diffusion/pilot.py --threads 6 --seed 42 sample work/data work/run/model.pt "work/step$passes" \
    --mode whole --steps "$passes" --sampler posterior --air-bias 0 --temperature .60 --per-family 1
done
node dev/diffusion/compare-passes.mjs work/step32 work/step128 work/pairs.json
python dev/diffusion/sweep.py work/data work/run/model.pt work/sweep
node dev/diffusion/explorer.mjs work/data work/sweep work/settings.json
```

The corpus has 400 training and 48 validation buildings per family. It removes duplicate occupied shapes even when their materials differ. A 24 × 32 × 32 tensor in height, depth, width order has seven classes for air, stone, boards, timber, roof, glass and stairs. A separate token marks hidden cells.

The network embeds the tokens, family and hidden fraction, then uses 3D convolutions at several scales, skip connections, group normalization and SiLU activations. Training masks the whole volume, roof, side or random cells. The AdamW learning rate falls from 0.002 to 0.0003 on a cosine schedule. Air receives a loss weight of 0.26. For background on absorbing masks, see [Austin and colleagues on discrete diffusion](https://arxiv.org/abs/2107.03006).

At the last checkpoint, occupied-cell intersection over union inside the hidden region was 61.1% on mixed masks, 44.4% on roof cuts and 59.4% on side cuts. A cell counts as occupied whenever the highest scoring class is anything other than air. This is one-pass masked reconstruction. The pictures in the post are fresh draws from fully hidden volumes.

## Run the models in browser workers

[Try two seeds together](/schematics/?diffusion=live&passes=64&compare=seed&seed=42&second=43). Whole buildings reveal each remaining cell with probability one divided by the number of passes left. Roof and wing edits reveal the most confident cells first, with some random variation and a 0.7 bias toward air. A wing edit preserves x below 2. Roof edits preserve y below 4 for cottages, 3 for roundhouses and 8 for stilt lodges. Only components touching the ground and the protected source blocks survive. Optional roof smoothing, symmetry or profile fitting happens afterward.

The [worker](/schematics/model-worker.js) runs the trained networks in two freestanding WebAssembly modules. The dense network uses double precision to preserve existing plan seeds. The 3D network uses 32-bit floats, SIMD instructions and a 3.75 MiB linear memory per instance, including weights and workspace. Its [packed checkpoint](/schematics/voxel-model.bin) is about 1 MiB. The JavaScript sampler in the worker uses Cinderwild’s seeded random stream. A matching seed in the original PyTorch batch has a different stream. Use **Saved diffusion runs** to see those exact outputs.

The progress bar counts completed passes. Each new pass needs the preceding output. Independent runs can use two workers on devices reporting at least four logical processors. Other devices queue both in one worker. Try [32 versus 1,024 passes](/schematics/?diffusion=live&seed=42&passes=32&compare=passes&passesB=1024) with one seed. The percentage counts both runs together, so 32 passes on A and 496 on B make 528 of 1,056 passes, or 50%. The time estimate accounts for workers running in parallel. After sampling, the workshop waits for lighting and meshing. **Stop** terminates the active workers and restores the prior workshop preview. In voting it leaves the round unscored.

To rebuild the checked-in modules use Clang and wasm-ld 21.1.8 with SIMD and bulk memory enabled. The export command uses a local checkpoint you trained. Keep the test tensors off the public site.

```sh
sh dev/diffusion/wasm.sh
python dev/diffusion/export-voxel.py work/data work/run/model.pt schematics/voxel-model.bin --check work/check
node dev/diffusion/check-voxel.mjs work/check
```

We compared 516,096 WebAssembly scores against PyTorch across three test inputs, one for each family. The largest absolute difference was about 0.000016. All 73,728 cells had the same top choice. The check covers the network. The final block draw still depends on randomness and the chosen finish.

## Repair

[Watch the pilot revise its draft](/schematics/?diffusion=live&grid=32&seed=42&passes=32&repair=rooms&rounds=3&compare=repair). The seven-role draft cannot tell an indoor void from the street. We added labels for room air and an entrance in the training targets. A second network looks at the entire vertical column at once and predicts nine roles for each of its 24 levels. Training includes damaged originals, drafts from the frozen pilot every third update and occasional clean buildings.

At inference the model can both add and erase blocks. After the last round we select a door and use a minimum cut to separate the predicted room from outside air. Reopening the door gives the finished result. The 48-cottage enclosure result in the article includes this geometric step. It tests one room near the entrance. Players may still have trouble using the rest of the building.

```sh
node dev/diffusion/mark-rooms.mjs work/data
python dev/diffusion/repair.py work/data work/run/model.pt work/repair --rooms --steps 4800 --threads 4
python dev/diffusion/export-voxel.py work/data work/repair/repair.pt work/repair/net.bin --check work/repair/check
node dev/diffusion/check-voxel.mjs work/repair/check repair work/repair/net.bin
node dev/diffusion/assess-voxels.mjs 48 32 whole,roof,wing work/repairs.json rooms 3
```

The assessment uses the checked-in model files. To assess your own export, substitute its binary for `schematics/repair-model.bin` in a scratch copy. The full-lot model has a separate sampler for reopening uncertain cells.

## Surfaces

[Invent a building](/schematics/?invent=78&compare=surface) samples a 24 × 24 grid. The four channels are signed distance to the edge, height of the highest visible roof and the two components of the local slope. Each map position covers two blocks on each horizontal axis. Survey surfaces are aligned to the building and projected to a common scale. We discard glass roofs flagged by the survey, very small footprints, bad heights and maps missing more than 4% of their roof samples relative to the valid count. We deduplicate by source ID and by exact raster values before any random flips.

Start with the two Dutch caches above. The Bavarian tool reads six tiles of [LoD2 building geometry](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2). The kit reader extracts geometry from [Low Poly City Kit](https://github.com/kayquer/kit-cidade-lowpoly/tree/7936e2e069c0dee5804eff67b023a3f982af415d). Only use assets you have permission to train on. Keep source archives and manifests with the experiment.

```sh
python dev/diffusion/harvest-bavaria.py work/bavaria --limit 6
git clone https://github.com/kayquer/kit-cidade-lowpoly.git work/kit
git -C work/kit checkout 7936e2e069c0dee5804eff67b023a3f982af415d
node dev/diffusion/kit-surfaces.mjs work/kit/models work/stylized
node dev/diffusion/field-corpus.mjs work/surfaces work/cities work/towns work/bavaria work/stylized
python dev/diffusion/field.py work/surfaces work/survey --steps 10000 --threads 4
python dev/diffusion/export-field.py work/survey/field.pt work/survey/net.bin --check work/survey/check
node dev/diffusion/check-field.mjs work/survey/check work/survey/net.bin
node dev/diffusion/evaluate-field.mjs work/surfaces work/outlines.json 192 work/survey/net.bin
node dev/diffusion/field-passes.mjs work/pass-counts.json 64 "irregular tiered hipped" 4 8 16 32 64 128
```

The original map split contained 16,550 training examples and 1,930 held out. There are twelve independently measured tags, covering size, width, outline, height and roof shape. Only recognised terms affect the model. It has no general text encoder. The 215,896-parameter network learns a velocity prediction from noised maps. AdamW starts at 0.0015 with a cosine schedule, batch 16. We reflect the slope components with the shape. Uncommon outlines, jumps in height and hipped roofs receive extra sampling weight. For the geometry vocabulary see `field-corpus.mjs` and `schematics/shape-match.js`.

We start at random noise and update the whole map each pass. At guidance 1.5 we interpolate past the conditional prediction using the difference from an unconditioned pass. After the last step we extract the largest connected region, fit rectangles and split them where the fit improves. The procedural builder fits roof planes, makes each entrance, joins floors, protects the roof and dresses the walls. The *Model prediction* view colours slopes so that a viewer can see what the fitting step changed.

For novelty we compare occupied footprints after translation, reflection and quarter turns, before and after fitting. A single rectangle has a high chance of matching another rectangle. Footprint overlap divides the intersection area by the union area. The tag-matching experiment and the pass-count test use separate seed lists. The optional four-candidate search ranks only the requested geometry properties. It does not use votes.

## Medieval roofs

[Compare roof training sets](/schematics/?invent=free&land=snows&seed=66&compare=training). The additional harvest queried 20 Dutch town centres. Of 17,839 records, 2,676 carried a construction year between 1100 and 1750. A survey describes the roof standing at survey time. The date may refer to a building that has since been reroofed.

We also used original game meshes under CC0. Start with the blue building OBJs from [KayKit Medieval Hexagon by Kay Lousberg](https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/tree/84fa4e91af6a88989be7c99e0891cede11f2ca38), the GLB zip for [Medieval Village by Quaternius](https://poly.pizza/bundle/Medieval-Village-Pack-NsHhjhlrfY) and the eight whole building OBJs from [Medieval Voxel Assets by Felix Muñoz](https://felixstrefter.itch.io/medieval-voxel-assets). The mesh reader retains one version of each design, skips loose props and estimates slope across nearby columns for stepped roofs. We used 11, 10 and 8 buildings respectively. Of these 29, we reserved five for evaluation. No Tripo gallery assets, screenshots or private ballots entered this corpus.

```sh
node dev/diffusion/harvest-city.mjs work/centres dev/diffusion/old-towns.json 900
python dev/diffusion/medieval-surfaces.py work/kay/addons/kaykit_medieval_hexagon_pack/Assets/obj/buildings/blue work/poly.zip work/art --voxel work/felix
node dev/diffusion/field-corpus.mjs work/mix work/cities work/towns work/bavaria work/stylized work/art --historic=work/centres
python dev/diffusion/field.py work/mix work/guild --adapt work/survey/field.pt --steps 3000 --seed 941 --mix .18 .22 .04 --pitched --threads 3
node dev/diffusion/field-corpus.mjs work/dated --through=1750 work/cities work/towns work/centres
python dev/diffusion/field.py work/dated work/historic --steps 10000 --threads 3
for model in guild historic
do
  python dev/diffusion/export-field.py "work/$model/field.pt" "work/$model/net.bin" --check "work/$model/check"
  node dev/diffusion/check-field.mjs "work/$model/check" "work/$model/net.bin"
done
for model in survey guild historic
do
  node dev/diffusion/style-study.mjs work "$model" 192 survey
done
node dev/diffusion/region-study.mjs work/lands.json 32
```

The adapted model started from the original 10k moving average. Its 18,071 training maps include 285 early buildings through 1550, 1,524 from 1551–1750, 24 game models and 16,238 others. Its 2,628 validation maps include 251 early, 564 later, five game models and 1,808 others. Every source in the original corpus keeps its position in the combined file. We reserved 18%, 22% and 4% of the 48,000 adaptation draws for those three smaller groups. The remainder samples the original training distribution with a pitch preference. Some historic records are already in that distribution. The historic-only model started from scratch with 1,809 training and 815 held-out maps.

| Training set | No pitched section | At least one flat section |
| --- | ---: | ---: |
| Original surveys and city kit | 13 | 94 |
| Same model plus 3k more baseline updates | 16 | 104 |
| Historic mix with pitch preference | 6 | 80 |
| Dutch buildings dated through 1750 | 1 | 70 |

Each row uses the same 192 seeds cycling through six prompts. We measure fitted roofs before imposing local rules. A house with a terrace and a gable contributes only to the last column. A fully flat house contributes to both. To reproduce the extra baseline updates use the adaptation command with a new destination, `--mix 0 0 0` and omit `--pitched`.

## Local materials and terrain

In the [land gallery](./#lands) the land chooses a default tag combination, a roof network and a set of construction rules. You can change the prompt or the roof model. The workshop offers eleven surface lands and one underground setting. Its level clearing and illustrated cavern use the game’s materials, noise, plants and renderer. The [game tours](/blog/turn-left-at-the-bell/#cities) take you to four different cities in generated worlds.

Each region test produces 32 pairs of different seeds for the same local brief. It checks 768 completed buildings, the shape and height constraints, grounded blocks, a clear threshold, air enclosure, a path to each inhabited floor and vote encoding. The walking test uses a two-block-high visitor who can step up or down one block. It requires a reachable floor tile on each level. It does not prove every room is reachable. To test hand-picked extremes run `node dev/diffusion/region-study.mjs work/extremes.json 32 --extremes`. The two buildings in each pair share a height choice. No test ballots are sent. To regenerate the contact sheet and article thumbnails with a running workshop use `node dev/diffusion/post-lands.mjs https://your-preview.example/ work/gallery gallery`.

### From a new roof map to a voxel finish

[Run both networks in the blossom hills](/schematics/?invent=78&land=blossom&seed=78&prompt=irregular+tiered+hipped&heights=8-4-6-4-6&compare=learned&network=varied-50000&passes=16&detail=8&temperature=0.45&protect=1&stairs=1&floor=1). The first model spends 16 passes drawing the roof map. We fit one shell with the chosen floor rises. The left view is the builder’s finish. A second model predicts a new finish for the right view from that same bare shell. The detail pass count, temperature, sampling order and air bias only affect the right side. Turn off shell protection to inspect failures. With protection on, fitted stairs are optional. The progress meter counts both parts of the run. You can save the right-hand schematic independently, with its biome and source credit. A direct rating under the prompt applies to the left side.

## Plans in the game

The [surface villages](/blog/turn-left-at-the-bell/#walks) and [four underground cities](/blog/turn-left-at-the-bell/#cities) use roof maps sampled before release. Both samplers run 32 passes on a 24 × 24 grid with the workshop’s WebAssembly networks and guidance set to 1.5. We ship the fitted plans and use the builder to place blocks as terrain loads. Playing a tour requires no model weights.

| Script | Roof maps | Plans |
| --- | --- | --- |
| [11 lands](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/dev/diffusion/village-plans.mjs) | 64 × 11 = 704 | 16 × 11 = 176 |
| [4 cities](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/dev/diffusion/city-plans.mjs) | 256 × 4 = 1,024 | 44 × 4 = 176 |

Each city keeps eight model plans for each height from one to five storeys, plus four hand-designed landmarks. Lamps and kilns use the survey model. The city in the roots uses the guild mix and the city on the ice uses the historic model.

To trace the little house across the square in the [City of Lamps](/fly/?village=underground&visit=1&at=roofs&view=8), [replay its roof map in the workshop](/schematics/?invent=free&land=underground&seed=lamps-158&prompt=irregular+tiered+broad&heights=varied&roofs=survey&passes=32&guidance=1.5&compare=surface). We used seed `lamps-158` and the words *irregular, tiered, broad*. The first fit spans 41 blocks from wall to wall, with storeys of 5, 7, 5 and 4 blocks. The workshop’s overall dimensions include the overhangs.

The [game plan for that house](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/schematics/city-plans.js#L23) keeps all four roof sections. We fitted them to a 17 × 17 plot with walls spanning 13 blocks. The heights `[0,5,11]` give the ground floor, the upstairs floor and the ceiling above it. The [hall behind it](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/schematics/city-plans.js#L47) has ID `-2`. Negative IDs refer to the hand-designed plans.

To reproduce these results, use a scratch checkout of commit `bf66864`. From its root, run the following commands. They sample new maps from the same seeds into a temporary directory. Each `cmp` should finish silently. The tests use the checked-in plans.

```sh
out=$(mktemp -d)
node dev/diffusion/village-plans.mjs "$out/village-plans.js"
cmp "$out/village-plans.js" schematics/village-plans.js
node dev/diffusion/city-plans.mjs "$out/city-plans.js"
cmp "$out/city-plans.js" schematics/city-plans.js
node tests/village-walks.mjs
node tests/villages.mjs
node tests/towers.mjs
node tests/city-tour.mjs
node tests/cities.mjs
```

The [village test](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/tests/villages.mjs) checks the streets in generated terrain. A [separate test](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/tests/village-walks.mjs) checks the three routes drawn on the map of Heronstead. The [tower test](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/tests/towers.mjs) starts at each doorway and checks the route to every usable upstairs floor tile. The 176 underground plans have 369 upper floors between them. Building each in both palettes gives 738 floor checks. The [city test](https://github.com/creationix/cinderwild/blob/bf668640b9b498f37c50c76809eb4de1ffea2890/tests/cities.mjs) also checks access from outside after the game has placed the caverns, pillars and houses.

## Full lot

[Run the moving-average model with varied floors](/schematics/?diffusion=live&grid=64&network=varied-50000&mode=details&heights=grand&seed=bramble&passes=8&protect=0&compare=original) or [inspect trained checkpoints](/schematics/?checkpoints=latest). The first link downloads numeric weights and predicts new blocks on your own device. The second opens the actual blocks drawn on the training machine, with metrics and a shared camera. The caption gives the exact model and update count.

### What the network sees

A Cinderwild lot is 64 blocks wide, 48 high and 64 deep. The tensor is ordered height, depth, width. The model predicts one of twelve roles per cell. In the default palette these are air, wall, foundation, floor boards, beams, roof, glass, trim, foliage, light or furnace, ridge cap and parquet. A thirteenth input symbol hides a cell. The training target never includes that symbol. A special value in the stored data indicates an absent shell.

The network embeds each cell and its optional shell hint. It reshapes each 2 × 2 × 2 group into eight separately addressable inputs. After a 3D convolutional encoder and decoder with skip connections, each group gets eight separate twelve-way distributions. The hidden fraction and its square, the requested task or building family and coordinates condition the prediction. A learned matrix adds a bias for copying the corresponding shell role.

The 10M through 30M runs use the same 36, 60 and 96 local channels. The small controls use 24, 36 and 48. Four residual attention layers at the coarsest scale communicate across 48 positions in a 3 × 4 × 4 grid. Each head has width 48. The local control keeps those projections and the feed-forward layers while replacing attention with a gate at each position. The convolution-only control omits the exchange block.

| Model | Parameters | Attention width | Feed-forward width |
| --- | ---: | ---: | ---: |
| Small convolution | 281,346 | — | — |
| Small attention | 396,882 | 48 | 96 |
| 10M | 9,995,490 | 432 | 1,548 |
| 20M | 20,005,602 | 624 | 2,364 |
| 30M | 30,006,162 | 768 | 2,988 |

The original pilot used batch normalization, a static split and horizontal flips. The scale experiments use group normalization, FP32, AdamW with gradient norm clipping at 1, a warm-up of 800 updates, and cosine decay from 0.0005 to 0.00005. The mean weights use a running average at first and a decay of 0.998 after step 500. The pilot used 0.99. We keep the optimizer, training and average weights and random state for resuming a long run. No quantization or reduced-precision inference is used in these comparisons.

### Data and orientation

First prepare the three small pilot families above. The first lot corpus adds 4,096 paired houses, each built twice, once with the shell alone and once with the builder’s full finish. We set aside 48 examples per pilot family and another 384 houses. The large runs each use a new example at every batch position. We replay the same deterministic file sequence to compare networks.

```sh
node dev/diffusion/lot-corpus.mjs work/data work/lot-pairs 4096 384
node dev/diffusion/fresh-lots.mjs work/data work/lot-pairs work/fresh 100000
node dev/diffusion/audit-lot.mjs work/lot-pairs work/fresh
node tests/lot-orientations.mjs
node dev/diffusion/lot-fixtures.mjs work/lot-pairs work/fixtures 6 12
```

One test house uses 196,608 mask times and the same number of 64-bit sampling draws. For a large test, add `--stream` after the pass count. Instead of keeping a 720 MiB array pair on disk for 384 houses, the fixture records one SHA-256 digest per seed. During sampling a Node process replays the original JavaScript draws and checks each digest before sending that house to PyTorch. We compared the bytes across all 384 plan seeds and all 384 Custom seeds. Both matched the original files exactly. The six-house review runs also returned identical blocks on all four tasks using either format.

The larger stream retained 84,637 house pairs with 69,379 distinct bare occupied shapes, plus 10,852 cottages, 1,585 roundhouses and 2,926 stilt lodges. All 100,000 finished occupied masks were distinct at generation orientation after removing horizontal offset. The leakage audit compares both bare and finished masks with all eight horizontal rotations and reflections of held-out examples. A mask match ignores material. This filters exact geometric repeats. Related houses can still share roofs or other features.

We apply a quarter turn and optional mirror to the paired record as a unit. In each group of eight successive examples all eight poses appear once in random order. Each example is used once. The twelve-role representation has no facing state. The separate source-schematic test checks directional stairs, logs and furnaces on an asymmetric example, including inverses.

### Training and sampling

```sh
python dev/diffusion/lot.py work/lot-pairs work/pilot --steps 8500 --batch 4 --threads 6
python dev/diffusion/lot.py work/lot-pairs work/scale-attention --small attention --fresh work/fresh --steps 50000 --batch 2 --threads 4 --stop 5000
python dev/diffusion/lot.py work/lot-pairs work/scale-10 --size 10 --fresh work/fresh --steps 50000 --batch 2 --threads 7
```

For the other 5k controls use `--small conv`, `--small local` or `--small attention --no-orientations`, with a different output directory for each. The early stop leaves the 50k learning rate schedule in place. The training seed is 121. Resume an interrupted run with its same settings and `--resume`. The [measured log](./runs.md) lists reviewed checkpoints. The commands give the full recipe, including sizes whose long runs may still be in progress.

An eligible paired house receives its bare hint with probability 0.58. The training mask hides all cells in 22% of examples, the upper part in 12%, one side in 12%, or scattered cells in the rest. The loss uses masked positions. Training decodes every group containing a solid and samples 3.5% of all-air groups. It gives extra weight to changed cells. Inference evaluates the whole lot.

For each 5k checkpoint, freeze the EMA, evaluate against every held-out house, then draw images using a fixed reveal schedule, categorical draws, 12 passes, temperature 0.60, air bias +1 and no shell protection. The six shown seeds are the first six in the held-out house list. To reproduce one checkpoint use the following commands. The renderer uses a running game preview and Playwright Core.

```sh
m=10
step=5000
d="work/scale-$m"
out="work/reports/$m-$step"
python dev/diffusion/score-lot.py work/lot-pairs "$d/lot-$step.pt" "$d/scores-$step.json" --threads 3
python dev/diffusion/sample-lot.py work/lot-pairs work/fixtures "$d/lot-$step.pt" "$out" --threads 3
node dev/diffusion/report-lot.mjs "$out"
node dev/diffusion/render-lot.mjs https://your-preview.example/ "$out"
```

Each task uses the same held-out seed and random draws across checkpoints. **With shell** starts with the entire output masked and supplies a bare companion grid. **From scratch** receives only the family. **New roof** keeps the original below y = 12 and redraws everything higher, even upper walls. **New side** keeps x below 2. Raw samples and post-connectivity samples are both available on disk. The workshop comparison removes components that have no face-connected route to ground, preserving locked cells in edits.

**Edit F1** is twice the number of correct changes divided by the total number of predicted plus required changes. Both change counts refer to differences from the bare input. A correct change has to match the target role exactly. We aggregate over houses and cells before dividing. This metric is computed with a single fully masked prediction. For side and upper edits we use occupied intersection over union inside the mask. Use `--native` to omit the seven extra orientation tests on intermediate checkpoints. The held-out set guides development, so it is not an untouched final test set.

**Roof mirror match** reflects the highest roofing block or ridge cap in each roof column within the roof bounds and keeps the better horizontal axis. Intentional asymmetry can reduce it. **Entry** checks both a frame and a path from the lot edge. The visitor has two blocks of headroom and can step up or down one block. With an input plan we check the intended entrance. With no plan, a heuristic finds framed openings and requires at least one, with all detected portals reachable. **Room** checks air connectivity behind a temporarily plugged planned door. A small space may pass. None of the measures grades beauty.

`compare-scores.mjs` uses 5,000 paired bootstrap resamples of the 384 houses. All rotations of a house stay together. At 5k, global attention gained 1.06 edit F1 points over the parameter-matched local control (95% interval 0.95 to 1.19). It scored 0.26 below the simpler convolution model. Moving from small attention to 10M gained 3.70 points (3.48 to 3.92). Augmentation cost 12.43 points on original orientations, gaining 3.37 on the seven others. These intervals capture test-house variation at one training seed. They cannot estimate variation between independent training runs.

### The 10M control at 50k

[See 5k, 25k and 50k side by side](./images/10m-50k.png). The fixed-height 10M network used 12,038.82 seconds and a peak of 983,000 KiB on seven CPU threads, including validation. On 384 held-out houses at 50k the EMA gave 74.85% edit F1 in the original view and 75.20% over the seven other views. It scored 44.73% on the same plans with new floor elevations. With 12 passes on six ordinary shells, the 45k checkpoint discarded 47 floating blocks and the 50k checkpoint discarded 71. Each had six accessible entrances and two enclosed rooms. The last checkpoint is a useful comparison point even when an individual picture was better earlier.

```sh
node dev/diffusion/post-lot.mjs https://your-preview.example/ work/10m-50k.png work/reports/10-5000 work/reports/10-25000 work/reports/10-50000
```

### Training on inventions

[Compare the two 5k finishes on a new invention](/schematics/?checkpoints=mixed&test=invent&step=5000&task=details&seed=hold-2&against=attention). We kept the first 10,000 positions of the fresh stream, replacing alternate house pairs with 3,910 newly generated tag-conditioned inventions. These used the original survey roof map model, then the same builder for both input and answer. The 384 invented holdouts are disjoint from both training streams. These were regenerated examples, independent of the voting database.

```sh
node dev/diffusion/invent-pairs.mjs work/lot-pairs work/fresh work/invent-mix 10000 384
node dev/diffusion/audit-lot.mjs work/lot-pairs work/invent-mix work/invent-mix
python dev/diffusion/lot.py work/lot-pairs work/scale-mixed --small attention --fresh work/invent-mix --steps 50000 --stop 5000 --threads 4 --batch 2
node dev/diffusion/lot-fixtures.mjs work/invent-mix work/invent-fixtures 6 12
```

Run the scorer with `--holdout work/invent-mix` and the sampler with that option and `work/invent-fixtures`. On the 384 inventions, edit F1 rose from 54.1% to 60.6%. On the original plans it fell by 0.67 points. Across 384 actual 12-pass inventions, the number of loose blocks fell from 19,340 to 15,751. Accessible entries fell from 338 to 193. Enclosed rooms went from 83 to 82. A model can get closer to the target on average while losing a highly important feature.

### Custom roofs with varied floors

We repeated the 5k test as a two-by-two experiment. First we kept or replaced 3,910 plans with Custom inventions. Then we kept the six-block storeys or changed the heights. Each pair of Custom streams uses the same seeds, prompts and predicted roof maps in the same order. For every invention we first checked that rebuilding its even version reproduced every byte of the reference. We then checked the finished building for a closed envelope, a clear entrance and a walkable landing on each storey.

We also rebuilt all 384 unseen inventions. These use 103 height profiles. The 21 single-storey controls with a rise of six are identical across the two tests. Every other test shape had to be separate, including reflections, quarter turns and shifts. The sampler uses the same random draws for the same houses in every run.

[See the two varied runs on an unseen tiered house](/schematics/?checkpoints=mixedv&test=custom&step=5000&task=details&seed=hold-2&against=varied). Each training stream contains 10,000 examples. Thirteen of the 3,910 Custom maps in the new stream needed a different height choice to avoid reserved geometry. We changed the heights on those same maps. The final stream has 136 Custom height profiles, 7,710 distinct bare house shapes and 10,000 distinct targets. We checked the packed data again, separately from generation.

| Trained on | Even Custom F1 | Varied Custom F1 | Removed | Entries | Enclosed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plans, even | 54.1% | 32.4% | 34,313 | 329 | 27 |
| Mix, even | 60.6% | 33.1% | 44,505 | 201 | 27 |
| Plans, varied | 47.7% | 47.3% | 30,852 | 275 | 19 |
| Mix, varied | 56.9% | 57.8% | 26,449 | 217 | 33 |

Both F1 columns score one prediction per house. The last three columns cover all 384 varied test buildings after 12 passes with shell protection off. A reachable entrance and an enclosed room are separate tests. Training on Custom maps gave 10.45 more points on the varied Custom set when both runs used varied heights. The paired 95% interval was +9.83 to +11.08 points across test houses. The difference on the ordinary varied plans was just +0.22 points (−0.02 to +0.45). Each model had one training seed. We saw more precise changes on inventions, but 58 fewer reachable entrances. These trials do not show that players prefer the result.

```sh
# First generate fresh-varied, floors, slabs-probe and upper-slabs as below.
node dev/diffusion/vary-inventions.mjs work/invent-mix work/fresh-varied work/invent-varied work/lot-pairs work/floors work/slabs-probe work/upper-slabs
for stream in fresh fresh-varied invent-mix invent-varied
do
  node dev/diffusion/audit-lot.mjs work/invent-varied "work/$stream" work/invent-mix work/lot-pairs work/slabs-probe work/upper-slabs
  node dev/diffusion/audit-lot.mjs work/invent-varied "work/$stream" work/floors
done
python dev/diffusion/lot.py work/lot-pairs work/scale-mixedv --small attention --fresh work/invent-varied --steps 50000 --stop 5000 --threads 3 --batch 2
node dev/diffusion/lot-fixtures.mjs work/invent-mix work/invent-all 384 12 --stream
node dev/diffusion/lot-fixtures.mjs work/invent-varied work/custom-all 384 12 --stream
for run in attention mixed varied mixedv
do
  d="work/scale-$run"
  python dev/diffusion/score-lot.py work/lot-pairs "$d/lot-5000.pt" "$d/custom-scores-5000.json" --native --holdout work/invent-varied
  python dev/diffusion/sample-lot.py work/lot-pairs work/custom-all "$d/lot-5000.pt" "work/reports/all-$run-custom" --holdout work/invent-varied --tasks details
  node dev/diffusion/report-lot.mjs "work/reports/all-$run-custom"
done
node dev/diffusion/compare-scores.mjs work work/mix-custom.json 5000 --custom attention mixed varied mixedv
```

At 50k we also ran the **plans, varied** model on the Custom examples. It reached 58.0% edit F1, removed 6,574 floating blocks, reached 365 entrances and enclosed 223 rooms. [Scrub the steps on one invention](/schematics/?checkpoints=varied&test=custom&step=50000&task=details&seed=hold-2&against=step-5000).

[Compare 10M finishes on the same inventions](/schematics/?checkpoints=10v&test=custom&step=50000&task=details&seed=hold-2&against=10). At 50k the move from even to varied training gave a 21.97-point improvement (95% interval +20.48 to +23.44). Enlarging the varied network from 397k to 10M made very little difference on these roofs. Its score was 0.09 points lower (−0.47 to +0.30). Both had 365 reachable entries. The 10M run discarded fewer blocks but enclosed fewer rooms. [Read the complete transfer results](./runs.md#do-longer-runs-transfer-to-new-roofs).

To continue the mixed run, we keep the first 10,000 positions byte for byte and start drawing maps at `mix-4445`. The source order, held-out shapes and sampler settings stay fixed. Each subsequent house slot alternates between a Custom invention and a house plan. We reject a map if the varied house loses a landing, fails the envelope test, duplicates a finished training shape or matches a held-out shape. The output goes in a new folder so the original 5k run can always be reconstructed.

We generated 100,000 distinct finished masks for the long run. Of 84,637 paired houses, 42,319 came from Custom and 42,318 from plans. Another 15,363 examples train the other tasks. The paired houses produced 80,280 distinct bare masks. Generating the extension took 3 hours 43 minutes and peaked at 809 MiB of memory. A second audit found no overlap with the reserved buildings after turning, mirroring or shifting them. We verified that the first 10,000 examples matched the short run byte for byte, then resumed from update 5,000 including the optimizer and moving average.

| Custom inventions | One floor | Two | Three | Four | Height profiles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Training | 12,353 | 10,309 | 8,693 | 10,964 | 136 |
| Held out | 112 | 94 | 80 | 98 | 103 |

In the training set, 1,586 Custom prompts include all three words *irregular*, *tiered* and *hipped*. Of those, 106 use exactly that combination. Fifteen of the 384 held-out prompts include those three words. None of those fifteen met all three shape tests after we fitted the planes. For example, [hold-226](/schematics/?invent=free&seed=hold-226&prompt=irregular+tiered+hipped&heights=varied&style=slate&roofs=survey&passes=32&guidance=1.5&compare=finishes&network=varied-5000&againstNetwork=varied-50000&detail=12&temperature=0.6&sampler=posterior&air=1&protect=0) has an irregular footprint and two different storey heights but no hipped plane. Its footprint and roof come from the same map in both views. The 50k voxel model on the right makes the walls more orderly than the 5k model on the left. Neither gets to redesign the original roof.

```sh
node tests/custom-training.mjs
node dev/diffusion/extend-inventions.mjs work/invent-mix work/invent-varied work/fresh-varied work/invent-long work/lot-pairs work/floors work/slabs-probe work/upper-slabs
node dev/diffusion/audit-lot.mjs work/invent-long work/invent-long work/invent-mix work/lot-pairs work/slabs-probe work/upper-slabs
node dev/diffusion/audit-lot.mjs work/invent-long work/invent-long work/floors
python dev/diffusion/lot.py work/lot-pairs work/scale-mixedv --small attention --fresh work/invent-long --steps 50000 --threads 3 --batch 2 --resume
```

#### What changed after 50k?

[Compare the two finishes on Custom roofs](/schematics/?checkpoints=mixedv&step=50000&task=details&seed=hold-2&against=varied&test=custom) or [follow the two learning curves](/blog/moving-the-floor/?study=custom&step=50000#learning). For the two 397k networks, the difference in edit F1 was **+14.43 points** on varied Custom roofs (paired 95% interval +13.83 to +15.05). On ordinary varied plans it was **−5.15 points** (−5.42 to −4.88). Both networks learned from 100,000 examples. Replacing half the house plans with inventions meant seeing half as many ordinary houses.

| Training | Test | One-pass edit F1 | 12-pass edit F1 | Glass F1 | Removed | Entries | Enclosed |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Plans | Plans | 66.55% | 65.97% | 75.84% | 6,554 | 371 | 116 |
| Mix | Plans | 61.40% | 58.91% | 67.47% | 8,560 | 374 | 141 |
| Plans | Custom | 58.00% | 56.52% | 70.63% | 6,574 | 365 | 223 |
| Mix | Custom | 72.43% | 68.60% | 80.05% | 7,795 | 351 | 310 |

The last five columns measure 384 complete samples in each row, grounded with no shell guard or fitted stairs. A room counts if it passes the enclosure test. Entry is a separate check. On the ordinary plans with upper storeys, the mixed network placed glass at 87.9% of newly required positions but kept 8.1% of obsolete glass, up from 2.2% for plan training. On the seven other orientations of the even plans, its edit score was 61.54%, close to the original 61.23%.

Training the mix took 949.35 seconds to 5k and 5,455.34 more to 50k, with a peak of 830,724 KiB. The public FP32 model is 1,589,896 bytes. Across three test grids the largest absolute difference in WebAssembly logits from PyTorch was 0.00003815, with zero changes in the most likely block.

### Finding an irregular, tiered, hipped house

A match describes the fitted roof, before either the builder or voxel model adds details. We measure the visible roof planes at the centres of the map cells. The footprint must cover at most 80% of its bounding rectangle. For a tier, count neighbouring occupied cells whose heights differ by at least five blocks. That count must reach 0.65 times the square root of the footprint area in cells. A visible hipped plane must cover at least 5% of the occupied cells. A building can still have a flat wing.

We asked for exactly *irregular tiered hipped* with varied floors on the original survey lot, 32 passes and 1.5 guidance. Starting at `hip-0`, we took the first 64 multi-storey fits passing all three checks, with an enclosed ground floor and a walkable entrance and landing on each level in the builder’s version. This took 1,314 draws. There were 19 two-storey, 32 three-storey and 13 four-storey houses with 38 different height sequences. Across all three 100,000-example training streams, no bare or finished building matched one of the 64, including shifts, turns and reflections.

In the workshop, **Find all tags** uses the same shape checks with your prompt and your land. It looks at up to 64 new seeds on **Shuffle** and stops early when one passes. If none pass, we show the closest match and list the tags we found. The link saves the selected seed so opening it requires one roof draw. This option never compares the voxel outputs or uses votes.

At 5,000 updates, including Custom roofs in training raised one-pass edit F1 from 51.6% to 57.4% on this narrower test (paired difference +5.75 points, 95% interval +5.00 to +6.53). After 12 passes the edit scores were 46.8% and 53.4%. Reachable entrances fell from 42 to 35, and only one house in either group enclosed a room. These are samples before shell or stair repairs.

At 15,000 updates the mixed model had the higher 12-pass edit score again, 61.8% vs 55.1%. It enclosed 32 rooms vs 10, but had fewer walkable entrances, 40 vs 52. Neither model reached the upper levels without help. Both passed all three checks on all 64 buildings with protection and stairs enabled. [Try both 15k models on a 9 / 6 / 4 house](/schematics/?invent=free&seed=hip-47&prompt=irregular+tiered+hipped&heights=varied&passes=32&guidance=1.5&search=64&compare=finishes&network=varied-15000&againstNetwork=mixedv-15000&detail=16&temperature=0.55&air=1.4&sampler=revise&protect=0) with protection off. This link uses the browser’s 16-pass revision sampler. To reproduce the study, switch to random order, 12 passes, temperature 0.60 and air bias 1.

At 50k, the mixed network gained 11.24 points over the 397k plan model on a single prediction per block (+10.47 to +12.01). After 12 passes it still led the field on edits and glass. It left more loose blocks than any of the models trained only on varied plans. [See the same three examples at 5k](./images/inventions-5000.png), [15k](./images/inventions-15000.png) and [50k](./images/inventions-50000.png).

| 50k training | One-pass edit F1 | 12-pass edit F1 | Glass F1 | Removed | Entries | Rooms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 10M, even | 35.90% | 35.42% | 43.85% | 2,373 | 56 | 23 |
| 397k, varied | 61.40% | 59.79% | 72.51% | 1,086 | 62 | 36 |
| 10M, varied | 61.14% | 59.69% | 71.62% | 491 | 62 | 35 |
| 20M, varied | 62.72% | 61.31% | 72.22% | 530 | 48 | 27 |
| 30M, varied | 61.91% | 60.46% | 72.09% | 460 | 58 | 40 |
| 397k, varied with inventions | 72.64% | 68.84% | 80.20% | 1,290 | 57 | 40 |

On all 64 examples the network alone failed to make a route to every inhabited floor. All six models passed the entrance, enclosure and landing checks with both finishing switches on. The sample settings below match the checkpoint gallery. [The voting sampler](#does-revisiting-a-block-correct-mistakes) uses 16 passes.

```sh
node dev/diffusion/tiered-test.mjs work/invent-varied work/tiered
node dev/diffusion/lot-fixtures.mjs work/tiered work/tiered-all 64 12 --stream
node dev/diffusion/audit-lot.mjs work/lot-pairs work/fresh work/tiered
node dev/diffusion/audit-lot.mjs work/lot-pairs work/fresh-varied work/tiered
node dev/diffusion/audit-lot.mjs work/invent-long work/invent-long work/tiered
step=50000
runs="varied 10 10v 20v 30v mixedv"
reports=""
for id in $runs
do
  d="work/scale-$id"
  out="work/reports/tiered-$id-$step"
  python dev/diffusion/score-lot.py work/lot-pairs "$d/lot-$step.pt" "$d/tiered-scores-$step.json" --holdout work/tiered --native --details
  python dev/diffusion/sample-lot.py work/lot-pairs work/tiered-all "$d/lot-$step.pt" "$out" --holdout work/tiered --tasks details
  node dev/diffusion/report-lot.mjs "$out"
  reports="$reports $out"
done
node dev/diffusion/compare-scores.mjs work "work/tiered-$step-delta.json" "$step" --tiered $runs
node dev/diffusion/finish-scores.mjs work/tiered "work/tiered-$step-scores.json" $reports
node dev/diffusion/finish-study.mjs work/tiered "work/tiered-$step-access.json" $reports
node dev/diffusion/post-lot.mjs https://cinderwild.com work/gallery.png "work/reports/tiered-varied-$step" "work/reports/tiered-mixedv-$step"
```

## Varied floor heights

[Compare the same geometry](/schematics/?geometry=sky&seed=sky&storeys=3&heights=grand&compare=heights) or [vote blind on floor proportions](/schematics/?view=votes&family=heights). A height is the distance in blocks from the walking surface of one level to the next. Storeys share elevations across wings. We draw the height before placing slabs, beam bands, windows, stairs, balconies, eaves or dormers.

| Setting | Ground floor | First upper floor | Higher floors |
| --- | ---: | ---: | ---: |
| Even | 6 | 6 | 6 |
| High ground floor | 9 | 5 | 4 |
| High upper floor | 5 | 7 | 4 |
| Varied | 5–9 | 4–7 | 4–6 |

Varied heights exclude the preceding rise. A hall, lodge, forge or shrine starts at 7–9. Snow houses use 5–7. The plan builder has switchback flights. In the regional builder the stairs wind up within a small interior space. Links to the original survey or plan builder without a height setting preserve the old six-block layout. You can also [set rises for a Custom invention with no land selected](/schematics/?invent=78&seed=78&prompt=irregular+tiered+hipped&heights=9-4-6-4-6&compare=heights&againstHeights=5-7-6-4-6). The original builder uses up to four of the five settings. At an intersection we use the highest roof to close the building and the highest wall to decide how many floors stay underneath. This preserves a tower’s stair landing under the ridge of a lower wing. The original even-height survey keeps its historical rows for replay. Run `node tests/invent.mjs 96` to check enclosure, entries and at least four reachable tiles per inhabited upper level across six height settings on each of 96 Custom roof maps.

Choose **Set each floor** to enter rises directly. [Live voxel comparisons](/schematics/?diffusion=live&grid=64&network=varied-50000&mode=details&seed=bramble&heights=5-7-6&againstHeights=8-4-6&compare=heights&protect=0&passes=8) hold the prompt, plan, network, pass count and sampling seed fixed. The builder reconstructs both shells. The worker starts each prediction from a fresh input grid. For [a regional invention](/schematics/?invent=free&land=underground&heights=9-7-6-6-6&seed=25&compare=heights&againstHeights=5-4-4-5-6&passes=16), we draw the roof map once, then refit its sections to each set of elevations. This can also change where the wings join or how many storeys fit. A link can carry three rises for each plan or five for each regional building. Unused upper rises are ignored. The cutaway shows the same storey on both sides by clipping at each side’s own ceiling.

For the controlled experiment we rebuilt the 384 test plans with their original seed, prompt and wing. This produced 59 height sequences. Twenty single-storey controls happen to keep a rise of six. For training, each original plan passes the original acceptance checks before we change its elevations. We fingerprint the rebuilt bare and finished versions against both test sets. The 5k stream had 7,819 paired houses and 2,181 other buildings. The complete 100,000-example stream includes 84,637 paired houses with 82,804 distinct bare masks (up from 69,379), 60 height sequences and 100,000 distinct finished masks. No pair needed a fallback height. The family and seed sequences match. Generating the varied-height corpus took 15 minutes 14 seconds on the training machine. Independently verify both streams, including translated, rotated and mirrored shapes.

```sh
node tests/storeys.mjs 120
node dev/diffusion/floor-corpus.mjs work/lot-pairs work/floors
node dev/diffusion/fresh-lots.mjs work/data work/lot-pairs work/fresh-varied 100000 work/floors
node dev/diffusion/audit-lot.mjs work/lot-pairs work/fresh work/floors
node dev/diffusion/audit-lot.mjs work/lot-pairs work/fresh-varied work/floors
python dev/diffusion/lot.py work/lot-pairs work/scale-varied --small attention --fresh work/fresh-varied --steps 50000 --stop 5000 --batch 2 --threads 5
python dev/diffusion/lot.py work/lot-pairs work/scale-uncued --small attention --fresh work/fresh --steps 50000 --stop 5000 --batch 2 --threads 4 --no-floor-cycle
python dev/diffusion/lot.py work/lot-pairs work/scale-neutral --small attention --fresh work/fresh-varied --steps 50000 --stop 5000 --batch 2 --threads 4 --no-floor-cycle
python dev/diffusion/lot.py work/lot-pairs work/scale-varied --small attention --fresh work/fresh-varied --steps 50000 --batch 2 --threads 4 --resume
python dev/diffusion/lot.py work/lot-pairs work/scale-10v --size 10 --fresh work/fresh-varied --steps 50000 --batch 2 --threads 6
for size in 20 30
do
  python dev/diffusion/lot.py work/lot-pairs "work/scale-${size}v" --size "$size" --fresh work/fresh-varied --steps 50000 --batch 2 --threads 7
done
```

The generated houses split into 26,961 one-storey, 32,041 two-storey and 25,635 three-storey homes. No two adjacent floors of a training house had the same rise. This is a strong rule, so the even test set matters too. It checks whether the model can still handle repetition when the building calls for it.

| Storey | 4 blocks | 5 blocks | 6 blocks | 7 blocks | 8 blocks | 9 blocks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ground | 0 | 16,868 | 17,047 | 16,934 | 16,941 | 16,847 |
| Second | 17,270 | 13,503 | 13,504 | 13,399 | 0 | 0 |
| Third | 8,097 | 8,802 | 8,736 | 0 | 0 | 0 |

The position input also has a shortcut. Three channels mark the vertical patch number modulo three. With two blocks per patch that repeats every six blocks. For the second control we set those channels to zero with `--no-floor-cycle` and left absolute coordinates intact. Both no-cycle runs used the same 10,000 examples as their respective controls. The exported projection ignores the three channels so the same browser kernel works.

### A test that follows the windows

```sh
node dev/diffusion/lot-fixtures.mjs work/floors work/floor-fixtures 6 12
node dev/diffusion/lot-fixtures.mjs work/floors work/floors-all 384 12 --stream
for m in attention varied uncued neutral
do
  d="work/scale-$m"
  python dev/diffusion/score-lot.py work/lot-pairs "$d/lot-5000.pt" "$d/scores-5000.json" --threads 3
  python dev/diffusion/score-lot.py work/lot-pairs "$d/lot-5000.pt" "$d/floors-scores-5000.json" --holdout work/floors --native --threads 3
  out="work/reports/floors-$m-5000"
  python dev/diffusion/sample-lot.py work/lot-pairs work/floor-fixtures "$d/lot-5000.pt" "$out" --holdout work/floors --threads 3
  node dev/diffusion/report-lot.mjs "$out"
  out="work/reports/all-$m-floors"
  python dev/diffusion/sample-lot.py work/lot-pairs work/floors-all "$d/lot-5000.pt" "$out" --holdout work/floors --threads 3 --tasks details
  node dev/diffusion/report-lot.mjs "$out"
done
node dev/diffusion/compare-scores.mjs work work/old.json 5000 attention varied neutral uncued
node dev/diffusion/compare-scores.mjs work work/moved.json 5000 --floors attention varied neutral uncued
node dev/diffusion/storey-scores.mjs work work/floor-check.json attention varied neutral uncued
node dev/diffusion/storey-access.mjs work work/access.json attention varied neutral uncued
node dev/diffusion/post-floors.mjs work work/floors.png
```

The single-pass edit F1 gain was 14.77 points on the rebuilt houses (paired 95% interval 13.97 to 15.55). It cost 2.42 points on the original houses (−2.57 to −2.26). For the [wall pictures](./images/floors.png) and counts below we also sampled every house for 12 passes at each checkpoint with shell protection off. We removed unsupported components before counting.

Of the 384 houses, 244 have more than one storey. We compare only locations that are walls in both bare shells and whose target material changed, up to the lower of the two attic levels. A new glass position is one that requires glass only after the floors move. An obsolete one requires it only before the move. For a beam we additionally require the relevant floor to have moved. We pool cells, so a wide house contributes more than a narrow house. These are conditional rates on the affected cells, not whole-window precision or the percentage of houses completed.

| What the model placed | Cells checked | Even training | Varied training |
| --- | ---: | ---: | ---: |
| Glass where newly required | 27,898 | 11.3% | 76.6% |
| Glass where obsolete | 32,324 | 39.9% | 6.2% |
| Beams at new levels | 29,737 | 54.8% | 99.2% |
| Beams at obsolete levels | 29,640 | 76.3% | 19.3% |

[See the same three-storey shell under both models](/schematics/?checkpoints=varied&test=floors&step=5000&task=details&seed=lot-1&against=attention). Better alignment did not fix whole houses. All 384 procedural targets passed the enclosure and access checks. The original and varied networks respectively produced 302 and 236 accessible entries, 10 and 22 enclosed rooms, and 35,547 and 35,503 unsupported blocks.

### Does the effect survive at 10M?

We repeated the test with two 9,995,490-parameter networks. Both used 5,000 updates, 10,000 fresh examples and the same augmentation schedule. The version trained on varied floor heights scored 50.38% for edits on the modified houses, up from 34.46% (gain 15.92 points, paired 95% interval 14.98 to 16.84). On even heights it scored 50.30%, down from 54.53% (−4.23 points, interval −4.42 to −4.03).

[Compare the rear walls](./images/floors-10m-5k.png) or [rotate the same house](/schematics/?checkpoints=10v&step=5000&task=details&seed=lot-1&against=10&test=floors). Here are the 12-pass samples, with the same conditions as the compact network above.

| Training heights | New glass | Obsolete glass ↓ | New beam | Obsolete beam ↓ | Accessible entries | Enclosed rooms | Unsupported blocks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Six blocks | 25.5% | 34.8% | 62.2% | 63.4% | 184 | 23 | 17,580 |
| Varied | 78.6% | 7.7% | 98.6% | 19.2% | 181 | 29 | 22,116 |

Both missed all 361 upper floors. The move to varied training improved alignment but slightly reduced the number of reachable entries. For the larger size comparison we use the same varied stream as `10v` for `20v` and `30v`. The even-height 10M run remains the control for changing the training set.

#### Two 10M networks at 50k

[Turn the matched pair](/schematics/?checkpoints=10v&step=50000&task=details&seed=lot-1&against=10&test=floors) or [compare their rear walls](./images/floors-10m-50k.png). The varied run used 13,287.20 seconds and peaked at 1,103,840 KiB. Its single-pass edit F1 was 71.75% on the original 384 shells and 72.10% across their seven other poses. For changed floors the score rose from 44.73% to 71.49%. The paired change was +26.76 percentage points (95% interval +25.46 to +28.05). On the original even floors it was −3.10 points (−3.30 to −2.92). These intervals resample houses. They do not include variation across training seeds.

| Training heights | New glass | Obsolete glass ↓ | New beam | Obsolete beam ↓ | Accessible entries | Enclosed rooms | Unsupported blocks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Six blocks | 20.1% | 21.0% | 48.7% | 46.2% | 341 | 120 | 15,212 |
| Varied | 87.6% | 1.0% | 99.1% | 8.6% | 384 | 134 | 3,095 |

These are 12-pass samples before shell protection or stair fitting. The window and beam columns cover 244 multi-storey plans. The last three columns cover all 384 samples. The two raw models provided a route to all floors in two and zero multi-storey cases respectively. Stair fitting succeeded in all 244 with each model.

[Explore the learning curves](/blog/moving-the-floor/#learning). The chart and tables share one source. After rendering each checkpoint, inspecting its samples, recording a note and scoring the paired tests, run `node dev/diffusion/checkpoint-log.mjs work runs.md scores.json`. This checks the held-out case IDs and model metadata before writing the tables and chart data. The chart uses steps that have been reviewed for every network in the selected comparison. For model sizes, select a score to see that network on the left and the next smaller one on the right. The smallest compares with 10M.

### More attention capacity on varied floors

We kept the stream of 100,000 examples, seed, batches of two, augmentation and 50,000-update schedule. The 10M, 20M and 30M configurations use the same local layers. We widened the attention layers and their feed-forward networks. The 397k reference uses smaller local layers as well. [Every step, with links to rotate each pair](./runs.md#does-a-larger-network-follow-moved-floors).

#### First comparison at 5k

[Try the 30M model beside the 20M one](/schematics/?checkpoints=30v&step=5000&task=details&seed=lot-1&against=20v&test=floors). All four networks saw the same first 10,000 training examples. The table uses 384 held-out plans with varied heights. Only the first score comes from one forward pass. The other columns measure the 12-pass houses. For changed glass positions we count the 244 multi-storey cases.

| Network | Edit F1 | New glass | Obsolete glass ↓ | Removed | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 397k | 47.96% | 76.6% | 6.2% | 35,503 | 236 | 22 |
| 10M | 50.38% | 78.6% | 7.7% | 22,116 | 181 | 29 |
| 20M | 51.89% | 77.1% | 8.0% | 24,440 | 173 | 35 |
| 30M | 51.16% | 76.5% | 8.4% | 22,725 | 187 | 49 |

[See all four models at 5k](./images/sizes-5k.png). With the shell, all four knew where to put the long clay ridge. After we removed the top of the slate roof, none finished it cleanly. On a blank lot, the 397k model left a patch of floor and the three larger ones raised disconnected walls. No blank lot passed the entrance check in the six-seed picture set. The 30M model trailed 20M by 0.73 edit points (paired 95% interval −0.87 to −0.59), while enclosing 14 more rooms.

#### After 50k updates

| Parameters | Even plans | Other poses | Varied plans | Varied Custom | First slab | Upper slab |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 396,882 | 66.71% | 66.70% | 66.55% | 58.00% | 92.9% | 92.5% |
| 9,995,490 | 71.75% | 72.10% | 71.49% | 57.91% | 94.8% | 90.5% |
| 20,005,602 | 70.69% | 70.89% | 70.85% | 59.19% | 93.8% | 91.8% |
| 30,006,162 | 69.85% | 70.30% | 70.44% | 59.13% | 94.1% | 90.7% |

All columns use one prediction per cell. The first four report edit F1 on 384 plans and the separate 384 Custom buildings. The other poses column uses the seven remaining orientations of each even plan. The final two columns check whether glass follows a single moved slab in matched pairs, described below. [Plan comparison at 50k](/schematics/?checkpoints=20v&step=50000&test=floors&task=details&seed=lot-1&against=10v) and [Custom comparison](/schematics/?checkpoints=20v&step=50000&test=custom&task=details&seed=hold-2&against=10v).

Going from 10M to 20M cost 0.63 points on the varied plans (paired 95% interval −0.79 to −0.47) and gained 1.28 points on the new roofs (+1.05 to +1.51). The 20M run took 13,339.35 seconds with seven threads, peaking at 1,337,364 KiB. Its FP32 file is 80,025,884 bytes. The largest WebAssembly logit difference from PyTorch was 0.000058 or less, with zero changes to the winning class across the three test grids.

With 12 passes on the varied plans, the 20M model found 88.1% of the new glass and kept 1.6% of the obsolete glass. It found 99.4% of the new beams and kept 8.6% of the obsolete ones. The complete sample discarded 3,973 unsupported blocks. After sampling, [the entry and enclosure counts](#finishing-the-same-houses-twice) moved in opposite directions on the Custom buildings.

The [30M model](./images/sizes-50k.png) scored 0.41 points below 20M on the varied plans (−0.55 to −0.28). On Custom roofs the difference was −0.06 points (−0.30 to +0.19). These paired bootstrap intervals measure variation across the held-out buildings. We trained one network of each size, so they don’t account for variation between training runs. [Compare 10M and 30M at the same step](/schematics/?checkpoints=30v&step=50000&test=floors&task=details&seed=lot-1&against=10v).

With 12 passes on the varied plans, 30M placed 87.2% of new glass and retained 1.0% of obsolete glass. For beams the rates were 99.3% and 8.9%. We discarded 3,320 unsupported blocks. The 30M training run took 10,071.47 seconds with seven threads and peaked at 1,561,844 KiB. The 120,028,124-byte FP32 export gave the same winning class as PyTorch everywhere on the three test grids. Its largest absolute logit difference was 0.00006104.

### Windows at each storey height

A long strip of extra glass can make a window hit rate look good. Here we count every missing **and** misplaced pane. The glass F1 score is twice the number of exactly matched glass blocks divided by the number predicted plus the number required. Each row counts cells strictly above that storey’s walking surface and below the next one, anywhere in the lot. The row labelled 4 covers 103 storeys on the 384 test plans and 186 on the separate set of 384 Custom buildings.

| Rise in blocks | Plan storeys | Even 10M | Varied 10M | Custom storeys | Even 10M | Varied 10M |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 4 | 103 | 32.8% | 79.1% | 186 | 32.6% | 71.3% |
| 5 | 160 | 46.9% | 81.6% | 233 | 37.6% | 73.5% |
| 6 | 167 | 61.8% | 82.7% | 226 | 53.8% | 74.6% |
| 7 | 165 | 53.2% | 82.3% | 139 | 42.3% | 74.9% |
| 8 | 72 | 66.4% | 85.1% | 68 | 64.9% | 66.5% |
| 9 | 78 | 38.2% | 83.1% | 80 | 38.2% | 67.7% |

Both models ran for 50k updates. We sampled 12 passes per house, dropped unsupported blocks and left all repairs off. The six-block row includes upper storeys that start above a taller or shorter hall. It differs from testing a house with every floor six blocks high. Compare the two training sets **within a row**. Four-block storeys are always upstairs and nine-block halls are always on the ground, so differences between rows can reflect the position as well as the height.

The script also computes edit F1 on the actual sampled houses. It counts changes from the bare hint, including newly empty cells. The global glass score includes the attic and glass on the slab itself. Use the 50k samples from [the finishing experiment](#finishing-the-same-houses-twice).

```sh
node dev/diffusion/finish-scores.mjs work/floors work/sampled-floors.json work/reports/final-10-floors work/reports/final-10v-floors
node dev/diffusion/finish-scores.mjs work/invent-varied work/sampled-custom.json work/reports/final-10-custom work/reports/final-10v-custom
```

### Moving only the interior floor

[Move the floor in the article](/blog/moving-the-floor/#move). The two floor settings show the original back wall predictions for lot 1. To regenerate both SVGs, pass the article directory as the last argument to the 50k plot command below.

The taller roof and changed wing in a varied shell might hint at the storey heights. We isolated the effect of the floor itself. We kept 225 of the 244 multi-storey houses. The other 19 had a wing whose roof ended on the floor we needed to move. The two versions have first and second storeys of 5 and 7 blocks, then 8 and 4 blocks. An optional third storey stays at 6. The input grids match everywhere except for one interior plank surface lifted three blocks. Both the data generator and the scorer verify that. We checked both training streams against all 450 bare and finished shapes in all eight orientations. Neither training stream contained a match.

We hide every target block. Each network makes one most-likely prediction per cell, with no sampling, structural repair or cleanup. We look at wall locations where the builder puts glass in exactly one version. A hit requires glass in the correct version and no glass at that location in the other. A beam hit uses the same rule at elevations 5 and 8. All 66,946 glass changes and 33,521 beam changes count equally. To reveal oversized windows, we separately measure **precision**, the share of all predicted glass on the common walls that belongs there, and **recall**, the share of target glass found. Both include positions that stay the same.

| Network at 5k | Glass moves correctly | Beam moves correctly | Glass precision | Glass recall |
| --- | ---: | ---: | ---: | ---: |
| 397k, even | 22.8% | 49.6% | 46.8% | 70.1% |
| 397k, varied | 94.4% | 93.0% | 51.2% | 95.6% |
| 10M, even | 25.6% | 38.0% | 51.9% | 63.8% |
| 10M, varied | 87.5% | 92.7% | 53.4% | 94.9% |

[See the rear elevations](./images/slabs-10m-5k.png). The reported counts use every wall. A whole strip of glass at the correct height can score very well for movement and poorly for precision. [At 50k](./images/slabs-10v-50000.png) the varied 10M model put 136,070 of its 183,406 glass blocks on target. It put the glass in the correct version of the pair and left the other clear at 63,462 of the 66,946 changed positions.

| Network at 50k | Glass moves correctly | Beam moves correctly | Glass precision | Glass recall |
| --- | ---: | ---: | ---: | ---: |
| 397k, varied | 92.9% | 89.2% | 68.4% | 92.7% |
| 10M, even | 19.9% | 36.0% | 66.3% | 62.1% |
| 10M, varied | 94.8% | 92.8% | 74.2% | 94.0% |
| 20M, varied | 93.8% | 90.7% | 73.7% | 93.1% |
| 30M, varied | 94.1% | 90.7% | 73.6% | 93.0% |
| 397k, varied with inventions | 88.6% | 93.2% | 56.4% | 92.6% |

```sh
node dev/diffusion/floor-corpus.mjs work/lot-pairs work/slabs-probe slabs
for stream in fresh fresh-varied
do
  node dev/diffusion/audit-lot.mjs work/lot-pairs "work/$stream" work/slabs-probe
done
for m in attention varied 10 10v
do
  d="work/scale-$m"
  python dev/diffusion/score-slabs.py work/slabs-probe "$d/lot-5000.pt" "$d/slabs-5000.json"
done
node dev/diffusion/post-slabs.mjs work/slabs.png work/scale-10/slabs-5000.json work/scale-10v/slabs-5000.json
for m in varied 10 10v 20v 30v mixedv
do
  d="work/scale-$m"
  python dev/diffusion/score-slabs.py work/slabs-probe "$d/lot-50000.pt" "$d/slabs-50000.json"
done
node dev/diffusion/post-slabs.mjs work/slabs-50k.png work/scale-10/slabs-50000.json work/scale-10v/slabs-50000.json blog/moving-the-floor
node dev/diffusion/post-windows.mjs blog/moving-the-floor/windows.png
```

#### Run the same test with the browser sampler

The table above uses the highest-scoring block before sampling. We repeated the test with eight full passes using the workshop’s WebAssembly network and JavaScript sampler in Node. We chose random reveal, temperature 0.55 and air bias +1.4, with the same seed on both sides. We counted the raw answers before grounding or fitting stairs. The workshop then removes unsupported blocks before showing the house.

[Compare the rear walls after eight passes](./images/slabs-10m-browser.png). On the fixed-height 10M run, 18,805 of 66,946 glass changes followed the slab. The varied run got 58,972 right. It beat its twin on all 225 houses separately, both here and in the single-pass test. The score requires the predicted glass to change in the correct direction on both versions of each wall. The last two columns check all wall glass.

| 50k model, 8 passes | Glass follows | Beam follows | Glass precision | Glass recall |
| --- | ---: | ---: | ---: | ---: |
| 10M, even | 28.1% | 46.2% | 69.1% | 63.1% |
| 10M, varied | 88.1% | 91.4% | 76.6% | 87.8% |
| 397k, varied | 84.9% | 86.0% | 70.9% | 85.9% |
| 397k, varied with inventions | 80.4% | 86.0% | 57.7% | 86.3% |

```sh
for m in varied 10 10v mixedv
do
  d="work/scale-$m"
  out="work/slabs-browser-$m"
  python dev/diffusion/export-lot.py work/lot-pairs "$d/lot-50000.pt" "$d/net.bin" --check "$d/check"
  node dev/diffusion/check-lot.mjs "$d/check" "$d/net.bin" schematics/lot-global.wasm
  node dev/diffusion/sample-samplers.mjs work/slabs-probe "$d/net.bin" "$out" 450 8 --live-details posterior
  python dev/diffusion/score-slabs.py work/slabs-probe "$d/lot-50000.pt" "$out/paired.json" --samples "$out/posterior"
done
node dev/diffusion/post-slabs.mjs work/slabs-browser.png work/slabs-browser-10/paired.json work/slabs-browser-10v/paired.json
```

### Two matching storeys

We repeated the experiment higher up. We used all 107 three-storey plans whose lower wing would stay put. The first slab is always at 7 and the attic floor at 18. Only the second slab moves, from 12 to 14. The varied stream included 885 of the 7/5/6 profile across 100,000 training buildings. The generator never repeats a rise, so it contained no 7/7/4. Both training streams passed an eight-orientation shape audit against all 214 new shells and finishes. These are variants of held-out plans. The two tests share plans and their scores are not independent.

[Move the upper slab in lot 3](/schematics/?geometry=sky&seed=lot-3&text=three%20floors&wing=none&variation=1.45&style=slate&heights=7-5-6&compare=heights&againstHeights=7-7-4&floor=2) or [see the 15k predictions](images/upper-10v-15000.png). Both columns below use the same 18,998 glass changes and 16,629 beam changes over the paired walls. Precision and F1 cover all glass on walls common to both versions. The movement score alone favours oversized windows. The 15k varied model got 17,316 changes right. At the other 1,682 locations it placed no glass in either version. From 5k to 15k, overall window F1 rose even as the movement score fell.

| 10M training | Updates | Glass follows | Beams follow | Glass precision | Glass F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Even | 5k | 58.1% | 58.4% | 55.2% | 57.0% |
| Varied | 5k | 96.1% | 87.6% | 55.2% | 70.0% |
| Even | 15k | 60.6% | 64.7% | 62.6% | 60.0% |
| Varied | 15k | 91.1% | 87.4% | 65.8% | 77.1% |
| Even | 50k | 56.6% | 65.3% | 69.8% | 61.3% |
| Varied | 50k | 90.5% | 86.0% | 74.1% | 82.8% |

[See the 50k example](./images/upper-10v-50000.png). The floor-following score barely changed from 15k to 50k while the fraction of correctly placed glass rose by more than eight points.

```sh
node dev/diffusion/floor-corpus.mjs work/lot-pairs work/upper-slabs upper-slabs
for stream in fresh fresh-varied
do
  node dev/diffusion/audit-lot.mjs work/lot-pairs "work/$stream" work/upper-slabs
done
for m in 10 10v 20v 30v
do
  d="work/scale-$m"
  for step in 5000 15000 50000
  do
    python dev/diffusion/score-slabs.py work/upper-slabs "$d/lot-$step.pt" "$d/upper-$step.json"
  done
done
node dev/diffusion/post-slabs.mjs work/upper.png work/scale-10/upper-15000.json work/scale-10v/upper-15000.json
node dev/diffusion/post-slabs.mjs work/upper-50k.png work/scale-10/upper-50000.json work/scale-10v/upper-50000.json
```

### Does the hard-coded position cue explain it?

All four small runs use the same 396,882-parameter attention architecture. Each row shows the single-pass edit F1 on both sets of 384 houses, then the 12-pass results on the changed houses. The entrance and room tests count houses. The window columns count glass blocks on changed wall cells as above.

| Training floors | Six-block cue | Even F1 | Varied F1 | New glass | Obsolete glass | Entry | Room |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Even](/schematics/?checkpoints=attention&test=floors&step=5000&task=details&seed=lot-1&against=original) | On | 50.8% | 33.2% | 11.3% | 39.9% | 302 | 10 |
| [Even](/schematics/?checkpoints=uncued&test=floors&step=5000&task=details&seed=lot-1&against=attention) | Off | 52.4% | 33.7% | 23.8% | 49.6% | 193 | 7 |
| [Varied](/schematics/?checkpoints=varied&test=floors&step=5000&task=details&seed=lot-1&against=attention) | On | 48.4% | 48.0% | 76.6% | 6.2% | 236 | 22 |
| [Varied](/schematics/?checkpoints=neutral&test=floors&step=5000&task=details&seed=lot-1&against=varied) | Off | 49.7% | 48.7% | 73.3% | 6.2% | 289 | 7 |

Varying the examples improved the changed-house score by 14.77 points with the cue and 14.94 without it. Removing the cue by itself added 0.55 and 0.71 points respectively. Each comparison resamples 384 matched houses 5,000 times. That measures uncertainty over houses. We used one training seed, so we cannot estimate how results vary between training runs.

The longer varied-height runs retain the cue to isolate the data change. The 397k run resumed at step 5,001 after validating 384 examples at the stop point. Continuous runs check 12 at intermediate steps. This changes subsequent random draws for the resumed run. The two 10M runs follow the same uninterrupted schedule.

### Can a player walk upstairs?

The outside can look convincing even when a solid slab blocks the stairs. We start a one-block-wide, two-block-tall player at the lot edge. Each step goes to a neighbour, up or down at most one block, with clearance at both ends. On each inhabited level, at least four reachable floor tiles must be inside the original footprint. The attic and exterior ledges do not count. The test says nothing about furnishings or comfort.

All 244 multi-storey targets passed. At 5k none of the four compact networks connected an upper floor in the 12-pass test. Restoring the shell and clearing the entrance still left every upstairs landing inaccessible.

We repeated the 397k varied-height run with `--emphasize-stairs`. A plank in the bare plan that becomes air in the target marks a likely stair opening. We multiplied the weight of each masked cell within four patches vertically and one patch horizontally on either axis by eight, then normalized the loss over all weighted cells. Only training sees those openings. We used the same stream, seed and schedule, with `--steps 50000 --stop 5000`.

[Compare stair weighting against ordinary training](/schematics/?checkpoints=stairs&step=5000&task=details&seed=lot-1&against=varied&test=floors&floor=1). After 5k updates this still gave 0 of 361 walkable upper floors. On the changed shells, edit F1 fell from 47.96% to 45.75% (paired difference −2.22 points, 95% interval −2.39 to −2.04). New glass hit rate fell from 76.6% to 72.3%. The separate street entry test improved from 236 to 253 of 384, but only 4 houses passed enclosure, down from 22. In lot 1 the steep roof survived while the lower walls broke up. The stair weighting took about 16 minutes on three CPU threads.

[Fit stairs after generation](/schematics/?diffusion=live&grid=64&mode=details&network=varied-5000&seed=bramble&heights=grand&stairs=1&compare=raw&passes=8) is a separate, optional construction step. It uses the planned elevations and walls, with no access to the reference finish. It supports each tread, clears the space above it and opens the landings. The workshop reports the number of changed cells. The regional builder uses spiral flights to fit narrow wings.

Replaying this step on the saved, grounded samples with shell protection gave 244 of 244 walkable houses for the varied model with the cue. The stair pass changed 21 to 125 cells per house. On the other three compact controls the first version passed on 238 to 243 houses. In three of the 10M varied-height houses, the stairs and doorway were individually clear but model-generated blocks cut off the approach. The fitter now searches the interior floor for a path from just inside the door to the bottom step. It charges one for each block it must remove, protects planned walls and treads, and leaves a clear path alone. Four extra edits across those three houses restored all three routes. We repeated the test on the same 244 houses for each of the seven 5k checkpoints (the four compact controls, stair weighting and both 10M models). All seven reached all 361 upper floors after fitting. These are repair results. The checkpoint scores and pictures always exclude the repair. **Raw** in the live viewer also shows unsupported blocks before cleanup.

To reproduce the [three cutaways](/blog/moving-the-floor/#fitted-stairs), keep only the rear five rows of the same test house up to its attic floor. The script counts reachable tiles on the complete samples before cutting away the front. It uses the game renderer for all three pictures.

```sh
node dev/diffusion/post-stairs.mjs https://cinderwild.com work/reports/floors-varied-5000 work/cut 1
node dev/diffusion/post-stairs.mjs https://cinderwild.com work/reports/all-10-floors work/climb lot-280
```

The second command uses the full 12-pass experiment repeated with the 50k checkpoint. Of the 244 changed multi-storey houses, the 10M control yielded just two usable climbs before any guard or fitted stairs, on lots 250 and 280. The player can reach 339 and 133 upper floor tiles respectively. In both cases every intermediate height above the first step occurs only inside the footprint. Inspect [the cutaway for lot 280](./images/first-route.jpg). The walking test can pass on a jagged sequence of misplaced blocks. Restoring the original solid slabs closes both routes. The separate stair fitter opens them again.

### Finishing the same houses twice

We replayed the two workshop switches on the exact same 12-pass samples at 50k. [Try both on Bramble](/schematics/?diffusion=live&grid=64&network=varied-50000&heights=grand&mode=details&passes=12&seed=bramble&compare=raw&stairs=1&floor=1). The test reads the saved predictions before removing floating blocks. It first verifies the original doorway, enclosure and removal counts for every seed. Next it applies **Keep shell and door clear**, then **Fit stairs after voxel generation**. Each measurement drops unsupported blocks, just as the browser does. The stairs come from the bare layout. No step reads the reference finish to decide where blocks go.

| 50k model | Test buildings | Reachable entry | Enclosed room | Routes upstairs | Passed all checks |
| --- | --- | ---: | ---: | ---: | ---: |
| 397k varied | Plans | 371 | 116 | 0/244 | 38 |
| 10M even | Plans | 341 | 120 | 2/244 | 37 |
| 10M varied | Plans | 384 | 134 | 0/244 | 48 |
| 20M varied | Plans | 376 | 121 | 1/244 | 51 |
| 30M varied | Plans | 373 | 134 | 0/244 | 51 |
| 397k mix | Plans | 374 | 141 | 0/244 | 48 |
| 397k varied | Custom | 365 | 223 | 0/272 | 70 |
| 10M even | Custom | 328 | 201 | 0/272 | 65 |
| 10M varied | Custom | 365 | 197 | 0/272 | 39 |
| 20M varied | Custom | 315 | 249 | 0/272 | 61 |
| 30M varied | Custom | 333 | 269 | 0/272 | 64 |
| 397k mix | Custom | 351 | 310 | 0/272 | 96 |

The table shows each model **before either switch**, on 384 buildings per row. With the first switch on, all 384 had reachable entrances and enclosed rooms in every row. Only the single-storey homes passed all three checks. With both switches on, all 384 passed in every row. A pass requires a way in, an enclosed room and at least four reachable tiles on each inhabited floor. A house can still have an awkward staircase, a blocked side room or ugly windows.

```sh
# Use the streamed fixtures from the window and Custom roof tests.
for m in varied 10 10v 20v 30v mixedv
do
  model="work/scale-$m/lot-50000.pt"
  out="work/reports/final-$m-floors"
  python dev/diffusion/sample-lot.py work/lot-pairs work/floors-all "$model" "$out" --holdout work/floors --tasks details
  node dev/diffusion/report-lot.mjs "$out"
  out="work/reports/final-$m-custom"
  python dev/diffusion/sample-lot.py work/lot-pairs work/custom-all "$model" "$out" --holdout work/invent-varied --tasks details
  node dev/diffusion/report-lot.mjs "$out"
done
node dev/diffusion/finish-study.mjs work/floors work/study-floors.json work/reports/final-varied-floors work/reports/final-10-floors work/reports/final-10v-floors work/reports/final-20v-floors work/reports/final-30v-floors work/reports/final-mixedv-floors
node dev/diffusion/finish-study.mjs work/invent-varied work/study-custom.json work/reports/final-varied-custom work/reports/final-10-custom work/reports/final-10v-custom work/reports/final-20v-custom work/reports/final-30v-custom work/reports/final-mixedv-custom
```

### The 397k browser checkpoint at 50k

[Run the 50k finish](/schematics/?diffusion=live&grid=64&network=varied-50000&heights=grand&mode=details&seed=bramble&passes=8&protect=0&compare=original) or [keep 5k on the right and move the slider](/schematics/?checkpoints=varied&step=50000&task=details&seed=lot-1&against=step-5000&test=floors). A pinned step stays put as the left side changes. **Previous checkpoint** moves both. The browser still offers the 5k and 15k versions.

The 396,882-parameter model spent 745.96 seconds reaching 5k and another 7,827.41 seconds finishing the run. Peak memory was 824,392 KiB. The exported FP32 network is 1,589,896 bytes including the header. Its largest absolute logit difference from the Python implementation in three parity cases was 0.000027. Both predicted the same top choice everywhere.

On 384 plans the single-pass edit F1 was 66.71% on the original floors, 66.70% on their other seven orientations and 66.55% on varied floors. Moving only the first slab changed the glass correctly at 92.9% of the test positions. Glass precision was 68.4%. Moving only the upper slab gave 92.5% and 68.2% respectively.

After 12 sampling passes on the 384 varied plans the model discarded 6,554 floating blocks. It had 371 accessible entrances and 116 enclosed rooms. On the 244 houses with upper floors it found 85.5% of the new glass and retained 2.2% of the old glass. For beams the rates were 99.0% and 14.1%. The two window rates have different denominators. A block of glass outside both masks affects neither. No raw sample provided a route to every inhabited floor. The optional stair fitter brought that count to 244.

## Browser models and passes

The original full-lot WebAssembly model uses 281,346 parameters after 8,500 updates. A separate kernel runs the group-normalized and attention models. The workshop can load a verified FP32 binary on demand, or you can choose a local file in **Live voxel diffusion**. The browser does not upload that file. Model-specific links work only on a host that serves that exact set of weights. A local file cannot be shared by URL.

```sh
python dev/diffusion/export-lot.py work/lot-pairs work/scale-10/lot-5000.pt work/net.bin --check work/check-lot
node dev/diffusion/check-lot.mjs work/check-lot work/net.bin schematics/lot-global.wasm
node dev/diffusion/sample-samplers.mjs work/lot-pairs work/net.bin work/samplers 24 16 posterior confident revise
```

The parity check compares all 7,077,888 logits on a blank lot, a redraw and a partially revealed house with a shell. To reproduce a pass sweep, regenerate fixtures with 24 examples and 4, 8, 16, 32, 64 or 128 passes, using the 10M 10k checkpoint. The schedule and draw seed are deterministic. The sampler experiment holds the budget at 16 passes and switches how it chooses cells. Confidence-first waits longer on uncertain blocks. Revision spends the final quarter of passes reopening uncertain decisions. These are inference schedules and leave the trained weights unchanged.

| 10M at 10k, 24 shells | Loose blocks | Accessible entries | Enclosed rooms |
| --- | ---: | ---: | ---: |
| Random reveal | 558 | 21 | 3 |
| Confident first | 548 | 12 | 9 |
| Reopen uncertain | 143 | 10 | 12 |

The same three policies discarded 4,542, 14,388 and 16,755 blocks respectively on blank lots. They passed the door test on zero, one and one. We retained the ordinary random reveal as the default. In the interactive shell task, **Keep shell and door clear** explicitly restores missing shell cells, protects the approach and then removes unsupported fragments. Compare the raw output or turn that option off when assessing the network. The recorded 5k samples always leave it off.

To stage full-precision weights on a dedicated preview, copy only public workshop assets into an isolated folder. Include each reviewed run and step in its `schematics/checkpoints/index.json`. Run `node dev/diffusion/stage-lot.mjs path/to/preview/schematics work/net.bin` with all requested binaries. It writes a local model list and 4 MiB parts. The game service worker skips the weight directory. Only the chosen model loads. Never serve the training working directory, PyTorch state, source archives or private votes.

### Does revisiting a block correct mistakes?

[Freeze a run before the last four passes](/schematics/?diffusion=live&grid=64&network=varied-50000&mode=details&passes=16&seed=sky&heights=9-4-6&compare=revision&protect=0). The right side shows a copy of the grid at pass 12, when every cell has a value. The left side finishes four more passes. The first twelve passes favour confident choices. Each later pass masks a new subset, weighted toward uncertain blocks, and samples the missing cells again at 60% of the starting temperature. This offers a chance to correct a misplaced pane after its neighbours appear. The sampler sees no final answer.

The worker takes the copy before grounding or shell protection, then runs the same finishing steps independently on each copy. A separate 12-pass confident run reproduces the early grid. We tested both sides against separate runs with fitted stairs in `tests/lot-browser.mjs`. The counter in the live view measures visible cell differences between the two buildings. It cannot know which ones are improvements.

We also ran the actual 397k browser model at 50k updates in Node, using the same WebAssembly and JavaScript sampler. Each row covers 384 held-out shells with varied storeys. Temperature was 0.55 and air bias was +1.4, with shell protection and stairs off. We used the first 96 buildings from each set as a pilot, then included them in the full count. These are edit and glass F1 **on the sampled result** after dropping unsupported components. The single-prediction checkpoint scores use a different test.

| Test set | Sampling | Edit F1 | Glass F1 | Removed | Entry | Room |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Plans | 16 random | 67.72% | 76.13% | 6,621 | 378 | 144 |
| Plans | 16 confident | 67.50% | 76.21% | 3,717 | 368 | 305 |
| Plans | 12 confident | 68.03% | 76.59% | 4,100 | 368 | 305 |
| Plans | 12 + 4 revisits | 68.94% | 77.28% | 1,296 | 372 | 347 |
| Custom | 16 random | 57.89% | 70.82% | 5,057 | 367 | 239 |
| Custom | 16 confident | 57.85% | 67.83% | 2,410 | 355 | 319 |
| Custom | 12 confident | 57.93% | 67.99% | 2,874 | 362 | 325 |
| Custom | 12 + 4 revisits | 58.88% | 69.04% | 876 | 358 | 349 |

Compare the two 16-pass policies to the last row for each set to hold compute fixed. To isolate the last four passes, start at 12 confident. On the plans, 362 samples finished with fewer wrong cells, 19 had more, and three were tied. On Custom roofs, those counts were 340, 41 and three. Across both sets 72 rooms became enclosed and six opened up. The model gained 12 usable entrances and lost 12 others. We count cell disagreements with the procedural finish. It can be a perfectly good creative choice to differ from that example.

[Look at the plans](./images/sampling-plans.jpg) or [inspect the Custom buildings](./images/sampling-custom.jpg). The smoother result can also erase a porch. The regular sampler is still available as **In random order**. Choose **Revisit uncertain blocks** or select the before-and-after comparison to spend the final quarter of the pass budget on revision. This uses four of 16 passes, or eight of 32. We round down for uneven budgets.

```sh
weights=schematics/weights/varied-50000/0.bin
for set in floors invent-varied
do
  r="work/sampling-$set"
  node dev/diffusion/sample-samplers.mjs "work/$set" "$weights" "$r/16" 384 16 --live-details posterior confident revise
  node dev/diffusion/sample-samplers.mjs "work/$set" "$weights" "$r/12" 384 12 --live-details confident
  for run in 16/posterior 16/confident 12/confident 16/revise
  do
    node dev/diffusion/report-lot.mjs "$r/$run"
  done
  node dev/diffusion/finish-scores.mjs "work/$set" "$r/scores.json" "$r/16/posterior" "$r/16/confident" "$r/12/confident" "$r/16/revise"
  node dev/diffusion/post-lot.mjs https://cinderwild.com "$r/compare.jpg" "$r/16/posterior" "$r/16/confident" "$r/16/revise"
done
```

In `scores.json`, match each item of `houses` by seed. A decrease in `errors` means the new result is closer to the reference. Check `entry` and `enclosed` independently so that gains on some houses cannot hide losses on others.

#### The three gallery houses in the browser

For this test we kept the budget at 16 passes on 64 new multi-storey houses. Each one had an irregular footprint, tiers and a hip roof. The two 397k runs used the same tag combinations and seeds at test time. Random reveal distributes decisions across 16 passes. Revision fills the grid in 12 and reopens uncertain blocks on the final four. These are the results **before** the two optional finishing steps.

| Training | Sampling | Edit F1 | Glass F1 | Removed | Entry | Room |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Plans | Random | 61.07% | 72.94% | 648 | 62 | 40 |
| Plans | Revision | 61.22% | 70.87% | 47 | 64 | 53 |
| Mix | Random | 70.17% | 80.21% | 622 | 58 | 43 |
| Mix | Revision | 69.49% | 77.02% | 27 | 58 | 62 |

[Inspect three pairs after revision](./images/inventions-live-50000.png) or [run the four-storey example yourself](/schematics/?invent=free&seed=hip-664&prompt=irregular+tiered+hipped&heights=varied&passes=32&guidance=1.5&search=64&compare=finishes&network=varied-50000&againstNetwork=mixedv-50000&detail=16&temperature=0.55&air=1.4&sampler=revise&protect=0&style=clay). The two network columns use the same incoming shell and random seed. Shells come from the 24 × 24 roof network and geometric builder. The voxel network can change them during finishing. The roof model, builder and voxel finisher each do different work.

For [blind comparisons](/schematics/?view=votes&family=finishes&step=50000) the workshop also protects the shell, clears the doorway and fits stairs. We applied those steps to both sets of revision samples. All 64 pairs had an accessible entrance, an enclosed room and a route to every inhabited floor on both sides. The median pair still differed in 948 cells. Even the closest pair differed in 555. These counts include the interiors. They say nothing about which one people prefer.

#### What changes when the voting page fits stairs?

Each row below covers 384 held-out buildings, sampled with 12 passes to fill the grid and four to revise it. Both models trained for 50,000 updates. We measured these results after removing loose blocks, before protecting walls and fitting stairs. The first and third rows repeat the plans-only results from the sampler test above.

| Test set | Training | Edit F1 | Glass F1 | Removed | Entry | Room |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Plans | Plans | 68.94% | 77.28% | 1,296 | 372 | 347 |
| Plans | Mix | 61.68% | 70.12% | 1,303 | 334 | 359 |
| Custom | Plans | 58.88% | 69.04% | 876 | 358 | 349 |
| Custom | Mix | 68.52% | 77.25% | 258 | 327 | 380 |

The model trained on plans made more accurate edits to plans. The mixed model did better on the inventions. On 35 inventions only the mixed model enclosed a room. On four the reverse was true. The mixed model gave us 17 accessible entrances the other model missed, but blocked 48 it got right.

Neither network made a route to every inhabited floor in any of the 516 multi-storey buildings. With shell protection and stair fitting, both passed the entry, room and access checks on all 768 buildings. Those safeguards still leave differences to vote on. The two finishes differed in a median of 611 cells per plan and 769.5 per invention. Of these, the median number involving glass was 139.5 on the plans and 202.5 on the inventions. Even the closest pair of inventions differed at 301 cells.

```sh
for set in tiered floors invent-varied
do
  reports=""
  for model in varied mixedv
  do
    out="work/browser-$set-$model"
    file="schematics/weights/$model-50000/0.bin"
    if [ "$set" = tiered ]; then
      node dev/diffusion/sample-samplers.mjs work/tiered "$file" "$out" 64 16 --live-details posterior revise
      node dev/diffusion/report-lot.mjs "$out/posterior"
      reports="$reports $out/posterior"
    else
      node dev/diffusion/sample-samplers.mjs "work/$set" "$file" "$out" 384 16 --live-details revise
    fi
    node dev/diffusion/report-lot.mjs "$out/revise"
    reports="$reports $out/revise"
  done
  node dev/diffusion/finish-scores.mjs "work/$set" "work/$set-scores.json" $reports
  node dev/diffusion/finish-study.mjs "work/$set" "work/$set-finished.json" --ballot "work/browser-$set-varied/revise" "work/browser-$set-mixedv/revise"
done
node dev/diffusion/post-lot.mjs https://cinderwild.com work/three-houses.png work/browser-tiered-varied/revise work/browser-tiered-mixedv/revise
```

## Other experiments

The earlier text generator trained on 7,500 unique synthetic plans and 600 held-out plans, each with three generated captions. Its ten fields include building family, size, materials, windows and porch. It uses a different vocabulary from the measured house model.

```sh
node dev/diffusion/plan-corpus.mjs work/plans.json
python dev/diffusion/train-plans.py work/plans.json work/plan-model.json
```

The height-field experiment used only the first six regions. From 2,189 buildings it retained 1,448 training and 318 validation profiles, holding out Leiden. We aligned and rasterized footprints and roof heights on a 48 × 48 grid. We tried blending nearby points in a 32-dimensional principal component basis, denoising the grid directly and denoising coefficients in that basis. A fitting pass found up to three connected rectangles and inferred roof planes. Fitting can discard entire extensions. The fitted and raw versions in the article come from one sample.

```sh
node dev/diffusion/city-corpus.mjs work/cities work/profiles.json
python dev/diffusion/roof-field.py train work/profiles.json work/field.pt
python dev/diffusion/roof-field.py sample work/profiles.json work/field.pt --count 24 --output work/fields.json
node dev/diffusion/build-roof-field.mjs work/fields.json work/gallery.json --compare-raw roof-field-latent-pitched-04
```

## Measuring compute and making pictures

The training host was an AMD Ryzen AI 9 HX 370 running Linux. We timed whole processes with GNU time, including startup, loading, evaluation and export, after the data was local. Maximum resident set size measures peak process memory. The figures exclude installation and download time. They’re measurements on this host, not minimum hardware requirements.

| Job | Wall times in seconds | Highest peak memory |
| --- | --- | --- |
| Measure and caption cached roofs | 0.48 | 137.2 MiB |
| Voxel pilot, six threads | 158.50, 141.63, 140.44 | 446.8 MiB |
| Plan denoiser, four threads | 3.76, 3.63, 3.68 | 412.5 MiB |
| Caption-only classifier | 3.16 | 411.9 MiB |

All three plan exports matched the workshop file byte for byte. The three reruns of the voxel trainer reproduced every tensor in the original checkpoint. The two trainers solve different tasks, so the times are useful for budgeting, not a controlled comparison of algorithms.

For the warm JavaScript reference implementation, we discarded five batches and measured 25 batches of 24 houses, rotating through the eight example descriptions. The median batch mean was 0.81 ms for the plan and 0.72 ms for building blocks. The median combined time was 1.56 ms, measured separately. These figures exclude the worker boundary, rendering and downloads.

In a separate Chrome worker benchmark the first 32-pass voxel cottage took 1.31 s including startup. A warm single run took about 0.59 s. Five alternating tests of two seeds gave a median 1.07 s in sequence and 0.54 s in parallel. Worker timings exclude the game renderer. The on-screen total includes the wait for the last mesh.

For the [full-lot timings](/blog/moving-the-floor/#compute) we used one WebAssembly worker in Chrome 159. It finished the same `bramble` shell with even floors, slate, random reveal, temperature 0.55, air bias +1.4 and shell protection. We selected a local FP32 file, ran eight passes to start the worker and load the weights, then kept the worker alive for nine timed runs. The table gives the median of three runs at each budget, measured from the request to the returned blocks. This includes communication with the worker. It excludes downloading the file, lighting, meshing and drawing the scene. Other work was running on the same CPU.

With Chrome installed, set `PLAYWRIGHT_CORE_MODULE` to the absolute path of Playwright Core’s `index.mjs` if it is outside the checkout. Use a deployment matching the source, or substitute your preview address below.

```sh
site=https://cinderwild.com
node dev/diffusion/bench-house.mjs "$site"
node dev/diffusion/bench-worker.mjs "$site"
node dev/diffusion/bench-lot.mjs "$site" schematics/weights/mixedv-50000/0.bin 8 16 32 16 8 16 32 8 32
python dev/diffusion/export-lot.py work/lot-pairs work/scale-30v/lot-50000.pt work/scale-30v/net.bin
node dev/diffusion/bench-lot.mjs "$site" work/scale-30v/net.bin 8 16 32 16 8 16 32 8 32
node dev/diffusion/house-gallery.mjs "$site" work/houses
node dev/diffusion/render-gallery.mjs "$site" work/gallery.json work/field-views
node dev/diffusion/article-images.mjs "$site" work/illustrations
```

The gallery harness saves images and schematics. The article harness uses the same game renderer with fixed cameras. It stages three complete houses on one lot for the opening and adds paths and trees. The historical entrance comparison needs the original review export as an optional third argument. That private export is excluded from the website. The published pictures show both revisions.

## Workshop files and streams

**Save JSON** stores the actual blocks of the current design. In a comparison, **Save left JSON** and **Save right JSON** store the complete buildings separately, including floors above a cutaway. **Save PNG** captures the visible scene. **Link to this design** puts the description and settings in a shareable URL, so read it before sharing. Voting uses independent generated candidates. A saved schematic remains useful even if the model changes. The importer also accepts Sponge v2 and v3 schematic files, approximating unsupported materials and shapes.

A native schematic has `format` set to `cinderwild-schematic-1`, a `name`, a `blocks` array and optional `provenance` and `land`. The land ID restores the preview scenery. Only the building is in the block list. A row holds x, y, z, material and an optional rotation. X and z run from −32 through 31. Y runs from 0 through 47. To watch another generator, serve newline-delimited JSON over HTTPS, allow the workshop origin and flush each line. Use **Watch a generator stream**. The first record starts a new lot. Later records replace cells. A null material deletes a cell and `"reset":true` clears the lot first.

```json
{"name":"Test wall","stage":"Footing","blocks":[[0,0,0,"stoneBrick"],[1,0,0,"stoneBrick"]]}
{"stage":"Wall","blocks":[[0,1,0,"oakPlanks"],[1,1,0,"glass"]]}
```

## Voting and future training

[Invented buildings](/schematics/?view=votes&family=field) is the default. A pair shares a land, roof model and short shape cue. The seeds draw different roofs in 32 passes at guidance 1.5. [Original survey voting](/schematics/?view=votes&family=survey) still uses the unrestricted builder. [Compare house finishes](/schematics/?view=votes&family=lot) uses the same plan, seed and slate palette on both sides. One finish comes from the builder. The other comes from the selected voxel model, using 16 passes, temperature 0.55, air bias 1.4 and shell protection. Their order is random. A single rating draws one of those two versions at random.

[Pilot voxel voting](/schematics/?view=votes&family=voxel) draws a single family per round with fresh seeds, 32 passes, temperature 0.60 and three repair passes. [Test pilot repairs](/schematics/?view=votes&family=repair) shows the same draft before and after repair in random order. [Design a house](/schematics/?view=votes&geometry=1) uses learned plans. [Generator collection](/schematics/?view=votes&family=all) cycles through the sixteen procedural families and the learned roof generator. [Agents should use the labeled review links](/blog/building-houses/agent-voting.md).

[Two voxel models on one invention](/schematics/?view=votes&family=finishes) uses a pair of 397k checkpoints with the same update count. Both trained on varied storeys. In one stream Custom maps replace half the plans. In the unrestricted workshop we ask for irregular, tiered and hipped, then take the best match of four seeds. In a land we use its usual regional prompt and roof rules. We draw the winning roof once and give each model the same bare structure, seed, palette and 16 passes including four revisits. Both use temperature 0.55, air bias +1.4, shell protection and stair fitting. The order of the two results is random. Single ratings sample one of these two sides. The vote stores the selected seed, common roof settings, geometry and each model’s ID. The results are grouped separately from builder-versus-model votes.

[Floor height votes](/schematics/?view=votes&family=heights) use the same plan and materials for both candidates. We lock two or three storeys, then randomize which side gets a six-block repeat and which uses varied heights. A single rating shows one of the two at random. Finish votes record the selected height setting and model revision. Older pilot ballots without a setting used even floors. Uploaded local files cannot be used in a shared voting round.

House votes use a blank description, the round’s random seed and the experimental setting. For plan and procedural pairs we compare top heights across the union of the two footprints. We try up to eight alternatives for B, aiming for at least 18% changed columns. A paired vote compares two displayed variants of one type. A single rating asks if that build is worth using. A skip writes nothing.

The `cinderwild-building-votes-1` export contains a `votes` array. Each entry has `mode`, `answer`, `reviewer`, `at` and one or two `builds` in display order. Pairs use `a`, `b`, `tie` or `neither`. A tie leaves the ranking open. Neither records a rejection of both. Singles use `good` or `bad`. Entries include the generated seeds and geometry. The reviewer label is self-selected. Preserve it and keep older unlabeled data identifiable during analysis.

The browser writes to IndexedDB and syncs to Revision. It compresses the ballots and uses stable IDs to avoid counting a retried submission twice. **Export votes** saves this browser’s history. **Retry sync** resends pending entries. Only the owner can export the shared collection. Previews and production have separate databases. The [privacy page](/privacy) describes storage.

### Learning from votes

The live generators and vote order are independent of the vote collection. We tested a small ranking model offline. To repeat it on your own votes, save a private export outside the served repository. Run the following in a scratch checkout. Only the summaries go to the terminal.

```sh
node dev/diffusion/rank-votes.mjs /private/path/votes.json
node dev/diffusion/rank-votes.mjs /private/path/votes.json a.json b.json
node tests/preferences.mjs
```

Each candidate contributes nine measurements. We use log block count, log aspect ratio, height relative to footprint width, outline coverage, occupied volume fraction, the fraction of columns sharing the most common top height, mean height change between neighbouring columns, glass fraction and material entropy. Scenery stays out. The model sees the whole building including trim, chimneys and plants.

The pair model uses the difference between the two vectors. It fits logistic regression without an intercept, so swapping the views swaps their estimated chances. Ties and rejections of both options are counted separately. A different logistic model with an intercept learns from single ratings once there are both good and bad examples. We scale features on the training split and penalise the squared weights with a coefficient of 0.125 on the gradient. We train on one reviewer group at a time.

If two votes share a seed or an occupied shape under translation, rotation or reflection, they belong to one group. The rule is transitive. We hold out one group at a time, switching to ten folds above 128 groups. Each group stays together when we test whether a model trained on agent choices predicts human ones. This tests transfer. Measuring agreement directly would require both groups to judge identical pairs.

Read `points` out of `tested`, with half a point for an exact model tie. A Brier score measures mean squared probability error. Lower is better and a constant 50% chance scores 0.25. Check both the larger-building and left-side baselines. Within each collection, `trainedWithinDeck` uses only votes for that kind of task. Small counts are especially uncertain. A null score means we couldn’t fit a model without using the held-out examples.

Give the command one or two new schematic files for a keep or preference estimate fitted to all eligible votes of that kind. These exploratory scores have no effect on live generation. The initial ranking model failed to beat a block-count rule on held-out human choices. We need more human comparisons on inventions, especially within the same land, before using it to shortlist candidates.

## Credit

[© 3DBAG by tudelft3d and 3DGI](https://docs.3dbag.nl/en/copyright/), release v20250903, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We measured ridges and wings, simplified and rasterized surfaces, grouped dimensions into block sizes, wrote captions and trained models from those derived examples. Cinderwild supplies the procedural details and renders the scenes.

The map experiments also use LoD2 polygons from [Bayerische Vermessungsverwaltung – www.geodaten.bayern.de](https://geodaten.bayern.de/opengeodata/OpenDataDetail.html?pn=lod2), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We projected and simplified the geometry into footprint, height and slope maps. The CC0 kits, individual mesh artists and source links appear in [Surfaces](#surfaces) and [Medieval roofs](#medieval-roofs).
