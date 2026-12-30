// The photos come from dev/diffusion/article-images.mjs. Keep the post
// readable without WebGL and load only the stages a reader chooses.
const houses = {
  bramble: {
    name: 'Bramble',
    prompt: 'wide two storey, clipped gable and a parallel annex',
    counts: [717, 3867, 5577, 5895],
    stages: [
      'A 27 × 19 block rectangle forms the main floor. The front wing is 17 blocks wide and reaches another 12 blocks toward the street.',
      'Timber posts divide two storeys into window bays. The stepped ends already trace the underside of the roof.',
      'The front wing has a lower ridge running parallel to the main one. The clipped ends slope inward near the top.',
      'A small porch picks out the front door beneath the clay tiles. Light from two lanterns falls on the approach.'
    ]
  },
  june: {
    name: 'June',
    prompt: 'one storey cottage with a steep cross gable and offset wing',
    counts: [337, 1345, 2183, 2409],
    stages: [
      'One wide step in the outline marks where the wing extends four blocks beyond the main cottage.',
      'There’s just one storey here. The front gable faces the road, at right angles to the two ends of the cottage.',
      'The two slate slopes over the entrance meet the main roof in a pair of valleys. Both ridges rise five blocks for every four across.',
      'Exposed log ends follow the outline of the gable. A smaller version of that shape shelters the door.'
    ]
  },
  sky: {
    name: 'Sky',
    prompt: 'long tall townhouse with a hip roof',
    counts: [403, 3136, 3862, 4238],
    stages: [
      'The simplest of the three plans is a single narrow rectangle, 31 blocks along the street and 13 blocks deep.',
      'Three storeys of windows line up under an open top. There’s no projecting wing to break up the long front wall.',
      'Four planes slope in from the eaves. The two short ends cut the ridge back to make a low hipped roof.',
      'A balcony runs across the entrance, with plants beneath the jade roof. Two lanterns frame the path below.'
    ]
  }
}

const root = document.getElementById('stages')
const buttons = [...root.querySelectorAll('[data-house]')]
const steps = [...root.querySelectorAll('[data-stage]')]
const picture = document.getElementById('stage-image')
let house = buttons[0], step = steps[2]
function display () {
  const seed = house.dataset.house
  const { name, prompt, counts, stages } = houses[seed]
  const index = steps.indexOf(step)
  const title = name + ' · ' + ['Footprint', 'Walls', 'Roof', 'Details'][index]
  const count = counts[index].toLocaleString('en') + ' blocks'
  for (const button of buttons) button.setAttribute('aria-pressed', button === house)
  for (const button of steps) button.setAttribute('aria-pressed', button === step)
  picture.src = 'images/' + seed + '-' + step.dataset.stage + '.jpg'
  picture.alt = title + ', ' + count + '. ' + stages[index]
  document.getElementById('count').textContent = count
  document.getElementById('stage-title').textContent = title
  document.getElementById('explanation').textContent = stages[index]
  document.getElementById('prompt').textContent = prompt
  const link = document.getElementById('open-house')
  link.href = '/schematics/?geometry=' + seed + '&compare=structure'
  link.textContent = 'Open ' + name + ' in 3D ↗'
}
for (const button of buttons) button.onclick = () => { house = button; display() }
for (const button of steps) button.onclick = () => { step = button; display() }
for (const group of root.querySelectorAll('[role=group]')) group.hidden = false

const moments = [
  [16, 22], [128, 194], [256, 357], [384, 535], [512, 708],
  [640, 890], [768, 1053], [896, 1219], [1024, 1350]
]
const slider = document.getElementById('moment')
const sample = document.getElementById('pass-image')
slider.oninput = () => {
  const [pass, blocks] = moments[slider.valueAsNumber]
  const label = pass.toLocaleString('en')
  const count = blocks.toLocaleString('en') + ' blocks'
  document.getElementById('pass-label').textContent = label
  document.getElementById('pass-count').textContent = count
  slider.setAttribute('aria-valuetext', 'Pass ' + label + ' of 1,024')
  sample.src = 'images/pass-' + pass + '.jpg'
  sample.alt = 'Cottage at pass ' + label + ' with ' + count + '. ' +
    (pass < 512 ? 'Scattered blocks begin to trace the building.' : pass < 1024 ?
      'Gaps remain between the blocks of the walls and roof.' : 'A porch projects from the cottage beneath a broken ridge.')
}
document.getElementById('scrubber').hidden = false

// Keep one 50k figure without JavaScript. Compare checkpoints in place
// so you can watch the same porch while the rest of the page stays put.
const gallery = document.getElementById('custom-progress')
const frame = gallery.querySelector('img')
const caption = gallery.querySelector('[aria-live]')
const choices = gallery.querySelectorAll('button')
const notes = {
  5000:'At 5k both networks cover the front path with loose blocks. Only one of the 64 houses from the mixed model has an enclosed room.',
  15000:'At 15k we can see the posts between the upstairs windows. On the middle house the new jade canopy almost hides the front door.',
  50000:caption.textContent,
  'live-50000':'The same weights with a different sampler. The path clears and the windows line up, but the mixed model has lost most of the porch and the lights on the first house.'
}
for (const choice of choices) choice.onclick = () => {
  const id = choice.dataset.picture
  frame.src = 'images/inventions-' + id + '.png'
  frame.parentElement.href = frame.src
  frame.alt = 'Shell, builder and two voxel finishes on three houses at ' + choice.textContent + '.'
  caption.textContent = notes[id]
  for (const button of choices) button.setAttribute('aria-pressed', String(button === choice))
}
gallery.querySelector('[role=group]').hidden = false
