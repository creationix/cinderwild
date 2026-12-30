import { blocks } from '../libs/blocks.js'
import { lands } from '../libs/lands.js'

export const format = 'cinderwild-schematic-1'
export const width = 64, height = 48
export const keyOf = (x,y,z) => ((y*width+z+width/2)*width+x+width/2)

export function readBlocks (rows, edits = false) {
  if (!Array.isArray(rows) || rows.length>width*width*height) throw Error('Expected a list of blocks.')
  return rows.map(row => {
    if (!Array.isArray(row)) throw Error('Each block needs x, y, z and a material.')
    const [x,y,z,name,turn = 24] = row
    if (![x,y,z].every(Number.isInteger) || x< -width/2 || x>=width/2 || z< -width/2 || z>=width/2 || y<0 || y>=height)
      throw Error('Block coordinates exceed the 64 × 48 × 64 lot.')
    if (!(edits && name===null) && (typeof name!=='string' || !Object.hasOwn(blocks,name)))
      throw Error('Unknown Cinderwild material: '+String(name).slice(0,60))
    if (!Number.isInteger(turn) || turn<0 || turn>24) throw Error('Invalid block rotation.')
    return turn===24 ? [x,y,z,name] : [x,y,z,name,turn]
  })
}

export function readSchematic (text) {
  const data = JSON.parse(text)
  if (data?.format!==format) throw Error('Expected a Cinderwild schematic JSON file.')
  const schematic={ name:label(data.name) || 'Imported schematic', blocks:readBlocks(data.blocks) }
  if (data.land==='underground' || lands.some(region=>region.id===data.land)) schematic.land=data.land
  const credit=typeof data.provenance?.credit==='string' ? data.provenance.credit.trim().slice(0,240) : ''
  const license=publicLink(data.provenance?.license)
  if (credit && license) {
    schematic.provenance={ credit,license,source:publicLink(data.provenance.source),
      changes:typeof data.provenance.changes==='string' ? data.provenance.changes.slice(0,240) : '' }
  }
  return schematic
}

export const label = value => typeof value==='string' ? value.trim().slice(0,80) : ''

function publicLink (value) {
  if (typeof value!=='string' || value.length>1024) return
  try {
    const url=new URL(value)
    if (url.protocol==='https:' || url.protocol==='http:') return url.href
  } catch {}
}
