import { houseExamples } from './house-controls.js'
import { houseStyles } from './build-house.js'
import { shapeWords as tags,surfaceTags } from './field-sampler.js'
import { regions,regionalOptions } from './regions.js'
import { modelChoices,selectRelease } from './lot-weights.js'
import { floors } from './field-layout.js'
import { heightControls } from './storeys.js'

const tiered='irregular tiered hipped'
const picks=['78','103','25','66','56','101']
const variedPicks=['hip-532','hip-47','hip-664','hip-513','hip-880','hip-1267']
export const fieldExamples=[
  ['7','Stepped ridges','sprawling steep irregular','slate'],
  [picks[0],'Tiered hip roofs',tiered,''],
  ['6','High courtyard','broad hipped','clay'],
  ['1','Little workshop','compact steep','clay'],
  ['10','Garden terraces','steep hipped','jade'],
  ['15','Low rambling inn','sprawling steep irregular','straw'],
  ['4','Tall townhouse','narrow tall','slate'],
  ['11','Low pavilion','low broad irregular','jade']
]
const byId=id=>document.getElementById(id)

export function generationControls (model,generate,fresh) {
  const field=model==='field'
  const get=id=>byId(model+'-'+id)
  const form=get('form'), seed=get('seed'), example=get('example'), prompt=get('prompt')
  const style=get('style'), passes=get('passes'), comparison=get('compare'), second=get('second')
  const examples=field ? fieldExamples : houseExamples
  const strength=get(field ? 'guidance' : 'temperature')
  const finish=['temperature','protect','sampler','air']
  const fields=['seed','prompt','style','passes','compare','second','heights','stairs',...finish,...(
    field ? ['guidance','land','roofs','tall','detail'] : ['family','mode'])]
  const land=get('land')
  const search=get('search')
  const network=get('network'),other=get('against-network')
  const finishModels=()=>field && ['learned','finishes'].includes(comparison.value)
  let releases=[],autoPick=true
  const menus=field ? [network,other] : [network,byId('vote-network')]
  const ready=modelChoices(...menus).then(list=>{
    releases=list
    if (field) comparison.querySelector('[value=finishes]').disabled=!list.length
    updateWeights()
  })
  function updateWeights () {
    const dual=field && comparison.value==='finishes'
    get('networks').hidden=!releases.length || field && !finishModels()
    // Keep plan generation on its own checkpoint. For an invented shell,
    // prefer the model trained on inventions at the same update count.
    if (field && autoPick) {
      const plans=releases.find(m=>m.recommended)
      const mix=releases.find(m=>m.stream==='invent-varied-v1' && m.step===plans?.step)
      if (plans && mix) {
        network.value=dual ? plans.id : mix.id
        other.value=dual ? mix.id : plans.id
      }
    }
    const file=releases.find(m=>m.id===network.value)
    let bytes=file?.bytes || 0
    if (field) {
      get('vote').textContent=dual ? 'Vote blind on fresh voxel finishes' : 'Vote on new designs'
      network.labels[0].textContent=dual ? 'Left model' : 'Voxel finish model'
      other.parentElement.hidden=!dual
      if (dual) {
        if (other.value===network.value) {
          const choices=releases.filter(m=>m.id!==network.value)
          const match=choices.find(m=>m.step===file?.step && m.size===file?.size)
          other.value=(match || choices.find(m=>m.recommended) || choices.find(m=>m.size===file?.size) || choices[0])?.id || ''
        }
        for (const item of other.options) item.disabled=item.value===network.value
        bytes+=releases.find(m=>m.id===other.value)?.bytes || 0
      }
    }
    get('download').textContent=bytes ? 'FP32 moving average · '+(bytes/1e6).toFixed(1)+' MB on first use. Runs on this device.' :
      'The pilot is included with the workshop.'
    if (field) return
    get('info').hidden=!!file || !!weightId
    get('model').hidden=!!file
    byId('lot-vote').textContent=file ? 'Vote on this model’s finishes' : 'Vote on pilot voxel details'
    byId('lot-vote').hidden=!!weightId
  }
  const local=field && new Option('Local suggestion','local')
  if (field) {
    for (const [id,region] of Object.entries(regions)) {
      land.add(new Option(region.name,id))
      byId('vote-land').add(new Option(region.name,id))
    }
    land.add(new Option('Original workshop lot',''))
    example.add(local)
  }
  const localModel=()=>get('roofs').value==='local' ? regions[land.value]?.roofs || 'survey' : get('roofs').value
  let weightId,manualBias=false
  const sizes=heightControls(get,field)
  let storeyCount,against,priorSampler
  if (!field) {
    const file=get('file'), reset=get('reset'), info=get('model'), initial=info.textContent
    file.onchange=()=>{
      weightId=file.files[0] ? crypto.randomUUID() : undefined
      if (weightId) network.value=''
      updateWeights()
      reset.hidden=!weightId
      info.textContent=weightId ? file.files[0].name+' · Local model. Links are off while using a file.' : initial
      get('summary').textContent=''
    }
    reset.onclick=()=>{
      file.value=''
      file.onchange()
      update()
    }
  }
  for (const [id,title] of examples) example.add(new Option(title,id))
  example.add(new Option('Custom',''))
  for (const [id,p] of Object.entries(houseStyles)) style.add(new Option(p.name,id))
  const counts=Array.from(byId('voxel-passes').options,item=>+item.value)
  const lotCounts=[1,4,8,12,...counts.filter(n=>n>8)]
  for (const n of field ? counts : lotCounts) passes.add(new Option(n,n))
  passes.value=field ? '32' : '16'
  if (field) {
    for (const n of lotCounts) get('detail').add(new Option(n,n))
    get('detail').value='16'
    for (const item of byId('lot-sampler').options) get('sampler').add(new Option(item.text,item.value))
  }
  function choose (id) {
    if (field && id==='local' && land.value) {
      seed.value=seed.value.trim() || fresh()
      const options=regionalOptions(land.value,seed.value)
      example.value='local'
      prompt.value=options.prompt
      get('tall').checked=options.building==='hall'
      style.value=second.value=''
      return
    }
    const selected=examples.find(row=>row[0]===id)
    if (!selected) return
    example.value=seed.value=selected[0]
    prompt.value=selected[2]
    style.value=field && land.value ? '' : selected[3]
    second.value=''
  }
  const buttons=[]
  function update () {
    comparison.querySelector('[value=heights]').disabled=!field && get('mode').value==='whole'
    if (!field) comparison.querySelector('[value=revision]').disabled=+passes.value<4
    if (comparison.selectedOptions[0].disabled) comparison.value='none'
    updateWeights()
    get('access').hidden=!get('protect').checked || (field ? !finishModels() : get('mode').value!=='details')
    get('value').value=Number(strength.value).toFixed(field ? 1 : 2)
    if (field) {
      get('rate').hidden=true
      get('finish').hidden=!finishModels()
      get('heat').value=Number(get('temperature').value).toFixed(2)
      get('bias').value=Number(get('air').value).toFixed(1)
      const words=surfaceTags(prompt.value,tags)
      const region=regions[land.value], roofs=localModel()
      local.hidden=local.disabled=!region
      const visit=get('visit')
      visit.hidden=!region
      if (region) {
        visit.textContent=land.value==='underground' ? 'Fly through an underground city ↗' : 'Fly through a village in this land ↗'
        visit.href='/fly/?village='+land.value
      }
      get('hall').hidden=region?.form!=='house'
      storeyCount=floors[!get('hall').hidden && get('tall').checked ? 'hall' : region?.form || 'survey']
      style.options[0].text=region ? 'Local materials' : 'Let the seed choose'
      get('local').textContent=(region ? region.hint : 'Unrestricted survey roofs')+' · '+
        {survey:'Original surveys',guild:'Historic mix',historic:'Older towns'}[roofs]
      const training=comparison.querySelector('[value=training]')
      training.textContent=roofs==='survey' ? 'Older towns roof model' : 'Original roof model'
      comparison.querySelector('[value=builder]').textContent=region ? 'Original builder on this map' : 'Village builder on this map'
      get('match').hidden=!words.length || ['seed','training'].includes(comparison.value)
      get('limit').hidden=search.value!=='64'
      for (const button of buttons) button.setAttribute('aria-pressed',String(words.includes(button.textContent)))
      const strip=get('picks')
      strip.hidden=words.join(' ')!==tiered
      const seeds=!region && roofs==='survey' && passes.value==='32' && +strength.value===1.5 &&
        get('heights').value==='varied' ? variedPicks : picks
      for (const [i,button] of strip.querySelectorAll('button').entries()) {
        button.textContent=button.value=seeds[i]
        button.setAttribute('aria-label','Try seed '+seeds[i])
        button.setAttribute('aria-pressed',String(button.value===seed.value))
      }
    } else {
      const mode=get('mode').value
      const sampler=get('sampler'),revision=comparison.value==='revision'
      const note=get('revision')
      if (revision) {
        if (!sampler.disabled) priorSampler=sampler.value
        sampler.value='revise'
        const rounds=Math.floor(+passes.value/4)
        note.textContent='One run. The right side stops at pass '+(+passes.value-rounds)+
          '. The left spends the last '+rounds+(rounds===1 ? ' pass' : ' passes')+' reconsidering uncertain blocks.'
      } else if (sampler.disabled) sampler.value=priorSampler
      note.hidden=!revision
      sampler.disabled=revision
      if (!manualBias) get('air').value=mode==='details' ? '1.4' : '1'
      get('bias').value=Number(get('air').value).toFixed(1)
      get('kind').hidden=mode!=='whole'
      get('shape').hidden=mode==='whole'
      get('guard').hidden=mode!=='details'
      const source=comparison.querySelector('[value=source]')
      source.textContent=mode==='details' ? 'Bare structure' : 'Original house'
      source.disabled=mode==='whole'
      comparison.querySelector('[value=original]').disabled=mode!=='details'
      if (comparison.selectedOptions[0].disabled) comparison.value='none'
    }
    against=sizes.update(comparison.value,storeyCount)
    get('pair').hidden=comparison.value!=='seed'
    get('link').hidden=true
  }
  if (field) for (const tag of tags) {
    const button=document.createElement('button')
    button.type='button'
    button.textContent=tag
    button.onclick=()=>{
      const words=surfaceTags(prompt.value,tags)
      if (words.includes(tag)) {
        prompt.value=prompt.value.replace(/[a-z]+/gi,word=>surfaceTags(word,[tag]).length ? '' : word).trim()
      } else {
        prompt.value=(prompt.value.trim()+' '+tag).trim().slice(0,prompt.maxLength)
      }
      example.value=''
      update()
    }
    buttons.push(button)
    get('tags').append(button)
  }
  if (field) for (let i=0;i<picks.length;i++) {
    const button=document.createElement('button')
    button.type='button'
    button.onclick=()=>{
      example.value=button.value===picks[0] ? button.value : ''
      seed.value=button.value
      update()
      run()
    }
    get('picks').append(button)
  }
  function run (shuffle=false) {
    seed.value=seed.value.trim() || fresh()
    const compare=comparison.value
    if (compare==='seed') second.value=second.value.trim() || fresh()
    const link=new URL(location.pathname,location.origin)
    link.search=field ? '?invent='+encodeURIComponent(example.value || 'free') : '?diffusion=live&grid=64'
    const mode=field ? 'whole' : get('mode').value
    const options={seed:seed.value,style:style.value,passes:+passes.value,compare}
    if (!get('access').hidden && get('stairs').checked) options.stairs=true
    if (field || mode!=='whole') options.prompt=prompt.value.trim()
    if (field) {
      options.land=land.value
      options.heights=get('heights').value
      options.roofs=localModel()
      options.building=!get('hall').hidden && get('tall').checked ? 'hall' : regions[land.value]?.form || 'survey'
      options.guidance=+strength.value
      if (!get('match').hidden && +search.value>1) {
        link.searchParams.set('search',search.value)
        if (shuffle) options.candidates=[options.seed,...Array.from({length:+search.value-1},fresh)]
      }
      if (finishModels()) Object.assign(options,{
        finishPasses:+get('detail').value,temperature:+get('temperature').value,protect:get('protect').checked,
        sampler:get('sampler').value,airBias:+get('air').value
      })
    }
    else {
      Object.assign(options,{mode,temperature:+strength.value,protect:get('protect').checked,
        heights:mode==='whole' ? undefined : get('heights').value,
        sampler:get('sampler').value,airBias:+get('air').value,
        family:mode==='whole' ? get('family').value : 'house',teacher:compare==='original'})
      if (weightId) Object.assign(options,{weightId,weights:get('file').files[0]})
    }
    for (const name of fields) {
      if (name==='second' && compare!=='seed' || name==='prompt' && !field && mode==='whole' ||
        name==='stairs' && !options.stairs ||
        name==='family' && mode!=='whole' || !field && name==='protect' && mode!=='details' ||
        field && !finishModels() && (name==='detail' || finish.includes(name)) ||
        name==='heights' && !field && mode==='whole') continue
      if (name==='tall' && get('hall').hidden) continue
      link.searchParams.set(name,get(name).type==='checkbox' ? String(+get(name).checked) : get(name).value)
    }
    sizes.save(link,compare)
    get('link').hidden=!!weightId
    const requests=[options]
    if (compare==='finishes') {
      options.againstNetwork=other.value
      link.searchParams.set('againstNetwork',other.value || 'pilot')
    }
    if (compare==='finishes' || network.value && (!field || finishModels())) {
      options.network=network.value
      link.searchParams.set('network',network.value || 'pilot')
    }
    get('link').href=link
    if (compare==='seed') requests.push({...options,seed:second.value,sourceSeed:seed.value})
    if (compare==='heights') {
      // A field only needs one roof draw. Voxel details need a new pass
      // through the network for each shell, with the same sampling seed.
      if (field) options.againstHeights=against
      else requests.push({...options,heights:against})
    }
    if (compare==='training') requests.push({...options,roofs:options.roofs==='survey' ? 'historic' : 'survey'})
    get('summary').textContent='Generating on this device…'
    get('settings').disabled=true
    if (matchMedia('(max-width:720px)').matches) document.querySelector('.preview').scrollIntoView()
    generate(requests,compare,(message,chosenSeed,levels)=>{
      get('settings').disabled=false
      if (!field && levels) {
        storeyCount=levels.length-1
        sizes.update(compare,storeyCount)
      }
      if (options.candidates && chosenSeed) {
        seed.value=chosenSeed
        update()
        link.searchParams.set('seed',chosenSeed)
        get('link').href=link
        get('link').hidden=false
      }
      get('summary').textContent=message
    },model)
  }
  form.onsubmit=event=>{event.preventDefault(); run()}
  form.oninput=event=>{
    // The change handler records a manual choice before refreshing the pair.
    if (event.target===network || event.target===other) return
    if (!field && event.target===get('air')) manualBias=true
    if ([prompt,seed].includes(event.target)) {
      example.value=''
      storeyCount=undefined
    }
    update()
  }
  form.onchange=event=>{
    if (event.target===network || event.target===other) autoPick=false
    if (!field && event.target===network && weightId) {
      get('file').value=''
      get('file').onchange()
    }
    if (field && event.target===land) {
      get('tall').checked=false
      style.value=''
      if (land.value && example.value) choose('local')
      if (!land.value && example.value==='local') example.value=''
      update()
      run()
      return
    }
    if (event.target===example) choose(example.value)
    update()
    if (event.target===example && example.value) run()
  }
  get('shuffle').onclick=()=>{
    seed.value=fresh()
    if (field && example.value==='local' && search.value==='1') choose('local')
    else example.value=''
    second.value=''
    update()
    run(true)
  }
  choose(field ? examples[0][0] : 'bramble')
  get('run').disabled=false
  update()
  return async query=>{
    const preset=field ? query.get('invent') : query.get('seed')
    // An empty Custom session has no past sample to reproduce.
    const replay=query.has('seed') || field && preset && preset!=='free'
    const regional=field && Object.hasOwn(regions,query.get('land'))
    sizes.read(query,replay && !regional ? 'fixed' : 'varied')
    manualBias=query.has('air')
    if (field) {
      // Existing shared seeds reproduce the original model and palette.
      const id=query.get('land')
      land.value=Object.hasOwn(regions,id) ? id : ''
      if (['4','64'].includes(query.get('search'))) search.value=query.get('search')
      if (!land.value) choose(examples[0][0])
    }
    if (preset) choose(preset)
    for (const key of fields) {
      if (!query.has(key)) continue
      const input=get(key), value=query.get(key)
      if (input instanceof HTMLSelectElement) {
        if ([...input.options].some(o=>o.value===value)) input.value=value
      } else if (input.type==='checkbox') input.checked=value!=='0'
      else if (input.type==='range') { if (Number.isFinite(+value)) input.value=value }
      else input.value=value.slice(0,input.maxLength)
    }
    if (field && land.value && !query.has('prompt') && !examples.some(row=>row[0]===preset)) {
      const options=regionalOptions(land.value,seed.value)
      example.value='local'
      prompt.value=options.prompt
      if (!query.has('tall')) get('tall').checked=options.building==='hall'
      style.value=query.has('style') ? style.value : ''
    }
    if (example.value!=='local' && (field && preset==='free' ||
        !examples.some(row=>row[0]===seed.value && row[2]===prompt.value))) example.value=''
    byId(field ? 'invent' : 'live-diffusion').open=true
    if (!field || finishModels()) {
      await ready
      const dual=comparison.value==='finishes'
      if (query.has('network') || query.has('againstNetwork') || replay && !dual) autoPick=false
      if ((query.has('network') || replay && !dual) && !selectRelease(network,releases,query.get('network')) ||
          dual && (!releases.length || query.has('againstNetwork') && !selectRelease(other,releases,query.get('againstNetwork')))) {
        get('summary').textContent='That checkpoint is unavailable here. Choose another model'+(field ? '.' : ' or import an FP32 file.')
        return
      }
      if (dual && query.has('againstNetwork') && query.has('network') && network.value===other.value) {
        get('summary').textContent='Choose two different models to compare.'
        update()
        return
      }
    }
    update()
    run()
  }
}
