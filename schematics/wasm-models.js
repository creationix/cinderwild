// Only these wrappers know the WebAssembly memory layouts.
// The same entry points are used in browser workers and the PyTorch checks.
export async function planNetwork (wasm,model) {
  const { instance }=await WebAssembly.instantiate(wasm)
  const nn=instance.exports
  const n=model.vocabulary.length+model.sizes.reduce((sum,count)=>sum+count+1,0)
  const m=model.sizes.reduce((sum,count)=>sum+count,0)
  if (n>256 || m>256 || model.layers.length!==3) throw Error('Unsupported plan network.')
  const weights=new Float64Array(nn.memory.buffer,nn.weights(),nn.capacity())
  let pos=0
  for (const [i,layer] of model.layers.entries()) {
    const inputs=i===0 ? n : 96, outputs=i===2 ? m : 96
    if (layer.bias.length!==outputs || layer.weights.length!==outputs ||
        layer.weights.some(row=>row.length!==inputs)) throw Error('Invalid plan weights.')
    weights.set(layer.bias,pos)
    pos+=outputs
    for (let j=0;j<inputs;j++) for (const row of layer.weights) weights[pos++]=row[j]
  }
  const features=new Float64Array(nn.memory.buffer,nn.features(),n)
  return input=>{
    if (input.length!==n) throw Error('Invalid plan input.')
    features.set(input)
    // Both conditioned and unconditioned predictions must survive the next call.
    return new Float64Array(nn.memory.buffer,nn.predict(n,m),m).slice()
  }
}

export const voxelNetwork=(wasm,model)=>gridNetwork(wasm,model,'cinderwild-voxel-1',7)
export const repairNetwork=(wasm,model)=>gridNetwork(wasm,model,'cinderwild-repair-1',9)

async function spatialNetwork (wasm,model,format) {
  const { instance }=await WebAssembly.instantiate(wasm,{ math:{ exp:Math.exp } })
  const nn=instance.exports
  if (model.byteLength<8) throw Error('Incomplete voxel weights.')
  const length=new DataView(model.buffer,model.byteOffset,model.byteLength).getUint32(0,true)
  if (length>65536 || length+4>model.byteLength) throw Error('Incomplete voxel weights.')
  const meta=JSON.parse(new TextDecoder().decode(model.subarray(4,4+length)))
  if (meta.format!==format) throw Error('Unsupported model format.')
  if (nn.configure) {
    if (![1,2,3,10,20,30].includes(meta.architecture) || !nn.configure(meta.architecture))
      throw Error('Unknown full-lot architecture.')
  }
  if (length+4+nn.weightBytes()!==model.byteLength) throw Error('Incomplete voxel weights.')
  const extra=nn.weights()+nn.weightBytes()-nn.memory.buffer.byteLength
  if (extra>0) nn.memory.grow(Math.ceil(extra/65536))
  const buffer=nn.memory.buffer
  new Uint8Array(buffer,nn.weights(),nn.weightBytes()).set(model.subarray(4+length))
  return { nn,buffer,meta }
}

export async function fieldNetwork (wasm,model) {
  const { nn,buffer,meta }=await spatialNetwork(wasm,model,'cinderwild-surface-1')
  if (meta.side!==24 || meta.tags.length!==12) throw Error('Unsupported roof field.')
  const input=new Float32Array(buffer,nn.input(),24*24*4)
  const condition=new Float32Array(buffer,nn.condition(),24)
  function predict () {
    const p=nn.predict()
    if (!p) throw Error('Could not predict building surfaces.')
    return new Float32Array(buffer,p,input.length)
  }
  return { meta,input,condition,predict }
}

export async function lotNetwork (wasm,model) {
  const { nn,buffer,meta }=await spatialNetwork(wasm,model,'cinderwild-lot-1')
  if (meta.shape.join()!=='48,64,64' || meta.families.join()!=='cottage,roundhouse,stilt,house' ||
      meta.materials.length!==12) throw Error('Unsupported full-lot model.')
  const tokens=new Uint8Array(buffer,nn.tokens(),48*64*64)
  const hint=new Uint8Array(buffer,nn.hint(),tokens.length)
  function predict (family) {
    const p=nn.predict(family)
    if (!p) throw Error('Invalid full-lot input.')
    return new Float32Array(buffer,p,tokens.length*12)
  }
  return { meta,tokens,hint,predict,bytes:buffer.byteLength }
}

async function gridNetwork (wasm,model,format,classes) {
  const { nn,buffer,meta }=await spatialNetwork(wasm,model,format)
  if (meta.shape.join()!=='24,32,32' || meta.families.join()!=='cottage,roundhouse,stilt' || meta.materials.length!==7)
    throw Error('Unsupported voxel network.')
  const tokens=new Uint8Array(buffer,nn.tokens(),24*32*32)
  function predict (family) {
    const ptr=nn.predict(family)
    if (!ptr) throw Error('Invalid voxel input.')
    return new Float32Array(buffer,ptr,tokens.length*classes)
  }
  return { meta,tokens,predict }
}
