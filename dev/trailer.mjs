// Cut the trailer from the clips that dev/shots.mjs films. On ryze,
// against a live preview, as for the clips:
//   node dev/trailer.mjs <preview URL> <clip folder> <output> [--size=3840x2160] [--sound=trailer.aac] [--rate=<megabits>]
// With --wav it writes <output>.wav, the sound, instead. Chrome on Linux can't
// make AAC, so turn it into trailer.aac on a Mac first:
//   afconvert -f adts -d aac -b 256000 trailer.wav trailer.aac
// The sounds are the game's own and the music is below.
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { chromium } from 'playwright-core'
import { mp4 } from './mp4.mjs'

const flag = name => process.argv.find(a => a.startsWith(`--${name}=`))?.slice(name.length+3)
const [url,folder,out] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const [width,height] = (flag('size') || '1920x1080').split('x').map(Number)
const lands = ['dunes','amber','moor','mesas','snows','blossom','cinder','steppe']
// Each shot: when it ends, its clip, where in the clip it starts, and its words
// with when they come and go. Cuts fall on the beat, two to a second.
const shots = [
  { to:2.5,words:['One night, a star fell.',.4,2.3],middle:true },
  { to:10.5,clip:'dive',from:.1,words:['It was you.',7.8,10.2] },
  { to:14.5,clip:'home',from:.5,words:['A fox dug you out.',11,14.2] },
  { to:18.5,clip:'flight',from:1,words:['So go back up.',15,18.2] },
  { to:22.5,clip:'chase',from:1.5 },
  { to:27,clip:'tower',from:.3,words:['Knock things over.',23.8,26.6] },
  { to:32,clip:'blasts',from:.2,words:['Blow things up.',28.8,31.6] },
  { to:38.5,clip:'storm',from:.1,words:['Mind the weather.',32.5,36] },
  { to:43.5,clip:'volcano',from:.5 },
  ...lands.map((land,i) => ({ to:44+i*.5,still:'home-'+land,words:['Fifteen places to land.',43.7,47.2] })),
  { to:51,clip:'kilns',from:1,words:['Villages and cities, still early.',48,53.6] },
  { to:54,clip:'night',from:1,words:['Villages and cities, still early.',48,53.6] },
  { to:60,clip:'flight',from:0,dim:.62,end:true }
]
shots.forEach((s,i) => { s.at = shots[i-1]?.to || 0 })
const long = shots.at(-1).to
const browser = await chromium.launch({ channel:'chrome',args:['--autoplay-policy=no-user-gesture-required'] })
const open = async () => {
  const page = await browser.newPage({ serviceWorkers:'block' })
  // The clips are too large to serve, so they come from the folder.
  await page.route('**/filmed/*',route => route.fulfill({ path:join(folder,basename(new URL(route.request().url()).pathname)) }))
  page.on('pageerror',e => { console.log(e.message); process.exit(1) })
  await page.goto(new URL('/dev/page.json',url).href)
  return page
}

async function picture (part) {
  const page = await open(), samples = []
  let config
  await page.exposeFunction('keep',(data,key,c) => { samples.push({ data:Buffer.from(data,'base64'),long:1,key }); if (c) config = Buffer.from(c,'base64') })
  await page.evaluate(async ({ part,width,height,long,rate }) => {
    const text = b => { const a = new Uint8Array(b); let t = ''; for (let i=0;i<a.length;i+=8192) t += String.fromCharCode(...a.subarray(i,i+8192)); return btoa(t) }
    // Read back what dev/mp4.mjs wrote.
    async function read (src) {
      const file = await (await fetch(src)).arrayBuffer(), v = new DataView(file), found = {}
      const inside = { moov:8,trak:8,mdia:8,minf:8,stbl:8,stsd:16,avc1:86 }
      const walk = (at,end) => { while (at<end) {
        const size = v.getUint32(at), name = String.fromCharCode(...new Uint8Array(file,at+4,4))
        found[name] = [at+8,size-8]
        if (inside[name]) walk(at+inside[name],at+size)
        at += size
      } }
      walk(0,file.byteLength)
      const list = (name,skip,each=1) => { const at = found[name][0]+skip, n = v.getUint32(at); return Array.from({ length:n*each },(_,i) => v.getUint32(at+4+i*4)) }
      const sizes = list('stsz',8), offsets = list('stco',4), keys = new Set(list('stss',4)), runs = list('stsc',4,3), samples = []
      let n = 0, run = 0
      offsets.forEach((at,chunk) => {
        if (runs[(run+1)*3]===chunk+1) run++
        for (let i=0;i<runs[run*3+1];i++) { samples.push({ data:new Uint8Array(file,at,sizes[n]),key:keys.has(n+1) }); at += sizes[n++] }
      })
      return { samples,config:new Uint8Array(file,...found.avcC) }
    }
    const canvas = new OffscreenCanvas(width,height), draw = canvas.getContext('2d',{ alpha:false }), u = width/1920
    draw.imageSmoothingQuality = 'high'
    const logo = new Image()
    logo.src = '/icons/logo.svg'
    await logo.decode()
    const sent = []
    const encoder = new VideoEncoder({ error:e => { throw e },output:(chunk,{ decoderConfig:c } = {}) => {
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      sent.push(keep(text(data),chunk.type==='key',c?.description && text(c.description)))
    } })
    encoder.configure({ codec:height>1080 ? 'avc1.640034' : 'avc1.64002a',width,height,bitrate:rate || width*height*(height>1080 ? 7.2 : 9.6),framerate:60,avc:{ format:'avc' } })
    const ease = x => { x = Math.max(0,Math.min(1,x)); return x*x*(3-2*x) }
    function say (words,x,y,size,shown,align='left') {
      draw.save()
      draw.globalAlpha = shown
      draw.font = `900 ${size*u}px "Noto Sans",system-ui,sans-serif`
      draw.letterSpacing = -.035*size*u+'px'
      draw.textAlign = align
      draw.shadowColor = 'rgba(8,4,28,.75)'
      draw.shadowBlur = 28*u
      draw.shadowOffsetY = 4*u
      draw.fillStyle = '#fff9ec'
      draw.fillText(words,x*u,y*u)
      draw.restore()
    }
    let count = 0
    for (const s of part) {
      const first = Math.round(s.at*60), last = Math.round(s.to*60)
      let next = async () => null
      if (s.still) {
        const picture = await createImageBitmap(await (await fetch(`/filmed/${s.still}.jpg`)).blob())
        next = async () => picture
      } else if (s.clip) {
        const { samples,config } = await read(`/filmed/clip-${s.clip}.mp4`), ready = [], from = Math.round(s.from*60)
        const decoder = new VideoDecoder({ error:e => { throw e },output:f => ready.push(f) })
        decoder.configure({ codec:'avc1.'+[...config.slice(1,4)].map(n => n.toString(16).padStart(2,'0')).join(''),description:config })
        let fed = 0, done = false
        next = async n => {
          for (;;) {
            while (ready.length && ready[0].timestamp<(n+from)*1000) ready.shift().close()
            if (ready.length) return ready[0]
            if (fed<samples.length) while (fed<samples.length && decoder.decodeQueueSize<4) { decoder.decode(new EncodedVideoChunk({ type:samples[fed].key ? 'key' : 'delta',timestamp:fed*1000,data:samples[fed].data })); fed++ }
            else if (!done) { done = true; await decoder.flush() }
            else throw Error(s.clip+' is too short')
            await new Promise(r => setTimeout(r,1))
          }
        }
        s.close = () => { ready.forEach(f => f.close()); decoder.close() }
      }
      for (let i=first;i<last;i++) {
        const t = i/60, frame = await next(i-first)
        draw.fillStyle = '#080516'
        draw.fillRect(0,0,width,height)
        if (frame) {
          // The stills move in slowly, so they don't look stuck.
          const k = s.still ? 1.03+(t-s.at)*.05 : 1
          draw.drawImage(frame,width*(1-k)/2,height*(1-k)/2,width*k,height*k)
        }
        if (s.dim) { draw.fillStyle = `rgba(8,5,22,${s.dim*ease((t-s.at)*2)})`; draw.fillRect(0,0,width,height) }
        if (s.words) {
          const [words,on,off] = s.words, shown = Math.min(ease((t-on)*4),ease((off-t)*4))
          if (shown>0) {
            if (!s.middle) {
              const g = draw.createLinearGradient(0,height*.7,0,height)
              g.addColorStop(0,'rgba(8,4,28,0)')
              g.addColorStop(1,`rgba(8,4,28,${.5*shown})`)
              draw.fillStyle = g
              draw.fillRect(0,height*.7,width,height*.3)
            }
            s.middle ? say(words,960,560,92,shown,'center') : say(words,110,970,88,shown)
          }
        }
        if (s.end) {
          const shown = ease((t-s.at-.2)*2.5), more = ease((t-s.at-1)*2.5)
          draw.globalAlpha = shown
          draw.drawImage(logo,850*u,190*u,220*u,220*u)
          draw.globalAlpha = 1
          say('Cinderwild',960,590,190,shown,'center')
          say('Free in your browser. Nothing to download.',960,705,54,more,'center')
          say('cinderwild.com',960,830,76,more,'center')
        }
        // From one place to the next there's a cut. Only the ends fade.
        const dark = Math.max(s.at===2.5 ? 1-ease((t-2.5)*2) : 0,1-ease((long-t)*1.4))
        if (dark>0) { draw.fillStyle = `rgba(0,0,0,${dark})`; draw.fillRect(0,0,width,height) }
        const f = new VideoFrame(canvas,{ timestamp:Math.round(count*1e6/60),duration:16667 })
        encoder.encode(f,{ keyFrame:count++%60===0 })
        f.close()
        while (encoder.encodeQueueSize>2) await new Promise(r => setTimeout(r,1))
      }
      s.close?.()
    }
    await encoder.flush()
    await Promise.all(sent)
  },{ part,width,height,long,rate:Number(flag('rate'))*1e6 })
  await page.close()
  return { samples,config }
}

async function sound () {
  const page = await open()
  const wav = await page.evaluate(async ({ long }) => {
    const { sounds } = await import('/libs/sounds.js'), { makeHowl,howlRate } = await import('/libs/weather-audio.js')
    const audio = new OfflineAudioContext(2,long*48000,48000)
    const bank = await audio.decodeAudioData(await (await fetch('/libs/craft.mp3')).arrayBuffer())
    let seed = 7
    const random = () => (seed = seed*16807%2147483647)/2147483647
    const master = audio.createDynamicsCompressor()
    master.threshold.value = -12
    master.ratio.value = 5
    master.attack.value = .003
    master.release.value = .2
    const loud = audio.createGain()
    loud.gain.value = 1.25
    loud.gain.setValueAtTime(1.25,long-1.6)
    loud.gain.linearRampToValueAtTime(0,long-.05)
    master.connect(loud).connect(audio.destination)
    const gain = (v,to=master) => { const g = audio.createGain(); g.gain.value = v; g.connect(to); return g }
    // A large room for the music and the blasts.
    const room = audio.createConvolver(), tail = audio.createBuffer(2,48000*3,48000)
    for (let c=0;c<2;c++) { const d = tail.getChannelData(c); for (let i=0;i<d.length;i++) d[i] = (random()*2-1)*Math.exp(-i/48000*2.2) }
    room.buffer = tail
    room.connect(gain(.35))
    // The game's cues, as libs/blast-audio.js plays them.
    const cues = {
      boom:[['crack',.65,.94],['bass',.82,.85,.024],['rock',.22,.63,.19]],
      quake:[['bass',.3,.2],['rock',.05,.16,.1]],
      eruption:[['crack',.7,.32],['bass',1,.3],['bass',.9,.24,.35],['rock',.5,.3,.2],['draw',.4,.3,.3],['bass',.7,.2,1.1],['rock',.4,.24,1.3]],
      gust:[['cloth',.4,.6],['hiss',.22,.7,.02]],
      fire:[['chop',.18,1.45],['hiss',.3,1.2,.02]],
      thunder:[['crack',.3,.5],['bass',.8,.45,.05],['rock',.34,.4,.16],['bass',.5,.36,.55]],
      fall:[['stone',.34,.6],['rock',.5,.5,.08],['bass',.6,.6,.03],['stone',.3,.5,.2],['rock',.4,.4,.33]],
      clink:[['clink',.16,1.5],['clink',.12,1.9,.11]]
    }
    const turns = {}
    function cue (at,name,level=1) {
      for (const [clip,volume,rate,delay=0] of cues[name]) {
        const options = sounds[clip], [start,length] = options[turns[clip] = ((turns[clip] ?? -1)+1)%options.length]
        const s = audio.createBufferSource(), g = gain(volume*level)
        s.buffer = bank
        s.playbackRate.value = rate
        g.connect(room)
        s.connect(g)
        s.start(at+delay,start,length)
      }
    }
    // Fire at speed is a low roar that flutters, with soft air over it and a
    // crackle now and then. [seconds, loudness, pitch] points.
    const fire = audio.createBuffer(2,48000*10,48000)
    for (let c=0;c<2;c++) {
      const d = fire.getChannelData(c)
      let deep = 0, gust = 0, slow = 0
      for (let i=0;i<d.length;i++) {
        deep += (random()*2-1-deep)*.035
        if (i%64===0) { gust += (random()*2-1-gust)*.05; slow += (gust-slow)*.12 }
        d[i] = deep*4.5*Math.max(.25,1+slow*4.5)
      }
    }
    function roar (points) {
      const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = gain(0)
      s.buffer = fire
      f.type = 'lowpass'
      f.Q.value = .4
      points.forEach(([t,v,hz],i) => { const how = i ? 'linearRampToValueAtTime' : 'setValueAtTime'; g.gain[how](v,t); f.frequency[how](hz,t) })
      s.connect(f).connect(g)
      s.start(points[0][0])
      s.stop(points.at(-1)[0])
      const lit = points[1][0], out = points.at(-2)[0]
      for (let t=lit;t<out;t+=.09+random()*.3) {
        const c = audio.createBufferSource(), [start] = sounds.chop[0]
        c.buffer = bank
        c.playbackRate.value = 1.5+random()*1.4
        c.connect(gain(.015+.05*random()**2))
        c.start(t,start,.07)
      }
    }
    const hit = 6.08
    roar([[2.6,0,200],[4.6,.2,500],[hit-.05,.75,1500],[hit+.12,0,300]])
    cue(4.6,'fire',1.4)
    cue(hit,'boom',1.5)
    cue(hit+.03,'eruption',.9)
    cue(hit+.9,'fall',.5)
    cue(12,'clink',.8)
    roar([[14.3,0,300],[14.9,.3,800],[18.3,.32,900],[18.7,.4,1200],[22,.3,800],[22.6,0,300]])
    cue(14.5,'gust')
    cue(18.5,'gust',1.2)
    cue(23,'boom',1.4)
    cue(24.6,'fall',1.3)
    cue(25,'fall',.7)
    for (const [t,v] of [[.7,1.2],[1.35,1.1],[2,1.2],[2.7,1.5]]) cue(27+t-.2,'boom',v)
    const howl = audio.createBuffer(1,howlRate*14,howlRate), whole = makeHowl(random)
    let step
    do step = whole.next(); while (!step.done)
    howl.copyToChannel(step.value,0)
    const storm = audio.createBufferSource(), wind = gain(0)
    storm.buffer = howl
    wind.gain.setValueAtTime(0,31.8)
    wind.gain.linearRampToValueAtTime(.65,32.6)
    wind.gain.setValueAtTime(.65,38)
    wind.gain.linearRampToValueAtTime(0,38.7)
    storm.connect(wind)
    storm.start(31.8)
    storm.stop(38.8)
    cue(32.55,'thunder',.9)
    cue(34.3,'fall',.8)
    cue(37.6,'fall',.6)
    cue(38.5,'quake',1.4)
    cue(39.05,'eruption',1.5)
    cue(39.05,'boom',.8)
    cue(40.8,'quake',1.2)

    const band = gain(1.35)
    // The music: a slow tune over four chords, two beats to a second. It stops
    // for the fall and starts again with the climb.
    const hz = n => 440*2**((n-69)/12)
    function note (n,at,length,volume,type,cut,rise=.02,spread=0) {
      const f = audio.createBiquadFilter(), g = gain(0), pan = audio.createStereoPanner()
      pan.pan.value = spread
      f.frequency.value = cut
      g.disconnect()
      g.connect(pan)
      pan.connect(band)
      pan.connect(room)
      g.gain.setValueAtTime(0,at)
      g.gain.linearRampToValueAtTime(volume,at+rise)
      g.gain.setTargetAtTime(0,at+length*.75,length*.18)
      f.connect(g)
      for (const cents of [-5,5]) { const o = audio.createOscillator(); o.type = type; o.frequency.value = hz(n); o.detune.value = cents; o.connect(f); o.start(at); o.stop(at+length*1.8) }
    }
    function drum (at,volume) {
      const o = audio.createOscillator(), g = gain(0,band)
      g.connect(room)
      o.frequency.setValueAtTime(120,at)
      o.frequency.exponentialRampToValueAtTime(42,at+.12)
      g.gain.setValueAtTime(volume,at)
      g.gain.exponentialRampToValueAtTime(.001,at+.45)
      o.connect(g)
      o.start(at)
      o.stop(at+.5)
    }
    const chords = [[50,57,62,65,69],[46,53,58,62,65],[41,53,57,60,65],[48,55,60,64,67]]
    const tune = [[74,0,1.5],[77,1.5,.5],[76,2,1],[72,3,1],[74,4,2.5],[69,7,1],[72,8,1.5],[74,9.5,.5],[72,10,1],[69,11,1],[67,12,3]]
    // A low note before the fall, and the quiet home after it.
    note(38,.2,3.4,.16,'sawtooth',240,1.2)
    for (const n of [50,57,62,69]) note(n,9.6,5,.05,'triangle',1500,1)
    ;[74,69,65,62,65,69].forEach((n,i) => note(n,10.5+i*.5,.9,.1,'triangle',2600,.01,i%2 ? .4 : -.4))
    for (let bar=0;bar<20;bar++) {
      const at = 14.5+bar*2, chord = chords[bar%4], full = at<43 ? Math.min(1,.55+bar*.06) : .8
      const storming = at>=32 && at<43, ending = at>=53.5
      for (const [i,n] of chord.entries()) note(n,at,2.1,.034*full,'sawtooth',500+bar*70,.25,(i-2)*.3)
      note(chord[0]-12,at,1.9,.15*full,'triangle',400,.02)
      if (!ending) for (let i=0;i<8;i++) note(chord[1+[0,2,3,1,2,3,1,2][i]]+12,at+i*.25,.3,.045*full,'triangle',3200,.005,i%2 ? .5 : -.5)
      if (!ending) { drum(at,.6*full); drum(at+1,.5*full); if (bar>3) drum(at+1.75,.35*full); if (storming) drum(at+.75,.4) }
    }
    for (const round of [18.5,43.5]) for (const [n,beat,length] of tune) if (round+beat/2<53.5) note(n,round+beat/2,length*.55,.11,'triangle',3600,.02)
    for (const n of [50,57,62,66,69,74]) note(n,54.5,5,.06,'triangle',2400,.05)
    cue(54.5,'clink',1.2)

    const made = await audio.startRendering(), left = made.getChannelData(0), right = made.getChannelData(1)
    // The loudest moments are rounded off, so the rest needn't be quiet.
    const level = x => Math.tanh(x*1.15)*.89
    let peak = 0
    for (let i=0;i<left.length;i++) peak = Math.max(peak,Math.abs(left[i]),Math.abs(right[i]))
    const file = new DataView(new ArrayBuffer(44+left.length*4)), letters = (at,t) => [...t].forEach((c,i) => file.setUint8(at+i,c.charCodeAt(0)))
    letters(0,'RIFF'); file.setUint32(4,36+left.length*4,true); letters(8,'WAVEfmt '); file.setUint32(16,16,true); file.setUint16(20,1,true); file.setUint16(22,2,true)
    file.setUint32(24,48000,true); file.setUint32(28,192000,true); file.setUint16(32,4,true); file.setUint16(34,16,true); letters(36,'data'); file.setUint32(40,left.length*4,true)
    const loudness = []
    let sum = 0
    for (let i=0;i<left.length;i++) {
      const a = level(left[i]), b = level(right[i])
      file.setInt16(44+i*4,a*32767,true); file.setInt16(46+i*4,b*32767,true)
      sum += a*a+b*b
      if (i%96000===95999) { loudness.push(Math.round(10*Math.log10(sum/192000))); sum = 0 }
    }
    let t = ''
    const bytes = new Uint8Array(file.buffer)
    for (let i=0;i<bytes.length;i+=8192) t += String.fromCharCode(...bytes.subarray(i,i+8192))
    return { data:btoa(t),loudness,peak }
  },{ long })
  console.log('peak',wav.peak.toFixed(2),'loudness each two seconds',wav.loudness.join(' '))
  writeFileSync(out+'.wav',Buffer.from(wav.data,'base64'))
}
// AAC in ADTS frames: seven bytes of header, then 1024 samples.
function aac (path) {
  const file = readFileSync(path), samples = []
  for (let at=0;at<file.length;) {
    const size = (file[at+3]&3)<<11 | file[at+4]<<3 | file[at+5]>>5
    samples.push({ data:file.subarray(at+(file[at+1]&1 ? 7 : 9),at+size),long:1024,key:true })
    at += size
  }
  return { kind:'audio',codec:'aac',config:Buffer.from([0x11,0x90]),scale:48000,rate:48000,channels:2,samples }
}

if (process.argv.includes('--wav')) await sound()
else {
  // Some shots at a time, each group starting on a frame of its own.
  const groups = Array.from({ length:height>1080 ? 4 : 6 },() => []), each = long/groups.length
  for (const s of shots) groups[Math.min(groups.length-1,Math.floor(s.at/each))].push(s)
  const parts = await Promise.all(groups.filter(g => g.length).map(picture))
  if (parts.some(p => !p.config.equals(parts[0].config))) throw Error('The parts were encoded differently')
  const track = { kind:'video',config:parts[0].config,scale:60,width,height,samples:parts.flatMap(p => p.samples) }
  writeFileSync(out+'.mp4',mp4([track,...flag('sound') ? [aac(flag('sound'))] : []]))
  console.log(out+'.mp4',track.samples.length/60,'seconds')
}
await browser.close()
