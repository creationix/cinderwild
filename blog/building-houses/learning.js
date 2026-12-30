// The same per-house scores feed the tables in runs.md and this chart.
// A point is available only after every selected model was reviewed.
const heightRuns=[['10','Even · 10M'],['10v','Varied · 10M']]
const customRuns=[['varied','Plans · 397k'],['mixedv','Mix · 397k']]
const studies={
  heights:['floors',heightRuns,'Both models saw the same plans. Only one learned from varied heights. Here the test houses have varied floors.'],
  even:['plan',heightRuns,'Bring back the six-block storeys. Does learning from varied floors cost anything on these familiar heights?'],
  size:['floors',[['varied','397k'],['10v','10M'],['20v','20M'],['30v','30M']],
    'All four trained on the same sequence of houses with varied storeys. See how closely the three larger models track each other.'],
  custom:['custom',customRuns,'Test on invented houses. Both learned from varied heights. In the mix, Custom inventions replace half the plans.'],
  plans:['floors',customRuns,'Take those same two networks back to ordinary plans. Can the mix still follow the varied floors?']
}
const colors=['#ffc86e','#71f2dd','#efa4ef','#aec1ff']
const root=document.getElementById('learning')
const find=selector=>root.querySelector(selector)
const select=find('select'), slider=find('input'), plot=find('.plot')
const axis=find('.ticks'), chart=find('svg'), results=find('.results'), cursor=find('.cursor')
const y=value=>100*(.8-value)/.6

function show (data) {
  const [test,lines,note]=studies[select.value]
  const steps=Object.keys(data).map(Number).filter(k=>lines.every(([id])=>Number.isFinite(data[k][id]?.[test])))
  if (steps.length<2) return
  find('#study-note').textContent=note
  const x=i=>100*i/(steps.length-1)
  const previous=+find('output').dataset.step
  slider.max=steps.length-1
  slider.value=steps.includes(previous) ? steps.indexOf(previous) : +slider.max
  axis.replaceChildren()
  chart.replaceChildren()
  results.replaceChildren()
  cursor.replaceChildren()
  for (const [i,k] of steps.entries()) {
    const tick=document.createElement('span')
    tick.style.left=x(i)+'%'
    tick.textContent=k/1000+'k'
    axis.append(tick)
  }
  const update=lines.map(([id,label],i)=>{
    const color=colors[i]
    const line=document.createElementNS(chart.namespaceURI,'polyline')
    line.setAttribute('points',steps.map((k,j)=>[9*x(j),3*y(data[k][id][test])].join(',')).join(' '))
    line.setAttribute('stroke',color)
    if (i%2) line.setAttribute('stroke-dasharray','7 4')
    chart.append(line)
    const dot=document.createElement('b')
    dot.style.background=color
    cursor.append(dot)
    const link=document.createElement('a')
    const score=document.createElement('strong')
    link.style.color=score.style.color=color
    link.style.borderTopStyle=i%2 ? 'dashed' : 'solid'
    link.append(label,score)
    link.onmouseenter=link.onfocus=()=>{
      for (const path of chart.children) path.style.opacity=path===line ? 1 : .2
    }
    link.onmouseleave=link.onblur=()=>{
      for (const path of chart.children) path.style.opacity=1
    }
    results.append(link)
    return step=>{
      const value=data[step][id][test]
      dot.style.top=y(value)+'%'
      score.textContent=(100*value).toFixed(1)+'% ↗'
      const seed=test==='custom' ? 'hold-2' : 'lot-1'
      const against=lines[i ? i-1 : 1][0]
      link.href='/schematics/?'+new URLSearchParams({checkpoints:id,test,step,task:'details',seed,against})
    }
  })
  slider.oninput=()=>{
    const index=+slider.value, step=steps[index]
    find('output').dataset.step=step
    find('output').value=step.toLocaleString()
    slider.setAttribute('aria-valuetext',step.toLocaleString()+' updates')
    find('#study-link').href='?study='+select.value+'&step='+step+'#learning'
    cursor.style.left=x(index)+'%'
    for (const set of update) set(step)
  }
  plot.onclick=e=>{
    const rect=plot.getBoundingClientRect()
    slider.value=Math.round((e.clientX-rect.left)/rect.width*(steps.length-1))
    slider.oninput()
  }
  slider.oninput()
  root.hidden=false
}

try {
  const response=await fetch(new URL('./scores.json',import.meta.url))
  if (response.ok) {
    const data=await response.json()
    const query=new URLSearchParams(location.search)
    if (Object.hasOwn(studies,query.get('study'))) select.value=query.get('study')
    if (query.has('step')) find('output').dataset.step=query.get('step')
    select.onchange=()=>show(data)
    show(data)
    // The hash might have been resolved while this figure was hidden.
    if (location.hash==='#learning' && window.scrollY===0) root.scrollIntoView({behavior:'instant'})
  }
} catch {
  // A reader offline can still use the figures, text and run tables.
}
