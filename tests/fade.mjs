import assert from 'node:assert/strict'
import { makeFade, calm } from '../libs/hud.js'

const faded = makeFade(), gone = calm+700
let now = 5000
assert.equal(faded(now,'a',[0,9,0]),0,'it starts in sight')
assert.equal(faded(now+=calm,'a',[3,9,0]),0)
assert.equal(faded(now+=700,'a',[6,9,0]),1,'a few steps let it go')
assert.equal(faded(now+=50,'message',[6,9,0]),0,'a message brings it back')
assert.equal(faded(now+=calm-100,'message',[6,9,0]),0,'and it stays a while')
assert.equal(faded(now+=800,'message',[6,9,0]),1)
assert.equal(faded(now+=50,'message',[9.9,9,0]),1)
assert.equal(faded(now+=50,'message',[10.1,9,0]),0,'ten blocks on, it shows where you are')
for (let x=11;x<200;x+=2) assert.equal(faded(now+=500,'message',[x,9,0]),0,'it stays on the move')
assert.equal(faded(now+=gone,'message',[199,9,0]),1,'and goes once you stop')
assert.equal(faded(now+=50,'message',[199,30,0]),0,'climbing counts too')
assert.equal(faded(now+=gone,'message',[199,30,0],true),0,'danger keeps it')
console.log('The panel stays for messages, travel and danger, and fades at rest')
