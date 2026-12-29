import { sounds } from './sounds.js'
import { weatherAudio } from './weather-audio.js'

// One compressed bank, decoded once after a gesture. Each layer uses
// [clip, volume, playback rate, delay in seconds].
const cues = {
  boom: [['crack',.65,.94],['bass',.82,.85,.024],['rock',.22,.63,.19]],
  fuse: [['latch',.24,1.4],['hiss',.2,1.15,.04]],
  roar: [['bass',.8,.5],['draw',.4,.42,.03],['hiss',.3,.5,.08],['rock',.3,.45,.2]],
  fire: [['chop',.18,1.45],['hiss',.15,1.55,.02]],
  bow: [['draw',.3,1.35],['cloth',.2,1.6,.05]],
  cannon: [['crack',.42,1.15],['bass',.5,1.2,.01],['metal',.16,.7,.05]],
  cast: [['coins',.2,1.5],['hiss',.16,1.3,.02],['cloth',.2,1.4]],
  wonder: [['clink',.24,1.5],['clink',.2,1.9,.11],['coins',.15,1.7,.2],['clink',.16,2.3,.3],['cloth',.2,.8]],
  fizzle: [['hiss',.24,.8],['cloth',.2,.6,.05],['bag',.16,.7,.2]],
  frost: [['glass',.2,1.5],['clink',.2,1.75,.06],['hiss',.1,1.8,.02]],
  alert: [['clink',.34,.8],['clink',.34,.8,.28],['metal',.2,1.2,.56]],
  thunder: [['crack',.3,.5],['bass',.8,.45,.05],['rock',.34,.4,.16],['bass',.5,.36,.55]],
  steam: [['hiss',.42,.62],['hiss',.26,.9,.09],['dust',.16,.6,.02]],
  rumble: [['bass',.7,.34],['rock',.3,.36,.12],['bass',.5,.28,.5],['rock',.22,.3,.7]],
  quake: [['bass',.3,.2],['rock',.05,.16,.1]],
  eruption: [['crack',.7,.32],['bass',1,.3],['bass',.9,.24,.35],['rock',.5,.3,.2],['draw',.4,.3,.3],['bass',.7,.2,1.1],['rock',.4,.24,1.3]],
  gust: [['cloth',.4,.6],['hiss',.22,.7,.02]],
  windup: [['draw',.27,.8],['latch',.18,1.24,.08]],
  opening: [['cloth',.25,.75],['clink',.15,1.35,.05]],
  counter: [['crack',.3,1.22],['bass',.28,1.35,.02]],
  smack: [['punch',.5,.92],['cloth',.21,1.14]],
  ouch: [['thud',.55,.76],['punch',.32,.78,.015]],
  defeat: [['punch',.4,.6],['thud',.6,.55,.42],['bass',.5,.5,.44],['cloth',.3,.6,.4]],
  pop: [['cloth',.34,.75],['bag',.25,1.06,.09]],
  gem: [['clink',.27,1.45],['coins',.18,1.16,.03]],
  pickup: [['bag',.26,1.28]],
  equip: [['draw',.31,1.16],['latch',.3,1,.17],['clink',.24,1.3,.26]],
  hit: [['metal',.28,.77]],
  splash: [['dust',.3,.62],['cloth',.2,.8,.02],['hiss',.1,.9,.03]],
  plunge: [['bass',.3,1.1],['dust',.42,.5,.01],['hiss',.22,.6,.04],['cloth',.3,.55,.09]],
  pour: [['dust',.27,.72],['cloth',.12,1.12]],
  break: [['rock',.3,.72],['dust',.15,1.27,.045]]
}
const breaks = {
  wood: [['chop',.38,.93],['plank',.28,.88,.04]],
  stone: [['stone',.34,.89],['rock',.32,.63,.08]],
  metal: [['metal',.29,.78],['stone',.26,1.08,.04]],
  glass: [['glass',.29,1.13],['clink',.16,1.61,.085]],
  soil: [['soil',.36,.89],['dust',.21,.82,.05]],
  cloth: [['cloth',.32,1.2]], dust: [['dust',.33,.77]]
}
export function effects () {
  let audio, bank, output, voices = 0, closed = false
  const last = new Map(), variants = new Map()
  const bytes = fetch(new URL('./craft.mp3',import.meta.url)).then(r=>r.arrayBuffer()).catch(()=>null)
  function unlock () {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context || closed) return
    if (!audio) {
      audio = new Context()
      output = audio.createDynamicsCompressor()
      output.threshold.value = -13
      output.knee.value = 10
      output.ratio.value = 6
      output.attack.value = .003
      output.release.value = .19
      output.connect(audio.destination)
      bytes.then(data=> {
        if (data && !closed) audio.decodeAudioData(data,decoded=>{ bank=decoded },()=>{})
      })
    }
    if (audio.state==='suspended') audio.resume().catch(()=>{})
  }
  function layer (clip,gain,rate=1,delay=0) {
    if (voices>=18) return
    const options = sounds[clip]
    const index = ((variants.get(clip) ?? -1)+1)%options.length
    variants.set(clip,index)
    const [start,duration] = options[index]
    const src = audio.createBufferSource(), level = audio.createGain()
    src.buffer = bank
    src.playbackRate.value = rate*(.94+Math.random()*.12)
    level.gain.value = gain
    src.connect(level).connect(output)
    voices++
    src.onended = () => { voices--; src.disconnect(); level.disconnect() }
    src.start(audio.currentTime+delay,start,duration)
  }
  function play (kind,material) {
    if (!bank || closed || audio.state!=='running') return
    const now = audio.currentTime
    if (now-last.get(kind)<(kind==='boom' ? .085 : .05)) return
    last.set(kind,now)
    if (kind==='tap') return layer(material,.19,1.14)
    if (kind==='place') return layer(material==='stone' ? 'rock' : material,.36,.83)
    const layers = (kind==='break' && breaks[material]) || cues[kind]
    if (layers) for (const args of layers) layer(...args)
  }
  let weather
  function ambience (...levels) {
    if (!audio || closed || audio.state!=='running') return
    weather ??= weatherAudio(audio,output)
    weather(...levels)
  }
  return { unlock, ambience, play, dispose () { closed=true; audio?.close() } }
}
