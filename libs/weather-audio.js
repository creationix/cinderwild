// The sounds that last: rain, and the haunting howl of a tornado, like a
// freight train far off in the dark. Both are made here from noise and loop
// without a seam.

// Each voice is noise squeezed to a narrow band, so it moans like wind in a
// chimney. It glides and swells a whole number of times in each loop:
// [pitch, glide, glides, swells, start, loudness]. The pitches clash a little,
// as a train's horn does.
const voices = [[98,.1,1,2,0,.8],[147,.13,2,3,2.1,1],[208,.12,1,2,4,1.1],[294,.16,2,3,1.2,1],[415,.14,3,2,5.2,.8],[587,.18,2,3,3.3,.45]]
export const howlSeconds = 14, howlRate = 16000
// Yields often, so a game can make it a little at a time.
export function* makeHowl (random=Math.random) {
  const rate = howlRate, length = howlSeconds*rate, extra = rate, size = length+extra
  const data = new Float32Array(length), turn = 2*Math.PI/howlSeconds
  const smooth = hz => { const k = 1-Math.exp(-2*Math.PI*hz/rate); let y = 0; return x => y += (x-y)*k }
  // Level each layer, then blend its tail into its start so the loop is smooth.
  function* add (loud,make) {
    const raw = new Float32Array(size)
    let sum = 0
    for (let i=0;i<size;i++) {
      sum += (raw[i] = make(random()*2-1,i/rate))**2
      if (i%8000===0) yield
    }
    const scale = loud/Math.sqrt(sum/size)
    for (let i=0;i<length;i++) {
      const k = i/extra
      data[i] += scale*(k<1 ? raw[i]*Math.sqrt(k)+raw[length+i]*Math.sqrt(1-k) : raw[i])
    }
  }
  const deep = smooth(70), deeper = smooth(110), low = smooth(120), body = smooth(420), thin = smooth(700), air = smooth(1900)
  yield* add(1,x=>deeper(deep(x)))
  yield* add(.6,(x,t)=>(body(x)-low(x))*(1+.3*Math.sin(turn*t*2)))
  yield* add(.13,(x,t)=>(air(x)-thin(x))*(1+.6*Math.sin(turn*t*3+1)))
  for (const [hz,glide,glides,swells,start,loud] of voices) {
    let a = 0, b = 0
    yield* add(loud,(x,t)=>{
      const pitch = hz*(1+glide*Math.sin(turn*t*glides+start)+.02*Math.sin(turn*t*(glides+5)+start*2))
      const f = 2*Math.sin(Math.PI*pitch/rate)
      a += f*b
      b += f*(x-a-b/28)
      return b*(.22+.78*(.5+.5*Math.sin(turn*t*swells+start*1.7))**1.5)
    })
  }
  let peak = 0
  for (const v of data) peak = Math.max(peak,Math.abs(v))
  for (let i=0;i<length;i++) data[i] *= .95/peak
  return data
}
const hiss = rate => Float32Array.from({length:rate*2},()=>Math.random()*2-1)

export function weatherAudio (audio,output) {
  function loop (data,rate,type,q,loudest) {
    let gain, tone, due = 0, quiet = true
    return (level,frequency) => {
      const now = audio.currentTime
      if ((!level && quiet) || now<due) return
      due = now+.2
      if (!gain) {
        const source = audio.createBufferSource(), sound = data(rate)
        source.buffer = audio.createBuffer(1,sound.length,rate)
        source.buffer.copyToChannel(sound,0)
        source.loop = true
        tone = audio.createBiquadFilter()
        tone.type = type
        tone.frequency.value = frequency
        tone.Q.value = q
        gain = audio.createGain()
        gain.gain.value = 0
        source.connect(tone).connect(gain).connect(output)
        source.start()
      }
      quiet = !level
      tone.frequency.setTargetAtTime(frequency,now,.2)
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(level*loudest,now,.4)
      // Fades by itself when the game stops calling, as in a hidden tab.
      gain.gain.setTargetAtTime(0,now+1.5,.3)
    }
  }
  const rain = loop(hiss,audio.sampleRate,'bandpass',.4,.11), wail = loop(()=>made,howlRate,'lowpass',.5,.9)
  const making = makeHowl()
  let made
  // Levels run from 0 to 1. Walls muffle the howl but don't stop it.
  return (wet,wind,open,tone = 1500) => {
    rain(wet,tone)
    // Two milliseconds a frame, so slow devices don't wait long or stutter.
    const until = performance.now()+2
    while (wind && !made && performance.now()<until) made = making.next().value
    if (made) wail(wind,open ? 5000 : 520)
  }
}
