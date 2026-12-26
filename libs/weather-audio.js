// The sounds that last: rain, and the freight train roar of a tornado.
// Both are made here from noise and loop without a seam.

// A deep rumble, a wind above it and the steady clatter of wheels on a track.
export const roarSeconds = 4, beats = 20
export function roar (rate,random=Math.random) {
  const length = roarSeconds*rate, extra = Math.round(rate*.3), raw = new Float32Array(length+extra)
  const smooth = hz => { const k = 1-Math.exp(-2*Math.PI*hz/rate); let y = 0; return x => y += (x-y)*k }
  const deep = smooth(130), deeper = smooth(190), low = smooth(230), mid = smooth(750), high = smooth(2400), wide = smooth(1000)
  for (let i=0;i<raw.length;i++) {
    const white = random()*2-1, t = i/rate
    const beat = t*beats/roarSeconds, near = beat%1
    // Two quick knocks and a rest, louder on every fourth beat.
    const knock = Math.exp(-near*9)+(near>.36 ? .6*Math.exp(-(near-.36)*11) : 0)
    const clatter = knock*(Math.floor(beat)%4 ? .75 : 1.15)
    const swell = 1+.2*Math.sin(2*Math.PI*t/roarSeconds)
    raw[i] = swell*(deeper(deep(white))*5.5+(mid(white)-low(white))*(.75+2.6*clatter)+(high(white)-wide(white))*(.22+.35*clatter))
  }
  // Blend the tail into the start so the loop has no click.
  const data = raw.slice(0,length)
  for (let i=0;i<extra;i++) {
    const k = i/extra
    data[i] = raw[i]*Math.sqrt(k)+raw[length+i]*Math.sqrt(1-k)
  }
  let peak = 0
  for (const v of data) peak = Math.max(peak,Math.abs(v))
  for (let i=0;i<length;i++) data[i] *= .95/peak
  return data
}
function hiss (rate) {
  return Float32Array.from({length:rate*2},()=>Math.random()*2-1)
}

export function weatherAudio (audio,output) {
  function loop (make,type,q,loudest) {
    let gain, tone, due = 0, quiet = true
    return (level,frequency) => {
      const now = audio.currentTime
      if ((!level && quiet) || now<due) return
      due = now+.2
      if (!gain) {
        const data = make(audio.sampleRate), source = audio.createBufferSource()
        source.buffer = audio.createBuffer(1,data.length,audio.sampleRate)
        source.buffer.copyToChannel(data,0)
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
  const rain = loop(hiss,'bandpass',.4,.11), train = loop(roar,'lowpass',.5,.8)
  // Levels run from 0 to 1. Walls muffle the roar but don't stop it.
  return (wet,wind,open) => {
    rain(wet,1500)
    train(wind,open ? 5000 : 520)
  }
}
