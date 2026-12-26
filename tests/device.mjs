import assert from 'node:assert/strict'
import { detectVR, wantsVR } from '../app/device.js'

const states = []
const record = state => states.push(state)
const xr = {requestSession () {}, isSessionSupported:async mode => mode==='immersive-vr'}
await detectVR({userAgent:'iPad'},record)
await detectVR({userAgent:'OculusBrowser',xr},record)
await detectVR({userAgent:'Desktop',xr},record)
xr.isSessionSupported = async () => false
await detectVR({userAgent:'Wolvic',xr},record)
xr.isSessionSupported = async () => { throw Error('Unavailable') }
await detectVR({userAgent:'PicoBrowser',xr},record)
assert.deepEqual(states,[false,true,true,false,true,true,false,true,false])
const quest = {userAgent:'OculusBrowser'}, phone = {userAgent:'Mozilla/5.0 (Linux; Android 10; K) Chrome/143.0.0.0 Mobile'}
assert.deepEqual([quest,phone].map(browser => [null,'on','off'].map(choice => wantsVR(browser,choice))),
  [[true,true,false],[false,true,false]])
console.log('Headset hints, connected VR and screen fallback passed')
