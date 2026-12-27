// How much the picture may cost. `?graphics=` picks a level for one visit.
// Otherwise a small device or a headset starts on Classic and the rest on Beautiful.
export const levels = {
  classic: { glow:false, clouds:false, fires:false, far:0, plants:.3 },
  beautiful: { glow:true, clouds:true, fires:true, far:448, plants:.75 },
  cinematic: { glow:true, clouds:true, fires:true, far:896, plants:1 }
}

export function chosen (requested, saved, { tv, xr, cores, memory }) {
  if (levels[requested]) return requested
  if (levels[saved]) return saved
  return tv || xr || cores<=4 || memory<=4 ? 'classic' : 'beautiful'
}

let current
export function graphics () {
  if (current) return current
  let saved
  try { saved = localStorage.getItem('craft.graphics') } catch {}
  const level = chosen(new URLSearchParams(location.search).get('graphics'),saved,{
    tv:document.body.classList.contains('tv'), xr:location.pathname.startsWith('/xr/'), cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory })
  return current = { level, ...levels[level] }
}
