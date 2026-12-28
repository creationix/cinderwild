import { floorY, ceiling, editable, index, bit, word, surface } from './height.js'
import { cracks, openFloor } from './crater.js'
import { blocks as kindsByName, ofKind, slopes } from './blocks.js'
import { makeFlowers } from './flowers.js'
import { makeShadows } from './shadows.js'
import { viewDistance } from './view-distance.js'
import { graphics, shapes } from './graphics.js'
import { makeFar } from './far.js'
import { waterLayer } from './tiles.js'
import { soft, styled, paint } from './style.js'
import { stride, pushScale } from './round.js'
import { panes } from './mesh.js'
import { visible, createArrayTexture, createProgram, loadImage, air, setAir } from './gl.js'

const sloping = ofKind(slopes)

const vert = `#version 300 es
  precision highp float;

  uniform mat4 viewProjection;
  uniform vec3 offset;
  uniform float cameraY;
  uniform highp vec3 whole;
  out highp vec3 world;

  in vec4 data;

  out vec3 uv;
  out vec3 normal;
  out vec3 position;
  out float elevation;
  out float ao;
  out vec4 rim;
  flat out int glassEdges;

  void main(void) {
    // Above 128, x says which sides of the face end in the open. Turn that into
    // the distance from each: near a, far a, near b, far b.
    int edges = int(data.x) >> 7;
    vec3 at = vec3(data.x - float(edges * 128), data.yz);
    vec2 size = vec2(((edges >> 2) & 15) + 1, ((edges >> 6) & 15) + 1);
    vec2 along = vec2(edges & 1, (edges >> 1) & 1) * size;
    rim = mix(vec4(99.0), vec4(along.x, size.x - along.x, along.y, size.y - along.y),
      vec4((edges >> 10) & 1, (edges >> 11) & 1, (edges >> 12) & 1, (edges >> 13) & 1));
    gl_Position = viewProjection * vec4(at + offset, 1.0);

    int meta = int(data.w);
    int ni = (meta >> 16) & 7;
    int ns = 1-(ni & 1)*2;
    uv = vec3((meta >> 11) & 31, (meta >> 6) & 31, (meta & 63) | ((meta >> 15) & 64));
    if ((meta & 4194304) != 0) uv.xy *= 0.5;
    normal = (ni&4)==4 ? vec3(0,0,ns) : (ni&2)==2 ? vec3(0,ns,0) : vec3(ns,0,0);
    elevation = at.y + offset.y + cameraY;
    position = at + offset;
    world = position + whole;
    ao = 0.35 + 0.65 * float((meta >> 19) & 3) / 3.0;
    glassEdges = -1;
    if ((meta >> 23) != 0) {
      glassEdges = meta & 15;
      uv.z = 16.0;
    }
  }
`

// The same surface, worn round. Farther off its facets soften.
const roundVert = `#version 300 es
  precision highp float;
  uniform mat4 viewProjection;
  uniform vec3 offset;
  uniform float cameraY;
  uniform highp vec3 whole;
  uniform float reach;
  in vec3 spot;
  in vec2 skin;
  in vec4 push;
  in vec4 face;
  in vec2 blend;
  out vec3 uv;
  out vec3 normal;
  out vec3 position;
  out highp vec3 world;
  out float elevation;
  out float ao;
  out float bend;
  out float hard;
  out vec3 tuft;
  out vec2 meet;
  void main () {
    meet = vec2(blend.x,blend.y/255.);
    vec3 at = spot/256.;
    int marks = int(push.w), side = marks&7;
    float out1 = (side&1)==0 ? 1. : -1.;
    vec3 plain = side<2 ? vec3(out1,0.,0.) : side<4 ? vec3(0.,out1,0.) : vec3(0.,0.,out1);
    vec2 skinAt = side<2 ? vec2(-at.z*out1,-at.y) : side<4 ? vec2(at.x*out1,at.z) : vec2(at.x*out1,-at.y);
    if ((marks&8)!=0) skinAt = skinAt.yx;
    position = at+offset+push.xyz*${pushScale};
    normal = face.xyz/127.;
    bend = (marks&48)==32 ? 0. : distance(plain,normal);
    hard = face.w/127.*(1.-.6*smoothstep(reach*.6,reach*2.,length(position.xz)));
    // A tuft's own corner, and a number from 1 to 3 that varies it.
    tuft = vec3(vec2((marks>>5)&1,(marks>>6)&1)*2.-1.,0.);
    if ((marks&16)!=0) { tuft.z = 2.+face.w/127.; hard = 0.; }
    uv = vec3(skinAt,skin.x);
    world = position+whole;
    elevation = position.y+cameraY;
    ao = .35+.65*skin.y/255.;
    gl_Position = viewProjection*vec4(position,1.);
  }
`

// Phones, headsets and some desktops use 16-bit floats for mediump, which are
// quicker but overflow once a distance is squared, and that comes out black.
// So places and what's worked out from them are highp, and colors aren't.
const frag = `#version 300 es
  precision mediump float;

  uniform highp sampler2DArray blocks;
  uniform vec3 tint;
  uniform float lamp;
  uniform float gleam;
  uniform bool facets;
  ${air}
#ifdef SHADOWS
  uniform highp sampler2DShadow sunDepth;
  uniform highp mat4 sunVP;
  uniform highp vec3 relativeEye;
  uniform float shadowStrength;
  uniform float softness;
#endif
  uniform highp vec3 light1Pos;
  uniform highp vec3 light2Pos;

  in highp vec3 uv;
  in vec3 normal;
  in highp vec3 position;
  in highp float elevation;
  in float ao;
  in highp vec3 world;
#ifdef ROUND
  in float bend;
  in float hard;
  in vec3 tuft;
  in vec2 meet;
  const vec4 rim = vec4(99.);
  const int glassEdges = -1;
#else
  in vec4 rim;
  flat in int glassEdges;
#endif
  ${paint}

  out vec4 outColor;

  // Which way a face lies, or the given way where it is too small to tell.
  vec3 lying (vec3 other) {
    highp vec3 n = cross(dFdx(position),dFdy(position));
    highp float size = dot(n,n);
    return size>0. ? n*inversesqrt(size) : other;
  }

  void main(void) {
    // A shader that may leave pixels out makes phones and tablets paint what's
    // hidden behind other ground too, so only glass uses this one.
#ifdef PANES
    if (glassEdges >= 0) {
      float edge = 1.0 / 16.0;
      bool left = uv.x < edge;
      bool right = uv.x >= 1.0 - edge;
      bool low = uv.y < edge;
      bool high = uv.y >= 1.0 - edge;
      bool keep = (left && (glassEdges & 1) == 0) || (right && (glassEdges & 2) == 0) || (low && (glassEdges & 4) == 0) || (high && (glassEdges & 8) == 0);
      if ((left || right || low || high) && !keep) discard;
    }
#endif
    vec4 textureColor = texture(blocks, uv);
#ifdef PANES
    if (textureColor.a < 0.5) discard;
#endif
#ifdef ROUND
    vec3 normal = normalize(normal);
    // Stone breaks in facets. Turf, snow and leaves stay smooth.
    vec3 facet = lying(normal);
    vec3 lie = normal;
    normal = normalize(mix(normal,facet,hard*.8));
    if (tuft.z>.5) {
      // A spray of pointed leaves.
      float r = length(tuft.xy), turn = atan(tuft.y,tuft.x)+tuft.z*9.;
      float leaf = abs(fract(turn*1.1141+.13*sin(turn*2.+tuft.z*5.))*2.-1.);
      if (r>mix(.98,.42,leaf*leaf)) discard;
      lie = normal;
    }
#endif
#if defined(SOFT) && !defined(ROUND)
    vec3 normal = normal;
    if (facets) normal = lying(normal);
    vec3 lie = normal;
#endif
#if defined(SOFT) && !defined(LEAN)
#ifdef ROUND
    // Where two kinds of ground meet, the line between them wanders.
    float over = meet.y<=0. ? 0. : meet.y>=1. ? 1. : smoothstep(.45,.55,meet.y+.55*(dab(world*1.1+3.)-.5)+.25*(dab(world*4.3)-.5));
    highp vec3 second = vec3(uv.xy,meet.x);
    vec3 ground = over<1. ? painted(textureColor.rgb,uv,world,lie) : vec3(0.);
    textureColor.rgb = over>0. ? mix(ground,painted(texture(blocks,second).rgb,second,world,lie),over) : ground;
#else
    if (glassEdges<0) textureColor.rgb = painted(textureColor.rgb,uv,world,lie);
#endif
#ifdef ROUND
    if (tuft.z>.5) textureColor.rgb *= .80+.16*tuft.z*smoothstep(.1,.9,length(tuft.xy));
#endif
#endif
    // Turn the light around outside edges, as if they were worn round. It fades
    // before the edge gets thinner than a pixel. A television has no time for it.
    highp float away = length(position);
#ifdef LEAN
    const vec4 turn = vec4(0.);
    vec3 bent = normal;
#else
    vec4 turn = max(vec4(0.),1.-rim/.2)*(1.-smoothstep(18.,42.,away));
    vec3 bent = normal;
    if (turn!=vec4(0.)) {
      vec3 flank = abs(normal);
      bent = normalize(normal+flank.zxy*(turn.y-turn.x)+flank.yzx*(turn.w-turn.z));
    }
#endif
    float hemi = bent.y * 0.5 + 0.5;
    vec3 ambient = mix(vec3(0.31, 0.26, 0.29), vec3(0.53, 0.57, 0.68), hemi);
#ifdef LEAN
    // Two point lights are more than a television can spare a pixel.
    const float light1 = 0., light2 = 0.;
#else
    float light1 = max(dot(bent, normalize(light1Pos - position)), 0.0) * 0.32;
    float light2 = max(dot(bent, normalize(light2Pos - position)), 0.0) * 0.34;
#endif
    float light = max(0.,dot(bent,sun));
    float shade = 0.;
#ifdef SHADOWS
#ifdef ROUND
    const float lift = .07;
#else
    const float lift = .038;
#endif
    if (shadowStrength > 0.) {
      highp vec3 sc = (sunVP*vec4(position+relativeEye+normal*lift,1.)).xyz*.5+.5;
      float edge = max(abs(sc.x-.5),abs(sc.y-.5));
      if (edge<.5 && sc.z>0. && sc.z<1.) {
        float visibility = texture(sunDepth,vec3(sc.xy,sc.z-.00018));
        if (softness>0.) {
          for (int i=0;i<4;i++) visibility += texture(sunDepth,vec3(sc.xy+vec2(i&1,i>>1)*softness*2.-softness,sc.z-.00022));
          visibility *= .2;
        }
        shade = (1.-visibility)*shadowStrength*(1.-smoothstep(.39,.50,edge));
      }
    }
#endif
    vec3 illumination = (ambient+light1+light2)*mix(vec3(1.),vec3(.57,.56,.80),shade);
    // Gold from a low sun, and a little of its sky on every wall facing it.
    vec3 key = vec3(.50,.43,.30)*smoothstep(.0,.4,sun.y)+gold()*1.15*smoothstep(-.10,.10,sun.y);
    illumination += key*light*(1.-shade);
    illumination += gold()*.30*(1.-.6*shade)*max(0.,dot(bent.xz,sun.xz));
    vec3 color = illumination * ao * textureColor.rgb * (1.+.3*max(max(turn.x,turn.y),max(turn.z,turn.w)));
#ifdef ROUND
    color *= 1.+.28*min(1.,bend)*smoothstep(-.1,.6,normal.y);
#endif
    float nearby = 1. - smoothstep(1., 7.+lamp*9., away);
    color *= mix(tint,vec3(1.,.89,.73),nearby * (1.-tint.g)*.67);
    if (elevation < 8.) {
      float depth = 1.-smoothstep(3.,8.,elevation);
      color *= mix(vec3(1.),vec3(.39,.29,.32)+nearby*vec3(.72,.6,.46),depth);
    }
    color += textureColor.rgb*ao*warmth(position,normal);
    // Self-lit tiles, and how much each one glows.
    float shine = 0.;
    if (uv.z >= 20.) {
    if (uv.z == 37. && textureColor.g > .46) { color = textureColor.rgb; shine = .55; }
    if ((uv.z == 71. || uv.z == 72. || uv.z == 73.) && textureColor.b > textureColor.r + .3 && textureColor.g > .5) { color = textureColor.rgb; shine = .5; }
    if (uv.z >= 74. && uv.z <= 77.) { color = max(color,textureColor.rgb*.86); shine = .22; }
    if (uv.z == 90. && textureColor.r > .5) { color = textureColor.rgb*1.1; shine = .5*textureColor.r; }
    if (uv.z >= 38. && uv.z <= 39.) color = max(color,textureColor.rgb*.96);
    if (uv.z == 52. || uv.z == 53.) { color = max(color,textureColor.rgb*.96); shine = .28; }
    if (uv.z == 20. && textureColor.r > .7 && textureColor.b < .5) { color = textureColor.rgb; shine = .6; }
    if (uv.z == ${waterLayer}.) {
      // Far water is mostly sky, with the sun laid across it.
      vec3 way = normalize(position), r = reflect(way,vec3(0.,1.,0.));
      color = mix(vec3(.07,.46,.70)*tint, mist(r)*vec3(.64,.86,1.04), .22+.55*pow(1.-abs(way.y),3.));
      color += gold()*1.5*pow(max(0.,dot(r,sun)),40.);
    }
    }
    // Alpha tells the glow pass what shines: 1 is nothing.
    outColor = vec4(air(color,position,elevation), shine>0. ? 1.-gleam*shine*exp(-away*.012) : 1.);
  }
`

/** Block textures image */
const img = loadImage('../imgs/minecraft-block-textures.webp')

export default async function makeWorld (gl, seed, open = false) {
  const shadows = makeShadows(gl), xr = location.pathname.startsWith('/xr/')
  const having = (text,word) => text.replace('#version 300 es','#version 300 es\n#define '+word)
  // `styled` says whether this is a slow television (LEAN); the shadow map is known here.
  const source = styled(shadows ? having(frag,'SHADOWS') : frag), define = word => having(source,word)
  const { program, attributes, uniforms } = createProgram(gl, vert, source)
  const glass = createProgram(gl, vert, define('PANES'))
  const worn = soft && createProgram(gl,roundVert,define('ROUND'))
  const blocks = createArrayTexture(gl, 16, 16, 32, await img)
  const worker = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' })
  const range = viewDistance(document.body.classList.contains('tv') ? '5' : new URLSearchParams(location.search).get('view'),
    location.pathname.startsWith('/xr/'), navigator.hardwareConcurrency, navigator.deviceMemory)
  let radius = 5
  const columns = new Map()
  // The simulation looks columns up many times a frame. A second map, by the
  // place as one number, spares each lookup a string.
  const byPlace = new Map(), keyOf = (i,j) => (i&0xffff)*65536 + (j&0xffff)
  // Most lookups in a row land in the same column. Reset nearX whenever
  // the map changes.
  let near, nearX, nearZ
  function at (x, z) {
    const i = Math.floor(x / 16), j = Math.floor(z / 16)
    if (i !== nearX || j !== nearZ) {
      near = byPlace.get(keyOf(i,j))
      nearX = i
      nearZ = j
    }
    return near
  }
  // Keep the simulation's copy of a column ahead of the mesh worker.
  function empty (column, slot) {
    column.kinds[slot] = 0
    column.occupancy[word(slot)] &= ~bit(slot)
  }
  function fill (column, slot, kind, rotation) {
    if (kind===kindsByName.stair.index) (column.stairs ??= new Map()).set(slot,rotation)
    else if (rotation<24) (column.turns ??= new Map()).set(slot,rotation)
    else column.turns?.delete(slot)
    column.kinds[slot] = kind + 1
    column.occupancy[word(slot)] |= bit(slot)
  }
  const fields = makeFlowers(gl,columns)
  let far, reach = 0, rounding
  // The setting can change at any time. Columns changed while there was no
  // horizon are remembered as they unload after it returns.
  function setReach () {
    if (reach===graphics().far) return
    reach = graphics().far
    fields.refresh()
    if (!reach) { far?.dispose(); far = null }
    else if (far) far.reach = reach
    else far = makeFar(gl,{ seed,open },reach,attributes.data)
  }
  // The haze draws back as distant ground arrives, never all at once.
  // A jump to another place closes it at once, before any gap can show.
  let horizon = 68, seen = [0,0], looked = 0
  function lookOut (eye) {
    setReach()
    far?.update(eye)
    const now = performance.now(), dt = Math.min(.1,(now-looked)/1000)
    const goal = Math.max(radius*16-12,(far?.extent ?? 0)-24)
    if (Math.hypot(eye[0]-seen[0],eye[2]-seen[1])>64) horizon = Math.min(horizon,goal)
    horizon += Math.max(-360*dt,Math.min(150*dt,(goal-horizon)*(1-Math.exp(-2*dt))))
    seen = [eye[0],eye[2]]
    looked = now
  }
  const offset = new Float32Array(3)
  const light1Pos = new Float32Array(3)
  const light2Pos = new Float32Array(3)
  let cx, cz, busy = false, more = true
  const uploads = []
  let prediction, expires=0
  function predict (impact) {
    prediction=impact
    expires=performance.now()+1500
  }
  function confirmImpact (edit) {
    const cx=edit[0]>>4, cz=edit[2]>>4
    for (let i=cx-1;i<=cx+1;i++) for (let j=cz-1;j<=cz+1;j++) {
      openFloor(columns.get(i+','+j),edit)
    }
  }
  let reset = false
  const edits = []
  // Replication cannot wait for a free mesh worker. Remember the sent
  // prefix while the same edits wait in order for the next mesh request.
  let published = 0
  function publish () {
    if (!api.record || published===edits.length) return
    api.record(edits,published)
    published=edits.length
  }

  worker.onmessage = ({ data }) => {
    busy = data.streaming
    if (reset) return
    if (data.result) uploads.push(data.result)
    more = !!data.result?.more
    if (data.salvage?.length) api.salvage(data.salvage)
  }

  // Each buffer comes with its vertex array, so a draw is a bind and a draw.
  // Every program that reads a flat mesh declares `data` first, so they agree on where it lies.
  const flatLayout = [[attributes.data,4,gl.FLOAT,0,0]]
  const { spot,skin,push,face,blend } = worn?.attributes || {}
  const roundLayout = [[spot,3,gl.SHORT,stride,0],[skin,2,gl.UNSIGNED_BYTE,stride,6],[push,4,gl.BYTE,stride,8],[face,4,gl.BYTE,stride,12],[blend,2,gl.UNSIGNED_BYTE,stride,16]].filter(([at]) => at!==undefined)
  function store (data,count,layout = flatLayout) {
    const buffer = gl.createBuffer(), vao = gl.createVertexArray()
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
    gl.bindVertexArray(vao)
    for (const [at,size,type,stride,offset] of layout) {
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at,size,type,false,stride,offset)
    }
    gl.bindVertexArray(null)
    return { buffer, vao, count }
  }
  function discard (part) {
    if (!part) return
    gl.deleteBuffer(part.buffer)
    gl.deleteVertexArray(part.vao)
  }
  // Take on a column's worn shape, or let go of the one it had.
  function smooth (column,made) {
    discard(column.round)
    discard(column.flat)
    column.round = made?.round ? store(made.round,made.round.length/stride,roundLayout) : null
    column.flat = made?.flat ? store(made.flat,made.flat.length/4) : null
  }
  function release (column) {
    for (const part of column.parts) discard(part)
    smooth(column)
  }

  // Keep simulation local even when the renderer can see much farther.
  function activate (c, active, ready, gone) {
    if (active === c.active) return
    c.active = active
    if (active) ready?.(c.x,c.z,performance.now(),c.pond,c.lava,c.river)
    else gone?.(c.x,c.z)
    if (c.pond?.length) api.waterVersion++
  }

  // Keep a single batch in flight. Newly queued edits remain available to
  // patch stale collision masks until the entire batch has been consumed.
  function update (eye, scatter, columnReady, columnGone) {
    lookOut(eye)
    const nextRadius = range(performance.now())
    if (reset) {
      if (busy) return
      for (const column of columns.values()) release(column)
      columns.clear()
      byPlace.clear()
      far?.reset({ seed,open })
      far?.changed()
      nearX = undefined
      api.waterVersion++
      fields.refresh()
      uploads.length = 0
      more = true
    }
    const deadline = performance.now()+2
    while (uploads.length) {
      const pending = uploads.shift()
      const { x, z, meshes, occupancy, kinds, fuel } = pending
      const id = x + ',' + z
      if (pending.refine) {
        if (columns.has(id)) smooth(columns.get(id),pending)
        if (performance.now()>=deadline) break
        continue
      }
      if (columns.has(id)) release(columns.get(id))
      const parts = meshes.map(vertices => {
        if (!vertices?.length) return null
        const count = vertices.length/4
        return { ...store(vertices,count), solid:count-panes(vertices) }
      })
      // A worker reply may predate placements queued during its mesh job.
      for (const edit of edits) {
        const [bx, by, bz, radius, kind, rotation] = edit
        if (cracks(kind) && api.remote && radius>=16) openFloor(pending,edit)
        if ((bx >> 4) !== x || (bz >> 4) !== z) continue
        if (typeof kind === 'number') fill(pending,index(bx,by,bz),kind,rotation)
        else if (radius === 0) empty(pending,index(bx,by,bz))
      }
      if ((pending.flowers.length || pending.growth.length || columns.get(id)?.growth.length) &&
          Math.abs(x-cx)<=3 && Math.abs(z-cz)<=3) fields.refresh()
      const old = columns.get(id)
      if (!old) far?.changed()
      const column = { x,z,parts,edited:pending.edited,occupancy,kinds,fuel,stairs:pending.stairs,turns:pending.turns,flowers:pending.flowers, growth:pending.growth, treasures:pending.treasures,
        pond:pending.pond ?? old?.pond, river:pending.river ?? old?.river, lava:pending.lava ?? old?.lava, active:false }
      columns.set(id,column)
      byPlace.set(keyOf(x,z),column)
      if (pending.round) smooth(column,pending)
      nearX = undefined
      if (old?.active) {
        column.active = true
        columnReady?.(x,z,performance.now())
      } else if (Math.hypot(x-cx,z-cz)<=6) activate(column,true,columnReady,columnGone)
      else if (column.pond?.length) api.waterVersion++
      if (pending.fragments) scatter(x, z, pending.fragments)
      if (performance.now()>=deadline) break
    }
    if (busy || uploads.length) return publish()
    const x = Math.floor(eye[0] / 16), z = Math.floor(eye[2] / 16)
    if (x !== cx || z !== cz || radius !== nextRadius) {
      radius = nextRadius
      cx = x
      cz = z
      fields.refresh()
      more = true
      for (const [id, column] of columns) {
        const distance = Math.hypot(column.x-x,column.z-z)
        activate(column,distance<=6,columnReady,columnGone)
        if (distance>radius+1) {
          if (far && column.edited) far.remember(column,surface)
          release(column)
          columns.delete(id)
          byPlace.delete(keyOf(column.x,column.z))
          far?.changed()
          nearX = undefined
          if (column.pond?.length) api.waterVersion++
        }
      }
    }
    if (expires && (performance.now()>=expires || edits.some(e=>e[3]))) {
      prediction=null
      expires=0
    }
    const near = soft && !shapes.cubes ? graphics().round : 0
    if (!more && !edits.length && prediction===undefined && near===rounding) return
    rounding = near
    busy = true
    publish()
    worker.postMessage({ radius, near, seed, open, eye, edits, reset, prediction, saved: api.saved, salvage: !api.remote && !!edits.length })
    prediction=undefined
    api.saved = undefined
    api.save?.sent()
    edits.length = published = 0
    reset = false
  }

  function draw (viewProjection, positions, sky) {
    const { eyePos } = positions
    const { tint, lamp } = sky
    for (let i = 0; i < 3; i++) {
      light1Pos[i] = positions.light1Pos[i] - eyePos[i]
      light2Pos[i] = positions.light2Pos[i] - eyePos[i]
    }
    const ready = ({ program,uniforms }) => {
    gl.useProgram(program)
    gl.uniform1f(uniforms.lamp,lamp ? 1 : 0)
    gl.uniform1f(uniforms.gleam,sky.gleam || 0)
    setAir(gl,uniforms,sky,api.horizon)
    gl.uniform1f(uniforms.cameraY, eyePos[1])
    gl.uniform1i(uniforms.blocks, 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, blocks)
    gl.uniformMatrix4fv(uniforms.viewProjection, false, viewProjection)
    gl.uniform3fv(uniforms.light1Pos, light1Pos)
    gl.uniform3fv(uniforms.light2Pos, light2Pos)
    gl.uniform3fv(uniforms.tint, tint)
    gl.uniform3f(uniforms.whole,...eyePos.map(v => ((v%512)+512)%512))
    shadows?.bind(uniforms,eyePos,graphics().shadows)
    }
    // The nearest ground first, so what it hides is never painted.
    if (worn && !shapes.cubes) {
      ready(worn)
      gl.uniform1f(worn.uniforms.reach,graphics().round*16-14)
      rounded(viewProjection,eyePos,worn.uniforms.offset)
    }
    ready({ program,uniforms })
    terrain(viewProjection,eyePos,uniforms.offset,Infinity,'solid')
    if (soft) gl.uniform1i(uniforms.facets,1)
    far?.draw(viewProjection,eyePos,uniforms.offset,columns)
    if (soft) gl.uniform1i(uniforms.facets,0)
    ready(glass)
    terrain(viewProjection,eyePos,glass.uniforms.offset,Infinity,'glass')
    fields.draw(viewProjection, eyePos, sky, api.horizon, cx, cz)
  }

  const ordered = []
  function rounded (viewProjection,eyePos,offsetLocation,reach=Infinity) {
    ordered.length = 0
    for (const c of columns.values()) if (c.round?.count) {
      c.away = Math.hypot(c.x*16+8-eyePos[0],c.z*16+8-eyePos[2])
      if (c.away<reach*1.5+12) ordered.push(c)
    }
    ordered.sort((a,b) => a.away-b.away)
    for (const { x,z,round } of ordered) {
      offset[0] = x*16-eyePos[0]
      offset[1] = -eyePos[1]
      offset[2] = z*16-eyePos[2]
      if (Math.abs(offset[0]+8)>reach+8 || Math.abs(offset[2]+8)>reach+8) continue
      let seen = false
      for (let y=floorY;y<ceiling && !seen;y+=16) seen = visible(viewProjection,offset[0],offset[1]+y,offset[2])
      if (!seen) continue
      gl.uniform3fv(offsetLocation,offset)
      gl.bindVertexArray(round.vao)
      gl.drawArrays(gl.TRIANGLES,0,round.count)
    }
    gl.bindVertexArray(null)
  }
  // `only` picks solid ground or glass, and leaves out what the rounded pass
  // draws. Shadows need it all.
  function terrain (viewProjection,eyePos,offsetLocation,reach=Infinity,only) {
    ordered.length = 0
    for (const c of columns.values()) {
      c.away = Math.hypot(c.x*16+8-eyePos[0],c.z*16+8-eyePos[2])
      ordered.push(c)
    }
    ordered.sort((a,b) => a.away-b.away)
    const level = Math.floor((eyePos[1]-floorY)/16)
    for (const { x, z, parts, round, flat } of ordered) {
      offset[0] = x * 16 - eyePos[0]
      offset[2] = z * 16 - eyePos[2]
      if (Math.abs(offset[0]+8)>reach+8 || Math.abs(offset[2]+8)>reach+8) continue
      if (only && round && !shapes.cubes) {
        offset[1] = floorY-eyePos[1]
        if (!flat || only==='solid') continue
        gl.uniform3fv(offsetLocation,offset)
        gl.bindVertexArray(flat.vao)
        gl.drawArrays(gl.TRIANGLES,0,flat.count)
        continue
      }
      // The part level with the eye, then those above and below it in turn.
      for (let k = 0; k <= 2*parts.length+2*Math.abs(level); k++) {
        const i = level+(k&1 ? -(k+1)/2 : k/2), part = parts[i]
        offset[1] = floorY + i * 16 - eyePos[1]
        if (!part || only==='glass' && part.solid===part.count || !visible(viewProjection, offset[0], offset[1], offset[2])) continue
        gl.uniform3fv(offsetLocation, offset)
        gl.bindVertexArray(part.vao)
        const from = only==='glass' ? part.solid : 0, count = (only==='solid' ? part.solid : part.count)-from
        if (count) gl.drawArrays(gl.TRIANGLES, from, count)
      }
    }
    // Later draws that need no buffers start from no vertex state.
    gl.bindVertexArray(null)
  }

  function cast (now,day,body,framebuffer,mobs) {
    // Headsets keep the small shadows they have always had.
    if (!graphics().shadows && !xr) return
    shadows.update(now,day,body,framebuffer,terrain,mobs,worn && !shapes.cubes && rounded)
  }

  function dispose () {
    shadows?.dispose()
    fields.dispose()
    far?.dispose()
    worker.terminate()
    for (const column of columns.values()) release(column)
    gl.deleteProgram(program)
    gl.deleteProgram(glass.program)
    if (worn) gl.deleteProgram(worn.program)
    gl.deleteTexture(blocks)
  }
  function loaded (x, z) {
    return !!at(x,z)?.active
  }
  function solid (x, y, z) {
    if (y < floorY) return true
    const column = at(x,z)
    if (!column) return true
    const slot = index(x,y,z)
    return y < ceiling && !!(column.occupancy[word(slot)] & bit(slot))
  }
  // The first open cell above everything in this column.
  function roof (x, z) {
    const column = at(x,z)
    return column ? surface(column.occupancy,(x&15)+(z&15)*16) : ceiling
  }
  function kindAt (x, y, z) {
    const column = at(x,z)
    if (!column || y<floorY || y>=ceiling) return
    return column.kinds[index(x,y,z)] - 1
  }
  solid.step = (x,y,z) => {
    const column = at(x,z)
    if (!column?.stairs || !editable(y)) return
    const slot = index(x,y,z)
    if (column.kinds[slot]===kindsByName.stair.index+1) return column.stairs.get(slot)
  }
  solid.slope = (x,y,z) => sloping.has(kindAt(x,y,z))
  // How a block is turned, or 24 for the way the land grew it.
  const turnAt = (x,y,z) => solid.step(x,y,z) ?? at(x,z)?.turns?.get(index(x,y,z)) ?? 24
  function melt (x,y,z) {
    // Water can start flowing before the mesh worker returns.
    empty(at(x,z),index(x,y,z))
    edits.push([x,y,z,0])
  }
  function place (x, y, z, kind, rotation) {
    // Reserve the new cell immediately so movement and rapid stacking see it.
    fill(at(x,z),index(x,y,z),kind,rotation)
    edits.push([x, y, z, 0, kind, rotation])
  }
  function flammable (x, y, z) {
    const slot = index(x,y,z)
    return editable(y) && !!((at(x,z)?.fuel[word(slot)] ?? 0) & bit(slot))
  }
  // Prevent re-ignition while the worker is still rebuilding this column.
  function clearFuel (x, y, z) {
    const slot = index(x,y,z), column = at(x,z)
    if (column && editable(y)) column.fuel[word(slot)] &= ~bit(slot)
  }
  function rebuild () {
    api.saved = undefined
    reset = true
    prediction=undefined
    expires=0
    edits.length = published = 0
  }
  const api = { seed, open, cast:shadows && cast, get horizon () { return horizon }, waterVersion:0, draw, update, dispose, solid, columns, edits, publish, predict, confirmImpact, rebuild, loaded, blocks, flammable, clearFuel, place, melt, kindAt, turnAt, roof }
  return api
}
