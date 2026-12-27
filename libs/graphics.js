// How much the picture may cost. `?graphics=` picks a level for one visit.
// Otherwise a small device starts on Classic and the rest on Beautiful.
export const levels = {
  classic: { glow:false, clouds:false, fires:false },
  beautiful: { glow:true, clouds:true, fires:true },
  cinematic: { glow:true, clouds:true, fires:true }
}

export function chosen (requested, saved, { tv, cores, memory }) {
  if (levels[requested]) return requested
  if (levels[saved]) return saved
  return tv || cores<=4 || memory<=4 ? 'classic' : 'beautiful'
}

let current
export function graphics () {
  if (current) return current
  let saved
  try { saved = localStorage.getItem('craft.graphics') } catch {}
  const level = chosen(new URLSearchParams(location.search).get('graphics'),saved,{
    tv:document.body.classList.contains('tv'), cores:navigator.hardwareConcurrency, memory:navigator.deviceMemory })
  return current = { level, ...levels[level] }
}
