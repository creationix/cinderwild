import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import { lastSeed, worldSeed, openLayout, beginnings } from '../libs/world-seed.js'
import { lands } from '../libs/lands.js'
import { cities } from '../libs/cities.js'
import terrain from '../libs/chunk-data.js'

globalThis.crypto ??= webcrypto
globalThis.localStorage = {getItem:k=>localStorage[k],setItem:(k,v)=>{localStorage[k]=v}}
globalThis.location = {hash:''}
globalThis.history = {replaceState:(_,title,query)=>{location.search=query}}
const open = query => worldSeed(new URLSearchParams(query))
const seed = open('')
assert.match(seed,/^[a-f0-9]{8}$/)
assert.equal(open(location.search),seed)
assert.equal(open(''),seed)
const next = open('new&view=5')
assert.notEqual(next,seed)
assert.equal(location.search,'?view=5&seed='+next)
assert.equal(open('coop=friend'),undefined)
assert.notEqual(open('coop=new'),next)
assert.equal(lastSeed(),next)
// New worlds start at home, in any land that has one, or in the land picked. A
// world keeps the layout it was made with.
const start = (seed,shared) => { const n = openLayout(seed,shared)-5-2*lands.length; return lands[n] ?? cities[Math.floor(n/lands.length)-1] }
assert.ok(beginnings.includes(start(next,false)) && start(next,true)===start(next,false))
for (const land of beginnings) {
  const seed = open('new&land='+land.id)
  assert.equal(start(seed,false),land)
  for (let n=0;n<5*lands.length;n++) assert.equal(terrain('q7',5+2*lands.length+n).home.id,(lands[n] ?? cities[Math.floor(n/lands.length)-1]).id)
  assert.equal(terrain(seed,openLayout(seed,false)).home.id,land.id)
}
assert.ok(!location.search.includes('land'),'a reload keeps the world')
assert.ok(beginnings.includes(start(open('new&land=nowhere'),false)))
localStorage.setItem('craft.layout.["brooks",false]','4')
assert.equal(openLayout('brooks',false),4)
localStorage.setItem('craft.layout.["river",false]','3')
assert.equal(openLayout('river',false),3)
localStorage.setItem('craft.layout.["spread",false]','2')
assert.equal(openLayout('spread',false),true)
assert.equal(openLayout('ancient',false),false)
assert.equal(open('seed=craft'),'craft')
assert.equal(open(''),'craft')
console.log('New seeds, reload, continue, explicit seeds and guest isolation passed')
