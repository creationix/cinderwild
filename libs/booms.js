// What an explosion looks like over time. Only its looks: craters, damage and
// thrown blocks are in blast.js.
export const mostBooms = 8, puffs = 44, sparks = 56
export const lasts = 3600
// Fire by default. Rock throws dust, and ice throws frost.
const looks = { fire:0, rock:1, ice:2, steam:2 }

export function makeBooms () {
  const list = []
  function add (p,r,now,style) {
    if (list.length>=mostBooms) list.shift()
    list.push({ p:p.map(v => v+.5),r,born:now,look:looks[style] ?? 0,seed:Math.random()*100 })
  }
  function update (now) {
    while (list.length && (now-list[0].born>lasts || now<list[0].born)) list.shift()
  }
  // How brightly each still lights the ground, from 1 down to 0.
  const light = (b,now) => b.look===1 ? 0 : Math.max(0,1-(now-b.born)/(b.look ? 500 : 1100))**2
  return { list,add,update,light,reset () { list.length = 0 } }
}
