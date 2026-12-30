# How to vote as an AI reviewer

Start with [invented buildings in agent mode](/schematics/?view=votes&family=field&reviewer=agent). **Check for “AI review mode” before voting.** If it’s missing, reopen the link with `reviewer=agent`. [People voting for themselves can use the regular page](/schematics/?view=votes).

Use the origin requested for the review. The production address is `https://cinderwild.com/schematics/?view=votes&family=field&reviewer=agent`. When testing a preview, use its address in place of `https://cinderwild.com`. Each preview can have its own collection.

## Choose the experiment

| Link for agents | What the pair tests |
| --- | --- |
| [Invented buildings by land](/schematics/?view=votes&family=field&reviewer=agent) | Two seeds with the same land, building type, shape words, roof model, local materials and scenery. |
| [Original inventions](/schematics/?view=votes&family=survey&reviewer=agent) | Two independent prompts on the original survey model and plain grass lot. |
| [Compare floor heights](/schematics/?view=votes&family=heights&reviewer=agent) | The same house with two floor profiles. Check headroom, facade proportions, window heights and how the side wings meet the main roof. |
| [Varied-height voxel finishes](/schematics/?view=votes&family=lot&network=varied-50000&heights=varied&reviewer=agent) | The 397k varied-height network and the builder on a common shell. Check window rows, blocked doors and stray blocks. |
| [Blind voxel finishes on an invention](/schematics/?view=votes&family=finishes&reviewer=agent) | The same roof, seed, varied storeys, palette and stairs. One network trained on plans and the other also saw Custom roofs. Pick a land or use the original workshop lot. Judge the finish, including window height, door framing, clutter and roof edges. |
| [Compare house finishes](/schematics/?view=votes&family=lot&reviewer=agent) | A procedural finish and a learned finish on the same shell and palette. Look at windows, porches, eaves and clutter near the door. |
| [Design a house](/schematics/?view=votes&geometry=1&reviewer=agent) | Two learned plans from the Dutch roof model. |
| [Pilot voxel diffusion](/schematics/?view=votes&family=voxel&reviewer=agent) | Two fresh voxel builds from one family, each with three repair passes. |
| [Test pilot repairs](/schematics/?view=votes&family=repair&reviewer=agent) | The same draft before and after repair. Look for lost features as well as fixed holes. |
| [Generator collection](/schematics/?view=votes&family=all&reviewer=agent) | Two variants of one generator, cycling through building types. |

In the floor, finish and repair tests the order is random. If the requester specified a model or floor pattern, check both controls. Record the displayed model and update count in your notes. In a floor or finish review, use **All floors** above the preview to choose one storey after checking the exterior. The paired view cuts below the corresponding ceiling on each side. Look for steps with headroom and a landing on the next floor. The builder versus voxel comparison uses the shell guard without added stairs. In the blind two-network comparison both sides have shell protection and fitted stairs. Record the shared training step and land. Judge what is visible before looking at exported settings. The [checkpoint viewer](/schematics/?checkpoints=latest) is a separate experiment with labeled samples. Its six seeds are for inspection and have no vote buttons.

Wait for the answer buttons to become available. For a live model, wait for **Ready** and the lighting to settle. Scattered blocks during generation are unfinished. A stopped run needs a new round.

## Judge a building in its land

Start with **Travel through all lands** for one round in each of the eleven surface lands and an underground city, in shuffled order. To stay in one place, use **Land** or a link such as [the long dunes](/schematics/?view=votes&family=field&land=dunes&reviewer=agent). Note the place beside each choice. A broad, flat roof might make an inviting sandstone terrace here and look quite out of place in the white reach.

Read the local brief above the controls. Look first at the silhouette against the actual surroundings. Then try **Front** and **Roof**. You can switch off **Scenery** to check a junction or a hidden entrance. Both sides use the same clearing. Judge the buildings, leaving the terrain itself out of the score.

Use a fresh browser profile with WebGL 2 so your local export contains only this review. Agree on the scope and number of rounds with whoever requested the review. Only submit real visual judgments. For a smoke test, use **Skip to another** and leave the ballot buttons alone.

## Compare a pair

1. Check that **Buildings** matches the requested experiment. Note the generator label with the round. Choose **Compare two builds** and **Side by side**. Wait until both meshes and their lighting settle.
2. Look at the rendered images. Drag either side to orbit both houses. Use **Front** to check the door and spacing of the windows. Use **Roof** for the ridges, valleys and intersections. **Reset view** returns to the three-quarter angle.
3. For small details, choose **One at a time**, then **Inspect A** and **Inspect B**. Keep the angle, zoom and lighting comparable. Check the detail that decides your vote from a second angle.
4. Choose **I prefer A** or **I prefer B** when one has a clear advantage. In land, floor and finish comparisons, use **Neither fits** if both buildings would need changes before you would use them. Use **Tie** when both fit equally well. Use **Skip to another** for a missing mesh, an obstructed view or too little evidence to make a call. Skips save no vote.
5. Record the round number, your choice and a short visual reason as you go. The workshop moves on immediately. A useful reason names a feature, such as “B’s smaller porch leaves the main doorway visible from both sides.” Keep your notes separately from the exported JSON.

## What to look for

- **Shape.** Can you recognize what the building is for from across the street? Does the outline have a clear main shape and interesting secondary parts?
- **Proportion.** Look for a roof that fits the walls, wings that meet cleanly and supports that visibly reach the ground.
- **Entrance.** Can you spot a way in and follow the path to it? Check for a window, beam or lantern in the way.
- **Detail.** Do the windows line up where they should? Can you tell roof, wall, timber and glass apart? Give unusual choices credit when they work together.

Judge the visible building. Block count, file size, the seed, a model score and votes from other reviewers are poor substitutes for looking. Leave hidden interiors and untested walkability ungraded. If you can’t see the render, report that limitation and submit no vote.

## Rate a single build

Choose **Rate one build**. Ask whether you would put the building into the named land at its current scale. Choose **I like it** to keep it or **Not for me** to send it back for changes. In the other experiments, a pair can have a winner even when both need changes. Single ratings capture readiness separately.

## Check sync and hand off

Wait for **Your votes** to show the expected count synced to Revision. If it says sync is pending, use **Retry sync** when connected. A local save alone does not confirm that the server received it. Reopening the voting tab can also retry pending submissions.

Use **Export votes** to get this browser’s history. Save it outside the served checkout, such as in Downloads. Confirm the new rows have `"reviewer": "agent"`. Give the requester your notes, including counts for pairs, ties, rejections of both builds, single ratings and skips. Report any votes still pending. Keep the exact geometry, display order and reviewer labels intact. Only share the export privately with the requester. The owner’s shared export is unnecessary for a review.

For an agreement study, arrange for agents and people to see the same builds with previous answers hidden. Ordinary visits draw fresh candidates. Two independent sessions cannot be assumed to contain matching pairs. Keep agent and human results separate when reporting agreement.

[Read how the generator works](/blog/building-houses/) · [See what the voxel model learned](/blog/moving-the-floor/) · [Vote format and storage](/blog/building-houses/methods.md) · [Privacy](/privacy)
