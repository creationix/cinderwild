import { layoutHouse } from './house-geometry.js'

// Keep a warm worker for short planning requests. Voxel runs are longer and
// cancellable independently, even when a pass is currently executing in wasm.
export function modelWorker () {
  let worker,sequence=0
  const pending=new Map()
  function stop (error=new DOMException('Generation stopped.','AbortError')) {
    worker?.terminate()
    worker=undefined
    for (const { reject } of pending.values()) reject(error)
    pending.clear()
  }
  function start () {
    const thread=new Worker(new URL('./model-worker.js',import.meta.url),{ type:'module',name:'Cinderwild diffusion' })
    thread.onerror=()=>{ if (worker===thread) stop(Error('Generation worker could not start. Reload the workshop and try again.')) }
    thread.onmessageerror=()=>{ if (worker===thread) stop(Error('Could not read the generated building.')) }
    thread.onmessage=({ data:{ id,progress,error,result } })=>{
      const task=pending.get(id)
      if (!task) return
      if (progress) return task.progress?.(progress)
      pending.delete(id)
      if (error) task.reject(Error(error))
      else task.resolve(result)
    }
    return thread
  }
  function run (type,options,progress) {
    return new Promise((resolve,reject)=>{
      worker??=start()
      const id=++sequence
      worker.postMessage({ id,type,options })
      pending.set(id,{ resolve,reject,progress })
    })
  }
  return { run,stop }
}

const planner=modelWorker()
export async function planHouse (prompt,seed,variation,locks,heights) {
  const { plan,words }=await planner.run('house',{ prompt,seed,variation,locks })
  return { ...layoutHouse(plan,seed,heights),words }
}
export const planLandmark=(prompt,seed,variation)=>planner.run('description',{ prompt,seed,variation })
