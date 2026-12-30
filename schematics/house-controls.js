import { planHouse } from './model-client.js'
import { houseFields } from './house-plan.js'
import { houseSchematic, houseStyles } from './build-house.js'
import { layoutHouse } from './house-geometry.js'
import { floorMenu,rises } from './storeys.js'
import { modelChoices,selectRelease } from './lot-weights.js'

// Examples are prompts and seeds. Every view runs the same sampler.
export const houseExamples=[
  ['june','June · Cross-gabled cottage','one storey cottage with a steep cross gable and offset wing','slate'],
  ['bramble','Bramble · Twin ridges','wide two storey, clipped gable and a parallel annex','clay'],
  ['sky','Sky · Tall townhouse','long tall townhouse with a hip roof','jade'],
  ['fox','Fox · Steep gable','a cottage under a steep gabled roof, with a lower cross wing','slate'],
  ['43','Meadow · Thatched house','','straw'],
  ['hill','Hill · Long house','long simple gable with two floors and a steep pitch','clay'],
  ['leaf','Leaf · Low cottage','short low cottage with a simple ridge and a shallow pitch','jade'],
  ['sun','Sun · Hipped roof','hipped roof two floors with a parallel wing','straw']
]

const degrees=pitch=>Math.round(Math.atan(pitch)*180/Math.PI)+'°'

async function variation (a,sample) {
  // Vary the building, even when a very specific description fixes most
  // dimensions. Prefer a different roof plan, then a different entrance.
  const key=layout=>JSON.stringify(layout.plan)
  let other
  for (let i=1;i<=6;i++) {
    const b=await sample(a.seed.slice(0,77)+'-b'+i)
    if (key(a)!==key(b)) return b
    if (!other || b.entry.porch!==a.entry.porch || b.main.alongX!==a.main.alongX) other=b
  }
  return other
}

export function houseControls (show,fresh,start,generateVoxels) {
  const get=name=>document.getElementById('house-'+name)
  const form=get('form'), examplesMenu=get('example'), seed=get('seed')
  for (const [id,title] of houseExamples) examplesMenu.add(new Option(title,id))
  for (const [id,style] of Object.entries(houseStyles)) get('style').add(new Option(style.name,id))
  for (const pitch of houseFields.pitch) get('pitch').add(new Option(degrees(pitch),String(pitch)))
  const fields=['storeys','roof','wing','pitch']
  const settings=[...fields,'variation','style','compare','heights']
  const floorSizes=floorMenu(get('heights')), against=get('against')
  const otherSizes=floorMenu(against)
  const network=get('network'), ready=modelChoices(network)
  function choose (id) {
    const [value,,text,style]=houseExamples.find(row=>row[0]===id) || houseExamples[0]
    examplesMenu.value=value
    seed.value=value
    get('text').value=text
    for (const key of fields) get(key).value=''
    get('style').value=style
    get('variation').value='1'
  }
  async function build (task) {
    const prompt=get('text').value.trim(), style=get('style').value, compare=get('compare').value
    get('networks').hidden=compare!=='learned'
    const locks={}
    for (const key of fields) {
      const value=get(key).value
      if (value) locks[key]=key==='storeys' || key==='pitch' ? +value : value
    }
    const amount=+get('variation').value
    const heights=get('heights').value
    const sample=s=>planHouse(prompt,s,amount,locks,heights)
    seed.value=seed.value.trim() || fresh()
    const layout=await sample(seed.value)
    if (!task.current()) return
    const b=compare==='variation' ? await variation(layout,sample) : undefined
    if (!task.current()) return
    const { plan,main,words,entry }=layout
    floorSizes(undefined,plan.storeys)
    const draft=houseSchematic(layout,style)
    get('second').hidden=compare!=='heights'
    get('heights').labels[0].textContent=compare==='heights' ? 'A · Floor heights' : 'Floor heights'
    otherSizes(undefined,plan.storeys)
    against.options[0].textContent=heights==='fixed' ? 'Automatic · Varied floors' : 'Automatic · Even floors'
    const alternate=compare==='heights' && layoutHouse(plan,seed.value,against.value ||
      (heights==='fixed' ? 'varied' : 'fixed'))
    const other=b ? houseSchematic(b,style)
      : alternate ? houseSchematic(alternate,style)
      : compare==='structure' ? houseSchematic(layout,style,true) : null
    draft.levels=layout.levels
    draft.otherLevels=(alternate || b || layout).levels
    get('other').hidden=!b
    get('other').onclick=b ? ()=>{
      get('compare').value=''
      seed.value=b.seed
      generate()
    } : null
    get('dimensions').textContent=[
      plan.storeys===1 ? '1 storey' : plan.storeys+' storeys',
      rises(layout.levels).join(' / ')+' blocks per floor',
      (main.walls.right-main.walls.left+1)+' × '+(main.walls.front-main.walls.back+1)+' core',
      degrees(plan.pitch)+' '+plan.roof+' roof', plan.wing==='none' ? 'no wing' : plan.wing+' wing',
      entry.porch==='gable' ? 'gabled porch' : entry.porch
    ].join(' · ')
    const link=new URL(location.href)
    link.search=''
    link.searchParams.set('geometry',examplesMenu.value)
    link.searchParams.set('text',prompt)
    link.searchParams.set('seed',seed.value)
    for (const key of settings) link.searchParams.set(key,get(key).value)
    if (alternate && against.value) link.searchParams.set('againstHeights',against.value)
    if (compare==='learned' && network.value) link.searchParams.set('network',network.value)
    get('link').href=link
    get('link').hidden=false
    if (compare==='learned') {
      get('dimensions').textContent='Generating voxel details for this plan…'
      const options={family:'house',mode:'details',passes:16,temperature:.55,teacher:true,
        seed:seed.value,prompt,locks,variation:amount,style:style || 'slate',heights,network:network.value}
      generateVoxels([options],'original',message=>{ get('dimensions').textContent=message },'lot')
      return
    }
    const caption=prompt && !words.length ? 'No shape words recognized. Used the seed and controls.' :
      compare==='structure' ? 'Same geometry, with and without details.' :
      compare==='variation' ? 'Same description, different seeds. Save JSON exports A.' : 'Built from a roof plan using full blocks.'
    if (compare==='heights') {
      const left=rises(layout.levels).join(' / ')
      const right=rises(alternate.levels).join(' / ')
      show(draft,other.blocks,left,right,true,'Same plan and materials. Heights are in blocks, starting at the ground floor.')
    } else show(draft,other?.blocks,compare==='structure' ? 'Finished' : 'A',compare==='structure' ? 'Structure' : 'B',true,caption)
  }
  async function generate () {
    const task=start()
    try { await build(task) }
    catch (error) { task.fail(error) }
  }
  const gallery=get('gallery')
  function browse () {
    const cards=get('cards')
    if (!cards.childElementCount) for (const [id,title] of houseExamples) {
      const button=document.createElement('button'), image=new Image()
      const name=document.createElement('span'), shape=document.createElement('small')
      const [label,subtitle]=title.split(' · ')
      image.src=new URL('./houses/'+id+'.jpg',import.meta.url)
      image.alt=''
      name.textContent=label
      shape.textContent=subtitle
      button.type='button'
      button.append(image,name,shape)
      button.onclick=()=>{
        gallery.close()
        choose(id)
        get('compare').value=''
        generate()
        if (matchMedia('(max-width:720px)').matches) document.querySelector('.preview').scrollIntoView()
      }
      cards.append(button)
    }
    gallery.showModal()
  }
  get('browse').disabled=false
  get('browse').onclick=browse
  get('close').onclick=()=>gallery.close()
  choose()
  get('submit').disabled=false
  form.onsubmit=e=>{ e.preventDefault(); generate() }
  get('shuffle').onclick=()=>{ seed.value=fresh(); generate() }
  form.onchange=e=>{
    if (e.target===examplesMenu) choose(examplesMenu.value)
    if (e.target.tagName==='SELECT') generate()
  }
  return async query=>{
    choose(query.get('geometry'))
    floorSizes(query.get('heights') || 'fixed')
    otherSizes(query.get('againstHeights'))
    for (const key of ['text','seed']) if (query.has(key)) get(key).value=query.get(key).slice(0,get(key).maxLength)
    for (const key of settings) {
      if ([...get(key).options].some(o=>o.value===query.get(key))) get(key).value=query.get(key)
    }
    document.getElementById('geometry').open=true
    if (get('compare').value==='learned' && !selectRelease(network,await ready,query.get('network'))) {
      get('networks').hidden=false
      get('dimensions').textContent='That model is unavailable here. Choose another model to continue.'
      return
    }
    generate()
    if (query.get('geometry')==='gallery') browse()
  }
}
