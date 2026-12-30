# Cinderwild voxel training log

[Inspect the recorded samples](/schematics/?checkpoints=latest) · [Read the experiment](/blog/building-houses/#full-lot) · [Reproduce the runs](./methods.md#full-lot)

Every 5,000 updates we freeze the moving average of the weights and render the same six unseen lots. Each starts from the same random draws across models. Choose a time in the tables to turn the houses together. The first checkpoint opens against the procedural target. Later checkpoints open against the previous one.

## Reading the tables

- **Edit F1** measures exact block changes across 384 unseen houses in their original orientation. One prediction per house, all cells hidden, with a bare shell for guidance. We pool the counts before calculating F1.
- **Varied floors** uses the same 384 plans and seeds. We rebuild both the shell and the target with different floor heights. Twenty single-storey controls happen to stay the same height. Compare models down a column using the same set of houses.
- **Removed** counts unsupported blocks discarded across six sampled lots. In a redraw, known blocks stay fixed. **Mirror** averages the better of two roof height reflections. An intentional wing can lower it.
- **Entry** and **room** count how many of six sampled houses pass. We check a framed doorway reachable from the lot edge and test for holes after plugging that doorway. These checks are independent. Blank lots have no planned entrance, so their door detector can miss a door or mistake a hole for one.
- **Sampling** uses 12 passes, temperature 0.60, air bias +1, FP32 arithmetic and no shell protection. The model can erase walls. All tasks use the same six seeds. The comments come from inspecting the renders.

## Is the model following the floors?

The 10M runs share the same plans and sequence of rotations and mirrors. Only the floor heights in the generated training pairs change. Follow a step to compare finishes on one shell. The varied model is on the left. The scores measure edits across all 384 houses in each test.

| Even test | Even training | Varied training | Varied test | Even training | Varied training |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10v&step=5000&task=details&seed=lot-1&against=10&test=plan) | 54.5% | 50.3% | [5k](/schematics/?checkpoints=10v&step=5000&task=details&seed=lot-1&against=10&test=floors) | 34.5% | 50.4% |
| [10k](/schematics/?checkpoints=10v&step=10000&task=details&seed=lot-1&against=10&test=plan) | 62.2% | 58.5% | [10k](/schematics/?checkpoints=10v&step=10000&task=details&seed=lot-1&against=10&test=floors) | 40.8% | 59.2% |
| [15k](/schematics/?checkpoints=10v&step=15000&task=details&seed=lot-1&against=10&test=plan) | 66.1% | 62.7% | [15k](/schematics/?checkpoints=10v&step=15000&task=details&seed=lot-1&against=10&test=floors) | 44.1% | 62.7% |
| [20k](/schematics/?checkpoints=10v&step=20000&task=details&seed=lot-1&against=10&test=plan) | 68.7% | 65.8% | [20k](/schematics/?checkpoints=10v&step=20000&task=details&seed=lot-1&against=10&test=floors) | 44.6% | 65.7% |
| [25k](/schematics/?checkpoints=10v&step=25000&task=details&seed=lot-1&against=10&test=plan) | 70.3% | 67.6% | [25k](/schematics/?checkpoints=10v&step=25000&task=details&seed=lot-1&against=10&test=floors) | 45.2% | 67.6% |
| [30k](/schematics/?checkpoints=10v&step=30000&task=details&seed=lot-1&against=10&test=plan) | 71.4% | 68.9% | [30k](/schematics/?checkpoints=10v&step=30000&task=details&seed=lot-1&against=10&test=floors) | 44.9% | 68.7% |
| [35k](/schematics/?checkpoints=10v&step=35000&task=details&seed=lot-1&against=10&test=plan) | 72.7% | 70.1% | [35k](/schematics/?checkpoints=10v&step=35000&task=details&seed=lot-1&against=10&test=floors) | 45.2% | 69.8% |
| [40k](/schematics/?checkpoints=10v&step=40000&task=details&seed=lot-1&against=10&test=plan) | 73.6% | 70.3% | [40k](/schematics/?checkpoints=10v&step=40000&task=details&seed=lot-1&against=10&test=floors) | 45.0% | 70.1% |
| [45k](/schematics/?checkpoints=10v&step=45000&task=details&seed=lot-1&against=10&test=plan) | 74.3% | 71.3% | [45k](/schematics/?checkpoints=10v&step=45000&task=details&seed=lot-1&against=10&test=floors) | 44.7% | 71.2% |
| [50k](/schematics/?checkpoints=10v&step=50000&task=details&seed=lot-1&against=10&test=plan) | 74.9% | 71.7% | [50k](/schematics/?checkpoints=10v&step=50000&task=details&seed=lot-1&against=10&test=floors) | 44.7% | 71.5% |

## Does a larger network follow moved floors?

Each cell is edit F1 on the same 384 houses with varied heights. Open a score to compare the same sample with the model one column to its left. The first column compares with the builder. A dash means no reviewed sample yet.

These models use the same sequence of training houses. The three large models differ in their attention layers. The small model also changes the local convolution layers and was resumed after a longer validation at 5k, so its later random masks differ.

| Updates | 397k | 10M | 20M | 30M |
| --- | ---: | ---: | ---: | ---: |
| 5,000 | [48.0%](/schematics/?checkpoints=varied&test=floors&step=5000&task=details&seed=lot-1&against=original) | [50.4%](/schematics/?checkpoints=10v&test=floors&step=5000&task=details&seed=lot-1&against=varied) | [51.9%](/schematics/?checkpoints=20v&test=floors&step=5000&task=details&seed=lot-1&against=10v) | [51.2%](/schematics/?checkpoints=30v&test=floors&step=5000&task=details&seed=lot-1&against=20v) |
| 10,000 | [55.1%](/schematics/?checkpoints=varied&test=floors&step=10000&task=details&seed=lot-1&against=original) | [59.2%](/schematics/?checkpoints=10v&test=floors&step=10000&task=details&seed=lot-1&against=varied) | [59.4%](/schematics/?checkpoints=20v&test=floors&step=10000&task=details&seed=lot-1&against=10v) | [59.3%](/schematics/?checkpoints=30v&test=floors&step=10000&task=details&seed=lot-1&against=20v) |
| 15,000 | [58.3%](/schematics/?checkpoints=varied&test=floors&step=15000&task=details&seed=lot-1&against=original) | [62.7%](/schematics/?checkpoints=10v&test=floors&step=15000&task=details&seed=lot-1&against=varied) | [62.0%](/schematics/?checkpoints=20v&test=floors&step=15000&task=details&seed=lot-1&against=10v) | [63.1%](/schematics/?checkpoints=30v&test=floors&step=15000&task=details&seed=lot-1&against=20v) |
| 20,000 | [60.9%](/schematics/?checkpoints=varied&test=floors&step=20000&task=details&seed=lot-1&against=original) | [65.7%](/schematics/?checkpoints=10v&test=floors&step=20000&task=details&seed=lot-1&against=varied) | [65.6%](/schematics/?checkpoints=20v&test=floors&step=20000&task=details&seed=lot-1&against=10v) | [65.6%](/schematics/?checkpoints=30v&test=floors&step=20000&task=details&seed=lot-1&against=20v) |
| 25,000 | [63.0%](/schematics/?checkpoints=varied&test=floors&step=25000&task=details&seed=lot-1&against=original) | [67.6%](/schematics/?checkpoints=10v&test=floors&step=25000&task=details&seed=lot-1&against=varied) | [67.0%](/schematics/?checkpoints=20v&test=floors&step=25000&task=details&seed=lot-1&against=10v) | [66.9%](/schematics/?checkpoints=30v&test=floors&step=25000&task=details&seed=lot-1&against=20v) |
| 30,000 | [64.1%](/schematics/?checkpoints=varied&test=floors&step=30000&task=details&seed=lot-1&against=original) | [68.7%](/schematics/?checkpoints=10v&test=floors&step=30000&task=details&seed=lot-1&against=varied) | [67.7%](/schematics/?checkpoints=20v&test=floors&step=30000&task=details&seed=lot-1&against=10v) | [67.7%](/schematics/?checkpoints=30v&test=floors&step=30000&task=details&seed=lot-1&against=20v) |
| 35,000 | [65.0%](/schematics/?checkpoints=varied&test=floors&step=35000&task=details&seed=lot-1&against=original) | [69.8%](/schematics/?checkpoints=10v&test=floors&step=35000&task=details&seed=lot-1&against=varied) | [68.9%](/schematics/?checkpoints=20v&test=floors&step=35000&task=details&seed=lot-1&against=10v) | [68.7%](/schematics/?checkpoints=30v&test=floors&step=35000&task=details&seed=lot-1&against=20v) |
| 40,000 | [65.6%](/schematics/?checkpoints=varied&test=floors&step=40000&task=details&seed=lot-1&against=original) | [70.1%](/schematics/?checkpoints=10v&test=floors&step=40000&task=details&seed=lot-1&against=varied) | [69.6%](/schematics/?checkpoints=20v&test=floors&step=40000&task=details&seed=lot-1&against=10v) | [69.3%](/schematics/?checkpoints=30v&test=floors&step=40000&task=details&seed=lot-1&against=20v) |
| 45,000 | [66.3%](/schematics/?checkpoints=varied&test=floors&step=45000&task=details&seed=lot-1&against=original) | [71.2%](/schematics/?checkpoints=10v&test=floors&step=45000&task=details&seed=lot-1&against=varied) | [70.1%](/schematics/?checkpoints=20v&test=floors&step=45000&task=details&seed=lot-1&against=10v) | [70.0%](/schematics/?checkpoints=30v&test=floors&step=45000&task=details&seed=lot-1&against=20v) |
| 50,000 | [66.5%](/schematics/?checkpoints=varied&test=floors&step=50000&task=details&seed=lot-1&against=original) | [71.5%](/schematics/?checkpoints=10v&test=floors&step=50000&task=details&seed=lot-1&against=varied) | [70.9%](/schematics/?checkpoints=20v&test=floors&step=50000&task=details&seed=lot-1&against=10v) | [70.4%](/schematics/?checkpoints=30v&test=floors&step=50000&task=details&seed=lot-1&against=20v) |

## Does training on Custom roofs help?

Four 397k runs at 5k. The mix replaces 3,910 plans with tag-driven inventions. Open the edit scores to inspect the same held-out roofs on even or varied floors. Here the sampled counts cover all 384 inventions on varied floors. Each sample gets 12 passes.

| Training | Even test | Varied test | Removed | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| Plans, even | [54.1%](/schematics/?checkpoints=attention&test=invent&step=5000&task=details&seed=hold-2&against=original) | [32.4%](/schematics/?checkpoints=attention&test=custom&step=5000&task=details&seed=hold-2&against=original) | 34,313 | 329 | 27 |
| Mix, even | [60.6%](/schematics/?checkpoints=mixed&test=invent&step=5000&task=details&seed=hold-2&against=attention) | [33.1%](/schematics/?checkpoints=mixed&test=custom&step=5000&task=details&seed=hold-2&against=attention) | 44,505 | 201 | 27 |
| Plans, varied | [47.7%](/schematics/?checkpoints=varied&test=invent&step=5000&task=details&seed=hold-2&against=attention) | [47.3%](/schematics/?checkpoints=varied&test=custom&step=5000&task=details&seed=hold-2&against=attention) | 30,852 | 275 | 19 |
| Mix, varied | [56.9%](/schematics/?checkpoints=mixedv&test=invent&step=5000&task=details&seed=hold-2&against=varied) | [57.8%](/schematics/?checkpoints=mixedv&test=custom&step=5000&task=details&seed=hold-2&against=varied) | 26,449 | 217 | 33 |

### Is the mix helping as training continues?

Both 397k networks train on varied floors. The mix replaces half the house plans with tag-driven inventions. For each test set the first score is plan training and the second is the mix. The last set keeps six-block storeys. A mix score opens both predictions at the same step.

| Updates | Plans | Mix | Custom | Mix | Even Custom | Mix |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 5,000 | [48.0%](/schematics/?checkpoints=varied&test=floors&step=5000&task=details&seed=lot-1&against=original) | [48.2%](/schematics/?checkpoints=mixedv&test=floors&step=5000&task=details&seed=lot-1&against=varied) | [47.3%](/schematics/?checkpoints=varied&test=custom&step=5000&task=details&seed=hold-2&against=original) | [57.8%](/schematics/?checkpoints=mixedv&test=custom&step=5000&task=details&seed=hold-2&against=varied) | [47.7%](/schematics/?checkpoints=varied&test=invent&step=5000&task=details&seed=hold-2&against=original) | [56.9%](/schematics/?checkpoints=mixedv&test=invent&step=5000&task=details&seed=hold-2&against=varied) |
| 10,000 | [55.1%](/schematics/?checkpoints=varied&test=floors&step=10000&task=details&seed=lot-1&against=original) | [50.2%](/schematics/?checkpoints=mixedv&test=floors&step=10000&task=details&seed=lot-1&against=varied) | [52.1%](/schematics/?checkpoints=varied&test=custom&step=10000&task=details&seed=hold-2&against=original) | [61.7%](/schematics/?checkpoints=mixedv&test=custom&step=10000&task=details&seed=hold-2&against=varied) | [53.1%](/schematics/?checkpoints=varied&test=invent&step=10000&task=details&seed=hold-2&against=original) | [61.3%](/schematics/?checkpoints=mixedv&test=invent&step=10000&task=details&seed=hold-2&against=varied) |
| 15,000 | [58.3%](/schematics/?checkpoints=varied&test=floors&step=15000&task=details&seed=lot-1&against=original) | [53.9%](/schematics/?checkpoints=mixedv&test=floors&step=15000&task=details&seed=lot-1&against=varied) | [54.7%](/schematics/?checkpoints=varied&test=custom&step=15000&task=details&seed=hold-2&against=original) | [65.9%](/schematics/?checkpoints=mixedv&test=custom&step=15000&task=details&seed=hold-2&against=varied) | [55.6%](/schematics/?checkpoints=varied&test=invent&step=15000&task=details&seed=hold-2&against=original) | [65.6%](/schematics/?checkpoints=mixedv&test=invent&step=15000&task=details&seed=hold-2&against=varied) |
| 20,000 | [60.9%](/schematics/?checkpoints=varied&test=floors&step=20000&task=details&seed=lot-1&against=original) | [56.8%](/schematics/?checkpoints=mixedv&test=floors&step=20000&task=details&seed=lot-1&against=varied) | [56.3%](/schematics/?checkpoints=varied&test=custom&step=20000&task=details&seed=hold-2&against=original) | [69.1%](/schematics/?checkpoints=mixedv&test=custom&step=20000&task=details&seed=hold-2&against=varied) | [56.9%](/schematics/?checkpoints=varied&test=invent&step=20000&task=details&seed=hold-2&against=original) | [68.6%](/schematics/?checkpoints=mixedv&test=invent&step=20000&task=details&seed=hold-2&against=varied) |
| 25,000 | [63.0%](/schematics/?checkpoints=varied&test=floors&step=25000&task=details&seed=lot-1&against=original) | [58.4%](/schematics/?checkpoints=mixedv&test=floors&step=25000&task=details&seed=lot-1&against=varied) | [56.4%](/schematics/?checkpoints=varied&test=custom&step=25000&task=details&seed=hold-2&against=original) | [69.8%](/schematics/?checkpoints=mixedv&test=custom&step=25000&task=details&seed=hold-2&against=varied) | [57.2%](/schematics/?checkpoints=varied&test=invent&step=25000&task=details&seed=hold-2&against=original) | [69.4%](/schematics/?checkpoints=mixedv&test=invent&step=25000&task=details&seed=hold-2&against=varied) |
| 30,000 | [64.1%](/schematics/?checkpoints=varied&test=floors&step=30000&task=details&seed=lot-1&against=original) | [58.7%](/schematics/?checkpoints=mixedv&test=floors&step=30000&task=details&seed=lot-1&against=varied) | [57.5%](/schematics/?checkpoints=varied&test=custom&step=30000&task=details&seed=hold-2&against=original) | [70.5%](/schematics/?checkpoints=mixedv&test=custom&step=30000&task=details&seed=hold-2&against=varied) | [58.1%](/schematics/?checkpoints=varied&test=invent&step=30000&task=details&seed=hold-2&against=original) | [70.4%](/schematics/?checkpoints=mixedv&test=invent&step=30000&task=details&seed=hold-2&against=varied) |
| 35,000 | [65.0%](/schematics/?checkpoints=varied&test=floors&step=35000&task=details&seed=lot-1&against=original) | [59.7%](/schematics/?checkpoints=mixedv&test=floors&step=35000&task=details&seed=lot-1&against=varied) | [57.7%](/schematics/?checkpoints=varied&test=custom&step=35000&task=details&seed=hold-2&against=original) | [71.1%](/schematics/?checkpoints=mixedv&test=custom&step=35000&task=details&seed=hold-2&against=varied) | [58.5%](/schematics/?checkpoints=varied&test=invent&step=35000&task=details&seed=hold-2&against=original) | [70.8%](/schematics/?checkpoints=mixedv&test=invent&step=35000&task=details&seed=hold-2&against=varied) |
| 40,000 | [65.6%](/schematics/?checkpoints=varied&test=floors&step=40000&task=details&seed=lot-1&against=original) | [60.8%](/schematics/?checkpoints=mixedv&test=floors&step=40000&task=details&seed=lot-1&against=varied) | [57.7%](/schematics/?checkpoints=varied&test=custom&step=40000&task=details&seed=hold-2&against=original) | [72.0%](/schematics/?checkpoints=mixedv&test=custom&step=40000&task=details&seed=hold-2&against=varied) | [58.4%](/schematics/?checkpoints=varied&test=invent&step=40000&task=details&seed=hold-2&against=original) | [71.6%](/schematics/?checkpoints=mixedv&test=invent&step=40000&task=details&seed=hold-2&against=varied) |
| 45,000 | [66.3%](/schematics/?checkpoints=varied&test=floors&step=45000&task=details&seed=lot-1&against=original) | [61.1%](/schematics/?checkpoints=mixedv&test=floors&step=45000&task=details&seed=lot-1&against=varied) | [57.7%](/schematics/?checkpoints=varied&test=custom&step=45000&task=details&seed=hold-2&against=original) | [72.3%](/schematics/?checkpoints=mixedv&test=custom&step=45000&task=details&seed=hold-2&against=varied) | [58.6%](/schematics/?checkpoints=varied&test=invent&step=45000&task=details&seed=hold-2&against=original) | [71.9%](/schematics/?checkpoints=mixedv&test=invent&step=45000&task=details&seed=hold-2&against=varied) |
| 50,000 | [66.5%](/schematics/?checkpoints=varied&test=floors&step=50000&task=details&seed=lot-1&against=original) | [61.4%](/schematics/?checkpoints=mixedv&test=floors&step=50000&task=details&seed=lot-1&against=varied) | [58.0%](/schematics/?checkpoints=varied&test=custom&step=50000&task=details&seed=hold-2&against=original) | [72.4%](/schematics/?checkpoints=mixedv&test=custom&step=50000&task=details&seed=hold-2&against=varied) | [58.8%](/schematics/?checkpoints=varied&test=invent&step=50000&task=details&seed=hold-2&against=original) | [72.0%](/schematics/?checkpoints=mixedv&test=invent&step=50000&task=details&seed=hold-2&against=varied) |

### Do longer runs transfer to new roofs?

All 384 Custom test houses with varied floors at 50,000 updates. The 10M even run saw six-block storeys. The other runs varied the heights. We measured edits before sampling, then counted loose blocks, walkable entrances and enclosed rooms after 12 passes.

| Run | Edit F1 | Removed | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [397k plans](/schematics/?checkpoints=varied&test=custom&step=50000&task=details&seed=hold-2&against=original) | 58.0% | 6,574 | 365 | 223 |
| [397k mix](/schematics/?checkpoints=mixedv&test=custom&step=50000&task=details&seed=hold-2&against=varied) | 72.4% | 7,795 | 351 | 310 |
| [10M even](/schematics/?checkpoints=10&test=custom&step=50000&task=details&seed=hold-2&against=original) | 35.9% | 13,057 | 328 | 201 |
| [10M varied](/schematics/?checkpoints=10v&test=custom&step=50000&task=details&seed=hold-2&against=10) | 57.9% | 3,021 | 365 | 197 |
| [20M varied](/schematics/?checkpoints=20v&test=custom&step=50000&task=details&seed=hold-2&against=10v) | 59.2% | 3,537 | 315 | 249 |
| [30M varied](/schematics/?checkpoints=30v&test=custom&step=50000&task=details&seed=hold-2&against=20v) | 59.1% | 2,975 | 333 | 269 |

## 10M run

9,995,490 trainable parameters. Two fresh examples per update, 100,000 so far. The generated house examples use six-block floors. EMA 0.998 after the initial running average.

### Moving the floors

Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.

| Step | Even floors | Varied floors |
| --- | ---: | ---: |
| [5k](/schematics/?checkpoints=10&step=5000&task=details&seed=lot-1&against=original&test=floors) | 54.5% | 34.5% |
| [10k](/schematics/?checkpoints=10&step=10000&task=details&seed=lot-1&against=previous&test=floors) | 62.2% | 40.8% |
| [15k](/schematics/?checkpoints=10&step=15000&task=details&seed=lot-1&against=previous&test=floors) | 66.1% | 44.1% |
| [20k](/schematics/?checkpoints=10&step=20000&task=details&seed=lot-1&against=previous&test=floors) | 68.7% | 44.6% |
| [25k](/schematics/?checkpoints=10&step=25000&task=details&seed=lot-1&against=previous&test=floors) | 70.3% | 45.2% |
| [30k](/schematics/?checkpoints=10&step=30000&task=details&seed=lot-1&against=previous&test=floors) | 71.4% | 44.9% |
| [35k](/schematics/?checkpoints=10&step=35000&task=details&seed=lot-1&against=previous&test=floors) | 72.7% | 45.2% |
| [40k](/schematics/?checkpoints=10&step=40000&task=details&seed=lot-1&against=previous&test=floors) | 73.6% | 45.0% |
| [45k](/schematics/?checkpoints=10&step=45000&task=details&seed=lot-1&against=previous&test=floors) | 74.3% | 44.7% |
| [50k](/schematics/?checkpoints=10&step=50000&task=details&seed=lot-1&against=previous&test=floors) | 74.9% | 44.7% |

### Given a bare shell

| Step | Edit F1 | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10&step=5000&task=details&seed=lot-4&against=original) | 54.5% | 318 | 75.3% | 2/6 | 1/6 |
| [10k](/schematics/?checkpoints=10&step=10000&task=details&seed=lot-4&against=previous) | 62.2% | 94 | 72.1% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=10&step=15000&task=details&seed=lot-4&against=previous) | 66.1% | 54 | 75.2% | 5/6 | 1/6 |
| [20k](/schematics/?checkpoints=10&step=20000&task=details&seed=lot-4&against=previous) | 68.7% | 48 | 80.8% | 6/6 | 2/6 |
| [25k](/schematics/?checkpoints=10&step=25000&task=details&seed=lot-4&against=previous) | 70.3% | 45 | 82.1% | 6/6 | 3/6 |
| [30k](/schematics/?checkpoints=10&step=30000&task=details&seed=lot-4&against=previous) | 71.4% | 33 | 81.8% | 6/6 | 2/6 |
| [35k](/schematics/?checkpoints=10&step=35000&task=details&seed=lot-4&against=previous) | 72.7% | 27 | 78.6% | 6/6 | 2/6 |
| [40k](/schematics/?checkpoints=10&step=40000&task=details&seed=lot-4&against=previous) | 73.6% | 41 | 75.3% | 6/6 | 2/6 |
| [45k](/schematics/?checkpoints=10&step=45000&task=details&seed=lot-4&against=previous) | 74.3% | 47 | 78.0% | 6/6 | 2/6 |
| [50k](/schematics/?checkpoints=10&step=50000&task=details&seed=lot-4&against=previous) | 74.9% | 71 | 77.7% | 6/6 | 2/6 |

### From an empty lot

| Step | Removed | Mirror | Entry |
| --- | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10&step=5000&task=whole&seed=lot-4&against=original) | 9,624 | 12.7% | 0/6 |
| [10k](/schematics/?checkpoints=10&step=10000&task=whole&seed=lot-4&against=previous) | 1,326 | 16.5% | 1/6 |
| [15k](/schematics/?checkpoints=10&step=15000&task=whole&seed=lot-4&against=previous) | 1,382 | 15.3% | 0/6 |
| [20k](/schematics/?checkpoints=10&step=20000&task=whole&seed=lot-4&against=previous) | 1,280 | 18.6% | 0/6 |
| [25k](/schematics/?checkpoints=10&step=25000&task=whole&seed=lot-4&against=previous) | 1,258 | 15.8% | 0/6 |
| [30k](/schematics/?checkpoints=10&step=30000&task=whole&seed=lot-4&against=previous) | 1,494 | 16.0% | 0/6 |
| [35k](/schematics/?checkpoints=10&step=35000&task=whole&seed=lot-4&against=previous) | 1,138 | 17.8% | 0/6 |
| [40k](/schematics/?checkpoints=10&step=40000&task=whole&seed=lot-4&against=previous) | 1,221 | 18.7% | 0/6 |
| [45k](/schematics/?checkpoints=10&step=45000&task=whole&seed=lot-4&against=previous) | 1,175 | 17.6% | 0/6 |
| [50k](/schematics/?checkpoints=10&step=50000&task=whole&seed=lot-4&against=previous) | 1,197 | 17.0% | 2/6 |

### Redraw the roof

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10&step=5000&task=roof&seed=lot-4&against=original) | 650 | 44.4% | 6/6 | 1/6 |
| [10k](/schematics/?checkpoints=10&step=10000&task=roof&seed=lot-4&against=previous) | 322 | 51.3% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=10&step=15000&task=roof&seed=lot-4&against=previous) | 254 | 50.4% | 6/6 | 1/6 |
| [20k](/schematics/?checkpoints=10&step=20000&task=roof&seed=lot-4&against=previous) | 224 | 53.5% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=10&step=25000&task=roof&seed=lot-4&against=previous) | 212 | 53.6% | 6/6 | 1/6 |
| [30k](/schematics/?checkpoints=10&step=30000&task=roof&seed=lot-4&against=previous) | 217 | 53.3% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=10&step=35000&task=roof&seed=lot-4&against=previous) | 174 | 50.3% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=10&step=40000&task=roof&seed=lot-4&against=previous) | 197 | 50.7% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=10&step=45000&task=roof&seed=lot-4&against=previous) | 211 | 52.9% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=10&step=50000&task=roof&seed=lot-4&against=previous) | 178 | 52.9% | 6/6 | 1/6 |

### Redraw one side

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10&step=5000&task=wing&seed=lot-4&against=original) | 523 | 25.7% | 2/6 | 0/6 |
| [10k](/schematics/?checkpoints=10&step=10000&task=wing&seed=lot-4&against=previous) | 391 | 28.2% | 5/6 | 0/6 |
| [15k](/schematics/?checkpoints=10&step=15000&task=wing&seed=lot-4&against=previous) | 374 | 32.6% | 5/6 | 0/6 |
| [20k](/schematics/?checkpoints=10&step=20000&task=wing&seed=lot-4&against=previous) | 381 | 33.6% | 5/6 | 0/6 |
| [25k](/schematics/?checkpoints=10&step=25000&task=wing&seed=lot-4&against=previous) | 331 | 32.7% | 5/6 | 0/6 |
| [30k](/schematics/?checkpoints=10&step=30000&task=wing&seed=lot-4&against=previous) | 233 | 37.6% | 5/6 | 0/6 |
| [35k](/schematics/?checkpoints=10&step=35000&task=wing&seed=lot-4&against=previous) | 207 | 39.1% | 5/6 | 0/6 |
| [40k](/schematics/?checkpoints=10&step=40000&task=wing&seed=lot-4&against=previous) | 183 | 43.5% | 5/6 | 0/6 |
| [45k](/schematics/?checkpoints=10&step=45000&task=wing&seed=lot-4&against=previous) | 173 | 40.2% | 5/6 | 0/6 |
| [50k](/schematics/?checkpoints=10&step=50000&task=wing&seed=lot-4&against=previous) | 207 | 40.8% | 5/6 | 0/6 |

### What changed in the pictures

- [5k](/schematics/?checkpoints=10&step=5000&task=details&seed=lot-4&against=original) — The clay and slate shells keep their silhouettes. Four blank lots stop close to ground level. The other two rise in broken clusters. The low roof is easier to restore than the tall slate gable.
- [10k](/schematics/?checkpoints=10&step=10000&task=details&seed=lot-4&against=previous) — All six bare shells keep a recognisable roofline. Lot 5 has a convincing slate roof, but debris still crowds the porches. All six blank lots now rise above the foundation, with a lot of holes. On lot 3 the door detector passes a pile of rubble.
- [15k](/schematics/?checkpoints=10&step=15000&task=details&seed=lot-4&against=previous) — The long red roof on lot 0 is almost intact even after erasing the top. The steep slate roof on lot 1 comes back squat and ragged. With walls supplied, lot 5 looks convincing at a glance but the porch blocks the doorway. None of the six blank lots is habitable.
- [20k](/schematics/?checkpoints=10&step=20000&task=details&seed=lot-4&against=previous) — The low slate roof on lot 5 comes back in clean bands from the shell. On lot 0 the erased clay ridge is almost straight. The tall ridge on lot 1 is still a crumpled patch after erasure. The blank lots are starting to show layers of roof and timber but none has a usable entrance.
- [25k](/schematics/?checkpoints=10&step=25000&task=details&seed=lot-4&against=previous) — All six shell finishes have a readable roofline. Look closer at the bulky entrances on lots 2–5. The long red ridge on lot 0 recovers even with its roof removed, but lot 1 loses its tall peak. None of the six blank starts gives a usable doorway.
- [30k](/schematics/?checkpoints=10&step=30000&task=details&seed=lot-4&against=previous) — The two long ridges on lot 5 stay straight over the bare walls. The new side of lot 3 trails into a spur, and the rebuilt roof on lot 2 still has holes around the front gable. From scratch there are colored bands, with no convincing door or complete roof.
- [35k](/schematics/?checkpoints=10&step=35000&task=details&seed=lot-4&against=previous) — The shell keeps a clean double ridge on lot-5 and recognisable window rows on lot-1. The new roof on lot-0 is almost continuous. Blank lots now have patches of tile above rough walls, but none passes the full entry check.
- [40k](/schematics/?checkpoints=10&step=40000&task=details&seed=lot-4&against=previous) — Lot 0 gets a straight red ridge back, even starting with the entire roof erased. All six guided houses have a reachable entry, though the porch on lot 3 still looks like a stack of planks. The six blank starts each have an outline now. None passes the door check.
- [45k](/schematics/?checkpoints=10&step=45000&task=details&seed=lot-4&against=previous) — The guided slate roof on lot 1 is straight and steep all the way to the ridge. Without the upper half of the shell the same roof comes back shallow and broken. Lot 0 grows a second wing in the side redraw. All six blank lots still have jagged walls with no clear way in.
- [50k](/schematics/?checkpoints=10&step=50000&task=details&seed=lot-4&against=previous) — The long red ridges of lot 0 stay straight with a shell and even come back in the roof redraw. Lot 1 still needs the shell for its steep gable. On blank lot 3 there is a mound of thatch almost to the ground. Two blank lots pass the doorway detector, but neither looks ready to live in.

## 397k with varied floors

396,882 trainable parameters. Two fresh examples per update, 100,000 so far. The generated house examples use varied floor heights. EMA 0.998 after the initial running average.

### Moving the floors

Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.

| Step | Even floors | Varied floors |
| --- | ---: | ---: |
| [5k](/schematics/?checkpoints=varied&step=5000&task=details&seed=lot-1&against=original&test=floors) | 48.4% | 48.0% |
| [10k](/schematics/?checkpoints=varied&step=10000&task=details&seed=lot-1&against=previous&test=floors) | 54.9% | 55.1% |
| [15k](/schematics/?checkpoints=varied&step=15000&task=details&seed=lot-1&against=previous&test=floors) | 57.5% | 58.3% |
| [20k](/schematics/?checkpoints=varied&step=20000&task=details&seed=lot-1&against=previous&test=floors) | 60.3% | 60.9% |
| [25k](/schematics/?checkpoints=varied&step=25000&task=details&seed=lot-1&against=previous&test=floors) | 63.0% | 63.0% |
| [30k](/schematics/?checkpoints=varied&step=30000&task=details&seed=lot-1&against=previous&test=floors) | 64.2% | 64.1% |
| [35k](/schematics/?checkpoints=varied&step=35000&task=details&seed=lot-1&against=previous&test=floors) | 65.1% | 65.0% |
| [40k](/schematics/?checkpoints=varied&step=40000&task=details&seed=lot-1&against=previous&test=floors) | 65.8% | 65.6% |
| [45k](/schematics/?checkpoints=varied&step=45000&task=details&seed=lot-1&against=previous&test=floors) | 66.6% | 66.3% |
| [50k](/schematics/?checkpoints=varied&step=50000&task=details&seed=lot-1&against=previous&test=floors) | 66.7% | 66.5% |

### Given a bare shell

| Step | Edit F1 | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=varied&step=5000&task=details&seed=lot-4&against=original) | 48.4% | 446 | 60.6% | 4/6 | 0/6 |
| [10k](/schematics/?checkpoints=varied&step=10000&task=details&seed=lot-4&against=previous) | 54.9% | 169 | 70.9% | 4/6 | 1/6 |
| [15k](/schematics/?checkpoints=varied&step=15000&task=details&seed=lot-4&against=previous) | 57.5% | 110 | 71.5% | 4/6 | 1/6 |
| [20k](/schematics/?checkpoints=varied&step=20000&task=details&seed=lot-4&against=previous) | 60.3% | 99 | 72.5% | 5/6 | 1/6 |
| [25k](/schematics/?checkpoints=varied&step=25000&task=details&seed=lot-4&against=previous) | 63.0% | 94 | 72.7% | 4/6 | 1/6 |
| [30k](/schematics/?checkpoints=varied&step=30000&task=details&seed=lot-4&against=previous) | 64.2% | 102 | 73.7% | 5/6 | 1/6 |
| [35k](/schematics/?checkpoints=varied&step=35000&task=details&seed=lot-4&against=previous) | 65.1% | 69 | 74.9% | 5/6 | 2/6 |
| [40k](/schematics/?checkpoints=varied&step=40000&task=details&seed=lot-4&against=previous) | 65.8% | 68 | 73.6% | 5/6 | 1/6 |
| [45k](/schematics/?checkpoints=varied&step=45000&task=details&seed=lot-4&against=previous) | 66.6% | 71 | 76.4% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=varied&step=50000&task=details&seed=lot-4&against=previous) | 66.7% | 75 | 75.6% | 5/6 | 1/6 |

### From an empty lot

| Step | Removed | Mirror | Entry |
| --- | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=varied&step=5000&task=whole&seed=lot-4&against=original) | 9,627 | 1.4% | 0/6 |
| [10k](/schematics/?checkpoints=varied&step=10000&task=whole&seed=lot-4&against=previous) | 2,206 | 12.8% | 0/6 |
| [15k](/schematics/?checkpoints=varied&step=15000&task=whole&seed=lot-4&against=previous) | 1,758 | 12.9% | 0/6 |
| [20k](/schematics/?checkpoints=varied&step=20000&task=whole&seed=lot-4&against=previous) | 1,549 | 14.5% | 0/6 |
| [25k](/schematics/?checkpoints=varied&step=25000&task=whole&seed=lot-4&against=previous) | 1,650 | 12.6% | 0/6 |
| [30k](/schematics/?checkpoints=varied&step=30000&task=whole&seed=lot-4&against=previous) | 1,448 | 13.2% | 0/6 |
| [35k](/schematics/?checkpoints=varied&step=35000&task=whole&seed=lot-4&against=previous) | 1,462 | 15.4% | 2/6 |
| [40k](/schematics/?checkpoints=varied&step=40000&task=whole&seed=lot-4&against=previous) | 1,417 | 15.4% | 1/6 |
| [45k](/schematics/?checkpoints=varied&step=45000&task=whole&seed=lot-4&against=previous) | 1,549 | 16.0% | 1/6 |
| [50k](/schematics/?checkpoints=varied&step=50000&task=whole&seed=lot-4&against=previous) | 1,455 | 15.4% | 0/6 |

### Redraw the roof

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=varied&step=5000&task=roof&seed=lot-4&against=original) | 1,437 | 48.4% | 6/6 | 1/6 |
| [10k](/schematics/?checkpoints=varied&step=10000&task=roof&seed=lot-4&against=previous) | 576 | 44.4% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=varied&step=15000&task=roof&seed=lot-4&against=previous) | 499 | 49.4% | 6/6 | 1/6 |
| [20k](/schematics/?checkpoints=varied&step=20000&task=roof&seed=lot-4&against=previous) | 312 | 52.9% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=varied&step=25000&task=roof&seed=lot-4&against=previous) | 268 | 50.3% | 6/6 | 1/6 |
| [30k](/schematics/?checkpoints=varied&step=30000&task=roof&seed=lot-4&against=previous) | 246 | 51.2% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=varied&step=35000&task=roof&seed=lot-4&against=previous) | 258 | 51.6% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=varied&step=40000&task=roof&seed=lot-4&against=previous) | 302 | 47.0% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=varied&step=45000&task=roof&seed=lot-4&against=previous) | 283 | 52.8% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=varied&step=50000&task=roof&seed=lot-4&against=previous) | 390 | 48.3% | 6/6 | 1/6 |

### Redraw one side

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=varied&step=5000&task=wing&seed=lot-4&against=original) | 1,327 | 48.4% | 2/6 | 0/6 |
| [10k](/schematics/?checkpoints=varied&step=10000&task=wing&seed=lot-4&against=previous) | 1,143 | 27.0% | 3/6 | 0/6 |
| [15k](/schematics/?checkpoints=varied&step=15000&task=wing&seed=lot-4&against=previous) | 723 | 28.5% | 4/6 | 0/6 |
| [20k](/schematics/?checkpoints=varied&step=20000&task=wing&seed=lot-4&against=previous) | 545 | 28.6% | 3/6 | 0/6 |
| [25k](/schematics/?checkpoints=varied&step=25000&task=wing&seed=lot-4&against=previous) | 406 | 37.3% | 3/6 | 0/6 |
| [30k](/schematics/?checkpoints=varied&step=30000&task=wing&seed=lot-4&against=previous) | 348 | 35.9% | 4/6 | 0/6 |
| [35k](/schematics/?checkpoints=varied&step=35000&task=wing&seed=lot-4&against=previous) | 348 | 37.8% | 3/6 | 0/6 |
| [40k](/schematics/?checkpoints=varied&step=40000&task=wing&seed=lot-4&against=previous) | 341 | 36.2% | 4/6 | 0/6 |
| [45k](/schematics/?checkpoints=varied&step=45000&task=wing&seed=lot-4&against=previous) | 299 | 37.1% | 4/6 | 0/6 |
| [50k](/schematics/?checkpoints=varied&step=50000&task=wing&seed=lot-4&against=previous) | 244 | 40.7% | 4/6 | 0/6 |

### What changed in the pictures

- [5k](/schematics/?checkpoints=varied&step=5000&task=details&seed=lot-4&against=original) — With the wall layout supplied, the slate house on lot 1 keeps a steep ridge but gains a tangle of blocks around the porch. After roof erasure only a few fragments come back on that lot. The blank starts look like patches of floor with scattered timber.
- [10k](/schematics/?checkpoints=varied&step=10000&task=details&seed=lot-4&against=previous) — The compact model can follow both slate ridges on lot 5. Replacing the erased roof on lot 0 nearly works, with a short gap near the far end. It builds a rough mass on each blank lot now, but several roofs curl into the air and no doorway passes.
- [15k](/schematics/?checkpoints=varied&step=15000&task=details&seed=lot-4&against=previous) — The low red wing on lot 4 keeps a continuous ridge over the bend. The shell also gives lot 1 a recognizable steep roof, but its porch is ragged. The blank lots have become piles with some height. None has a usable entrance.
- [20k](/schematics/?checkpoints=varied&step=20000&task=details&seed=lot-4&against=previous) — On lot 2 the blue-green roof follows the turn of the shell and the timber bays are visible. Redrawing just the roof leaves two broken peaks. On lot 5 the porch is still in the right place but its entry is blocked. The blank versions have color and height without closed rooms.
- [25k](/schematics/?checkpoints=varied&step=25000&task=details&seed=lot-4&against=previous) — In the roof redraw on lot 0 a straight ridge reaches the chimney. The guided version adds clumps along the side wall. The little tower on lot 3 gains a heavy ledge across the door. Blank lots 1 and 5 still have sky showing through their upper walls.
- [30k](/schematics/?checkpoints=varied&step=30000&task=details&seed=lot-4&against=previous) — The red roof on lot 4 comes back with two loose blocks removed, but the same test flattens the steep ridge on lot 1. The guided lot 5 has a convincing corner roof and a blocked entrance. All six free draws still lack a usable door.
- [35k](/schematics/?checkpoints=varied&step=35000&task=details&seed=lot-4&against=previous) — On lot 0 the red roof redraw restores the ridge and even its overhang. The green roof on lot 2 comes back in broken ridges. Two free draws trigger the entry detector, but on lot 3 I see a rough tower with no clear street side.
- [40k](/schematics/?checkpoints=varied&step=40000&task=details&seed=lot-4&against=previous) — Lot 2’s green roof now wraps around the corner well on a shell. With the roof removed it returns as a ragged green patch. The low slate house on lot 5 again loses its doorway, and its free version is an open cage.
- [45k](/schematics/?checkpoints=varied&step=45000&task=details&seed=lot-4&against=previous) — The long red ridge on lot 0 returns even when the roof is hidden. On lot 1 a bare shell gives a clean gable but hiding the roof leaves a jagged hollow. Blank lots still look like piles of rubble.
- [50k](/schematics/?checkpoints=varied&step=50000&task=details&seed=lot-4&against=previous) — Lot 4 keeps a continuous red roof from the shell. The porch on lot 3 spreads into a crowded double awning, and lot 5 loses its entry. From scratch even the tall blue lot 1 is a porous block.

## 10M with varied floors

9,995,490 trainable parameters. Two fresh examples per update, 100,000 so far. The generated house examples use varied floor heights. EMA 0.998 after the initial running average.

### Moving the floors

Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.

| Step | Even floors | Varied floors |
| --- | ---: | ---: |
| [5k](/schematics/?checkpoints=10v&step=5000&task=details&seed=lot-1&against=original&test=floors) | 50.3% | 50.4% |
| [10k](/schematics/?checkpoints=10v&step=10000&task=details&seed=lot-1&against=previous&test=floors) | 58.5% | 59.2% |
| [15k](/schematics/?checkpoints=10v&step=15000&task=details&seed=lot-1&against=previous&test=floors) | 62.7% | 62.7% |
| [20k](/schematics/?checkpoints=10v&step=20000&task=details&seed=lot-1&against=previous&test=floors) | 65.8% | 65.7% |
| [25k](/schematics/?checkpoints=10v&step=25000&task=details&seed=lot-1&against=previous&test=floors) | 67.6% | 67.6% |
| [30k](/schematics/?checkpoints=10v&step=30000&task=details&seed=lot-1&against=previous&test=floors) | 68.9% | 68.7% |
| [35k](/schematics/?checkpoints=10v&step=35000&task=details&seed=lot-1&against=previous&test=floors) | 70.1% | 69.8% |
| [40k](/schematics/?checkpoints=10v&step=40000&task=details&seed=lot-1&against=previous&test=floors) | 70.3% | 70.1% |
| [45k](/schematics/?checkpoints=10v&step=45000&task=details&seed=lot-1&against=previous&test=floors) | 71.3% | 71.2% |
| [50k](/schematics/?checkpoints=10v&step=50000&task=details&seed=lot-1&against=previous&test=floors) | 71.7% | 71.5% |

### Given a bare shell

| Step | Edit F1 | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10v&step=5000&task=details&seed=lot-4&against=original) | 50.3% | 313 | 59.4% | 2/6 | 0/6 |
| [10k](/schematics/?checkpoints=10v&step=10000&task=details&seed=lot-4&against=previous) | 58.5% | 114 | 76.4% | 6/6 | 0/6 |
| [15k](/schematics/?checkpoints=10v&step=15000&task=details&seed=lot-4&against=previous) | 62.7% | 83 | 71.9% | 6/6 | 0/6 |
| [20k](/schematics/?checkpoints=10v&step=20000&task=details&seed=lot-4&against=previous) | 65.8% | 66 | 73.5% | 6/6 | 2/6 |
| [25k](/schematics/?checkpoints=10v&step=25000&task=details&seed=lot-4&against=previous) | 67.6% | 66 | 75.1% | 6/6 | 2/6 |
| [30k](/schematics/?checkpoints=10v&step=30000&task=details&seed=lot-4&against=previous) | 68.9% | 43 | 75.3% | 6/6 | 2/6 |
| [35k](/schematics/?checkpoints=10v&step=35000&task=details&seed=lot-4&against=previous) | 70.1% | 52 | 78.5% | 6/6 | 2/6 |
| [40k](/schematics/?checkpoints=10v&step=40000&task=details&seed=lot-4&against=previous) | 70.3% | 20 | 77.8% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=10v&step=45000&task=details&seed=lot-4&against=previous) | 71.3% | 27 | 78.4% | 6/6 | 2/6 |
| [50k](/schematics/?checkpoints=10v&step=50000&task=details&seed=lot-4&against=previous) | 71.7% | 26 | 79.6% | 6/6 | 2/6 |

### From an empty lot

| Step | Removed | Mirror | Entry |
| --- | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10v&step=5000&task=whole&seed=lot-4&against=original) | 8,567 | 7.8% | 0/6 |
| [10k](/schematics/?checkpoints=10v&step=10000&task=whole&seed=lot-4&against=previous) | 1,641 | 14.2% | 1/6 |
| [15k](/schematics/?checkpoints=10v&step=15000&task=whole&seed=lot-4&against=previous) | 1,687 | 14.5% | 0/6 |
| [20k](/schematics/?checkpoints=10v&step=20000&task=whole&seed=lot-4&against=previous) | 1,470 | 14.4% | 0/6 |
| [25k](/schematics/?checkpoints=10v&step=25000&task=whole&seed=lot-4&against=previous) | 1,335 | 11.7% | 2/6 |
| [30k](/schematics/?checkpoints=10v&step=30000&task=whole&seed=lot-4&against=previous) | 1,553 | 14.1% | 1/6 |
| [35k](/schematics/?checkpoints=10v&step=35000&task=whole&seed=lot-4&against=previous) | 1,358 | 14.8% | 1/6 |
| [40k](/schematics/?checkpoints=10v&step=40000&task=whole&seed=lot-4&against=previous) | 1,531 | 16.2% | 1/6 |
| [45k](/schematics/?checkpoints=10v&step=45000&task=whole&seed=lot-4&against=previous) | 1,388 | 15.8% | 1/6 |
| [50k](/schematics/?checkpoints=10v&step=50000&task=whole&seed=lot-4&against=previous) | 1,411 | 15.4% | 0/6 |

### Redraw the roof

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10v&step=5000&task=roof&seed=lot-4&against=original) | 837 | 32.9% | 6/6 | 1/6 |
| [10k](/schematics/?checkpoints=10v&step=10000&task=roof&seed=lot-4&against=previous) | 656 | 48.5% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=10v&step=15000&task=roof&seed=lot-4&against=previous) | 434 | 46.6% | 6/6 | 1/6 |
| [20k](/schematics/?checkpoints=10v&step=20000&task=roof&seed=lot-4&against=previous) | 341 | 48.4% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=10v&step=25000&task=roof&seed=lot-4&against=previous) | 259 | 47.9% | 6/6 | 2/6 |
| [30k](/schematics/?checkpoints=10v&step=30000&task=roof&seed=lot-4&against=previous) | 311 | 47.2% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=10v&step=35000&task=roof&seed=lot-4&against=previous) | 313 | 48.8% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=10v&step=40000&task=roof&seed=lot-4&against=previous) | 309 | 48.5% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=10v&step=45000&task=roof&seed=lot-4&against=previous) | 282 | 46.7% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=10v&step=50000&task=roof&seed=lot-4&against=previous) | 307 | 48.2% | 6/6 | 1/6 |

### Redraw one side

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=10v&step=5000&task=wing&seed=lot-4&against=original) | 632 | 33.2% | 3/6 | 0/6 |
| [10k](/schematics/?checkpoints=10v&step=10000&task=wing&seed=lot-4&against=previous) | 449 | 30.9% | 2/6 | 0/6 |
| [15k](/schematics/?checkpoints=10v&step=15000&task=wing&seed=lot-4&against=previous) | 547 | 28.5% | 3/6 | 0/6 |
| [20k](/schematics/?checkpoints=10v&step=20000&task=wing&seed=lot-4&against=previous) | 506 | 26.9% | 3/6 | 0/6 |
| [25k](/schematics/?checkpoints=10v&step=25000&task=wing&seed=lot-4&against=previous) | 525 | 28.3% | 4/6 | 0/6 |
| [30k](/schematics/?checkpoints=10v&step=30000&task=wing&seed=lot-4&against=previous) | 323 | 34.5% | 4/6 | 0/6 |
| [35k](/schematics/?checkpoints=10v&step=35000&task=wing&seed=lot-4&against=previous) | 318 | 34.2% | 4/6 | 0/6 |
| [40k](/schematics/?checkpoints=10v&step=40000&task=wing&seed=lot-4&against=previous) | 288 | 36.0% | 4/6 | 0/6 |
| [45k](/schematics/?checkpoints=10v&step=45000&task=wing&seed=lot-4&against=previous) | 213 | 40.1% | 4/6 | 0/6 |
| [50k](/schematics/?checkpoints=10v&step=50000&task=wing&seed=lot-4&against=previous) | 242 | 38.6% | 4/6 | 0/6 |

### What changed in the pictures

- [5k](/schematics/?checkpoints=10v&step=5000&task=details&seed=lot-4&against=original) — The steep slate roof on lot 1 survives the shell finish. The ground floor has no clear entrance. The red and jade roofs come back as loose clusters where we erased them. Several blank starts stop close to ground level, and none has a usable door.
- [10k](/schematics/?checkpoints=10v&step=10000&task=details&seed=lot-4&against=previous) — The shell gives lot 1 the full height of its slate roof again. Lot 2 has a green lump where the front porch belongs. Every guided entrance passes on these even floors. The detector finds a door on blank lot 3, but I see gaps through its walls and roof.
- [15k](/schematics/?checkpoints=10v&step=15000&task=details&seed=lot-4&against=previous) — Lot 1 keeps its steep roof and regular timber bands from the bare shell. Rebuilding the whole roof leaves the ridge open. The six empty lots still give heaps with no usable front door.
- [20k](/schematics/?checkpoints=10v&step=20000&task=details&seed=lot-4&against=previous) — From a shell, lot 0 has a long straight ridge and just two loose blocks. The ochre tower on lot 3 keeps its stepped roof but grows a solid skirt around the porch. The unguided green house is still a scattered clump.
- [25k](/schematics/?checkpoints=10v&step=25000&task=details&seed=lot-4&against=previous) — The bent ridge on lot 4 survives a roof redraw. The steep gable on lot 1 needs the shell. Even on the guided tower in lot 3 the awning spills across the doorway. The blank tower has no clear floors.
- [30k](/schematics/?checkpoints=10v&step=30000&task=details&seed=lot-4&against=previous) — Only one loose block comes off the guided lot 0. The redrawn lot 3 has a low pointed cap, but the redraw on lot 1 loses the steep gable entirely. From scratch the front walls still dissolve near the ground.
- [35k](/schematics/?checkpoints=10v&step=35000&task=details&seed=lot-4&against=previous) — Lot 5 has smooth matching blue slopes when the walls are supplied. Rebuilding the side leaves gaps below them. On lot 2 the blank sample has a strip of green roof and upright posts, but no finished entrance.
- [40k](/schematics/?checkpoints=10v&step=40000&task=details&seed=lot-4&against=previous) — The long red shell in lot 0 produces no loose blocks, and lot 3 keeps a clean tiered cap. The blue gable on lot 1 still breaks into fragments if we hide its right side. A blank lot produces little more than interrupted walls.
- [45k](/schematics/?checkpoints=10v&step=45000&task=details&seed=lot-4&against=previous) — The slate ridges on lot 5 and the tall tower on lot 3 are clean with the shell. The tower roof redraw has a ragged dip on the right. The blank lot 4 passes the doorway test despite a broken outline.
- [50k](/schematics/?checkpoints=10v&step=50000&task=details&seed=lot-4&against=previous) — The guided slate gable on lot 1 now loses just six blocks. Lot 4 has an extra step in the roof joint. Hiding the roof on lot 1 still costs 194 blocks and the whole ridge. No blank entrance passes.

## 20M with varied floors

20,005,602 trainable parameters. Two fresh examples per update, 100,000 so far. The generated house examples use varied floor heights. EMA 0.998 after the initial running average.

### Moving the floors

Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.

| Step | Even floors | Varied floors |
| --- | ---: | ---: |
| [5k](/schematics/?checkpoints=20v&step=5000&task=details&seed=lot-1&against=original&test=floors) | 52.0% | 51.9% |
| [10k](/schematics/?checkpoints=20v&step=10000&task=details&seed=lot-1&against=previous&test=floors) | 59.3% | 59.4% |
| [15k](/schematics/?checkpoints=20v&step=15000&task=details&seed=lot-1&against=previous&test=floors) | 61.8% | 62.0% |
| [20k](/schematics/?checkpoints=20v&step=20000&task=details&seed=lot-1&against=previous&test=floors) | 65.3% | 65.6% |
| [25k](/schematics/?checkpoints=20v&step=25000&task=details&seed=lot-1&against=previous&test=floors) | 66.8% | 67.0% |
| [30k](/schematics/?checkpoints=20v&step=30000&task=details&seed=lot-1&against=previous&test=floors) | 67.6% | 67.7% |
| [35k](/schematics/?checkpoints=20v&step=35000&task=details&seed=lot-1&against=previous&test=floors) | 68.8% | 68.9% |
| [40k](/schematics/?checkpoints=20v&step=40000&task=details&seed=lot-1&against=previous&test=floors) | 69.4% | 69.6% |
| [45k](/schematics/?checkpoints=20v&step=45000&task=details&seed=lot-1&against=previous&test=floors) | 69.9% | 70.1% |
| [50k](/schematics/?checkpoints=20v&step=50000&task=details&seed=lot-1&against=previous&test=floors) | 70.7% | 70.9% |

### Given a bare shell

| Step | Edit F1 | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=20v&step=5000&task=details&seed=lot-4&against=original) | 52.0% | 324 | 61.9% | 4/6 | 1/6 |
| [10k](/schematics/?checkpoints=20v&step=10000&task=details&seed=lot-4&against=previous) | 59.3% | 118 | 73.6% | 5/6 | 0/6 |
| [15k](/schematics/?checkpoints=20v&step=15000&task=details&seed=lot-4&against=previous) | 61.8% | 85 | 73.1% | 6/6 | 2/6 |
| [20k](/schematics/?checkpoints=20v&step=20000&task=details&seed=lot-4&against=previous) | 65.3% | 109 | 74.0% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=20v&step=25000&task=details&seed=lot-4&against=previous) | 66.8% | 94 | 77.5% | 6/6 | 1/6 |
| [30k](/schematics/?checkpoints=20v&step=30000&task=details&seed=lot-4&against=previous) | 67.6% | 77 | 78.6% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=20v&step=35000&task=details&seed=lot-4&against=previous) | 68.8% | 71 | 76.1% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=20v&step=40000&task=details&seed=lot-4&against=previous) | 69.4% | 60 | 78.7% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=20v&step=45000&task=details&seed=lot-4&against=previous) | 69.9% | 49 | 77.0% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=20v&step=50000&task=details&seed=lot-4&against=previous) | 70.7% | 45 | 73.9% | 6/6 | 1/6 |

### From an empty lot

| Step | Removed | Mirror | Entry |
| --- | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=20v&step=5000&task=whole&seed=lot-4&against=original) | 4,071 | 20.7% | 0/6 |
| [10k](/schematics/?checkpoints=20v&step=10000&task=whole&seed=lot-4&against=previous) | 1,553 | 16.5% | 0/6 |
| [15k](/schematics/?checkpoints=20v&step=15000&task=whole&seed=lot-4&against=previous) | 1,413 | 15.2% | 1/6 |
| [20k](/schematics/?checkpoints=20v&step=20000&task=whole&seed=lot-4&against=previous) | 1,557 | 15.9% | 1/6 |
| [25k](/schematics/?checkpoints=20v&step=25000&task=whole&seed=lot-4&against=previous) | 1,120 | 14.2% | 0/6 |
| [30k](/schematics/?checkpoints=20v&step=30000&task=whole&seed=lot-4&against=previous) | 1,375 | 16.3% | 1/6 |
| [35k](/schematics/?checkpoints=20v&step=35000&task=whole&seed=lot-4&against=previous) | 1,133 | 16.3% | 1/6 |
| [40k](/schematics/?checkpoints=20v&step=40000&task=whole&seed=lot-4&against=previous) | 1,272 | 17.6% | 1/6 |
| [45k](/schematics/?checkpoints=20v&step=45000&task=whole&seed=lot-4&against=previous) | 1,085 | 18.2% | 1/6 |
| [50k](/schematics/?checkpoints=20v&step=50000&task=whole&seed=lot-4&against=previous) | 1,208 | 17.0% | 2/6 |

### Redraw the roof

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=20v&step=5000&task=roof&seed=lot-4&against=original) | 1,573 | 45.5% | 6/6 | 1/6 |
| [10k](/schematics/?checkpoints=20v&step=10000&task=roof&seed=lot-4&against=previous) | 428 | 48.9% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=20v&step=15000&task=roof&seed=lot-4&against=previous) | 325 | 48.8% | 6/6 | 1/6 |
| [20k](/schematics/?checkpoints=20v&step=20000&task=roof&seed=lot-4&against=previous) | 336 | 45.8% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=20v&step=25000&task=roof&seed=lot-4&against=previous) | 275 | 47.5% | 6/6 | 1/6 |
| [30k](/schematics/?checkpoints=20v&step=30000&task=roof&seed=lot-4&against=previous) | 254 | 53.6% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=20v&step=35000&task=roof&seed=lot-4&against=previous) | 263 | 50.6% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=20v&step=40000&task=roof&seed=lot-4&against=previous) | 249 | 50.9% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=20v&step=45000&task=roof&seed=lot-4&against=previous) | 219 | 51.4% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=20v&step=50000&task=roof&seed=lot-4&against=previous) | 216 | 52.4% | 6/6 | 1/6 |

### Redraw one side

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=20v&step=5000&task=wing&seed=lot-4&against=original) | 803 | 26.3% | 2/6 | 0/6 |
| [10k](/schematics/?checkpoints=20v&step=10000&task=wing&seed=lot-4&against=previous) | 744 | 28.3% | 2/6 | 0/6 |
| [15k](/schematics/?checkpoints=20v&step=15000&task=wing&seed=lot-4&against=previous) | 690 | 27.0% | 2/6 | 0/6 |
| [20k](/schematics/?checkpoints=20v&step=20000&task=wing&seed=lot-4&against=previous) | 489 | 27.5% | 2/6 | 0/6 |
| [25k](/schematics/?checkpoints=20v&step=25000&task=wing&seed=lot-4&against=previous) | 418 | 28.7% | 4/6 | 0/6 |
| [30k](/schematics/?checkpoints=20v&step=30000&task=wing&seed=lot-4&against=previous) | 357 | 29.5% | 3/6 | 0/6 |
| [35k](/schematics/?checkpoints=20v&step=35000&task=wing&seed=lot-4&against=previous) | 334 | 31.9% | 4/6 | 0/6 |
| [40k](/schematics/?checkpoints=20v&step=40000&task=wing&seed=lot-4&against=previous) | 269 | 34.8% | 4/6 | 0/6 |
| [45k](/schematics/?checkpoints=20v&step=45000&task=wing&seed=lot-4&against=previous) | 253 | 35.4% | 3/6 | 0/6 |
| [50k](/schematics/?checkpoints=20v&step=50000&task=wing&seed=lot-4&against=previous) | 276 | 42.9% | 3/6 | 0/6 |

### What changed in the pictures

- [5k](/schematics/?checkpoints=20v&step=5000&task=details&seed=lot-4&against=original) — The steep roof on lot 1 survives with a shell, but the side redraw leaves half a house and a strip of roof hanging over open ground. The green house on lot 2 collapses to a mound in a free draw. No free entrance passes.
- [10k](/schematics/?checkpoints=20v&step=10000&task=details&seed=lot-4&against=previous) — The guided lot 5 keeps both blue roof runs. A red awning blocks lot 0, and a missing side on lot 1 turns into a spray of loose blocks. None of the six blank sites has a usable entrance.
- [15k](/schematics/?checkpoints=20v&step=15000&task=details&seed=lot-4&against=previous) — The shell brings back the slate gable and horizontal bands on lot 1. On lot 2 even the blank sample suggests a green roof over a tall wall. No clean doorway is visible there. All six guided entrances pass.
- [20k](/schematics/?checkpoints=20v&step=20000&task=details&seed=lot-4&against=previous) — The green porch on lot 2 pushes out over the path. Lot 1 has a solid gable with the shell, but the roof redraw leaves the upper storey open. A few walls appear on blank lot 3 without a usable interior.
- [25k](/schematics/?checkpoints=20v&step=25000&task=details&seed=lot-4&against=previous) — The red roof on lot 0 tracks the centre line closely. More than half the loose blocks from the six shells came from lot 1. The green blank sample suggests separate eaves, yet none of the blank entrances passes.
- [30k](/schematics/?checkpoints=20v&step=30000&task=details&seed=lot-4&against=previous) — The roof on lot 5 comes back with both hips and four loose blocks. The ridge on lot 1 still collapses to a low cap. The empty-site model starts to separate a green roof from a band of timber on lot 2.
- [35k](/schematics/?checkpoints=20v&step=35000&task=details&seed=lot-4&against=previous) — Blank lot 0 now has an upright timber corner and two window rows, though the roof breaks up over them. With the shell, lot 2 loses just two loose blocks. The replacement wing on lot 3 is still open along the join.
- [40k](/schematics/?checkpoints=20v&step=40000&task=details&seed=lot-4&against=previous) — Blank lot 4 passes the doorway test even though the clay roof is still a tangle of blocks. With the shell the two ridges meet cleanly enough to read the L shape. The top of the tall slate gable on lot 1 still goes missing when redrawn.
- [45k](/schematics/?checkpoints=20v&step=45000&task=details&seed=lot-4&against=previous) — On lot 2 the guided sample has no floating pieces, yet a strip of green roof material hangs across the front. The low slate roof on lot 5 comes back with a second chimney. Starting from noise leaves the walls ragged on all six lots.
- [50k](/schematics/?checkpoints=20v&step=50000&task=details&seed=lot-4&against=previous) — Guided lot 0 keeps its long roof without dropping a block, and the slate gable on lot 1 reads clearly. The roof redraw on lot 1 still ends in a rough cap. Two blank lots pass the entrance test, but neither looks ready to live in.

## 397k with inventions and varied floors

396,882 trainable parameters. Two fresh examples per update, 100,000 so far. The generated house examples use varied floor heights on both plans and Custom roof maps. EMA 0.998 after the initial running average.

### Moving the floors

Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.

| Step | Even floors | Varied floors |
| --- | ---: | ---: |
| [5k](/schematics/?checkpoints=mixedv&step=5000&task=details&seed=lot-1&against=original&test=floors) | 48.1% | 48.2% |
| [10k](/schematics/?checkpoints=mixedv&step=10000&task=details&seed=lot-1&against=previous&test=floors) | 50.3% | 50.2% |
| [15k](/schematics/?checkpoints=mixedv&step=15000&task=details&seed=lot-1&against=previous&test=floors) | 54.4% | 53.9% |
| [20k](/schematics/?checkpoints=mixedv&step=20000&task=details&seed=lot-1&against=previous&test=floors) | 56.9% | 56.8% |
| [25k](/schematics/?checkpoints=mixedv&step=25000&task=details&seed=lot-1&against=previous&test=floors) | 58.3% | 58.4% |
| [30k](/schematics/?checkpoints=mixedv&step=30000&task=details&seed=lot-1&against=previous&test=floors) | 58.9% | 58.7% |
| [35k](/schematics/?checkpoints=mixedv&step=35000&task=details&seed=lot-1&against=previous&test=floors) | 59.6% | 59.7% |
| [40k](/schematics/?checkpoints=mixedv&step=40000&task=details&seed=lot-1&against=previous&test=floors) | 60.5% | 60.8% |
| [45k](/schematics/?checkpoints=mixedv&step=45000&task=details&seed=lot-1&against=previous&test=floors) | 60.9% | 61.1% |
| [50k](/schematics/?checkpoints=mixedv&step=50000&task=details&seed=lot-1&against=previous&test=floors) | 61.2% | 61.4% |

### Given a bare shell

| Step | Edit F1 | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=mixedv&step=5000&task=details&seed=lot-4&against=original) | 48.1% | 352 | 67.5% | 5/6 | 1/6 |
| [10k](/schematics/?checkpoints=mixedv&step=10000&task=details&seed=lot-4&against=previous) | 50.3% | 350 | 59.1% | 3/6 | 2/6 |
| [15k](/schematics/?checkpoints=mixedv&step=15000&task=details&seed=lot-4&against=previous) | 54.4% | 193 | 70.5% | 4/6 | 2/6 |
| [20k](/schematics/?checkpoints=mixedv&step=20000&task=details&seed=lot-4&against=previous) | 56.9% | 117 | 73.4% | 6/6 | 2/6 |
| [25k](/schematics/?checkpoints=mixedv&step=25000&task=details&seed=lot-4&against=previous) | 58.3% | 142 | 74.2% | 6/6 | 2/6 |
| [30k](/schematics/?checkpoints=mixedv&step=30000&task=details&seed=lot-4&against=previous) | 58.9% | 128 | 74.3% | 6/6 | 3/6 |
| [35k](/schematics/?checkpoints=mixedv&step=35000&task=details&seed=lot-4&against=previous) | 59.6% | 122 | 72.6% | 5/6 | 3/6 |
| [40k](/schematics/?checkpoints=mixedv&step=40000&task=details&seed=lot-4&against=previous) | 60.5% | 100 | 74.9% | 5/6 | 3/6 |
| [45k](/schematics/?checkpoints=mixedv&step=45000&task=details&seed=lot-4&against=previous) | 60.9% | 86 | 78.1% | 6/6 | 3/6 |
| [50k](/schematics/?checkpoints=mixedv&step=50000&task=details&seed=lot-4&against=previous) | 61.2% | 94 | 75.6% | 6/6 | 3/6 |

### From an empty lot

| Step | Removed | Mirror | Entry |
| --- | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=mixedv&step=5000&task=whole&seed=lot-4&against=original) | 9,209 | 22.3% | 0/6 |
| [10k](/schematics/?checkpoints=mixedv&step=10000&task=whole&seed=lot-4&against=previous) | 1,893 | 15.6% | 1/6 |
| [15k](/schematics/?checkpoints=mixedv&step=15000&task=whole&seed=lot-4&against=previous) | 1,492 | 17.1% | 1/6 |
| [20k](/schematics/?checkpoints=mixedv&step=20000&task=whole&seed=lot-4&against=previous) | 1,374 | 15.8% | 0/6 |
| [25k](/schematics/?checkpoints=mixedv&step=25000&task=whole&seed=lot-4&against=previous) | 1,497 | 15.5% | 1/6 |
| [30k](/schematics/?checkpoints=mixedv&step=30000&task=whole&seed=lot-4&against=previous) | 1,313 | 15.4% | 1/6 |
| [35k](/schematics/?checkpoints=mixedv&step=35000&task=whole&seed=lot-4&against=previous) | 1,431 | 12.4% | 0/6 |
| [40k](/schematics/?checkpoints=mixedv&step=40000&task=whole&seed=lot-4&against=previous) | 1,227 | 12.8% | 0/6 |
| [45k](/schematics/?checkpoints=mixedv&step=45000&task=whole&seed=lot-4&against=previous) | 1,437 | 13.7% | 2/6 |
| [50k](/schematics/?checkpoints=mixedv&step=50000&task=whole&seed=lot-4&against=previous) | 1,423 | 13.1% | 0/6 |

### Redraw the roof

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=mixedv&step=5000&task=roof&seed=lot-4&against=original) | 1,217 | 49.5% | 6/6 | 1/6 |
| [10k](/schematics/?checkpoints=mixedv&step=10000&task=roof&seed=lot-4&against=previous) | 1,037 | 44.4% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=mixedv&step=15000&task=roof&seed=lot-4&against=previous) | 438 | 47.8% | 6/6 | 1/6 |
| [20k](/schematics/?checkpoints=mixedv&step=20000&task=roof&seed=lot-4&against=previous) | 508 | 45.1% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=mixedv&step=25000&task=roof&seed=lot-4&against=previous) | 398 | 45.4% | 6/6 | 1/6 |
| [30k](/schematics/?checkpoints=mixedv&step=30000&task=roof&seed=lot-4&against=previous) | 315 | 50.8% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=mixedv&step=35000&task=roof&seed=lot-4&against=previous) | 403 | 46.1% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=mixedv&step=40000&task=roof&seed=lot-4&against=previous) | 326 | 46.3% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=mixedv&step=45000&task=roof&seed=lot-4&against=previous) | 359 | 49.4% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=mixedv&step=50000&task=roof&seed=lot-4&against=previous) | 374 | 48.1% | 6/6 | 1/6 |

### Redraw one side

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=mixedv&step=5000&task=wing&seed=lot-4&against=original) | 1,426 | 42.5% | 2/6 | 0/6 |
| [10k](/schematics/?checkpoints=mixedv&step=10000&task=wing&seed=lot-4&against=previous) | 1,245 | 29.7% | 3/6 | 0/6 |
| [15k](/schematics/?checkpoints=mixedv&step=15000&task=wing&seed=lot-4&against=previous) | 573 | 24.6% | 3/6 | 0/6 |
| [20k](/schematics/?checkpoints=mixedv&step=20000&task=wing&seed=lot-4&against=previous) | 659 | 28.9% | 2/6 | 0/6 |
| [25k](/schematics/?checkpoints=mixedv&step=25000&task=wing&seed=lot-4&against=previous) | 519 | 30.0% | 2/6 | 0/6 |
| [30k](/schematics/?checkpoints=mixedv&step=30000&task=wing&seed=lot-4&against=previous) | 465 | 31.8% | 2/6 | 0/6 |
| [35k](/schematics/?checkpoints=mixedv&step=35000&task=wing&seed=lot-4&against=previous) | 534 | 33.7% | 2/6 | 0/6 |
| [40k](/schematics/?checkpoints=mixedv&step=40000&task=wing&seed=lot-4&against=previous) | 444 | 33.3% | 2/6 | 0/6 |
| [45k](/schematics/?checkpoints=mixedv&step=45000&task=wing&seed=lot-4&against=previous) | 395 | 34.8% | 2/6 | 0/6 |
| [50k](/schematics/?checkpoints=mixedv&step=50000&task=wing&seed=lot-4&against=previous) | 397 | 34.4% | 2/6 | 0/6 |

### What changed in the pictures

- [5k](/schematics/?checkpoints=mixedv&step=5000&task=details&seed=lot-4&against=original) — The long red roof on lot 0 survives both guided tasks, but a missing wing leaves a bare patch of floor. Blank lot 4 has virtually no walls. Even with the full outline, the entrance to lot 3 is hard to find.
- [10k](/schematics/?checkpoints=mixedv&step=10000&task=details&seed=lot-4&against=previous) — On lot 1 the tall slate gable and doorway survive with a shell, while its roof redraw stalls above the beams. The gold tower sprouts grey blocks on its cap. None of the blank lots has a convincing usable interior.
- [15k](/schematics/?checkpoints=mixedv&step=15000&task=details&seed=lot-4&against=previous) — On the long hall the model can redraw the roof almost symmetrically. It leaves the tall gable chopped off in the same test. The two low porches still lose their entry paths with a shell. The detector accepts a doorway in the red clump on the empty lot, but I would not use that house.
- [20k](/schematics/?checkpoints=mixedv&step=20000&task=details&seed=lot-4&against=previous) — All six shell entrances now pass, including both low porches. The slate gable is mostly intact, though the lower half still carries clumps of timber. The roof redraw loses the jade ridges. All six blank lots lack a clear way inside.
- [25k](/schematics/?checkpoints=mixedv&step=25000&task=details&seed=lot-4&against=previous) — The shell version retains the long clean ridges on lot 5. The tower has a heavy knot above the step, and the clay house on lot 4 almost buries its porch under tiles. Replacing a side wall still produces a ragged seam. The blank tower has one recognisable roof and little else.
- [30k](/schematics/?checkpoints=mixedv&step=30000&task=details&seed=lot-4&against=previous) — The clay L-shaped house on lot 4 has two neat ridges and a smaller porch than at 25k. The straw tower gains a slab of grey at its crown. The empty lots cluster around the middle but leave visible gaps from top to bottom.
- [35k](/schematics/?checkpoints=mixedv&step=35000&task=details&seed=lot-4&against=previous) — Lot 1 carries a straight ridge with an extra chimney block, but its roof redraw still looks like broken rock. The low jade canopy nearly meets the path and the entry fails there. On lot 0 the clay roof redraw needs no floating blocks removed.
- [40k](/schematics/?checkpoints=mixedv&step=40000&task=details&seed=lot-4&against=previous) — The long clay roof redraw on lot 0 now looks close to the reference. Filling in its side still destroys the entrance. The tower’s shell grows two stone stubs on the ridge. The jade porch stays blocked, and none of the empty lots has a usable doorway.
- [45k](/schematics/?checkpoints=mixedv&step=45000&task=details&seed=lot-4&against=previous) — The canopy on the jade shell still hides the front door, but this time the entry test passes. A beam sticks out of the tower’s side redraw. The detector counts two doorways on the empty lots, even though neither has a sound wall around it.
- [50k](/schematics/?checkpoints=mixedv&step=50000&task=details&seed=lot-4&against=previous) — All six shell doorways pass, but the slate and straw porches still have too many posts. The straight clay roof on lot 0 returns almost intact when redrawn. The jade roof on lot 2 comes back as scattered tiles, and all six empty lots fail the entrance check.

## 30M with varied floors

30,006,162 trainable parameters. Two fresh examples per update, 100,000 so far. The generated house examples use varied floor heights. EMA 0.998 after the initial running average.

### Moving the floors

Open a step to see the same steep house with floors 9, 4 and 6 blocks high. The scores cover the whole test set.

| Step | Even floors | Varied floors |
| --- | ---: | ---: |
| [5k](/schematics/?checkpoints=30v&step=5000&task=details&seed=lot-1&against=original&test=floors) | 50.7% | 51.2% |
| [10k](/schematics/?checkpoints=30v&step=10000&task=details&seed=lot-1&against=previous&test=floors) | 58.6% | 59.3% |
| [15k](/schematics/?checkpoints=30v&step=15000&task=details&seed=lot-1&against=previous&test=floors) | 62.6% | 63.1% |
| [20k](/schematics/?checkpoints=30v&step=20000&task=details&seed=lot-1&against=previous&test=floors) | 65.0% | 65.6% |
| [25k](/schematics/?checkpoints=30v&step=25000&task=details&seed=lot-1&against=previous&test=floors) | 65.9% | 66.9% |
| [30k](/schematics/?checkpoints=30v&step=30000&task=details&seed=lot-1&against=previous&test=floors) | 67.1% | 67.7% |
| [35k](/schematics/?checkpoints=30v&step=35000&task=details&seed=lot-1&against=previous&test=floors) | 67.8% | 68.7% |
| [40k](/schematics/?checkpoints=30v&step=40000&task=details&seed=lot-1&against=previous&test=floors) | 68.6% | 69.3% |
| [45k](/schematics/?checkpoints=30v&step=45000&task=details&seed=lot-1&against=previous&test=floors) | 69.2% | 70.0% |
| [50k](/schematics/?checkpoints=30v&step=50000&task=details&seed=lot-1&against=previous&test=floors) | 69.8% | 70.4% |

### Given a bare shell

| Step | Edit F1 | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=30v&step=5000&task=details&seed=lot-4&against=original) | 50.7% | 281 | 54.8% | 4/6 | 1/6 |
| [10k](/schematics/?checkpoints=30v&step=10000&task=details&seed=lot-4&against=previous) | 58.6% | 139 | 70.4% | 6/6 | 0/6 |
| [15k](/schematics/?checkpoints=30v&step=15000&task=details&seed=lot-4&against=previous) | 62.6% | 105 | 71.7% | 6/6 | 2/6 |
| [20k](/schematics/?checkpoints=30v&step=20000&task=details&seed=lot-4&against=previous) | 65.0% | 81 | 71.8% | 6/6 | 2/6 |
| [25k](/schematics/?checkpoints=30v&step=25000&task=details&seed=lot-4&against=previous) | 65.9% | 65 | 75.9% | 6/6 | 2/6 |
| [30k](/schematics/?checkpoints=30v&step=30000&task=details&seed=lot-4&against=previous) | 67.1% | 56 | 75.8% | 6/6 | 2/6 |
| [35k](/schematics/?checkpoints=30v&step=35000&task=details&seed=lot-4&against=previous) | 67.8% | 37 | 74.4% | 6/6 | 2/6 |
| [40k](/schematics/?checkpoints=30v&step=40000&task=details&seed=lot-4&against=previous) | 68.6% | 41 | 77.1% | 6/6 | 2/6 |
| [45k](/schematics/?checkpoints=30v&step=45000&task=details&seed=lot-4&against=previous) | 69.2% | 27 | 77.3% | 6/6 | 2/6 |
| [50k](/schematics/?checkpoints=30v&step=50000&task=details&seed=lot-4&against=previous) | 69.8% | 38 | 77.2% | 6/6 | 2/6 |

### From an empty lot

| Step | Removed | Mirror | Entry |
| --- | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=30v&step=5000&task=whole&seed=lot-4&against=original) | 2,779 | 19.4% | 0/6 |
| [10k](/schematics/?checkpoints=30v&step=10000&task=whole&seed=lot-4&against=previous) | 1,711 | 15.8% | 0/6 |
| [15k](/schematics/?checkpoints=30v&step=15000&task=whole&seed=lot-4&against=previous) | 1,425 | 14.3% | 0/6 |
| [20k](/schematics/?checkpoints=30v&step=20000&task=whole&seed=lot-4&against=previous) | 1,577 | 16.1% | 0/6 |
| [25k](/schematics/?checkpoints=30v&step=25000&task=whole&seed=lot-4&against=previous) | 1,199 | 15.1% | 1/6 |
| [30k](/schematics/?checkpoints=30v&step=30000&task=whole&seed=lot-4&against=previous) | 1,353 | 16.3% | 1/6 |
| [35k](/schematics/?checkpoints=30v&step=35000&task=whole&seed=lot-4&against=previous) | 1,521 | 15.7% | 0/6 |
| [40k](/schematics/?checkpoints=30v&step=40000&task=whole&seed=lot-4&against=previous) | 1,319 | 16.2% | 2/6 |
| [45k](/schematics/?checkpoints=30v&step=45000&task=whole&seed=lot-4&against=previous) | 1,324 | 14.7% | 1/6 |
| [50k](/schematics/?checkpoints=30v&step=50000&task=whole&seed=lot-4&against=previous) | 1,306 | 16.6% | 1/6 |

### Redraw the roof

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=30v&step=5000&task=roof&seed=lot-4&against=original) | 1,000 | 35.0% | 6/6 | 1/6 |
| [10k](/schematics/?checkpoints=30v&step=10000&task=roof&seed=lot-4&against=previous) | 463 | 44.5% | 6/6 | 1/6 |
| [15k](/schematics/?checkpoints=30v&step=15000&task=roof&seed=lot-4&against=previous) | 314 | 48.0% | 6/6 | 1/6 |
| [20k](/schematics/?checkpoints=30v&step=20000&task=roof&seed=lot-4&against=previous) | 294 | 49.0% | 6/6 | 1/6 |
| [25k](/schematics/?checkpoints=30v&step=25000&task=roof&seed=lot-4&against=previous) | 276 | 47.0% | 6/6 | 1/6 |
| [30k](/schematics/?checkpoints=30v&step=30000&task=roof&seed=lot-4&against=previous) | 270 | 52.4% | 6/6 | 1/6 |
| [35k](/schematics/?checkpoints=30v&step=35000&task=roof&seed=lot-4&against=previous) | 241 | 53.3% | 6/6 | 1/6 |
| [40k](/schematics/?checkpoints=30v&step=40000&task=roof&seed=lot-4&against=previous) | 210 | 52.7% | 6/6 | 1/6 |
| [45k](/schematics/?checkpoints=30v&step=45000&task=roof&seed=lot-4&against=previous) | 212 | 51.7% | 6/6 | 1/6 |
| [50k](/schematics/?checkpoints=30v&step=50000&task=roof&seed=lot-4&against=previous) | 221 | 50.4% | 6/6 | 1/6 |

### Redraw one side

| Step | Removed | Mirror | Entry | Room |
| --- | ---: | ---: | ---: | ---: |
| [5k](/schematics/?checkpoints=30v&step=5000&task=wing&seed=lot-4&against=original) | 758 | 36.7% | 2/6 | 0/6 |
| [10k](/schematics/?checkpoints=30v&step=10000&task=wing&seed=lot-4&against=previous) | 686 | 31.4% | 2/6 | 0/6 |
| [15k](/schematics/?checkpoints=30v&step=15000&task=wing&seed=lot-4&against=previous) | 730 | 28.4% | 3/6 | 0/6 |
| [20k](/schematics/?checkpoints=30v&step=20000&task=wing&seed=lot-4&against=previous) | 471 | 28.5% | 4/6 | 0/6 |
| [25k](/schematics/?checkpoints=30v&step=25000&task=wing&seed=lot-4&against=previous) | 442 | 28.7% | 4/6 | 0/6 |
| [30k](/schematics/?checkpoints=30v&step=30000&task=wing&seed=lot-4&against=previous) | 321 | 32.1% | 4/6 | 0/6 |
| [35k](/schematics/?checkpoints=30v&step=35000&task=wing&seed=lot-4&against=previous) | 396 | 39.0% | 4/6 | 0/6 |
| [40k](/schematics/?checkpoints=30v&step=40000&task=wing&seed=lot-4&against=previous) | 286 | 30.0% | 5/6 | 0/6 |
| [45k](/schematics/?checkpoints=30v&step=45000&task=wing&seed=lot-4&against=previous) | 283 | 41.7% | 5/6 | 0/6 |
| [50k](/schematics/?checkpoints=30v&step=50000&task=wing&seed=lot-4&against=previous) | 323 | 35.0% | 5/6 | 0/6 |

### What changed in the pictures

- [5k](/schematics/?checkpoints=30v&step=5000&task=details&seed=lot-4&against=original) — The tall slate shell on lot 1 keeps its silhouette, with timber spilling over the roof. On lot 3 a mass of thatch blocks the entrance. Starting from noise leaves holes clear through all six buildings.
- [10k](/schematics/?checkpoints=30v&step=10000&task=details&seed=lot-4&against=previous) — The redraw on lot 0 recovers the long clay ridge, though 105 loose blocks come off. All six guided entrances now pass. Starting from noise, the green roof on lot 2 breaks into two lumps with little wall underneath.
- [15k](/schematics/?checkpoints=30v&step=15000&task=details&seed=lot-4&against=previous) — The tall slate gable on lot 1 is solid when guided, though some timber still pokes through. Lot 2 has a gap through the green roof from noise. The redrawn ridge on lot 0 now drops 21 blocks instead of 105.
- [20k](/schematics/?checkpoints=30v&step=20000&task=details&seed=lot-4&against=previous) — The slate wing on lot 5 regains its horizontal roof courses. Replacing the side instead leaves a ragged edge down to the ground. The blank lots still have no usable doorway, despite the clearer timber corner on lot 1.
- [25k](/schematics/?checkpoints=30v&step=25000&task=details&seed=lot-4&against=previous) — Lot 0 keeps the long ridge and loses no loose blocks with a shell. On lot 2 the green trim encroaches on the doorway, and the replacement roof still has no clear hips. One entrance passes on the six blank lots.
- [30k](/schematics/?checkpoints=30v&step=30000&task=details&seed=lot-4&against=previous) — Lot 0 recovers the long clay roof without a floating block. In lot 3, the guided porch spreads across most of the wall. The doorway detector accepts blank lot 1 even though the slate top is full of holes.
- [35k](/schematics/?checkpoints=30v&step=35000&task=details&seed=lot-4&against=previous) — Lot 1 keeps its high gable and clean timber lines with a shell. The jade house grows an extra little porch roof. Starting empty, the gold tower has a cap but the walls under it are full of holes. All six blank-lot entrances fail.
- [40k](/schematics/?checkpoints=30v&step=40000&task=details&seed=lot-4&against=previous) — With the shell, lots 1 and 5 keep their slate ridges and aligned windows. The straw tower still has a tangle over the entry. On the blank lot its roof is starting to separate from the walls, but large gaps remain even where the door detector passes.
- [45k](/schematics/?checkpoints=30v&step=45000&task=details&seed=lot-4&against=previous) — Only one unsupported block comes off the jade shell, although its new canopy is very low. On lot 3 the side redraw leaves a thin arch out in the yard. The slate roof on lot 1 holds a straight ridge with a shell and breaks up badly if the roof itself is missing.
- [50k](/schematics/?checkpoints=30v&step=50000&task=details&seed=lot-4&against=previous) — All six shell entrances now pass, although the jade porch is still too low and the straw tower has clutter above its door. Redrawing only the long clay roof on lot 0 recovers its ridge. On lot 1 the roof breaks apart and the side redraw blocks the entrance.

## The smaller controls

The 5k controls used the same training stream, batch order, mask schedule and 12-pass samples. The upright control kept all houses facing their original direction. Local gates preserve the attention model’s parameter count but omit communication between its 48 coarse tokens. The plain convolution model omits that block entirely.

| Run | Upright | Other 7 | Entry | Room | Free entry |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Conv](/schematics/?checkpoints=conv&step=5000&task=details&seed=lot-4&against=original) | 51.1% | 51.1% | 6/6 | 0/6 | 0/6 |
| [Local](/schematics/?checkpoints=local&step=5000&task=details&seed=lot-4&against=original) | 49.8% | 50.1% | 6/6 | 0/6 | 0/6 |
| [Attention](/schematics/?checkpoints=attention&step=5000&task=details&seed=lot-4&against=original) | 50.8% | 51.1% | 5/6 | 0/6 | 0/6 |
| [Upright](/schematics/?checkpoints=upright&step=5000&task=details&seed=lot-4&against=original) | 63.3% | 47.7% | 6/6 | 1/6 | 0/6 |
| [10M](/schematics/?checkpoints=10&step=5000&task=details&seed=lot-4&against=original) | 54.5% | 54.3% | 2/6 | 1/6 | 0/6 |

The first two columns of scores show edit F1 on the 384 houses first as built, then pooled over their other seven rotations and reflections. The next two refer to the six shell samples. The final column covers blank lots. All five runs still produced broken buildings from scratch at this point.

We held out whole houses before training. No exact occupied bare or finished shape in the test set appeared among the 100,000 training examples, including horizontal translations, rotations and reflections.

The house plans derive from [© 3DBAG by tudelft3d and 3DGI](https://docs.3dbag.nl/en/copyright/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cinderwild groups roof dimensions, generates block examples and renders the outputs.
