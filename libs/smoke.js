import { cluster } from './firelight.js'

// Columns of smoke over what burns. Each stands for the flames within a few
// blocks and keeps sending up puffs until they are out. The last puffs then
// climb away. Drawn in boom-view.js, which places every puff by its number.
export const rises = 6500, mostSmoke = 14

export function makeSmoke () {
  const columns = new Map()
  let last = 0
  // `list` holds { p, n, seed, born, ended }, with times on the game's clock.
  function update (now,flames) {
    if (now<last) columns.clear()
    const part = Math.min(1,(now-last)/1500), near = cluster()
    last = now
    for (const { p } of flames.values()) near.add(...p,1)
    for (const { id,x,y,z,n } of near.list()) {
      const old = columns.get(id)
      if (!old || old.ended<now) {
        // A fire that comes back starts a new column beside the old one's end.
        if (old) columns.set(id+'/'+old.born,old)
        columns.set(id,{ p:[x,y,z],n,seed:Math.random()*100,born:now,ended:Infinity,seen:now })
        continue
      }
      old.seen = now
      // Slide along as the fire spreads.
      for (let i=0;i<3;i++) old.p[i] += ([x,y,z][i]-old.p[i])*part
      old.n += (n-old.n)*part
    }
    for (const [id,c] of columns) {
      // One flame dies as the next one catches, so wait a moment.
      if (now-c.seen>600) c.ended = Math.min(c.ended,c.seen)
      if (now-c.ended>rises) columns.delete(id)
    }
  }
  return { update,columns,near:eye => [...columns.values()].map(c => [Math.hypot(...c.p.map((v,i) => v-eye[i])),c])
    .filter(([d]) => d<110).sort((a,b) => a[0]-b[0]).slice(0,mostSmoke).reverse().map(([,c]) => c) }
}
