import { skyMap } from './sky-map.js'
import { geology } from './geology.js'
import { stairRotation } from './orientation.js'
import { cavePlanner, carve } from './caves.js'
import { seededRandom, simplex2 } from './noise.js'
import { index, floorY, ceiling, layers, setHeight, isTall } from './height.js'
import { blocks } from './blocks.js'
import { tower, keep, library, targetTower, targetHeight } from './landmarks.js'
import { monuments } from './monuments.js'
import { market, wellHouse } from './village.js'
import { placeHouse } from './village-house.js'
import { settlements } from './settlements.js'
import { seaLevel } from './relief.js'
import { underworld } from './underworld.js'
import { landscape, entranceDistance } from './landscape.js'
import { shapePond } from './waters.js'
import { lands as every, plant, shapeTop, crater } from './lands.js'
import { realmTerrain } from './realm.js'
import { inRealm } from './realm-place.js'
import { hearth, reach, square } from './hearths.js'
import { cities } from './cities.js'

const tile = {}
for (const [name, block] of Object.entries(blocks)) tile[name] = ((block.index + 1) << 5) | 24
const { stone, grass, dirt, oakLog, glass, leaves, pumpkin } = tile

const grassy = new Set([grass,tile.goldGrass,tile.heather])

// What each land builds with, in place of planks, stripped oak, logs, spruce and
// cobblestone, then its roofs. Dry lands with no roof here build them flat.
const local = {
  dunes:'quartz lemon quartz parquet redBrick', mesas:'redBrick tangerine spruce spruce stoneBrick',
  steppe:'strippedOak oakPlanks oakLog hay redBrick thatch', pillars:'stoneBrick quartz oakLog spruce mossBrick slateTile',
  blossom:'quartz roseTile cherry cherry stoneBrick jadeTile', snows:'spruce oakLog oakLog spruce stoneBrick slateTile',
  moor:'cobblestone stoneBrick oakLog spruce stoneBrick thatch', giants:'oakLog spruce oakLog spruce mossBrick thatch',
  amber:'birch strippedOak birch cherry cobblestone clayTile', cinder:'slateBrick stoneBrick patina copper slateBrick slateTile'
}
const palettes = every.map(({ id }) => {
  if (!local[id]) return tile
  const [oakPlanks,strippedOak,oakLog,spruce,cobblestone,roof] = local[id].split(' ').map(n => tile[n])
  return { ...tile,oakPlanks,strippedOak,oakLog,spruce,cobblestone,roof,flat:!roof }
})

export { index }

export default function terrain (seed, open = false) {
  setHeight(open)
  const tall = isTall(open), random = seededRandom(seed), shaped = open>=4
  // From the fifth layout on, the number says which land a world starts in.
  // It counts through the lands once more for worlds with trails to the lairs.
  const start = open>=5 ? (open-5)%every.length : undefined, below = cities[Math.floor((open-5)/every.length)-3]
  // Once more through the lands for every kind of city, for homes under them.
  const home = start===undefined ? undefined : hearth((below || every[start]).id)
  const fromHome = (x,z) => home && !below ? Math.hypot(x-home.x,z-home.z) : Infinity
  const dx = random(0, 0, 73) * 10000
  const dz = random(0, 0, 91) * 10000
  const { lands, relief, ridge, river, banks, woodland, flower, bank } = landscape(random,dx,dz,open>=3 && open,grandNear,start)

  // Where the large landmark of a district really stands, as settlements.js puts it.
  const castle = (i,j) => [i*64-15+Math.floor(random(i,j,515)*47),j*64-15+Math.floor(random(i,j,516)*47)]
  // The large landmarks around a point, for water to keep away from.
  const castles = new Map()
  function grandNear (x,z) {
    const a = Math.round((x-8)/384), b = Math.round((z-8)/384), id = a+','+b
    if (!castles.has(id)) {
      const list = []
      for (let i=a*6-4;i<=a*6+4;i++) for (let j=b*6-4;j<=b*6+4;j++) {
        if (i===Math.round(i/6)*6+Math.floor(random(Math.round(i/6),Math.round(j/6),303)*3)-1 &&
            j===Math.round(j/6)*6+Math.floor(random(Math.round(i/6),Math.round(j/6),304)*3)-1) list.push(castle(i,j))
      }
      castles.set(id,list)
    }
    return castles.get(id)
  }
  function grand (i,j) {
    // One large landmark per 6×6 districts, with a one-district jitter.
    // Even neighboring regions leave at least 210 blocks between centers.
    const a = Math.round(i/6), b = Math.round(j/6)
    if (!a && !b) return
    if (a===-1 && !b) return i===-6 && !j ? 5 : undefined
    if (a===1 && !b) return i===6 && !j ? 3 : undefined
    if (!a && b===1) return !i && j===6 ? 4 : undefined
    if (i !== a*6 + Math.floor(random(a,b,303)*3)-1 ||
        j !== b*6 + Math.floor(random(a,b,304)*3)-1) return
    if (shaped ? banks(...castle(i,j),24) : banks(8+i*64,8+j*64,44)) return
    if (random(a,b,309)<.16) return 5
    // Where lands differ, most have a great building of their own.
    if (shaped && random(a,b,310)<.65) return 6
    return random(a,b,302)<.5 ? 3 : 4
  }
  const { sites,squares,landmark,lane,height,clusterAt,reserved } = settlements(random,ridge,woodland,grand,wildPonds,open,banks,home,relief ? (x,z) => relief.at(x,z).base : undefined,
    tall && ((x,z)=>every[lands.land(x,z).n].id), tall && lands.land, (x,z,r,y)=>{
      if (lands.volcano(x,z)<75+r || relief.at(x,z).shore<r+15) return
      let grade=y
      for (const a of [-r,0,r]) for (const b of [-r,0,r]) {
        const w=river(x+a,z+b)
        if (!w || w.s>r*.8) continue
        if (r>6 && !w.soft && w.s<r*.55) return
        grade=Math.max(grade,w.bank+1)
      }
      if (grade<=y+8) return grade
    })
  if (tall) {
    generate.street=lane
    generate.squares=(i,j)=>inRealm(i*64) ? [] : squares(i,j)
    // A player at the last front door still belongs to this village.
    generate.market=(x,z)=>{
      if (inRealm(x)) return
      const v=clusterAt(x,z)
      if (v && (Math.hypot(x-v.x,z-v.z)<53 ||
          v.lots.some(s=>s.plan && Math.max(Math.abs(x-s.x),Math.abs(z-s.z))<s.plan.r+5))) return v.lots[0]
    }
  }
  generate.sites = (i,j) => inRealm(i*64) ? [] : sites(i,j)
  generate.open = open
  generate.home = home
  generate.height = height
  // How far below the sea the ground lies here, or 0 on land.
  const sunk = (h,x,z) => relief && h<seaLevel && relief.at(x,z).shore<12 ? seaLevel-h : 0
  if (relief) generate.snow = (x,z) => 58+relief.at(x,z).base
  // Rock and snow start higher where the mountains do.
  const bare = (h,x,z) => { const up = relief ? h-relief.at(x,z).base : h, [a,b] = relief ? [34,58] : [18,24]; return up>=b ? tile.snow : up>=a ? stone : 0 }
  // The land a place is in: { id, name, icon, cold, dry }.
  if (lands) generate.land = (x,z) => inRealm(x) ? undefined : every[lands.land(Math.floor(x),Math.floor(z)).n]
  // The nearest volcano, if there is one about: its middle and how far off.
  if (lands) generate.volcano = (x,z) => {
    const { volcano,fire } = lands.land(Math.floor(x),Math.floor(z))
    return !inRealm(x) && fire && { x:fire.x,z:fire.z,far:volcano }
  }
  // The cottages of the village around a square, for its people's mornings.
  generate.homes = (x,z) => generate.city(x,z)?.x===x && generate.city(x,z).z===z ? deep.lots(generate.city(x,z)) : open ? (clusterAt(x,z)?.lots.filter(s=>s.type===0) || []) :
    Math.hypot(x-13,z-15)<40 ? sites(0,0).filter(s=>s.village) : []
  generate.sky = skyMap(random,height,woodland,landmark,sites,pondsNear,shaped ? banks : ()=>false,open>=5+every.length && ((x,z) => {
    // Where a trail shouldn't go: home, a village, a building or water.
    const town = clusterAt(x,z), site = landmark(x,z)
    return home.span(x,z)<4 || town && Math.hypot(x-town.x,z-town.z)<(town.road ? 79 : 42) || Math.hypot(x-site.x,z-site.z)<16 ||
      banks(x,z,3) || pondsNear(x-8,z-8).some(p => Math.hypot(p.x-x,p.z-z)<12)
  }),reserved)

  // Reserve ponds before choosing dry building sites.
  // Pad the banks so a spring cannot immediately flood the valley below.
  const pondAt = (p,x,z) => p.away ? p.away(x,z) : Math.hypot((x-p.x)*p.stretch,z-p.z)
  // Choose spring locations before villages. Retire a spring if a
  // foundation or a street would cut through the middle of its pond.
  function pondsNear (left,back) {
    const ponds=wildPonds(left,back)
    if (!tall) return ponds
    return ponds.filter(p=>{
      const town=clusterAt(p.x,p.z)
      if (!town) return true
      if (town.lots.some(s=>Math.max(Math.abs(s.x-p.x),Math.abs(s.z-p.z))<(s.plan?.r??7)+15)) return false
      for (const a of [-7,0,7]) for (const b of [-7,0,7]) if (town.road(p.x+a,p.z+b)) return false
      return true
    })
  }
  function wildPonds (left, back) {
    const result = []
    const edge = shaped ? 18 : 13
    function add (x,z,y,r) {
      if (x >= left-edge && x <= left+15+edge && z >= back-edge && z <= back+15+edge) {
        // Some ponds glow at night, starting with the one nearest the start.
        const pond = { x,z,y,r, stretch: .82 + random(x,z,85)*.17, glow:(x===-9 && z===-7) || random(x,z,86)<.3 }
        result.push(shaped ? shapePond(pond,random) : pond)
      }
    }
    if (!home) add(21,21,8,4.25)
    if (!home || !home.dry) add(-9,-7,8,3.7)
    const cx = Math.round(left/64), cz = Math.round(back/64)
    for (let i=cx-1; i<=cx+1; i++) for (let j=cz-1; j<=cz+1; j++) {
      if (grand(i,j) || (!i && !j) || random(i,j,80) > (shaped ? .42 : .68)) continue
      const x = i*64 + 8 + (random(i,j,1) < .5 ? 19 : -19)
      const z = j*64 + 8 + (random(i,j,2) < .5 ? 19 : -19)
      if (x >= -22 && x <= 47 && z >= -22 && z <= 52) continue
      const a = i+(x>i*64+8 ? 1 : -1), b = j+(z>j*64+8 ? 1 : -1)
      if (grand(a,j) || grand(i,b) || grand(a,b) || banks(x,z,12)) continue
      add(x,z,Math.max(5,Math.round(ridge(x,z))),3.1 + random(i,j,81)*(shaped ? 2.6 : 1.3))
    }
    return result
  }

  const strata = geology(tile,dx,dz)
  const cavesNear = cavePlanner(random,(x,z) => {
    const site = landmark(x,z)
    if (reserved?.(x,z,10) || fromHome(x,z)<48 || Math.max(Math.abs(x-site.x),Math.abs(z-site.z)) < (site.type>=3 ? 24 : 11)) return false
    return height(x,z)<=15 && !banks(x,z,8) && !pondsNear(x,z).some(p => Math.hypot(x-p.x,z-p.z)<13)
  })
  const deep = relief && underworld({ start:below && { x:home.x+square[0],z:home.z+square[1],n:cities.indexOf(below) },random,dx,dz,t:tile,relief,height,clear:(x,z,r) => {
    const site = landmark(x,z)
    return !reserved?.(x,z,r+4) && fromHome(x,z)>60+r && Math.max(Math.abs(x-site.x),Math.abs(z-site.z))>(site.type>=3 ? 22 : 12)+r &&
      !banks(x,z,r) && !pondsNear(x,z).some(p => Math.hypot(x-p.x,z-p.z)<14+r)
  } })
  generate.city = deep ? (x,z,reach) => inRealm(x) ? undefined : deep.near(x,z,reach) : () => undefined
  if (below) home.city = () => deep.near(home.x+square[0],home.z+square[1])
  generate.cave = (x,z) => inRealm(x) ? undefined : cavesNear(x,z)
  generate.site = (x,z) => inRealm(x) ? undefined : landmark(x,z)
  const realm = realmTerrain(random,tile,dx,dz)
  generate.realm = realm
  generate.arrive = realm.arrive
  // The glowing pools around a point, in this world or the realm.
  generate.lakes = (x,z) => inRealm(x) ? realm.pools(x-8,z-8).filter(p=>p.glow) : pondsNear(x-8,z-8).filter(p=>p.glow)
  // Crates are entities. The host can stream them for a distant guest
  // without generating or meshing the guest's terrain.
  generate.powder = (i,j,add) => {
    for (const site of generate.sites(i,j)) stock(site,add)
  }
  function stock (site,add) {
    const {x,y,z,type} = site
    if (site.village && x===8 && z===8) {
      // Approach and two stacks on either side of the starter cottage aisle.
      add(x,y+1,z+7)
      add(x,y+1,z+4)
      for (const side of [-3,3]) add(x+side,y+1,z+4)
      for (const row of [2,0]) for (const side of [-2,2]) {
        add(x+side,y+1,z+row)
        add(x+side,y+2,z+row)
      }
    } else if (type===5) {
      // The fixed central line survives a direct impact. Side crates can fly.
      for (let h=targetHeight-4;h>0;h-=5) {
        add(x,y+h,z,true)
        if (h===36 || h===26 || h===16 || h===6) {
          for (const sign of [-1,1]) {
            add(x+sign*5,y+h,z)
            add(x,y+h,z+sign*5)
            add(x,y+h,z+sign*10)
          }
        }
      }
    } else if (type===3) {
      for (const side of [-1,1]) for (const end of [-1,1]) {
        const top = y+(end>0 ? 17 : 20)
        for (const a of [-3,3]) add(x-end*10,top,z+side*(14+a))
      }
    } else if (type===1) {
      for (const a of [-3,3]) for (const b of [0,1]) {
        add(x+[a,b,-a,-b][site.turn],y+12,z+[b,-a,-b,a][site.turn])
      }
    } else if (site.powder) {
      const a = x+[-2,1,2,-1][site.turn], b = z+[1,2,-1,-2][site.turn]
      add(a,y+1,b)
      add(a,y+2,b)
    }
  }
  // What a distant hill needs to know, without building any blocks.
  generate.distant = (left,back) => {
    const ponds = pondsNear(left,back), caves = cavesNear(left,back)
    return {
      ground (x,z) {
        const h = height(x,z), r = river(x,z)
        if (sunk(h,x,z)) return { h:seaLevel, wet:true }
        if (r && r.s<0) return { h:r.level, wet:true }
        const pond = ponds.find(p => pondAt(p,x,z)<(p.size ?? p.r))
        if (pond) return { h:pond.y, wet:true }
        if (!lands) return { h }
        if (lands.volcano(x,z)<crater) return { h:h+1, top:tile.tangerine }
        const { n } = lands.land(x,z), kinds = lands.soil(n,x,z)
        return kinds ? { h, top:kinds[0], side:kinds[2] } : relief ? { h, top:bare(h,x,z) || grass } : { h }
      },
      tree (x,z) {
        const t = treeAt(x,z,caves,ponds)
        if (!t) return
        if (t.shape && t.shape!=='round' && t.shape!=='fir') return { h:t.h, top:t.h+shapeTop[t.shape], ...t }
        if (t.giant) return { h:t.h, top:t.h+28+Math.floor(random(x,z,94)*12), giant:true, fir:true }
        return { h:t.h, top:t.h+(t.density>.28 ? 7 : 5)+Math.floor(random(x,z,7)*5), fir:t.shape ? t.shape==='fir' : t.density>.28 && random(x,z,85)<.62, leaf:t.leaf }
      }
    }
  }
  return generate

  function dominant (x,z,rank,r) {
    for (let a=-r;a<=r;a++) for (let b=-r;b<=r;b++) {
      if (a*a+b*b<=r*r && random(x+a,z+b,5)<rank) return false
    }
    return true
  }

  // The tree rooted here, if any. Distant hills ask too, so a forest keeps
  // its outline as the detailed ground loads.
  function treeAt (x,z,caves,ponds) {
    const rank = random(x,z,5)
    if (rank>.14) return
    const town=tall && clusterAt(x,z)
    const village=town && Math.max(Math.abs(x-town.x),Math.abs(z-town.z))<79
    if (village && (rank>.004 || town.road(x,z) || Math.hypot(x-town.x,z-town.z)<17)) return
    const density = woodland(x,z)
    const patch = simplex2((x+dx)/21,(z+dz)/21)
    const cover = density+.32*patch+.12*simplex2((x+dx)/8,(z+dz)/8)
    const n = lands && lands.land(x,z).n, r = river(x,z), pond = shaped && ponds.some(p => pondAt(p,x,z)<p.size+6)
    const nearWater = pond || r?.s<9, sparse = lands && every[n].woods[0]<-1 || lands && every[n].id==='cinder'
    const giant = !village && !sparse && density>.48 && rank<(lands && lands.isGiants(n) ? .02 : .012) && Math.hypot(x-12,z-15)>56 && dominant(x,z,rank,8)
    if (sparse ? !lands.sparse(n,rank,nearWater) || !dominant(x,z,rank,4) : !giant && (rank>Math.max(.00035,.115*(cover+.09)) || !dominant(x,z,rank,2))) return
    if (caves && entranceDistance(caves,x,z)<10) return
    const site = landmark(x,z)
    const gap = site.type>=3 ? 21 : site.build ? 11 : site.plan ? site.plan.r+3 : 9
    if (Math.max(Math.abs(x-site.x),Math.abs(z-site.z))<gap+(giant || lands && every[n].spread ? 4 : 0)) return
    if ((home ? home.span(x,z)<4 : Math.hypot(x-15,z-22)<10) || lane(x,z)) return
    if (generate.sky.trail(x,z,4) || deep && deep.mouth(x,z,11)) return
    if (ponds.some(p => shaped ? pondAt(p,x,z)<p.size+2.5 : Math.hypot(x-p.x,z-p.z)<10)) return
    if (r && r.s<(r.soft ? 2 : 3)) return
    const h = bank(height(x,z),x,z,caves)
    if (sunk(h,x,z) || relief && relief.at(x,z).shore<4) return
    if ((relief ? (h-relief.at(x,z).base)/1.4 : h) >= (lands ? every[n].tall ?? 30 : 18)) return
    if (lands && !giant) return { h,giant,density,...lands.species(n,x,z,density,nearWater) }
    return { h,giant,density }
  }

  // `still` is the sea, which stands wherever nothing solid is.
  // `running` repeats the slots of `water` that belong to a river.
  function generate (cx, cz, water, flowers, lava, running, still) {
    if (inRealm(cx*16)) return realm.build(cx,cz,water,lava)
    const data = new Uint16Array(layers*256)
    const left = cx * 16
    const back = cz * 16
    const caves = cavesNear(left,back)
    const pool = lava && ((x,y,z) => lava.push(index(x,y,z)))
    const ponds = water ? pondsNear(left, back) : []
    function put (x, y, z, value) {
      if (x >= left && x < left + 16 && z >= back && z < back + 16 && y >= floorY && y < ceiling) {
        data[index(x, y, z)] = value
      }
    }
    for (let z = back; z < back + 16; z++) {
      for (let x = left; x < left + 16; x++) {
        strata(data,x,z)
        const site = landmark(x, z)
        const road=lane(x,z), paved=tall && road
        const town=tall && clusterAt(x,z), well=town?.well
        const basin=well && Math.max(Math.abs(x-well.x),Math.abs(z-well.z))<=3
        const foundation=basin || site.plan && Math.max(Math.abs(x-site.x),Math.abs(z-site.z))<=site.plan.r
        let h = bank(height(x,z),x,z,caves)
        const grade=paved || basin ? town.y : site.y
        let depth = 0, beach = false
        for (const pond of ponds) {
          const distance = pondAt(pond,x,z), size = pond.size ?? pond.r
          if (distance >= (shaped ? size+5.7 : 10)) continue
          beach = distance < size + .95
          const t = Math.max(0,(distance-(shaped ? size+1.2 : 5.5))/4.5)
          depth = Math.min(4,Math.max(0,Math.ceil(size-distance)))
          h = Math.round(pond.y + (h-pond.y)*t*t*(3-2*t)) - depth
          for (let y=h+1; y<=h+depth; y++) water.push(index(x,y,z))
        }
        const stream = foundation ? undefined : river(x,z)
        const bridge=paved && stream?.depth && stream.level<grade
        const pier=bridge && (x+z)%5===0
        if (stream && stream.s<1.6 && (!paved || bridge)) {
          // Brooks and marshes run through grass. Sand lies under them.
          beach = !stream.soft || stream.s<0
          depth = stream.depth
          h = depth ? stream.level-depth : Math.max(h,stream.bank)
          if (water && !pier) for (let y=h+1; y<=h+depth; y++) {
            water.push(index(x,y,z))
            running?.push(index(x,y,z))
          }
        }
        // Whatever stands right beside water holds it in, on the tightest bends too.
        if (foundation || paved && !bridge) h=grade
        else if (shaped && !depth) for (const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const next = river(x+p,z+q)
          if (next?.s<0) h = Math.max(h,next.bank)
          for (const pond of ponds) if (pondAt(pond,x+p,z+q)<pond.size) h = Math.max(h,pond.y)
        }
        const under = sunk(h,x,z)
        if (under || relief && h<=seaLevel+1 && relief.at(x,z).shore<9) beach = true
        for (let y=h+1;y<=h+under;y++) {
          if (y<0) data[index(x,y,z)] = 0
          still?.push(index(x,y,z))
        }
        // The volcano holds a lake of lava.
        if (lands && lands.volcano(x,z)<crater) pool?.(x,h+1,z)
        const a = x - site.x, b = z - site.z
        const u = site.turn === 1 ? -b : site.turn === 2 ? -a : site.turn === 3 ? b : a
        const v = site.turn === 1 ? a : site.turn === 2 ? -b : site.turn === 3 ? -a : b
        const path = road || (!site.village && site.type===0 && v>=3 && v<14 &&
          Math.abs(u-Math.round(Math.sin((v-3)/3)))<=1)
        const n = lands && lands.land(x,z).n, kinds = lands && lands.soil(n,x,z)
        const peak = !kinds && bare(h,x,z), alpine = peak && !beach && !path
        const shoreline = kinds && !every[n].cold && every[n].under!==dirt && every[n].under!==tile.limestone ? kinds[0] : tile.sand
        const surface = paved && !bridge ? paving(road,x,z,random,town.land) : beach ? shoreline : path ? dirt : kinds ? kinds[0] : peak || grass
        if (h<0) data[index(x,h,z)] = surface
        for (let y = 0; y <= h; y++) {
          data[index(x, y, z)] = y === h ? surface : kinds ? y < h - 2 ? kinds[2] : kinds[1] : (alpine || y < h - 2 ? stone : dirt)
        }
        if (bridge) {
          if (pier) for (let y=h+1;y<grade;y++) put(x,y,z,tile.oakLog)
          put(x,grade,z,tile.oakPlanks)
        }
        if (basin) {
          const a=x-well.x,b=z-well.z
          wellHouse(town.land,well.turn%2?b:a,well.turn%2?a:b,
            (h,t)=>put(x,grade+h,z,t),()=>water?.push(index(x,grade+1,z)),tile)
        }
        if (paved && road===4) {
          put(x,grade+1,z,tile.stoneBrick)
          put(x,grade+2,z,tile.spruce)
          put(x,grade+3,z,tile.lantern)
        }
        const extent = site.type>=3 ? 18 : site.type===-2 && site.land ? 8 : site.build ? 7 : site.plan?.r ?? 6
        if (Math.abs(u)<=extent && Math.abs(v)<=extent) {
          const stack = (y, value, du=0, dv=-1) => {
            if (value===tile.stair) {
              const turn = site.turn
              value = (value & ~31) | stairRotation([du,dv,-du,-dv][turn],[dv,-du,-dv,du][turn])
            }
            put(x, site.y + y, z, value)
          }
          const kit = lands ? palettes[lands.land(site.x,site.z).n] : tile
          if (site.plan) placeHouse(site,u,v,stack,tile,path)
          else if (site.type===-2 && site.land) market(site.land,u,v,stack,tile)
          else if (site.build) site.build(u,v,stack,kit)
          else if (site.type === 0) cottage(u, v, stack, kit, site.variant)
          else if (site.type === 1) tower(u,v,stack,kit)
          else if (site.type === 3) keep(u,v,stack,tile)
          else if (site.type === 4) library(u,v,stack,tile)
          else if (site.type === 5) targetTower(u,v,stack,tile)
          else if (site.type === 6) monuments[every[lands.land(site.x,site.z).n].id](u,v,stack,kit)
          else arch(u, v, stack)
        }
        if (!under) carve(x,z,caves,put,tile,pool,water)
        if (deep) deep.carve(x,z,h,put,water,pool,still)
        if (home) home.build(x,z,h,(y,value) => put(x,y,z,value),tile,y => water?.push(index(x,y,z)))
        if (flowers && grassy.has(data[index(x,h,z)]) && !path && !depth) {
          const kind = start===undefined || start<every.length-1 || fromHome(x,z)>9 || random(x,z,201)>.7 ? flower(x,z) : Math.floor(random(x,z,202)*5)
          if (kind >= 0) flowers.push(index(x,h,z),kind)
        }
      }
    }
    // Local minima of a seeded field give trees breathing room without
    // lining trunks up in cells. Include crowns rooted in adjacent chunks.
    for (let x=left-6;x<=left+21;x++) {
      for (let z=back-6;z<=back+21;z++) {
        const tree = treeAt(x,z,caves,ponds)
        if (!tree || (!tree.giant && !tree.shape && (x<left-2 || x>left+17 || z<back-2 || z>back+17))) continue
        const { h,giant,density,shape } = tree
        if (shape && shape!=='round' && shape!=='fir') {
          plant(shape,tree,h,random(x,z,7),Math.floor(random(x,z,94)*4),(a,y,b,value) => {
            const at = x+a>=left && x+a<left+16 && z+b>=back && z+b<back+16 && index(x+a,y,z+b)
            if (at!==false && y<ceiling && (!data[at] || value===tree.log)) data[at] = value
          })
          continue
        }
        if (giant) {
          const top = h+28+Math.floor(random(x,z,94)*12)
          for (let y=h-2;y<=top;y++) {
            const d = top-y
            const crown = y<h+10 ? 0 : Math.min(6,Math.ceil(d/3)) - (d%4===0 ? 1 : 0)
            const trunk = y<=h+3 ? 2 : d>12 ? 1 : 0
            const radius = Math.max(trunk,crown)
            for (let a=-radius;a<=radius;a++) for (let b=-radius;b<=radius;b++) {
              const r = a*a+b*b
              if (r>radius*radius || (r>9 && r>(radius-1)**2 && random(x+a,z+b,600+y)<.28) || (y<=h && data[index(x+a,y,z+b)])) continue
              if (d>1 && (r<=trunk*trunk || (d%4===3 && (!a || !b) && r<crown*crown))) {
                put(x+a,y,z+b,oakLog)
              } else if (!data[index(x+a,y,z+b)]) put(x+a,y,z+b,tile.fir)
            }
          }
          continue
        }
        const fir = shape ? shape==='fir' : density > .28 && random(x,z,85) < .62
        const top = h + (density > .28 ? 7 : 5) + Math.floor(random(x,z,7) * 5)
        for (let y = h + 1; y <= top; y++) {
          const r = y < h+3 ? -1 : y === top ? 0 : y >= top-2 ? 1 :
            fir ? 2-(top-y)%2 : y === h+4 ? 1 : 2
          for (let a = -r; a <= r; a++) {
            for (let b = -r; b <= r; b++) {
              if (a*a + b*b <= r*r + 1 && (a*a+b*b<4 || random(x+a,z+b,600+y)>.25) && !data[index(x+a,y,z+b)]) put(x+a,y,z+b,fir ? tile.fir : tree.leaf ?? leaves)
            }
          }
          if (y < top) put(x, y, z, oakLog)
        }
      }
    }
    // Keep the whole shaft solid and the chest clear of caves and buildings.
    if (random(cx,cz,410)<.52) search: for (let n=0;n<8;n++) {
      const x = left+1+Math.floor(random(cx,cz,411+2*n)*14)
      const z = back+1+Math.floor(random(cx,cz,412+2*n)*14)
      const site = landmark(x,z)
      if (fromHome(x,z)<reach || Math.max(Math.abs(x-site.x),Math.abs(z-site.z)) < (site.type>=3 ? 21 : site.plan ? site.plan.r+2 : 10)) continue
      let top = ceiling-1
      while (top>0 && !data[index(x,top,z)]) top--
      const surface = data[index(x,top,z)]
      if (!grassy.has(surface) && surface!==tile.snow && surface!==stone) continue
      const y = top-4-Math.floor(random(x,z,430)*4)
      for (let h=top-1;h>=y;h--) {
        const block = data[index(x,h,z)]
        if (block!==dirt && block!==stone) continue search
      }
      const at = index(x,y,z)
      if (!data[index(x,y-1,z)] || !data[at-1] || !data[at+1] || !data[at-16] || !data[at+16]) continue
      data[at] = tile.treasure
      break
    }
    generate.sky.steps(left,back,put,tile,water,lava,ceiling)
    generate.sky.arenas(left,back,put,tile,water,lava,index)
    return data
  }
}

function paving (road,x,z,random,land) {
  const stone=land==='dunes' || land==='mesas' ? tile.sandstone :
    land==='cinder' ? tile.slateBrick : tile.cobblestone
  const pick=random(x,z,1270)
  if (road===3) return pick<.23 ? tile.stoneBrick : stone
  const earth=land==='dunes' ? tile.redSand : land==='mesas' ? tile.redRock : dirt
  return pick<(road===2 ? .12 : .035) ? stone : earth
}

function cottage (u, v, stack, t, variant = 0) {
  const { oakLog,oakPlanks,cobblestone,flat } = t
  const wall = variant === 2 ? t.strippedOak : oakPlanks
  const roof = t.roof ?? [tile.thatch,tile.clayTile,tile.thatch,tile.slateTile][variant]
  const a = Math.abs(u)
  const b = Math.abs(v)
  if (a <= 4 && b <= 3) {
    stack(0, cobblestone)
    if (a === 4 || b === 3) {
      for (let y = 1; y <= (flat ? a === 4 && b === 3 ? 7 : 6 : b === 3 ? 8 - a : 4); y++) {
        if (v === 3 && !u && y <= 2) continue
        const window = (y === 2 || y === 3) && (a === 4 ? b <= 1 : a === 2)
        stack(y, a === 4 && b === 3 ? oakLog : window ? glass : y === 1 ? cobblestone : y === 4 ? oakLog : wall)
      }
    }
    if (v === -2 && a <= 3) stack(1, [tile.craftingTable, tile.furnaceOn, tile.bookshelf, tile.barrel][a])
    if (flat) stack(5, cobblestone)
  }
  if (flat) {
    // Beam ends stick out under the flat roof.
    if (a <= 4 && a % 2 === 0 && b === 4) stack(5, tile.oakLog)
  } else if (a <= 5 && b <= 4) {
    stack(9 - a, roof)
    // Join adjacent steps face-to-face so flames travel up the rafters.
    if (a < 5) stack(8 - a, roof)
  }
  if (variant && v >= 4 && v <= 5 && a <= 2) {
    stack(0, oakPlanks)
    stack(4, roof)
    if (a === 2 && v === 5) for (let y = 1; y <= 3; y++) stack(y, oakLog)
  }
  if (u === 1 && v === 4) stack(3, tile.lantern)
  if (u === 3 && v === -2) for (let y = 2; y <= 9; y++) stack(y, cobblestone)
  if (u === -4 && v === 5 || u === -3 && v === 5) stack(1, pumpkin)
}

function arch (u, v, stack) {
  if (Math.abs(v) > 1 || Math.abs(u) > 6) return
  const a = Math.abs(u)
  const base = [8, 8, 7, 6, 4, 1, 1][a]
  for (let y = base; y <= 10 - Math.floor(a * a / 8); y++) stack(y, stone)
  stack(11 - Math.floor(a * a / 8), grass)
}
