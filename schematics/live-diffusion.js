import { modelWorker } from './model-client.js'

const get=id=>document.getElementById(id)
const field=id=>get('voxel-'+id)
const seconds=ms=>(ms/1000).toFixed(1)+'s'
const repairs=r=>r.repair && r.repair!=='off' ? r.rounds : 0

// A pass depends on the previous pass. Only independent seeds can run
// concurrently. Smaller devices queue the pair on one worker instead.
export function voxelRunner () {
  const threads=[modelWorker(),modelWorker()]
  const panel=get('run-meter'), bar=get('run-progress'), stop=get('run-stop')
  const stage=get('run-stage'), percent=get('run-percent'), clock=get('run-clock')
  let active,idle
  function release () { for (const worker of threads) worker.stop() }
  function clear () {
    const job=active
    active=undefined
    if (job) {
      clearInterval(job.timer)
      release()
      job.cancel()
    }
    panel.hidden=true
  }
  stop.onclick=clear
  async function run (requests,handlers,model='voxel') {
    clear()
    clearTimeout(idle)
    const pair=requests.length===2
    const workers=pair && !requests[0].weights && !requests[0].network && navigator.hardwareConcurrency>=4 ? 2 : 1
    const start=performance.now(), passes=requests[0].passes
    const budgets=requests.map(r=>r.passes*(r.candidates?.length || 1)+repairs(r)+
      (r.finishPasses || 0)*(r.compare==='finishes' ? 2 : 1))
    let total=budgets.reduce((sum,n)=>sum+n,0)
    const counts=[0,0], pictures=[[],[]], rates=[]
    let sampling, remaining='', nextPaint=0, leftReady=false
    panel.hidden=false
    panel.dataset.state='running'
    stop.hidden=false
    stage.textContent=repairs(requests[0]) ? 'Loading both models…' : model==='field' ?
      'Loading surface model…' : model==='lot' ? 'Loading full-lot model…' : 'Loading voxel model…'
    percent.textContent=''
    bar.removeAttribute('value')
    bar.removeAttribute('aria-valuetext')
    bar.max=total
    get('run-workers').textContent=workers===1 ? '1 worker' : '2 workers'
    function updateTime () { clock.textContent=seconds(performance.now()-start)+' elapsed'+remaining }
    updateTime()
    const job=active={ cancel:handlers.cancel,timer:setInterval(updateTime,120) }
    function progress (i,info) {
      if (active!==job) return
      if (info.split) {
        // One worker, two finishes. Keep the completed house on screen
        // while the next network fills the other half of the lot.
        leftReady=true
        pictures[0]=info.split.blocks
        handlers.preview(pictures,info.split.label)
        return
      }
      if (info.download) {
        const {name,loaded,bytes}=info.download
        // The roof may already be done. Keep its progress while loading a finish.
        if (!counts[i]) {
          bar.max=bytes
          bar.value=loaded
          percent.textContent=Math.floor(100*loaded/bytes)+'%'
        }
        remaining=''
        stage.textContent=loaded===bytes ? 'Preparing '+name+' model…' :
          'Loading '+name+' model · '+(loaded/1e6).toFixed(1)+' / '+(bytes/1e6).toFixed(1)+' MB'
        bar.setAttribute('aria-valuetext',stage.textContent)
        updateTime()
        return
      }
      // A tag search can find a complete match before its trial limit.
      if (model==='field' && info.passes<budgets[i]) {
        total-=budgets[i]-info.passes
        budgets[i]=info.passes
      }
      bar.max=total
      const now=performance.now()
      sampling??=now-info.elapsed
      counts[i]=info.step
      const done=counts[0]+counts[1]
      bar.value=done
      percent.textContent=Math.floor(100*done/total)+'%'
      const part=j=>counts[j]>requests[j].passes ? 'repair '+(counts[j]-requests[j].passes)+'/'+repairs(requests[j]) :
        counts[j]+'/'+requests[j].passes
      stage.textContent=pair ? 'A '+part(0)+' · B '+part(1) :
        info.round ? (info.seal ? 'Room check' : 'Repair '+info.round+' of '+repairs(requests[0])) :
        info.stage ? info.stage+' · '+done+' of '+total : 'Pass '+done+' of '+passes
      bar.setAttribute('aria-valuetext',stage.textContent)
      rates[i]=info.elapsed/info.step
      if (done>=4 && now-sampling>120) {
        const left=budgets.map((n,j)=>(n-counts[j])*(rates[j] || rates[i]))
        const estimate=workers===2 ? Math.max(...left) : left.reduce((a,b)=>a+b)
        remaining=estimate>=500 ? ' · ~'+Math.ceil(estimate/1000)+'s left' : ''
      }
      if (info.blocks) {
        pictures[leftReady ? 1 : i]=info.blocks
        if (now>=nextPaint) {
          nextPaint=now+100
          handlers.preview(pictures)
        }
      }
      updateTime()
    }
    try {
      const results=await Promise.all(requests.map(async (options,i)=>{
        const result=await threads[i%workers].run(model,options,info=>progress(i,info))
        pictures[i]=result.blocks
        return result
      }))
      if (active!==job) return
      const elapsed=performance.now()-sampling
      if (requests[0].candidates) {
        bar.max=bar.value=counts[0]
        percent.textContent='100%'
      }
      stage.textContent='Lighting the scene…'
      remaining=''
      await handlers.finish(results)
      if (active!==job) return
      active=undefined
      clearInterval(job.timer)
      panel.dataset.state='ready'
      const summary=pair && requests[1].passes!==passes ? passes+' vs '+requests[1].passes :
        (pair ? '2 × ' : results[0].tried>1 ? results[0].tried+' × ' : '')+passes
      const rounds=repairs(requests[0])
      stage.textContent='Ready · '+summary+' passes'+(rounds ? ' + '+rounds+(rounds===1 ? ' repair' : ' repairs') : '')+
        (requests[0].finishPasses ? ' + '+(requests[0].compare==='finishes' ? '2 × ' : '')+requests[0].finishPasses+' detail passes' : '')
      bar.setAttribute('aria-valuetext',stage.textContent)
      clock.textContent=seconds(performance.now()-start)+' total · '+seconds(elapsed)+' sampling'
      stop.hidden=true
      idle=setTimeout(release,90000)
      return results
    } catch (error) {
      if (active!==job) return
      clear()
      throw error
    }
  }
  return { run,clear }
}

export function liveControls (generate,fresh) {
  const form=field('form'), mode=field('mode'), compare=field('compare'), finish=field('finish')
  const seed=field('seed'), second=field('second'), temperature=field('temperature')
  const passes=field('passes'), passesB=field('passesB')
  const repair=field('repair'), rounds=field('rounds')
  for (const option of passes.options) passesB.add(new Option(option.text,option.value))
  passesB.value='128'
  const settingNames=['family','mode','seed','passes','temperature','repair','rounds','finish','compare','second','passesB']
  function update () {
    field('value').value=Number(temperature.value).toFixed(2)
    field('correction').hidden=repair.value==='off'
    field('round-count').value=rounds.value
    field('explain').textContent=repair.value==='rooms'
      ? 'The last pass separates indoor air from the street around a doorway.'
      : 'Each pass can add, remove or replace blocks. More passes can erase good details.'
    field('cosmetic').hidden=repair.value==='rooms'
    if (repair.value==='rooms') finish.value='raw'
    compare.querySelector('[value=repair]').disabled=repair.value==='off'
    compare.querySelector('[value=source]').disabled=mode.value==='whole'
    compare.querySelector('[value=raw]').disabled=finish.value==='raw'
    if (compare.selectedOptions[0].disabled) compare.value='none'
    field('pair').hidden=compare.value!=='seed'
    field('schedule').hidden=compare.value!=='passes'
    for (const option of passesB.options) option.disabled=option.value===passes.value
    if (passesB.value===passes.value) passesB.value=passes.value==='32' ? '128' : '32'
    second.required=!field('pair').hidden
    field('link').hidden=true
  }
  function run () {
    const pair=compare.value==='seed'
    seed.value=seed.value.trim() || fresh()
    if (pair) second.value=second.value.trim() || fresh()
    const options={ family:field('family').value,mode:mode.value,seed:seed.value,
      passes:Number(passes.value),temperature:Number(temperature.value),finish:finish.value,
      repair:repair.value,rounds:Number(rounds.value) }
    const link=new URL(location.href)
    link.search='?diffusion=live&grid=32'
    for (const id of settingNames) {
      if (id==='second' && !pair || id==='passesB' && compare.value!=='passes' ||
          id==='rounds' && repair.value==='off') continue
      link.searchParams.set(id,field(id).value)
    }
    field('link').href=link
    field('link').hidden=false
    const requests=[options]
    if (pair) requests.push({ ...options,seed:second.value,sourceSeed:seed.value })
    if (compare.value==='passes') requests.push({ ...options,passes:Number(passesB.value) })
    field('summary').textContent='Running on this device…'
    field('settings').disabled=true
    if (matchMedia('(max-width:720px)').matches) document.querySelector('.preview').scrollIntoView()
    generate(requests,compare.value,message=>{
      field('settings').disabled=false
      field('summary').textContent=message
    })
  }
  form.onsubmit=e=>{ e.preventDefault(); run() }
  form.oninput=update
  form.onchange=update
  field('shuffle').onclick=()=>{
    seed.value=fresh()
    if (compare.value==='seed') second.value=fresh()
    run()
  }
  field('run').disabled=false
  update()
  return query=>{
    // Old share links always included a finish. Preserve those exact runs.
    if (!query.has('repair') && (query.has('finish') || query.get('compare')==='raw')) repair.value='off'
    for (const id of settingNames) {
      if (!query.has(id)) continue
      const value=query.get(id), input=field(id)
      if (input instanceof HTMLSelectElement) {
        if ([...input.options].some(item=>item.value===value)) input.value=value
      } else if (input===seed || input===second) input.value=value.slice(0,80)
      else if (Number.isFinite(Number(value))) input.value=value
    }
    get('live-diffusion').open=true
    update()
    run()
  }
}
