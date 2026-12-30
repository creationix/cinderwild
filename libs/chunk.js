import { floorY, ceiling, editable, index, bit, word, surface, setHeight } from './height.js'
import { cracks, openFloor } from './crater.js'
import { blocks as kindsByName, ofKind, slopes } from './blocks.js'
import { makeFlowers } from './flowers.js'
import { makeShadows, shares } from './shadows.js'
import { viewDistance } from './view-distance.js'
import { graphics, shapes } from './graphics.js'
import { makeFar } from './far.js'
import { waterLayer } from './tiles.js'
import { styled, paint, daylight } from './style.js'
import { stride, pushScale } from './round.js'
import { panes } from './mesh.js'
import { visible, createArrayTexture, createProgram, loadImage, air, setAir } from './gl.js'

const sloping = ofKind(slopes)

const vert = `#version 300 es
  precision highp float;

  uniform mat4 viewProjection;
  uniform vec3 offset;
  uniform float eyeY;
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
    elevation = at.y + offset.y + eyeY;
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
  uniform float eyeY;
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
    elevation = position.y+eyeY;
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
  uniform float gleam;
  uniform bool facets;
  ${air}
#ifdef SHADOWS
  uniform highp sampler2DShadow sunDepth;
  uniform highp mat4 sunVP;
  uniform highp vec3 relativeEye;
  uniform float shadowStrength;
  uniform float softness;
  // How much of the sun reaches a place on a map. Past either end of its
  // depth the comparison clamps, which is the right answer there too.
  float sunlit (highp sampler2DShadow map, highp vec3 at, highp float bias, highp float soft) {
    float visibility = texture(map,vec3(at.xy,at.z-bias));
    if (soft>0.) {
      for (int i=0;i<4;i++) visibility += texture(map,vec3(at.xy+vec2(i&1,i>>1)*soft*2.-soft,at.z-bias*1.2));
      visibility *= .2;
    }
    return visibility;
  }
  float middle (highp vec3 at, float from) { return 1.-smoothstep(from,.50,max(abs(at.x-.5),abs(at.y-.5))); }
#ifdef WIDE
  uniform highp sampler2DShadow wideDepth;
  uniform highp mat4 wideVP;
  uniform highp vec3 wideEye;
  uniform highp float wideTexel;
#endif
#endif
  ${paint}
  ${daylight}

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
#ifndef ROUND
    vec3 normal = normal;
    if (facets) normal = lying(normal);
    vec3 lie = normal;
#endif
#ifndef LEAN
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
    float shade = 0.;
#ifdef SHADOWS
#ifdef ROUND
    const float lift = .07;
#else
    const float lift = .038;
#endif
    if (shadowStrength > 0.) {
      highp vec3 sc = (sunVP*vec4(position+relativeEye+normal*lift,1.)).xyz*.5+.5;
      float close = middle(sc,.39);
      if (close>0.) shade = (1.-sunlit(sunDepth,sc,.00018,softness))*close;
#ifdef WIDE
      if (close<1.) {
        // Its texels are far bigger, so it stands further off each face.
        sc = (wideVP*vec4(position+wideEye+normal*wideTexel*800.,1.)).xyz*.5+.5;
        float wide = middle(sc,.40)*(1.-close);
        if (wide>0.) shade += (1.-texture(wideDepth,vec3(sc.xy,sc.z-.0003)))*wide;
      }
#endif
      shade *= shadowStrength;
    }
#endif
    vec3 color = daylight(bent,position,elevation,shade) * ao * textureColor.rgb * (1.+.3*max(max(turn.x,turn.y),max(turn.z,turn.w)));
#ifdef ROUND
    color *= 1.+.28*min(1.,bend)*smoothstep(-.1,.6,normal.y);
#endif
    color += textureColor.rgb*ao*warmth(position,normal);
    float shine = selfLit(uv.z,textureColor.rgb,color);
    if (uv.z == ${waterLayer}.) {
      // Far water is mostly sky, with the sun laid across it.
      vec3 way = normalize(position), r = reflect(way,vec3(0.,1.,0.));
      color = mix(vec3(.07,.46,.70)*tint, mist(r)*vec3(.64,.86,1.04), .22+.55*pow(1.-abs(way.y),3.));
      color += gold()*1.5*pow(max(0.,dot(r,sun)),40.);
    }
    // Alpha tells the glow pass what shines: 1 is nothing.
    outColor = vec4(air(color,position,elevation), shine>0. ? 1.-gleam*shine*exp(-away*.012) : 1.);
#ifdef LOT
    // The workshop camera can be outside the landscape. Hide the far
    // edge of the display in the sky's own mist, measured from the lot.
    highp vec2 here = mod(world.xz+256.,512.)-256.;
    float veil = smoothstep(43.,64.,length(here))*smoothstep(-200.,300.,dot(position.xz,here));
    outColor.rgb = mix(outColor.rgb,mist(position),veil);
#endif
  }
`

/** Block textures image */
const img = loadImage('../imgs/minecraft-block-textures.webp')

export default async function makeWorld (gl, seed, open = false, lot = false) {
  setHeight(open)
  const shadows = makeShadows(gl), xr = location.pathname.startsWith('/xr/')
  const having = (text,word) => text.replace('#version 300 es','#version 300 es\n#define '+word)
  // `styled` says whether this is a slow television (LEAN); the shadow map is known here.
  const ground = lot ? having(frag,'LOT') : frag
  const source = styled(shadows ? having(shadows.wide ? having(ground,'WIDE') : ground,'SHADOWS') : ground), define = word => having(source,word)
  const { program, attributes, uniforms } = createProgram(gl, vert, source)
  const glass = createProgram(gl, vert, define('PANES'))
  // Made only once someone asks for rounded shapes.
  let worn
  const rounds = () => worn ??= createProgram(gl,roundVert,define('ROUND'))
  const blocks = createArrayTexture(gl, 16, 16, 32, await img)
  const worker = new Worker(new URL('./terrain-worker.js', import.meta.url), { type: 'module' })
  const range = lot ? () => lot===true ? 3 : 5 : viewDistance(document.body.classList.contains('tv') ? '5' : new URLSearchParams(location.search).get('view'),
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
  let horizon = lot ? 360 : 68, seen = [0,0], looked = 0
  function lookOut (eye) {
    if (lot) return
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
  function roundLayout () {
    const { spot,skin,push,face,blend } = rounds().attributes
    return [[spot,3,gl.SHORT,stride,0],[skin,2,gl.UNSIGNED_BYTE,stride,6],[push,4,gl.BYTE,stride,8],[face,4,gl.BYTE,stride,12],[blend,2,gl.UNSIGNED_BYTE,stride,16]].filter(([at]) => at!==undefined)
  }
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
    column.round = made?.round ? store(made.round,made.round.length/stride,roundLayout()) : null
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
    if (c.still || c.pond?.length) api.waterVersion++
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
        still:pending.still ?? old?.still, pond:pending.pond ?? old?.pond, river:pending.river ?? old?.river, lava:pending.lava ?? old?.lava, active:false }
      columns.set(id,column)
      byPlace.set(keyOf(x,z),column)
      if (pending.round) smooth(column,pending)
      nearX = undefined
      if (old?.active) {
        column.active = true
        if (column.still) api.waterVersion++
        columnReady?.(x,z,performance.now())
      } else if (Math.hypot(x-cx,z-cz)<=6) activate(column,true,columnReady,columnGone)
      else if ((column.still || column.pond?.length)) api.waterVersion++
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
          if ((column.still || column.pond?.length)) api.waterVersion++
        }
      }
    }
    if (expires && (performance.now()>=expires || edits.some(e=>e[3]))) {
      prediction=null
      expires=0
    }
    const near = !shapes.cubes ? graphics().round : 0
    if (!more && !edits.length && prediction===undefined && near===rounding) return
    rounding = near
    busy = true
    publish()
    worker.postMessage({ radius, near, seed, open, lot, eye, edits, reset, prediction, saved: api.saved, salvage: !api.remote && !!edits.length })
    prediction=undefined
    api.saved = undefined
    api.save?.sent()
    edits.length = published = 0
    reset = false
  }

  function draw (viewProjection, positions, sky) {
    const { eyePos } = positions
    const ready = ({ program,uniforms }) => {
      gl.useProgram(program)
      setAir(gl,uniforms,sky,api.horizon,positions)
      gl.uniform1i(uniforms.blocks, 0)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, blocks)
      gl.uniformMatrix4fv(uniforms.viewProjection, false, viewProjection)
      gl.uniform3f(uniforms.whole,...eyePos.map(v => ((v%512)+512)%512))
      shadows?.bind(uniforms,eyePos,graphics().shadows)
    }
    // The nearest ground first, so what it hides is never painted.
    if (!shapes.cubes) {
      ready(rounds())
      gl.uniform1f(worn.uniforms.reach,graphics().round*16-14)
      rounded(viewProjection,eyePos,worn.uniforms.offset)
    }
    ready({ program,uniforms })
    glassy.length = 0
    terrain(viewProjection,eyePos,uniforms.offset,Infinity,true,undefined,glassy)
    if (far) {
      gl.uniform1i(uniforms.facets,1)
      far.draw(viewProjection,eyePos,uniforms.offset,columns)
      gl.uniform1i(uniforms.facets,0)
    }
    if (glassy.length) {
      ready(glass)
      for (const { at,vao,from,count } of glassy) {
        gl.uniform3fv(glass.uniforms.offset,at)
        gl.bindVertexArray(vao)
        gl.drawArrays(gl.TRIANGLES,from,count)
      }
      gl.bindVertexArray(null)
    }
    fields.draw(viewProjection, eyePos, sky, api.horizon, cx, cz)
  }

  const ordered = [], glassy = []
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
  // `worn` leaves out what the rounded pass draws. Glass in view goes into
  // `panes`, if there is one, for its own shader to draw after the rest. Shadows
  // need it all, or one `share` of it in each of several frames.
  function terrain (viewProjection,eyePos,offsetLocation,reach=Infinity,worn,share,panes) {
    ordered.length = 0
    for (const c of columns.values()) {
      if (share>=0 && (c.x+c.z*3&shares-1)!==share) continue
      c.away = Math.hypot(c.x*16+8-eyePos[0],c.z*16+8-eyePos[2])
      ordered.push(c)
    }
    ordered.sort((a,b) => a.away-b.away)
    const level = Math.floor((eyePos[1]-floorY)/16)
    for (const { x, z, parts, round, flat } of ordered) {
      offset[0] = x * 16 - eyePos[0]
      offset[2] = z * 16 - eyePos[2]
      if (Math.abs(offset[0]+8)>reach+8 || Math.abs(offset[2]+8)>reach+8) continue
      if (worn && round && !shapes.cubes) {
        offset[1] = floorY-eyePos[1]
        if (!flat) continue
        if (panes) { panes.push({ at:offset.slice(),vao:flat.vao,from:0,count:flat.count }); continue }
        gl.uniform3fv(offsetLocation,offset)
        gl.bindVertexArray(flat.vao)
        gl.drawArrays(gl.TRIANGLES,0,flat.count)
        continue
      }
      // The part level with the eye, then those above and below it in turn.
      for (let k = 0; k <= 2*parts.length+2*Math.abs(level); k++) {
        const i = level+(k&1 ? -(k+1)/2 : k/2), part = parts[i]
        offset[1] = floorY + i * 16 - eyePos[1]
        if (!part || !visible(viewProjection, offset[0], offset[1], offset[2])) continue
        const { vao,solid } = part, count = panes ? solid : part.count
        if (count<part.count) panes.push({ at:offset.slice(),vao,from:solid,count:part.count-solid })
        if (!count) continue
        gl.uniform3fv(offsetLocation, offset)
        gl.bindVertexArray(vao)
        gl.drawArrays(gl.TRIANGLES, 0, count)
      }
    }
    // Later draws that need no buffers start from no vertex state.
    gl.bindVertexArray(null)
  }

  function cast (now,day,body,framebuffer,mobs) {
    // Headsets keep the small shadows they have always had.
    if (!graphics().shadows && !xr) return
    const [x,,z] = body.feet, column = at(Math.floor(x),Math.floor(z))
    const land = column ? surface(column.occupancy,(Math.floor(x)&15)+(Math.floor(z)&15)*16) : 13
    shadows.update(now,day,body,[x,Math.max(land,0),z],framebuffer,{ terrain,rounded:!shapes.cubes && rounded,
      distant:(vp,eye,at,share) => far?.draw(vp,eye,at,columns,tile => (tile.x+tile.z*3&shares-1)===share) },mobs)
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
  // Whether the sea stands here. It fills whatever isn't solid.
  function still (x, y, z) {
    const mask = editable(y) && at(x,z)?.still, slot = mask && index(x,y,z)
    return !!mask && !!(mask[word(slot)] & bit(slot)) && !solid(x,y,z)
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
  const api = { seed, open, cast:shadows && cast, get horizon () { return horizon }, distant:(x,z) => far?.height(x,z),
    // Whether all the land in view has been made.
    get settled () { return (!lot || (!busy && !reset && !edits.length)) && !more && !uploads.length && !(far?.extent<reach) }, waterVersion:0, draw, update, dispose, solid, columns, edits, publish, predict, confirmImpact, rebuild, loaded, still, blocks, flammable, clearFuel, place, melt, kindAt, turnAt, roof }
  if (lot) api.setLot = setting => {
    lot = setting || true
    rebuild()
  }
  return api
}
