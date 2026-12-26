const isHeadset = browser => /OculusBrowser|Quest|PicoBrowser|Wolvic|Viveport|Firefox Reality/i.test(browser.userAgent)

// A headset plays in VR unless the player chose its window. Everything else
// plays on its screen unless they chose VR: Chrome on Android offers immersive
// VR on any phone or tablet, but it only works inside a Cardboard viewer.
export function wantsVR (browser, choice) {
  return choice ? choice==='on' : isHeadset(browser)
}

// Use the headset hint while the browser checks its connected devices.
// A definitive capability result takes precedence over the browser name.
export function detectVR (browser, change) {
  const xr = browser.xr
  change(Boolean(isHeadset(browser) && xr?.requestSession))
  if (xr?.requestSession && xr.isSessionSupported) {
    const check = async () => {
      try { change(await xr.isSessionSupported('immersive-vr')) }
      catch { change(false) }
    }
    xr.addEventListener?.('devicechange',check)
    return check()
  }
}

export function requestVR () {
  return navigator.xr.requestSession('immersive-vr', {
    requiredFeatures:['local-floor'], optionalFeatures:['bounded-floor']
  })
}
