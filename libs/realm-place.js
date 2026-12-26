// The glowing forest lies in the same world, two million blocks east, so
// saves, shared games and deaths all work there as they do at home. A lake
// and the ground it leads to share their other coordinates.
export const realmX = 1<<21
const half = 1<<19
export const inRealm = x => Math.abs(x-realmX)<half
export const across = x => realmX+Math.max(1-half,Math.min(half-1,x))
