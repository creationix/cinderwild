import makeWorld from '../libs/chunk.js'
import makeSky from '../libs/sky.js'
import { makeDay } from '../libs/day.js'
import { rate } from '../libs/graphics.js'
import { blocks } from '../libs/blocks.js'
import { lotFloor } from '../libs/lot.js'
import * as mat4 from '../vendor/gl-matrix-3.3.0/mat4.js'

const anchor = [0,lotFloor,0], up = [0,1,0], origin = [0,0,0]
const observer = { feet:anchor, observer:true }, noMobs = { draw () {} }
const clamp = (n,low,high) => Math.min(high,Math.max(low,n))

export function clearing (land,...groups) {
  if (!land) return
  let left=-6,right=6,back=-6,front=6
  for (const rows of groups) if (rows) for (const [x,,z] of rows) {
    left=Math.min(left,x)
    right=Math.max(right,x)
    back=Math.min(back,z)
    front=Math.max(front,z)
  }
  return {land,left:left-2,right:right+2,back:back-2,front:front+2}
}

function placement (world) {
  const visible = new Map()
  let pending, current, limit
  function * changes (next,layer) {
    for (const [key,row] of visible) if (!next.has(key) || row[1]>layer) {
      const [x,y,z] = row
      visible.delete(key)
      yield [x,y+lotFloor,z,0]
    }
    for (const [key,row] of next) {
      const [x,y,z,name,turn] = row
      if (y>layer) continue
      const old = visible.get(key)
      if (old?.[3]===name && old?.[4]===turn) continue
      visible.set(key,row)
      if (old) world.edits.push([x,y+lotFloor,z,0])
      yield [x,y+lotFloor,z,0,blocks[name].index,turn]
    }
  }
  function update () {
    while (pending && world.edits.length<1400) {
      const { done,value } = pending.next()
      if (done) pending = undefined
      else world.edits.push(value)
    }
    world.update(anchor)
  }
  return { world,update, get settled () { return !pending && world.settled },
    scenery (site) {
      world.setLot(site)
      visible.clear()
      pending=current && changes(current,limit)
    },
    show (next,layer) {
      current=next
      limit=layer
      pending=changes(next,layer)
    } }
}

export async function makeViewport (canvas) {
  const gl = canvas.getContext('webgl2',{ antialias:true })
  if (!gl) throw Error('This viewer needs WebGL 2.')
  rate(gl)
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  let site
  const makeLot = async () => {
    const lot=placement(await makeWorld(gl,'schematic lot',false,true))
    if (site) lot.scenery(site)
    return lot
  }
  const main = await makeLot(), sky = await makeSky(gl,'../imgs/blue-sky.webp')
  const day = makeDay(), vp = mat4.create(), projection = mat4.create()
  const focus = [0,lotFloor+4,0], eye = [0,0,0], angle = [0,0,0]
  const positions = { eyePos:eye, light1Pos:origin, light2Pos:origin }
  const pointers = new Map(), captures = [], waiting = []
  let fullHeight=focus[1], section=0
  let yaw=.66, pitch=.43, distance=34, extent=20, span=20, depth=20, hour=9.5
  let frame, held, until=0, split=false, second, opening, wanted, failure

  function wake () {
    until = performance.now()+440
    frame ??= requestAnimationFrame(draw)
  }
  function render (slot,x,width,height,now) {
    const world=slot?.world
    world?.cast?.(now,day,observer,null,noMobs)
    gl.viewport(x,0,width,height)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(x,0,width,height)
    gl.clearColor(...day.fog,1)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.disable(gl.SCISSOR_TEST)
    world?.draw(vp,positions,day)
    if (site?.land!=='underground') sky.draw(vp,day,true)
  }
  function draw (now) {
    frame=undefined
    main.update()
    second?.update()
    const settled = main.settled && (!split || second?.settled)
    const busy=String(!settled && !failure)
    if (canvas.getAttribute('aria-busy')!==busy) canvas.setAttribute('aria-busy',busy)
    if (!settled && !failure) until=now+440
    const w=canvas.clientWidth, h=canvas.clientHeight
    if (w && h) {
      const scale = Math.min(devicePixelRatio,Math.sqrt(1600000/(w*h)))
      const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale))
      if (canvas.width!==width || canvas.height!==height) {
        canvas.width=width
        canvas.height=height
      }
      const flat = distance*Math.cos(pitch)
      angle[0]=flat*Math.sin(yaw)
      angle[1]=distance*Math.sin(pitch)
      angle[2]=flat*Math.cos(yaw)
      for (let i=0;i<3;i++) eye[i] = focus[i]+angle[i]
      const first = split ? width>>1 : width
      mat4.perspective(projection,.83,Math.max(1,first)/height,.1,2000)
      mat4.lookAt(vp,origin,angle.map(n=>-n),up)
      mat4.multiply(vp,projection,vp)
      const land=site?.land
      const weather=land==='snows' || land==='cinder' || land==='dunes' || land==='mesas'
      day.update(now,hour,false,land==='cinder' ? .22 : 0,0,0,weather ? {
        snow:land==='snows' ? .45 : 0, ash:land==='cinder' ? .6 : 0,
        dust:land==='dunes' || land==='mesas' ? .44 : 0
      } : undefined)
      if (land==='underground') {
        day.fog.set([.08,.10,.18])
        day.ember.fill(0)
        day.tint.set([.76,.85,1])
      }
      day.fires ??= new Float32Array(32)
      render(main,0,first,height,now)
      if (split) render(second,first,width-first,height,now)
      if (settled) {
        waiting.splice(0).forEach(({ resolve })=>resolve())
        const ready = captures.splice(0)
        if (ready.length) canvas.toBlob(blob=>ready.forEach(resolve=>resolve(blob)),'image/png')
      }
    }
    if (failure) {
      waiting.splice(0).forEach(({ reject })=>reject(failure))
      captures.splice(0).forEach(resolve=>resolve(null))
    }
    if (now<until || captures.length || waiting.length) frame = requestAnimationFrame(draw)
  }

  function setSplit (value) {
    if (value===split) return
    const before=aspect()
    split=value
    distance=clamp(distance*before/aspect(),5,280)
    if (!split) {
      second?.world.dispose()
      second=wanted=failure=undefined
    }
    wake()
  }
  function pairWith (next,layer) {
    wanted=[next,layer]
    if (second) second.show(...wanted)
    else if (!opening) {
      failure=undefined
      opening=makeLot().then(slot => {
        if (!split) { slot.world.dispose(); return }
        second=slot
        if (wanted) second.show(...wanted)
      }).catch(error=>{ if (split) failure=error }).finally(()=>{ opening=undefined; wake() })
    }
    wake()
  }

  function fit (rows) {
    const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity]
    for (const row of rows) for (let i=0;i<3;i++) {
      min[i] = Math.min(min[i],row[i])
      max[i] = Math.max(max[i],row[i]+1)
    }
    if (Number.isFinite(min[0])) {
      for (let i=0;i<3;i++) focus[i] = (min[i]+max[i])/2
      focus[1] += lotFloor
      span=max[0]-min[0]
      depth=max[2]-min[2]
      extent = Math.hypot(...max.map((value,i)=>value-min[i]))
    } else {
      focus.splice(0,3,0,lotFloor+4,0)
      span=depth=extent=20
    }
    fullHeight=focus[1]
    reset()
  }
  function aspect () {
    return clamp(canvas.clientWidth/((canvas.clientHeight || 1)*(split ? 2 : 1)),.12,1)
  }
  function reset (view,cut=view ? section : 0) {
    section=cut
    focus[1]=cut ? lotFloor+cut/2 : fullHeight
    yaw = view==='cut' ? .31 : view ? 0 : .66
    pitch = view==='front' ? .09 : view==='roof' ? 1.48 : view==='cut' ? .91 : .43
    // Use the visible box for both sides of a cutaway. Tilting the camera
    // exposes the walls as well as the plan. Roof still gives a plan view.
    let fit=extent*1.18/aspect()
    if (cut) {
      const across=span*Math.cos(yaw)+depth*Math.sin(yaw)
      const along=depth*Math.cos(yaw)+span*Math.sin(yaw)
      const rise=along*Math.sin(pitch)+cut*Math.cos(pitch)
      const toward=along*Math.cos(pitch)+cut*Math.sin(pitch)
      fit=Math.max((across+2)/aspect(),rise+2)*1.16+toward/2
    }
    distance = clamp(fit,18,280)
    wake()
  }
  function orbit (x,y) {
    yaw -= x*.008
    pitch = clamp(pitch+y*.008,-.12,1.48)
    wake()
  }
  function zoom (factor) {
    distance = clamp(distance*factor,5,280)
    wake()
  }
  canvas.addEventListener('pointerdown', e => {
    if (e.button!==0) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    held = undefined
  })
  canvas.addEventListener('pointermove', e => {
    const start = pointers.get(e.pointerId)
    if (!start) return
    const next = [e.clientX,e.clientY]
    pointers.set(e.pointerId,next)
    if (pointers.size===1) orbit(next[0]-start[0],next[1]-start[1])
    if (pointers.size===2) {
      const [a,b] = pointers.values(), span = Math.hypot(a[0]-b[0],a[1]-b[1])
      if (held && span>0) zoom(held/span)
      held = span
    }
  })
  canvas.addEventListener('lostpointercapture',e => { pointers.delete(e.pointerId); held=undefined })
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    zoom(Math.exp(clamp(e.deltaY,-500,500)*.0015))
  },{ passive:false })
  canvas.addEventListener('keydown', e => {
    const step = { ArrowLeft:[-13,0], ArrowRight:[13,0], ArrowUp:[0,-13], ArrowDown:[0,13] }[e.key]
    if (step) orbit(...step)
    else if (e.key==='+' || e.key==='=') zoom(.86)
    else if (e.key==='-') zoom(1.16)
    else if (e.key==='0') reset()
    else return
    e.preventDefault()
  })
  new ResizeObserver(wake).observe(canvas)
  wake()
  function scenery (next) {
    if (site===next || JSON.stringify(site)===JSON.stringify(next)) return
    site=next
    main.scenery(site)
    second?.scenery(site)
    wake()
  }
  return { fit,reset,setSplit,pairWith,scenery, light (value) { hour=value; wake() },
    show (next,layer) { main.show(next,layer); wake() },
    ready () { return new Promise((resolve,reject) => { waiting.push({ resolve,reject }); wake() }) },
    photograph () { return new Promise(resolve => { captures.push(resolve); wake() }) } }
}
