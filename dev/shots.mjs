// Take the saved scenes as screenshots, always from the same spot, or time
// their frames. Run on ryze against a live preview:
//   node dev/shots.mjs <preview URL> <output folder> [scene,scene] [--scenes=page] [--time] [--paced] [--query=view=8&graphics=classic]
// The pictures on the main page are the scenes in page.json. A scene names the
// `land` or city its world starts in. With --clip the scenes that have a `clip`
// are filmed for that many seconds instead, at 60 frames a second and 1080p, or the --size.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { mp4 } from './mp4.mjs'

const flags = process.argv.slice(2).filter(a => a.startsWith('--'))
const [url,folder,only] = process.argv.slice(2).filter(a => !a.startsWith('--'))
const origin = new URL(url).origin
const paced = flags.includes('--paced'), timing = paced || flags.includes('--time')
const query = flags.find(f => f.startsWith('--query='))?.slice(8) || ''
const size = flags.find(f => f.startsWith('--size='))?.slice(7).split('x').map(Number) || [1280,720]
const file = flags.find(f => f.startsWith('--scenes='))?.slice(9) || 'scenes'
const scenes = JSON.parse(readFileSync(new URL('./'+file+'.json',import.meta.url),'utf8'))
// As in libs/world-seed.js.
const lands = ['dunes','mesas','steppe','pillars','blossom','snows','moor','giants','amber','cinder','meadow'], cities = ['lamps','roots','kiln','rime']
const layout = land => String(27+(cities.includes(land) ? cities.indexOf(land)*11+21 : lands.indexOf(land)))
const clips = flags.includes('--clip')
const names = only ? only.split(',') : Object.keys(scenes).filter(n => !clips === !scenes[n].clip)
mkdirSync(folder,{recursive:true})

const browser = await chromium.launch({ channel:'chrome', args:['--use-angle=vulkan','--enable-features=Vulkan','--ignore-gpu-blocklist',
  ...(timing && !paced ? ['--disable-gpu-vsync','--disable-frame-rate-limit'] : [])] })
// Only this test's page gets these hooks. The game has none.
const hooks = [
  ['makeScene(gl).then(scene => {',m => m+'window.scene=scene;'],
  ['  function render() {\n',m => m+'    if (window.frozen) return\n'],
  ['  const T = vec3.create()\n',m => 'window.pilot={get player () {return player},move,set flying (v) {flying=v},set third (v) {third=v}};\n'+m],
  [/ +let position = third .*\n/,m => m+`    if (window.cam) {
      quat.identity(Q)
      quat.rotateY(Q,Q,cam.yaw*Math.PI/180)
      quat.rotateX(Q,Q,cam.pitch*Math.PI/180)
      mat4.fromQuat(V,Q)
      position = cam.at
    }\n`],
  ['hideHud: photo',() => 'hideHud: true']
]
// Film a scene from the game's canvas. The game's clock moves one frame at a
// time and waits for each to be encoded, so the film is smooth on any machine.
// With a --size, such as 3840x2160, there's only the one film.
const sized = flags.some(f => f.startsWith('--size='))
const sizes = sized ? [{ width:size[0],height:size[1],rate:size[0]*size[1]*8.7,as:'' }]
  : [{ width:1920,height:1080,rate:18e6,as:'' },{ width:1280,height:720,rate:2.6e6,as:'-small' },{ width:640,height:360,rate:1e6,as:'-tile' }]
async function film (page,s,name) {
  const chunks = sizes.map(() => []), configs = []
  await page.exposeFunction('keep',(i,data,key,config) => {
    chunks[i].push({ data:Buffer.from(data,'base64'),long:1,key })
    if (config) configs[i] = Buffer.from(config,'base64')
  })
  await page.evaluate(async ([s,sizes]) => {
    const canvas = document.querySelector('canvas'), { player } = pilot, { blast } = scene
    const text = b => { const a = new Uint8Array(b); let t = ''; for (let i=0;i<a.length;i+=8192) t += String.fromCharCode(...a.subarray(i,i+8192)); return btoa(t) }
    const kept = [], encoders = sizes.map(({ width,height,rate },i) => {
      const e = new VideoEncoder({ error:e => { throw e },output:(chunk,{ decoderConfig:c } = {}) => {
        const data = new Uint8Array(chunk.byteLength)
        chunk.copyTo(data)
        kept.push(keep(i,text(data),chunk.type==='key',c?.description && text(c.description)))
      } })
      e.configure({ codec:height>1080 ? 'avc1.640034' : 'avc1.64002a',width,height,bitrate:rate,framerate:60,avc:{ format:'avc' } })
      const c = new OffscreenCanvas(width,height), draw = c.getContext('2d')
      draw.imageSmoothingQuality = 'high'
      return { e,c,draw }
    })
    await clock.stop()
    if (canvas.width<sizes[0].width) console.warn('drawn at '+canvas.width+'x'+canvas.height)
    // The same `luck` makes nearly the same film again, at another size.
    if (s.luck) { let n = s.luck; Math.random = () => (n = n*48271%2147483647)/2147483647 }
    const from = [...player.feet]
    window.loose = !!s.loose
    // A volcano rumbles for a minute before it opens.
    if (s.erupt) {
      blast.volcano.struck(...s.erupt,blast.now)
      for (let i=0;i<s.wait*20;i++) { clock.step(50); await new Promise(r => setTimeout(r)) }
    }
    const todo = [...s.does || []], skip = Math.round((s.skip || 0)*60), frames = skip+Math.round(s.clip*60)
    // The first `skip` seconds happen without being filmed.
    for (let i=0;i<frames;i++) {
      const t = i/60, began = clock.real()
      while (todo[0]?.at<=t) {
        const d = todo.shift()
        if (d.drop) pilot.flying = false
        if (d.boom) blast.explode(d.boom.slice(0,3),blast.now,d.boom[3],true,undefined,d.boom[4] || 'fire')
      }
      // The tornado goes its own way, or this many blocks a second.
      if (s.roam && blast.weather.twister) s.roam.forEach((v,k) => { blast.weather.twister.p[k] = s.twister[k]+t*v })
      const way = s.path || s.roam && [0,0,0]
      if (way) player.feet.forEach((v,k) => { player.feet[k] = from[k]+t*way[k]; player.eye[k] = player.feet[k]+(k===1 ? 1.62 : 0) })
      // The camera stays beside the player and looks at them. Near the `ground`
      // it draws back to `out`. Or it goes from place to place.
      if (s.beside) {
        const near = s.out ? Math.max(0,Math.min(1,1.15-(player.eye[1]-s.ground)/60)) : 0, k = near*near*(3-2*near)
        const at = player.eye.map((v,n) => (n===1 && s.out ? Math.max(v,s.ground) : v)+s.beside[n]+(s.out ? (s.out[n]-s.beside[n])*k : 0))
        const [a,b,c] = at.map((v,n) => v-(n===1 && s.out ? Math.max(player.eye[1],s.ground) : player.eye[n])-(s.aside?.[n] || 0))
        window.cam = { at,yaw:Math.atan2(a,c)*180/Math.PI,pitch:-Math.atan2(b,Math.hypot(a,c))*180/Math.PI }
      }
      if (s.to) {
        const u = i/frames, k = s.ease===false ? u : u*u*(3-2*u), mix = (a,b) => a+(b-a)*k
        window.cam = { at:s.camera.at.map((v,n) => mix(v,s.to.at[n])),yaw:mix(s.camera.yaw,s.to.yaw),pitch:mix(s.camera.pitch,s.to.pitch) }
      }
      // The fox keeps its place, though the game may swap it for another.
      const fox = window.petAt && blast.mobs.animals.find(a => a.type==='fox')
      if (fox) Object.assign(fox,{ moving:false,speed:0,yaw:petAt[3] }).p.splice(0,3,...petAt.slice(0,3))
      clock.step(1000/60)
      if (i>=skip) for (const { e,c,draw } of encoders) {
        draw.drawImage(canvas,0,0,c.width,c.height)
        const frame = new VideoFrame(c,{ timestamp:Math.round((i-skip)*1e6/60),duration:16667 })
        e.encode(frame,{ keyFrame:(i-skip)%120===0 })
        frame.close()
      }
      // Workers build what changed in real time, so give them at least as long.
      do await new Promise(r => setTimeout(r,4)); while (clock.real()-began<(s.slow || 24) || encoders.some(x => x.e.encodeQueueSize>3))
    }
    for (const { e } of encoders) await e.flush()
    await Promise.all(kept)
  },[s,sizes])
  sizes.forEach(({ width,height,as },i) => writeFileSync(folder+'/'+name+as+'.mp4',mp4([{ kind:'video',config:configs[i],scale:60,width,height,samples:chunks[i] }])))
}
let failed = false
async function take (name) {
  const s = scenes[name]
  const page = await browser.newPage({ viewport:s.clip && !sized ? { width:1920,height:1080 } : { width:size[0], height:size[1] }, serviceWorkers:'block' })
  page.on('pageerror',e => { failed = true; console.log(name,'error:',e.message); if (/compiled/.test(e.message)) process.exit(1) })
  page.on('console',m => { if (['error','warning'].includes(m.type()) && !m.text().includes('Service Worker')) console.log(name,m.type(),m.text().slice(0,300)) })
  await page.addInitScript(([seed,layout]) => {
    Object.defineProperty(navigator,'getGamepads',{ value:() => [] })
    localStorage.setItem('craft.layout.'+JSON.stringify([seed,false]),layout)
  },[s.seed,layout(s.land || 'meadow')])
  if (s.clip) await page.addInitScript(() => {
    const now = performance.now.bind(performance), frame = requestAnimationFrame.bind(window)
    let still, queue = []
    performance.now = () => still ?? now()
    window.requestAnimationFrame = f => still===undefined ? frame(f) : queue.push(f)
    window.clock = {
      real:now,
      async stop () { still = now(); await new Promise(r => frame(() => frame(r))) },
      step (ms) { still += ms; const q = queue; queue = []; for (const f of q) f(still) }
    }
  })
  await page.route('**/libs/scene.js',async route => {
    const response = await route.fetch()
    await route.fulfill({ response,body:(await response.text()).replace('    wake, tour, blast,','    columns: world.columns, wake, tour, blast,') })
  })
  // Other players, standing where the scene says.
  if (s.crowd) await page.route('**/libs/mob-view.js',async route => {
    const response = await route.fetch(), body = await response.text(), at = '    if (game.volley && !casting) {'
    if (!body.includes(at)) throw Error('Update the hook at '+at)
    await route.fulfill({ response,body:body.replace(at,'    for (const [id,b] of window.crowd || []) player(id,{...b},false)\n'+at) })
  })
  await page.route('**/fly/app.js',async route => {
    const response = await route.fetch()
    let body = await response.text()
    for (const [find,put] of hooks) {
      const next = body.replace(find,put)
      if (next === body) throw Error('Update the hook at '+find)
      body = next
    }
    await route.fulfill({ response,body })
  })
  await page.goto(`${origin}/fly/?seed=${s.seed}&hour=${s.hour}&weather=${s.weather || 'clear'}&view=12&${query}`)
  await page.waitForFunction(() => window.pilot && scene.blast.gear)
  await page.addStyleTag({ content:'body > :not(canvas) { visibility:hidden !important }' })
  await page.evaluate(async s => {
    window.cam = s.camera
    const { stats } = scene.blast.mobs, full = stats.hearts
    setInterval(() => {
      stats.hearts = full
      const { animals } = scene.blast.mobs
      for (let i=animals.length;i--;) if (animals[i].hostile) animals.splice(i,1)
    },50)
    const { move } = pilot
    // Creative, so nothing hunts the player while the view loads.
    if (scene.blast.gear.survival) scene.blast.gear.toggleMode(0)
    pilot.flying = !!s.flying
    move.rotateY = s.yaw ?? s.camera?.yaw ?? 0
    move.rotateX = s.pitch ?? 0
    pilot.player.feet.splice(0,3,s.feet[0]+.5,s.feet[1],s.feet[2]+.5)
    for (let i=0;i<3;i++) pilot.player.eye[i] = pilot.player.feet[i]+(i===1 ? 1.62 : 0)
    // Bring the weather along, since it stays where it starts.
    scene.blast.weather.reset()
    const wait = ms => new Promise(r => setTimeout(r,ms))
    // Every column within view has to be meshed before the picture.
    for (let last=-1,n=0,i=0;i<160 && n<8;i++) {
      await wait(250)
      const now = scene.columns.size
      n = now===last && now>440 ? n+1 : 0
      last = now
    }
    if (s.fox) {
      const { animals } = scene.blast.mobs
      let m = animals.find(a => a.type==='fox') || animals.find(a => !a.hostile && a.role==null)
      if (m) {
        const [x,z] = s.fox
        let y = Math.floor(s.feet[1])+4
        while (!scene.solid(x,y-1,z)) y--
        Object.assign(m,{ type:'fox',height:.95,yaw:Math.atan2(pilot.player.feet[0]-x,pilot.player.feet[2]-z)-.9,moving:false,speed:0,think:Infinity,departing:false })
        m.p.splice(0,3,x+.5,y,z+.5)
        m.x = x
        m.z = z
        window.petAt = [...m.p,m.yaw]
      }
    }
    // One of each named creature, standing in a row across the view.
    if (s.kins) {
      const { kins } = await import('/libs/land-mobs.js'), { mobs } = scene.blast, { animals } = mobs
      const [x,z,a,b] = s.row
      setInterval(() => {
        if (window.lined) return
        animals.length = 0
        s.kins.forEach((kin,i) => {
          const px = x+i*a, pz = z+i*b, own = kins[kin]
          let y = 60
          while (y>0 && !scene.solid(Math.floor(px),y-1,Math.floor(pz))) y--
          animals.push({ kin,type:own.base,hostile:false,p:[px,y+(own.hover || 0),pz],home:kin,x:px,z:pz,r:own.r,height:own.height,yaw:s.face,goal:s.face,speed:1,stride:i*.9+.6,
            moving:false,grounded:!own.hover,hp:own.hp,think:Infinity,vy:0,current:[0,0,0],sweep:() => 0 })
        })
      },30)
      await wait(400)
    }
    // A tornado held at one place, fully grown unless `age` says otherwise.
    if (s.twister) {
      const { weather } = scene.blast
      // One may have come and gone while the view loaded. Ask for another.
      for (let i=0;i<80 && !weather.twister;i++) { if (i%8===0) weather.reset(); await wait(250) }
      if (!weather.twister) throw Error('No tornado came')
      const hold = () => {
        const t = weather.twister
        if (!t || window.loose) return
        t.p.splice(0,3,...s.twister)
        t.born = scene.blast.now-(s.age ?? 9000)
        // Nor may it carry off the player, or anything else, before the film.
        if (!s.roam) return
        scene.blast.wreck.wrecks.length = 0
        s.feet.forEach((v,k) => { pilot.player.feet[k] = v; pilot.player.eye[k] = v+(k===1 ? 1.62 : 0) })
      }
      // With a `roam` it starts to tear things up only once it's filmed.
      const { wreck } = scene.blast, tear = wreck.update
      if (s.roam) wreck.update = (...now) => { if (window.loose) tear(...now) }
      hold()
      setInterval(hold,15)
      await wait(1500)
      // `dying` clears the sky and takes the picture that many ms later.
      if (s.dying) { weather.set('clear'); await wait(s.dying) }
    }
    // Blocks kept burning in front of the player, and a crate of TNT.
    if (s.burn) {
      const { blast } = scene
      const spots = s.burn.map(([x,z]) => { let y = 60; while (!scene.solid(x,y-1,z)) y--; return [x,y,z] })
      blast.charges.push({ p:spots.pop(),due:Infinity })
      setInterval(() => spots.forEach((p,i) => blast.flames.set('shot'+i,{ p,start:blast.now-2000,spread:true,surface:null })),10)
      await wait(s.smoke ?? 300)
    }
    // Real fire, set to the top block at each place and left to spread.
    if (s.ignite) {
      const { blast } = scene
      for (const [x,z] of s.ignite) { let y = 60; while (!scene.solid(x,y-1,z)) y--; blast.flames.set(x+','+(y-1)+','+z,{ p:[x,y-1,z],start:blast.now,spread:false,surface:null }) }
      const born = blast.now
      while (blast.now-born<s.after) await wait(20)
    }
    // An explosion, stopped `after` ms in. It does its real damage.
    if (s.boom) {
      const { blast } = scene, [x,z,r,style] = s.boom
      let y = 60
      while (!scene.solid(x,y-1,z)) y--
      await wait(300)
      blast.explode([x,y,z],blast.now,r,true,undefined,style)
      const born = blast.now
      while (blast.now-born<s.after) await wait(4)
      window.frozen = true
      return
    }
    // Big blasts one after another, for their looks alone, to time the worst.
    if (s.barrage) {
      let i = 0
      setInterval(() => scene.blast.booms.add([290-i%4*3,15,298-i++%3*4],5,scene.blast.now),430)
      await wait(3500)
    }
    // Loose water on a small wall, to see a fall run away downhill.
    if (s.pour) for (const [x,y,z] of s.pour) scene.blast.liquids.pour(x,y,z,'water')
    if (s.pour) await wait(3500)
    // A pool of lava at the player's feet, or wherever `lava` says.
    if (s.lava) { scene.blast.liquids.lava.add(...s.lava); await wait(1500) }
    if (s.heat) Object.defineProperty(scene.blast,'heat',{ get:() => s.heat })
    if (s.crowd) window.crowd = s.crowd.map(([x,y,z,yaw,look,more],i) => ['friend'+i,{ feet:[x,y,z],eye:[x,y+1.62,z],yaw:yaw*Math.PI/180,look,...more }])
    // The guardian whose turn it is, awake in its lair.
    if (s.guardian!=null) {
      const { quest } = scene.blast.gear
      quest.receive({ tasks:511,towers:7,wins:s.guardian,hp:40 },true)
      scene.blast.gear.toggleMode(0)
      await wait(s.after || 2500)
    }
    if (s.torch) scene.blast.gear.torch = true
    if (s.chase) window.cam = null
    // First person takes the aim's heading at once, and third person keeps it.
    const way = s.fly || s.path
    if (way) move.rotateY = Math.atan2(-way[0],-way[2])*180/Math.PI
    pilot.third = false
    await wait(80)
    pilot.third = true
    // Fly a steady line through the view, and stop the clock on the picture.
    if (s.fly) {
      const start = performance.now(), from = [...pilot.player.feet], [vx,vy,vz] = s.fly
      pilot.flying = true
      const step = () => {
        const t = (performance.now()-start)/1000
        const at = [from[0]+vx*t,from[1]+vy*t,from[2]+vz*t]
        for (let i=0;i<3;i++) { pilot.player.feet[i] = at[i]; pilot.player.eye[i] = at[i]+(i===1 ? 1.62 : 0) }
        if (t<(s.seconds || .55)) requestAnimationFrame(step)
        else window.frozen = true
      }
      step()
      while (!window.frozen) await wait(4)
      return
    }
    await wait(700)
  },s)
  if (s.clip) {
    await film(page,s,name)
    await page.close()
    return
  }
  if (timing) {
    const ms = await page.evaluate(() => new Promise(done => {
      const times = []
      let last = performance.now()
      requestAnimationFrame(function tick (now) {
        now = performance.now()
        times.push(now-last)
        last = now
        if (times.length<900) requestAnimationFrame(tick)
        else { const late = times.filter(t => t>25).length; times.sort((a,b) => a-b); done([...[times[450],times[855],times[891],times[899]].map(t => t.toFixed(2)),late]) }
      })
    }))
    console.log(name.padEnd(16),'median',ms[0],'ms  p95',ms[1],' p99',ms[2],' longest',ms[3],paced ? ' late '+ms[4]+' of 900' : '')
  } else await page.screenshot({ path:folder+'/'+name+'.jpg', type:'jpeg', quality:88 })
  await page.close()
}
// Timings run alone. Pictures can share the machine.
const queue = names.slice()
await Promise.all(Array.from({ length:timing || clips ? 1 : 4 },async () => {
  while (queue.length) await take(queue.shift())
}))
if (!timing && !clips) {
  const sheet = await browser.newPage({ viewport:{ width:1640, height:Math.ceil(names.length/2)*466 } })
  const pictures = names.map(n => `<img src="data:image/jpeg;base64,${readFileSync(folder+'/'+n+'.jpg','base64')}">`)
  await sheet.setContent('<style>body{margin:0;background:#222}img{width:816px;margin:2px;float:left}</style>'+pictures.join(''))
  await sheet.screenshot({ path:folder+'.jpg', type:'jpeg', quality:85 })
}
await browser.close()
process.exit(failed ? 1 : 0)
