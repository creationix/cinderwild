// Two game minutes per real second. Both eyes use the same clock sample.
export const dayLength = 720000
// The moon takes 28 days to go round, falling a little further behind the
// sun each day. A new moon rides beside the sun and a full moon is opposite
// it. A new world's first midnight has a full moon.
export const month = 28
// The start may run past 24 hours: its whole days set the moon's age.
export function makeDay (start = 8) {
  let epoch
  const sun = new Float32Array(3)
  const tint = new Float32Array(3)
  const fog = new Float32Array(3)
  const moonAt = new Float32Array(3)
  const sky = { sun, tint, fog, moonAt, update }
  // The realm keeps one long night of its own while the clock runs on.
  // `gloom` is how far clouds cover the sky and `flash` how lightning lights it.
  // `green` is the cast of a sky with a tornado in it.
  function update (now, hostHour, realm = false, gloom = 0, flash = 0, green = 0) {
    sky.realm = realm
    epoch ??= now
    // A host sends its whole clock, so guests see the same moon.
    const time = (hostHour ?? start + (now - epoch)*24/dayLength) % (24*month)
    const hour = time % 24
    sky.time = time
    sky.hour = hour
    // 0 is new, a half is full.
    sky.moon = (time/24+month/2-1) % month / month
    sky.night = hour < 6 || hour >= 18
    const angle = (hour-6)*Math.PI/12
    sun[0] = Math.cos(angle)*.8
    sun[1] = Math.sin(angle)
    sun[2] = Math.cos(angle)*.6
    const lag = angle-2*Math.PI*sky.moon
    moonAt[0] = Math.cos(lag)*.8
    moonAt[1] = Math.sin(lag)
    moonAt[2] = Math.cos(lag)*.6
    const t = Math.min(1, Math.max(0, (sun[1]+.26)/.52))
    const light = t*t*(3-2*t)
    const dusk = 4*light*(1-light)
    tint[0] = .24+.76*light+.29*dusk
    tint[1] = .32+.68*light-.07*dusk
    tint[2] = .52+.48*light-.20*dusk
    fog[0] = .045+.695*light+.56*dusk
    fog[1] = .074+.766*light+.04*dusk
    fog[2] = .17+.75*light-.19*dusk
    sky.gloom = realm ? 0 : gloom
    if (!realm) {
      const grey = [.33-.13*green,.37+.09*green,.43-.21*green], cast = [.8,1.06,.76]
      for (let i=0;i<3;i++) {
        tint[i] = tint[i]*(1-.5*gloom)*(1+(cast[i]-1)*green)+.45*flash
        fog[i] += ((.03+(i===1 ? .05*green : 0)+grey[i]*light)-fog[i])*gloom*.9
        fog[i] += (.8-fog[i])*.5*flash
      }
      return
    }
    sky.night = true
    sun.set([.35,-.8,.25])
    moonAt.set([-.42,.8,.43])
    tint.set([.55,.68,.92])
    fog.set([.09,.12,.27])
  }
  return sky
}
