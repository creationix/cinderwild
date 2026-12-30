// The normal game install contains the pilot and recorded comparisons.
// A training preview can also serve FP32 weights on demand. The URL
// selects a published identifier, never a script or a remote location.
export const shardSize=4*1024*1024

let catalog
export function liveModels () {
  return catalog??=fetch(new URL('./checkpoints/index.json',import.meta.url)).then(response=>response.json())
    .then(available).catch(()=>[])
}

export async function modelChoices (...menus) {
  const models=await liveModels()
  for (const {id,step,recommended} of models) {
    const name=networkLabel(id)+' · '+step.toLocaleString()+' updates'
    for (const menu of menus) {
      menu.add(new Option(name,id))
      if (recommended) menu.value=id
    }
  }
  return models
}

// Links to a particular generation made before model selection existed
// used the bundled pilot. Only an explicit "latest" follows a moving run.
export function selectRelease (menu,models,id) {
  if (!id || id==='pilot') {
    menu.value=''
    return true
  }
  const choice=id==='latest' ? models.at(-1)?.id : id
  if (!models.some(m=>m.id===choice)) return false
  menu.value=choice
  return true
}

export function networkLabel (id) {
  const family=id.split('-')[0]
  if (family==='mixedv') return '397k · Custom roofs and varied floors'
  if (family==='varied') return '397k · Varied floors'
  if (family==='neutral') return '397k · Varied, no cycle'
  return family.endsWith('v') ? family.slice(0,-1)+'M · Varied floors' : family+'M'
}

export function available (index) {
  return (index.live || []).map(({size,step,bytes,varied=false,cycle=true,inventions=false})=>{
    const small=size===3
    const key=inventions ? 'mixedv' : small ? (cycle ? 'varied' : 'neutral') : size+(varied ? 'v' : '')
    const expected=small ? 1589016 : size*4000000
    if (typeof varied!=='boolean' || typeof cycle!=='boolean' || ![3,10,20,30].includes(size) ||
        typeof inventions!=='boolean' || inventions && (!small || !cycle) ||
        (small ? !varied : !cycle) || !Number.isInteger(step) || !index.runs[key]?.includes(step) ||
        !Number.isInteger(bytes) || Math.abs(bytes-expected)>64000)
      throw Error('Unrecognized workshop model.')
    const id=key+'-'+step
    const stream=inventions ? 'invent-varied-v1' : varied ? 'fresh-varied-v1' : 'fresh-cinderwild-v1'
    return {size,step,bytes,varied,cycle,id,stream,recommended:id===index.recommended}
  })
}

export async function downloadWeights ({id,size,bytes},progress) {
  const weights=new Uint8Array(bytes)
  let loaded=0
  const announce=()=>progress({download:{size,name:size===3 ? '397k' : size+'M',loaded,bytes}})
  announce()
  for (let i=0;loaded<bytes;i++) {
    const response=await fetch(new URL('./weights/'+id+'/'+i+'.bin',import.meta.url))
    if (!response.ok) throw Error('Model download failed. Check your connection and try again.')
    const shard=new Uint8Array(await response.arrayBuffer())
    if (shard.length!==Math.min(shardSize,bytes-loaded)) throw Error('Incomplete model download. Please retry.')
    weights.set(shard,loaded)
    loaded+=shard.length
    announce()
  }
  return weights
}
