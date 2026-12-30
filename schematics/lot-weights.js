// The normal game install contains the pilot and recorded comparisons.
// A training preview can also serve FP32 weights on demand. The URL
// selects a published identifier, never a script or a remote location.
export const shardSize=4*1024*1024

export function networkLabel (id) {
  const family=id.split('-')[0]
  if (family==='varied') return '397k · Varied floors'
  if (family==='neutral') return '397k · Varied, no cycle'
  return family.endsWith('v') ? family.slice(0,-1)+'M · Varied floors' : family+'M'
}

export function available (index) {
  return (index.live || []).map(({size,step,bytes,varied=false,cycle=true})=>{
    const small=size===3
    const key=small ? (cycle ? 'varied' : 'neutral') : size+(varied ? 'v' : '')
    const expected=small ? 1589016 : size*4000000
    if (typeof varied!=='boolean' || typeof cycle!=='boolean' || ![3,10,20,30].includes(size) ||
        (small ? !varied : !cycle) || !Number.isInteger(step) || !index.runs[key]?.includes(step) ||
        !Number.isInteger(bytes) || Math.abs(bytes-expected)>64000)
      throw Error('Unrecognized workshop model.')
    return {size,step,bytes,varied,cycle,id:key+'-'+step}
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
