// The shape of a tornado, shared by the funnel's shader and what flies in it.
export const tall = 62
// It reaches down out of the cloud, and thins to a rope as it dies.
const falling = 3500, dying = 4500
const last = new WeakMap()
export function funnel (weather,now) {
  const { twister } = weather
  let f = last.get(weather)
  if (twister) {
    if (f?.twister!==twister) last.set(weather,f = { twister,p:twister.p })
    f.p = twister.p
    f.gone = undefined
  } else if (!f) return
  else if (now-(f.gone ??= now)>=dying) return void last.delete(weather)
  const grow = Math.min(1,Math.max(0,(now-f.twister.born)/falling))
  return { p:f.p, grow:grow*(2-grow), fade:f.gone===undefined ? 1 : 1-(now-f.gone)/dying }
}
// How far the middle sways from its foot at `h`, from 0 at the ground to 1.
export const sway = (h,t) => [
  (Math.sin(t*.62+h*3.6)*4.2+Math.sin(t*1.7-h*8.)*.9)*h*(1.25-h*.6),
  (Math.cos(t*.47+h*3.1)*4.2+Math.cos(t*1.4-h*7.)*.9)*h*(1.25-h*.6)]
export const radius = h => 1.9+5.6*h+7*h**3
export const shape = `
const float tall = ${tall}.;
vec2 sway (float h, float t) {
  return vec2(sin(t*.62+h*3.6)*4.2+sin(t*1.7-h*8.)*.9,cos(t*.47+h*3.1)*4.2+cos(t*1.4-h*7.)*.9)*h*(1.25-h*.6);
}
float radius (float h) { return 1.9+5.6*h+7.*h*h*h; }`
