// The clips load as they come into view and play only while they're there. With
// reduced motion or data saving on, their first pictures stay. A click pauses one.
;(() => {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches || navigator.connection?.saveData) return
  const play = v => { if (v.seen && !v.held) v.play().catch(() => {}) }
  // Fetched whole, because Safari plays a video from an address only if the
  // server can send parts of it.
  async function load (v) {
    if (v.asked) return
    v.asked = true
    try {
      const file = await fetch(innerWidth<700 && v.dataset.small || v.dataset.src)
      if (!file.ok) return
      v.src = URL.createObjectURL(await file.blob())
      play(v)
    } catch { v.asked = false }
  }
  const watch = new IntersectionObserver(entries => {
    for (const { target:v,isIntersecting } of entries) {
      v.seen = isIntersecting
      if (!v.seen) v.pause()
      else if (v.src) play(v)
      else load(v)
    }
  },{ rootMargin:'120px' })
  function start () {
    for (const v of document.querySelectorAll('video[data-src]')) {
      watch.observe(v)
      v.onclick = () => {
        v.held = !v.paused
        if (v.held) v.pause()
        else play(v)
      }
    }
  }
  if (document.readyState==='complete') start()
  else addEventListener('load',start)
})()
