// What a player sees between running out of hearts and waking up.
export const dying = 3000
const causes = {
  fall:'You fell too far', blast:'Caught in the blast', burn:'You burned up', drown:'You ran out of air',
  crush:'Crushed by rubble', guardian:'The guardian beat you', mob:'The monsters got you'
}
const names = { ember:'ember beetle', streak:'streak beetle' }

// The words are for the player, so they name what did it, where they will
// wake and that nothing is lost.
export function farewell ({ cause, by }, town) {
  const name = names[by || cause] || by || cause
  return [causes[cause] || (/^[aeiou]/.test(name) ? 'An ' : 'A ')+name+' got you',
    (town ? 'Waking up in '+town : 'Waking up at home')+' · You keep everything']
}

// How far a body has fallen over, from standing at 0 to lying at 1. It
// bounces once, so it lands with some weight.
export function topple (ms) {
  const t = Math.max(0,ms)/520
  return t<1 ? t*t : 1-.09*Math.max(0,Math.sin(Math.PI*Math.min(1,(t-1)*2.4)))
}
