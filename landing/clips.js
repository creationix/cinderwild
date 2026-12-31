// The clips load as they come into view and play only while they're there. With
// reduced motion or data saving on, their first pictures stay. A click pauses one.
;(() => {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches || navigator.connection?.saveData) return
  const play = v => { if (v.seen && !v.held) v.play().catch(() => {}) }
  const watch = new IntersectionObserver(entries => {
    for (const { target:v,isIntersecting } of entries) {
      v.seen = isIntersecting
      if (!v.seen) { v.pause(); continue }
      if (!v.src) v.src = innerWidth<700 && v.dataset.small || v.dataset.src
      play(v)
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
