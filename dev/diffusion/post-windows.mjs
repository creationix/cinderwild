// Share the window experiment with the same prediction and scores as the post.
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const [path]=process.argv.slice(2)
if (!path) throw Error('Usage: node dev/diffusion/post-windows.mjs <share.png>')
const svg=async name=>'data:image/svg+xml;base64,'+await readFile(new URL('../../'+name,import.meta.url),'base64')
const logo=await svg('icons/logo.svg')
const src=await svg('blog/moving-the-floor/floor-5.svg')
const scores=JSON.parse(await readFile(new URL('../../blog/building-houses/scores.json',import.meta.url)))[50000]
const pct=id=>(scores[id].floors*100).toFixed(1)+'%'
const {chromium}=await import(process.env.PLAYWRIGHT_CORE_MODULE || 'playwright-core')
const browser=await chromium.launch({channel:'chrome'})
try {
  const page=await browser.newPage({viewport:{width:1200,height:630}})
  await page.setContent(`<!doctype html>
 <meta charset=utf-8>
 <style>
  * {box-sizing:border-box}
  body { min-height:100vh; margin:0; padding:23px 42px 0; font:24px Lato,sans-serif; background:radial-gradient(75% 100% at 0 100%,#302048,transparent),radial-gradient(100% 90% at 100% 8%,#172b44,transparent),#100c2a; color:#fff8e9}
  header, footer, div, main {display:flex; justify-content:space-between; align-items:center}
  header {margin:0 23px; color:#d9d1f2; font-weight:700; font-size:24px}
  header b {font-weight:900;letter-spacing:2px; color:#ffd166; display:flex;align-items:center;gap:10px; font-size:22px}
  h1 {font-size:54px; font-weight:900;letter-spacing:-1.4px;line-height:1.04;margin:10px 22px 17px;text-align:center}
  h1 span {color:#ffd166}
  div { margin:0 31px 9px }
  div b { text-align:center; width:50%; font-size:28px; font-weight:800; color:#e9e4fb }
  .pair {display:block;width:1054px;margin:auto}
  main { font-weight:800;font-size:27px; margin:6px 36px 0 }
  main strong {font-size:38px;font-weight:900;letter-spacing:-.5px;color:#6ff2cf}
  footer {color:#c9bfdd; font:17px Lato; margin:10px 36px 0; padding-top:9px;border-top:1px solid #584c81}
 </style>
 <header><b><img src="${logo}" width="35" height="35"> CINDERWILD</b><span>10M parameters · 50,000 training updates</span></header>
 <h1>Why our model put windows <span>every six blocks</span></h1>
 <div><b>Trained on six-block storeys</b><b>Trained on varied heights</b></div>
 <img class="pair" src="${src}" width="1054" height="323">
 <main>Edit F1 on 384 unseen plans with varied heights <strong>${pct('10')} → ${pct('10v')}</strong></main>
 <footer><span>Lot 1 · Gold marks the floor. Blue is glass.</span><span>Plans adapted from © 3DBAG by tudelft3d and 3DGI · CC BY 4.0</span></footer>
 `)
  const fits=await page.evaluate(async()=>{
    await document.fonts.ready
    await Promise.all([...document.images].map(i=>i.decode()))
    return document.querySelector('footer').getBoundingClientRect().bottom<=innerHeight-20 &&
      document.documentElement.scrollWidth===innerWidth
  })
  assert.ok(fits,'Install Lato before rendering the share image')
  await page.screenshot({path})
} finally { await browser.close() }
