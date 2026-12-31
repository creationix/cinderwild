// Two game minutes per real second. Both eyes use the same clock sample.
export const dayLength = 720000
// The moon takes 28 days to go round, falling a little further behind the
// sun each day. A new moon rides beside the sun and a full moon is opposite
// it. A new world's first midnight has a full moon.
export const month = 28
// The start may run past 24 hours: its whole days set the moon's age.
// The color of air full of snow, dust or ash by day, then what each does to
// the light.
const airs = { snow:[.80,.84,.92,1.15,1.2,1.28],dust:[.80,.56,.33,1.12,.94,.72],ash:[.33,.27,.29,.94,.84,.82] }
// Where being underground begins to show, and where it is complete, by height.
// `rock` shades the ground itself, near the surface. `dusk` takes the sky's light
// out of the air and off the water. Lamps count by day from the end of `rock`.
export const depths = { rock:[8,3],dusk:[2,-14] }
// The air for an eye at height `y`. Down in the ground the day's bright haze and
// its weather give way to a dim blue dusk, just light enough to show outlines.
// `roof` is 0 in a hole that is open to the sky and 1 under the ground.
const gloomy = [.085,.10,.18]
// The lairs have an air of their own, and a little more of it.
export const haunts = { hollow:[.10,.035,.045],court:[.11,.03,.085] }
export function airAt (day,y,roof = 1) {
  const deep = day.realm ? 0 : roof*Math.max(0,Math.min(1,(depths.dusk[0]-y)/(depths.dusk[0]-depths.dusk[1]))), up = 1-deep
  if (!deep) return day
  return { ...day,deep,fog:(day.haunted ?? gloomy).map((n,i) => day.fog[i]*up+n*deep),ember:Array.from(day.ember,n => n*up),damp:day.damp*up,thick:(day.thick || 0)*up+(day.haunted ? .004*deep : 0) }
}
// Eyes open slowly in the dark and close quickly in the light. `deep` is how far
// underground they are, from 0 to 1. Lamps don't count, or the whole screen
// would change with every step. `see` does to a color what the shaders do.
const widest = 1.2
export function makeEyes () {
  let wide = 0, last = -Infinity
  return {
    update (now,deep) {
      const goal = widest*deep, seconds = Math.max(0,now-last)/1000
      last = now
      wide += (goal-wide)*(1-Math.exp(-seconds/(goal>wide ? 1.6 : .45)))
      return wide
    },
    see:color => color.map(n => n*(1+wide)/(1+wide*Math.max(...color)))
  }
}
export function makeDay (start = 8) {
  let epoch
  const sun = new Float32Array(3)
  const tint = new Float32Array(3)
  const fog = new Float32Array(3)
  // The light a low sun throws along the ground.
  const ember = new Float32Array(3)
  const moonAt = new Float32Array(3)
  let mood, moodAt = 0
  const sky = { sun, tint, fog, ember, moonAt, update }
  // The realm keeps one long night of its own while the clock runs on.
  // `gloom` is how far clouds cover the sky and `flash` how lightning lights it.
  // `green` is the cast of a sky with a tornado in it. `dust` is how much
  // snow, dust and ash there is in the air.
  function update (now, hostHour, realm = false, gloom = 0, flash = 0, green = 0, dust) {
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
    // The glow starts well before sunset and lasts until the light has gone.
    const low = Math.max(0,1-Math.abs(sun[1]-.05)/.55)
    const dusk = low*low*(3-2*low)
    tint[0] = .33+.67*light+.22*dusk
    tint[1] = .36+.64*light+.01*dusk
    tint[2] = .62+.38*light-.09*dusk
    fog[0] = .075+.565*light+.17*dusk
    fog[1] = .06+.69*light-.08*dusk
    fog[2] = .19+.77*light+.02*dusk
    sky.gloom = realm ? 0 : gloom
    // Mist gathers at both ends of the day and under rain.
    sky.damp = realm ? .5 : Math.min(1,.12+.62*dusk+.22*(1-light)+.4*gloom)
    const warm = realm ? 0 : dusk*(1-gloom)
    ember.set([.54*warm,.25*warm,-.29*light*warm])
    if (!realm) {
      mood = undefined
      const grey = [.29-.07*green,.24+.16*green,.45-.21*green], bolt = [.80,.66,.94], cast = [.86,1.03,.81]
      for (let i=0;i<3;i++) {
        tint[i] = tint[i]*(1-.5*gloom)*(1+(cast[i]-1)*green)+.56*bolt[i]*flash
        fog[i] += ((.03+(i===1 ? .05*green : 0)+grey[i]*light)-fog[i])*gloom*.9
        if (dust) for (const k in airs) {
          const part = dust[k]*(1-green)
          fog[i] += (airs[k][i]*(.12+.88*light)-fog[i])*part*.85
          tint[i] *= 1+(airs[k][i+3]-1)*part
        }
        fog[i] += (bolt[i]-fog[i])*.5*flash
      }
      return
    }
    sky.night = true
    sun.set([.35,-.8,.25])
    moonAt.set([-.42,.8,.43])
    // Each land there has a cast of its own. Cross a border and it shifts slowly.
    const goal = realm.tint ? realm : { tint:[.55,.68,.92],fog:[.09,.12,.27] }
    const part = mood ? 1-Math.exp(-Math.max(0,now-moodAt)/1400) : 1
    mood ??= { tint:[0,0,0],fog:[0,0,0] }
    moodAt = now
    for (const k of ['tint','fog']) for (let i=0;i<3;i++) mood[k][i] += (goal[k][i]-mood[k][i])*part
    tint.set(mood.tint)
    fog.set(mood.fog)
  }
  return sky
}
