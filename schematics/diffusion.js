import { format, readBlocks } from './format.js'
import { finishRoof } from './finish-roof.js'

export async function diffusionExplorer () {
  const response=await fetch(new URL('./diffusion-settings.json',import.meta.url))
  if (!response.ok) throw Error('Diffusion settings are unavailable.')
  const { format:kind,settings,palette,reference,builds }=await response.json()
  if (kind!=='cinderwild-diffusion-explorer-1') throw Error('Unsupported diffusion settings.')
  function blocks (packed) {
    const bytes=Uint8Array.from(atob(packed),letter=>letter.charCodeAt(0)), view=new DataView(bytes.buffer)
    const rows=[]
    for (let at=0;at<bytes.length;at+=4) {
      const value=view.getUint32(at,true)
      rows.push([(value&31)-16,(value>>10)&31,((value>>5)&31)-16,palette[(value>>15)&127],(value>>22)&31])
    }
    return readBlocks(rows)
  }
  function get (mode,family,seed,weirdness,finish) {
    const entry=builds[[mode,family,seed,weirdness].join('/')]
    if (!entry) throw Error('This diffusion setting is unavailable.')
    const raw=blocks(entry.voxels)
    const result=finishRoof(raw,finish,x=>mode==='wing' && x<2,family)
    const name=settings.labels[settings.families.indexOf(family)]
    return { draft:{ format,name,blocks:result.blocks }, raw, changed:result.changed,
      source:entry.source ? blocks(reference[entry.source]) : undefined, temperature:settings.temperatures[weirdness] }
  }
  return { settings,get }
}
