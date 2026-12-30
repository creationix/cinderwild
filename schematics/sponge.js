import { blocks } from '../libs/blocks.js'
import { stairRotation } from '../libs/orientation.js'
import { width, height } from './format.js'

const limit = 8*1024*1024
const strides = { 1:1,2:2,3:4,4:8,5:4,6:8 }

async function unpack (file) {
  if (file.size>limit) throw Error('Schematic file exceeds 8 MB.')
  const magic = new Uint8Array(await file.slice(0,2).arrayBuffer())
  if (magic[0]!==31 || magic[1]!==139) return new Uint8Array(await file.arrayBuffer())
  const reader = file.stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const parts = []
  let size = 0
  try {
    for (;;) {
      const { done,value } = await reader.read()
      if (done) break
      size += value.length
      if (size>limit) throw Error('Unpacked schematic exceeds 8 MB.')
      parts.push(value)
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer())
  } finally { await reader.cancel() }
}

function parse (bytes) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), decode = new TextDecoder()
  let at = 0
  function take (size) {
    if (size<0 || at+size>bytes.length) throw Error('Truncated schematic data.')
    const start=at
    at+=size
    return start
  }
  const text = () => {
    const size = view.getUint16(take(2)), start = take(size)
    return decode.decode(bytes.subarray(start,start+size))
  }
  function value (tag,keep,depth) {
    if (depth>64) throw Error('Schematic data is nested too deeply.')
    if (strides[tag]) {
      const start = take(strides[tag])
      if (keep && tag===2) return view.getUint16(start)
      if (keep && tag===3) return view.getInt32(start)
      return
    }
    if (tag===8) return text()
    if (tag===10) {
      const result = keep && Object.create(null)
      for (let type; (type=view.getUint8(take(1)));) {
        const name=text(), wanted=keep && !['Metadata','Entities','BlockEntities','Biomes'].includes(name)
        const entry=value(type,wanted,depth+1)
        if (wanted) result[name]=entry
      }
      return result
    }
    if (tag===9) {
      const type=view.getUint8(take(1)), length=view.getInt32(take(4))
      if (length<0 || length>bytes.length-at) throw Error('Invalid schematic list length.')
      for (let i=0;i<length;i++) value(type,false,depth+1)
      return
    }
    const stride = { 7:1,11:4,12:8 }[tag]
    if (!stride) throw Error('Invalid schematic tag.')
    const size=view.getInt32(take(4))*stride, start=take(size)
    if (keep && tag===7) return bytes.subarray(start,start+size)
  }
  if (view.getUint8(take(1))!==10) throw Error('Expected a Sponge schematic.')
  text()
  return value(10,true,0)
}

const substitutions = {
  oak_planks:'oakPlanks', spruce_planks:'spruce', birch_planks:'birch', cherry_planks:'cherry',
  oak_log:'oakLog', stripped_oak_log:'strippedOak', stone_bricks:'stoneBrick', mossy_stone_bricks:'mossBrick',
  deepslate_bricks:'slateBrick', deepslate_tiles:'slateTile', bricks:'redBrick', terracotta:'clayTile',
  grass_block:'grass', hay_block:'hay', crafting_table:'craftingTable', furnace:'furnace',
  barrel:'barrel', bookshelf:'bookshelf', lantern:'lantern', soul_lantern:'aquaLamp', quartz_block:'quartz',
  copper_block:'copper', oxidized_copper:'patina', stripped_spruce_log:'strippedOak', spruce_log:'oakLog'
}
const directions = { east:[1,0],west:[-1,0],south:[0,1],north:[0,-1] }

function material (state) {
  const [id,properties=''] = state.replace(/^minecraft:/,'').split('[')
  if (['air','cave_air','void_air','water','lava'].includes(id)) return [null]
  if (/_door$|_trapdoor$|_carpet$|^potted_/.test(id)) return [null,undefined,true]
  if (id.endsWith('_stairs')) {
    const facing = properties.match(/facing=(east|west|north|south)/)?.[1] || 'south'
    return ['stair',stairRotation(...directions[facing]),true]
  }
  if (id.endsWith('_slab')) return [material(id.slice(0,-5))[0] || 'stone',undefined,true]
  if (/glass|ice/.test(id)) return [id.includes('ice') ? 'ice' : 'glass',undefined,id!=='glass' && id!=='ice']
  if (/_leaves$/.test(id)) return ['leaves',undefined,true]
  if (/_planks$/.test(id) && !substitutions[id]) return ['oakPlanks',undefined,true]
  if (/_log$/.test(id) && !substitutions[id]) return ['oakLog',undefined,true]
  if (/torch/.test(id)) return ['lantern',undefined,true]
  if (Object.hasOwn(substitutions,id)) return [substitutions[id],undefined,!!properties]
  if (Object.hasOwn(blocks,id)) return [id,undefined,!!properties]
  return ['stone',undefined,true]
}

export async function readSponge (file) {
  const root = parse(await unpack(file)), data = root.Schematic || root
  if (data.Version!==2 && data.Version!==3) throw Error('Expected a Sponge v2 or v3 .schem file.')
  const { Width:w, Height:h, Length:d } = data
  if (!(w>0 && w<=width && d>0 && d<=width && h>0 && h<=height)) throw Error('This schematic exceeds the 64 × 48 × 64 lot.')
  const palette = data.Blocks?.Palette || data.Palette, bytes = data.Blocks?.Data || data.BlockData
  if (!palette || !bytes) throw Error('The schematic has no block palette or data.')
  const names = new Map(Object.entries(palette).map(([state,id]) => [id,material(state)]))
  const rows = []
  let at=0, changed=0
  for (let y=0;y<h;y++) for (let z=0;z<d;z++) for (let x=0;x<w;x++) {
    let id=0
    for (let shift=0;;shift+=7) {
      if (at>=bytes.length || shift>28) throw Error('Invalid schematic block data.')
      const byte=bytes[at++]
      id |= (byte&127)<<shift
      if (byte<128) break
    }
    if (!names.has(id)) throw Error('The schematic refers to a missing palette entry.')
    const [name,turn,converted] = names.get(id)
    if (converted) changed++
    if (name) rows.push([x-Math.floor(w/2),y,z-Math.floor(d/2),name,turn])
  }
  if (at!==bytes.length) throw Error('The schematic contains extra block data.')
  return { name:file.name.replace(/\.schem$/i,''), blocks:rows, changed }
}
