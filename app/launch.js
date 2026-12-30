import { lastSeed, beginnings } from '../libs/world-seed.js'
import { detectVR, requestVR, wantsVR } from './device.js'
import { setBusy, updateWhenIdle } from '../update.js'

const $ = selector => document.querySelector(selector)
function showWorld () {
  const seed = lastSeed()
  $('.start .primary').textContent = seed ? 'Continue · '+seed : 'Play now'
}
const words = {
  giants:'Inside the tallest tree in the forest', amber:'A lean-to where the leaves never fall', blossom:'An orchard hut that somebody left behind',
  moor:'A stone hut in the middle of a marsh', pillars:'A ledge above a ring of old stones', steppe:'A round tent on burned ground',
  mesas:'A cliff house, and nobody else home', cinder:'A lava tube below a volcano. The hardest start',
  lamps:'Under the ground, in a city that has never seen the sky', roots:'Under the ground, in a green city among the roots of a giant tree',
  kiln:'Under the ground, with glassmakers and a fall of lava', rime:'Under the ground, beside a frozen lake',
  meadow:'A warm hole in a flowery crater. The easiest start', snows:'A snow burrow around a hot spring', dunes:'A cave by a bowl of glass. There’s little wood around, but some in the chest'
}
for (const { id,name,icon } of [...beginnings].reverse()) {
  const link = document.createElement('a'), title = document.createElement('b'), about = document.createElement('small')
  link.href = '/fly/?new&land='+id
  title.textContent = icon+' '+name
  about.textContent = words[id]
  link.append(title,about)
  $('#land-list').append(link)
}
$('#new-world').onclick = () => $('#lands').showModal()
window.addEventListener('pageshow',showWorld)
window.addEventListener('storage',showWorld)
// Not everybody plays in the same world.
window.addEventListener('player',showWorld)
showWorld()
let immersive = false, entering = false
setBusy(() => entering || !!$('dialog[open]'))
document.addEventListener('close',updateWhenIdle,true)
// The choice lasts as long as the tab, so a phone never stays stuck in VR.
const useVR = () => wantsVR(navigator,sessionStorage.getItem('craft.vr'))
function showOptions () {
  $('#vr').hidden = !immersive
  $('#vr').textContent = 'VR mode: '+(useVR() ? 'On' : 'Off')
  $('#multiplayer').hidden = !navigator.onLine
  $('#live').hidden = !navigator.onLine || $('#switch').hidden
}
const detection = detectVR(navigator,supported => {
  immersive = supported
  showOptions()
})
$('#vr').onclick = () => {
  sessionStorage.setItem('craft.vr',useVR() ? 'off' : 'on')
  showOptions()
}
window.addEventListener('offline',showOptions)
window.addEventListener('online',() => { if (!entering && !$('dialog[open]')) location.reload() })

// Request in the original Play gesture. Navigating to another document
// first would require another button press to start an immersive session.
async function enter (event,search) {
  if (!immersive || !useVR()) return
  event.preventDefault()
  if (entering) return
  entering = true
  let session
  try {
    session = await requestVR()
    const { onSessionStarted } = await import('../xr/app.js')
    history.replaceState(null,'','/xr/'+search)
    await onSessionStarted(session)
  } catch {
    location.replace('/fly/'+search)
    session?.end().catch(()=>{})
  }
}
document.addEventListener('click',event => {
  const link = event.target.closest('a[href^="/fly/"]')
  if (link && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey)
    enter(event,link.search)
})
$('#multiplayer form').addEventListener('submit',event => {
  if (event.submitter?.hasAttribute('formaction')) return
  enter(event,'?'+new URLSearchParams(new FormData(event.target)))
})

// Don't let a fast Play tap bypass the device check on a cold load.
Promise.race([detection,new Promise(resolve => setTimeout(resolve,1200))]).then(() => {
  $('main').removeAttribute('inert')
  if (document.body.classList.contains('tv') && !$('dialog[open]')) {
    document.body.classList.add('pad-nav')
    $('.start .primary').focus()
  }
})

const install = $('#install')
install.hidden = navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
let prompt
window.addEventListener('beforeinstallprompt',event => {
  event.preventDefault()
  prompt = event
})
window.addEventListener('appinstalled',() => { install.hidden = true })
install.onclick = () => {
  if (!prompt) return $('#instructions').showModal()
  prompt.prompt()
  prompt = null
}
const cache = $('#cache')
if (navigator.serviceWorker && window.appUpdate?.offlineReady) {
  cache.textContent = 'Preparing offline play…'
  window.appUpdate.offlineReady.then(() => {
    cache.textContent = 'Ready offline'
  }).catch(() => { cache.textContent = 'Reconnect to finish downloading' })
} else cache.textContent = 'Offline play unavailable'
