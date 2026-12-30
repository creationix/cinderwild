// Measure the *visible* planes after fitting, at two blocks per map cell.
// Prefer agreement with the requested words. No building style or
// footprint is a target, and this score is never used as a person's vote.
export function shapeMatch ({volumes,used},words) {
  const heights=new Uint8Array(used.length)
  let count=0,total=0,flat=0,steep=0,hip=0,jumps=0
  let left=24,right=0,back=24,front=0
  for (let i=0;i<used.length;i++) {
    if (!used[i]) continue
    const x=i%24,z=Math.floor(i/24)
    let top,level=0
    for (const v of volumes) {
      const y=v.roof(2*x-23,2*z-23)
      if (y>level) { top=v;level=y }
    }
    if (!top) continue
    heights[i]=level
    if (x && heights[i-1] && Math.abs(level-heights[i-1])>=5) jumps++
    if (z && heights[i-24] && Math.abs(level-heights[i-24])>=5) jumps++
    left=Math.min(left,x);right=Math.max(right,x)
    back=Math.min(back,z);front=Math.max(front,z)
    count++
    total+=level
    if (top.shape==='flat') flat++
    if (top.pitch>.65) steep++
    if (top.shape==='hip') hip++
  }
  if (!count) throw Error('No visible roof.')
  const w=right-left+1,d=front-back+1
  const fill=count/(w*d), aspect=Math.min(w,d)/Math.max(w,d)
  const height=total/(2*count)
  // The same cutoffs used to tag the real roof maps, except that
  // "hipped" now requires a fitted hip, not just four slope directions.
  const limits={
    compact:[105-count,105],sprawling:[count-210,210],
    narrow:[.47-aspect,.4],broad:[aspect-.78,.4],
    simple:[fill-.96,.25],irregular:[.8-fill,.25],
    low:[5-height,5],tall:[height-9,6],
    flat:[flat/count-.85,.85],steep:[steep/count-.6,.6],
    tiered:[jumps/Math.sqrt(count)-.65,.65],hipped:[hip/count-.05,.5]
  }
  const matched=[]
  let fit=0
  for (const word of words) {
    const [margin,scale]=limits[word]
    if (margin>=0) matched.push(word)
    fit+=Math.min(1,Math.max(-1,margin/scale))
  }
  // The number of satisfied words takes priority over the tie-break.
  return {matched,score:matched.length+.4*fit/Math.max(1,words.length)}
}
