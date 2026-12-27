// Fire warms what is near it. Only the closest few count, so no surface ever
// adds up more than `most` lights however much is burning.
export const most = 4

export const firelight = `
uniform highp vec4 fires[${most}];
vec3 warmth (highp vec3 at, vec3 normal) {
  float sum = 0.;
  for (int i=0;i<${most};i++) {
    if (fires[i].w <= 0.) break;
    highp vec3 way = fires[i].xyz-at;
    float far = length(way);
    float near = max(0.,1.-far/fires[i].w);
    sum += near*near*(.35+.65*max(0.,dot(normal,way)/(far+.001)));
  }
  return vec3(1.,.56,.22)*min(1.25,sum*1.5);
}`

// Lava lights what is around it. One light stands for each few blocks of it,
// and they are only counted again now and then.
let counted, version, due = 0, pools = []
function glowing (liquids,now) {
  if (!liquids || counted===liquids && (version===liquids.version || now<due && now>due-900)) return pools
  counted = liquids
  version = liquids.version
  due = now+400
  const near = new Map()
  for (const { x,y,z,type,level } of liquids.cells.values()) {
    if (type!=='lava' || liquids.get(x,y+1,z)?.type==='lava') continue
    const id = (x>>2)+','+(y>>2)+','+(z>>2)
    if (!near.has(id)) near.set(id,[0,0,0,0])
    const sum = near.get(id)
    sum[0] += x*level; sum[1] += y*level; sum[2] += z*level; sum[3] += level
  }
  pools = [...near.values()].map(([x,y,z,n])=>[x/n+.5,y/n+1.1,z/n+.5,4.5+Math.min(6,n/14)])
  return pools
}

// `list` holds x, y, z and reach for each light, nearest first, from the eye.
export function gatherFires (game,avatar,eye,now,list) {
  const found = []
  function add (x,y,z,reach) {
    const far = Math.hypot(x-eye[0],y-eye[1],z-eye[2])
    if (far<reach+42) found.push([far-reach,x-eye[0],y-eye[1],z-eye[2],reach*(.94+.06*Math.sin(now*.013+x+z*3))])
  }
  function person (p,heat,torch) {
    if (!p) return
    const [x,y,z] = p.feet
    if (heat) add(x,y+1,z,9+9*heat)
    if (torch) add(x+Math.sin(p.yaw)*.45-Math.cos(p.yaw)*.5,y+2.1,z+Math.cos(p.yaw)*.45+Math.sin(p.yaw)*.5,8.5)
  }
  person(avatar,game.heat,game.gear?.torch)
  if (game.coop) for (const p of game.coop.players.values()) person(p,p.comet,p.torch)
  // An explosion lights up everything around it for a second.
  for (const b of game.booms?.list ?? []) {
    const glow = game.booms.light(b,now)
    if (glow>.02) add(b.p[0],b.p[1]+1.5,b.p[2],(10+b.r*5)*glow)
  }
  for (const { p } of game.flames.values()) add(p[0]+.5,p[1]+.6,p[2]+.5,6)
  for (const { p,due } of game.charges) if (due!==Infinity) add(p[0]+.5,p[1]+1.1,p[2]+.5,5)
  for (const l of glowing(game.liquids,now)) add(...l)
  found.sort((a,b) => a[0]-b[0])
  list.fill(0)
  found.slice(0,most).forEach((f,i) => list.set(f.slice(1),i*4))
  return list
}
