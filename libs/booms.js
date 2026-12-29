// What an explosion looks like over time. Only its looks: craters, damage and
// thrown blocks are in blast.js.
export const mostBooms = 8, puffs = 44, sparks = 56
export const lasts = 3600
// Fire by default. Rock throws dust, and ice throws frost.
const looks = { fire:0, rock:1, ice:2, steam:2 }

export function makeBooms () {
  const list = []
  // A volcano's first blast is so big that it unfolds slowly, at a lower
  // `pace`. Small ones don't cut it short.
  function add (p,r,now,style,pace = 1) {
    if (list.length>=mostBooms) list.splice(Math.max(0,list.findIndex(b => b.pace===1)),1)
    list.push({ p:p.map(v => v+.5),r,born:now,look:looks[style] ?? 0,seed:Math.random()*100,pace })
  }
  function update (now) {
    for (let i=list.length;i--;) if ((now-list[i].born)*list[i].pace>lasts || now<list[i].born) list.splice(i,1)
  }
  // How brightly each still lights the ground, from 1 down to 0.
  const light = (b,now) => b.look===1 ? 0 : Math.max(0,1-(now-b.born)*b.pace/(b.look ? 500 : 1100))**2
  return { list,add,update,light,reset () { list.length = 0 } }
}
