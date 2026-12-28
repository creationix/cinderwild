import { materials } from './materials.js'
import { guardians } from './quest-book.js'
import { slack } from './gear.js'

// One row per guardian. The Star Eater changes shell with its health.
// Every guardian leaps at the player as well as making its own attack.
const shells = ['Fire','Dodge','Pickaxe','Fire','Water','','Dodge','Fire','Water']
const patterns = [['roots','slam'],['wave','slam'],['slam','beam'],['beam','slam'],['ring','slam'],
  ['roots','slam','wave','beam','ring'],['wave','slam'],['beam','slam','roots'],['ring','slam','beam','wave']]
// How close each comes to the player, and how far it roams from its lair.
const range = [[3.2,5],[3.6,5.5],[3.2,5],[3.6,5],[3.4,5],[3.8,6],[4.6,6.5],[4.6,6.5],[4.6,6.5]]
// From its second stage on, a guardian has a move of its own. It gives a long
// warning and something to do about it, and leaves the guardian worn out.
const signs = { 0:'cage',3:'freeze',6:'gale' }
// What to do about each, before and after Fire has done its part.
const advice = {
  cage:['Use Fire on the roots to get out','Run through the gap!'],
  freeze:['Use Fire on the floor to melt a safe spot','Stand where the ice melted!'],
  gale:['Fly against the wind, away from the lightning']
}
const signTime = 4200, windSpeed = 5, patchSize = 1.9
export function encounter (game,sound,send) {
  const gear=game.gear
  const api={tick,attack,shot,reset,blocks,trail:[],roots:[]}
  let now=0, calm=0, beat=0, blows=0, begin, rush, lead, next, ready, exposed, sealed, hit, stage, round, cooldown, feet, at, from, to, side=1, give=1
  function reset () {
    api.active=api.warn=false
    api.leap=api.dive=api.progress=0
    api.spot=api.pattern=null
    exposed=sealed=hit=ready=cooldown=next=calm=beat=blows=0
    round=-1
    clear()
  }
  reset()
  function clear () {
    api.roots.length=0
    api.patch=api.wind=api.safe=api.call=null
  }
  // Roots stand in the way of the one player they grew around.
  function blocks (x,y,z) {
    return api.roots.some(r=>r[0]===x && r[2]===z && y>=r[1] && y<r[1]+3)
  }
  function advise (step) {
    // The page shows the call large, in the middle of things.
    api.call=api.tip=advice[api.pattern][step]
    gear.notice(api.tip,now)
  }
  // Mark where a guardian's own move lands, and which way is safe.
  function sign (pattern,px,pz,pos) {
    advise(0)
    const dx=px-at[0], dz=pz-at[2], d=Math.hypot(dx,dz) || 1
    if (pattern==='gale') {
      // It blows across the roost, toward where the lightning will strike.
      api.aim=Math.atan2(pos[0]-px,pos[2]-pz)+side*.6
      const u=Math.sin(api.aim), v=Math.cos(api.aim)
      api.wind=[u*windSpeed,0,v*windSpeed]
      api.safe=[px-u*5,pos[1],pz-v*5]
      return [px+u*5,pz+v*5]
    }
    if (pattern==='freeze') return [pos[0],pos[2]]
    const x=Math.floor(feet[0]), z=Math.floor(feet[2])
    for (let i=0;i<24;i++) {
      const root=[x+Math.round(3*Math.sin(i*Math.PI/12)),pos[1],z+Math.round(3*Math.cos(i*Math.PI/12))]
      if (!blocks(...root)) api.roots.push(root)
    }
    api.safe=[x+dx/d*5,pos[1],z+dz/d*5]
    return [x,z]
  }
  // Fire burns a gap in the roots, or melts a patch of the frozen floor.
  function counter ({ origin:[x,y,z] },[u,v,w]) {
    const flat=Math.hypot(u,w) || 1
    if (api.pattern==='freeze') {
      const reach=Math.min(2.5,v<0 ? (y-at[1])*flat/-v : 2.5)
      api.patch=[x-.5+u/flat*reach,at[1],z-.5+w/flat*reach]
    } else {
      const facing=r=>((r[0]+.5-x)*u+(r[2]+.5-z)*w)/flat
      const near=api.roots.reduce((a,b)=>facing(b)>facing(a) ? b : a)
      api.roots=api.roots.filter(r=>Math.hypot(r[0]-near[0],r[2]-near[2])>1.6)
    }
    sound('fire')
    advise(1)
  }
  // Move toward a point by at most one step.
  function glide (x,z,step) {
    const dx=x-at[0], dz=z-at[2], d=Math.hypot(dx,dz)
    if (d>.01) api.face=Math.atan2(dx,dz)
    const t=d>step ? step/d : 1
    at[0]+=dx*t
    at[2]+=dz*t
  }
  function tick (pos,state,player,time) {
    const dt=Math.min(.1,Math.max(0,(time-now)/1000))
    now=time
    feet=player
    const id=api.id=state.wins
    api.hp=state.hp
    if (!pos) {
      api.p=at=null
      api.active=false
      return
    }
    if (!at || api.home?.some((n,i)=>n!==pos[i])) {
      at=[...pos]
      api.trail.length=0
    }
    api.home=pos
    api.p=at
    const aloft=id>5, [near,leash]=range[id]
    const tail=api.trail[0]
    if (!tail || Math.hypot(at[0]-tail[0],at[2]-tail[2])>.55) {
      api.trail.unshift([at[0],at[1],at[2]])
      api.trail.length=Math.min(api.trail.length,16)
    }
    // Stay within reach of the lair, so the arena holds the fight.
    const within=(x,z,r=leash)=>{
      const dx=x-pos[0], dz=z-pos[2], d=Math.hypot(dx,dz)
      return d>r ? [pos[0]+dx*r/d,pos[2]+dz*r/d] : [x,z]
    }
    const px=feet[0]-.5, pz=feet[2]-.5
    if (!gear.survival || Math.hypot(px-pos[0],pz-pos[2])>(aloft ? 26 : 14) || Math.abs(feet[1]-pos[1]-1)>(aloft ? 6 : 5)) {
      // A fall from the arena is a way out: nothing can be dodged from down there.
      // At rest it paces its lair, or circles its roost.
      if (api.active) reset()
      const a=now*(aloft ? .0007 : .0004), w=aloft ? 4.5 : 1.6
      glide(pos[0]+w*Math.sin(a),pos[2]+w*Math.cos(a),6*dt)
      return
    }
    const full=guardians[id][4]
    const phase=id===5 || signs[id] ? Math.max(0,Math.min(2,Math.floor(3*(full-state.hp)/full))) : 0
    if (!api.active || stage!==id*3+phase) {
      const broke=api.active && signs[id]
      sound('roar')
      reset()
      stage=id*3+phase
      api.active=true
      if (broke) {
        // It breaks off for a moment, and leaves time to breathe.
        calm=now+2200
        game.mobs.stats.hearts=Math.min(5,game.mobs.stats.hearts+2)
        api.call='It breaks off · You catch your breath'
        gear.notice('It breaks off · You catch your breath · +2 hearts',now)
      }
    }
    const shell=id===5 ? ['Fire','Pickaxe','Water'][phase] : shells[id]
    // It speeds up as it weakens.
    api.rage=1-state.hp/full
    if (now<calm) {
      glide(pos[0],pos[2],5*dt)
      api.shell=shell
      api.open=false
      api.hint=state.hp+' HP · It gathers its strength'
      return
    }
    if (now>=next) {
      // A new round: it rushes to the player's flank, then winds up.
      const haste=1-.3*api.rage
      // Each player sees their own fight, so the warning and the rest follow their own level.
      give=slack[gear.level] ?? 1
      round++
      side=-side
      begin=now
      rush=650*haste
      const own=signs[id] && phase && round%(4-phase)===0
      clear()
      api.pattern=own ? signs[id] : patterns[id][beat++%patterns[id].length]
      // The Roc is spent after its dive, not after a gust.
      const spent=own || shell==='Dodge' && !(id===6 && api.pattern==='wave')
      lead=rush+(own ? signTime : 1100*haste)*give
      next=begin+lead+(spent ? 1750*give : 900)
      const bearing=Math.atan2(at[0]-px,at[2]-pz)+side*(.8+.5*(round%2))
      from=[at[0],at[2]]
      to=within(px+near*Math.sin(bearing),pz+near*Math.cos(bearing))
      hit=false
      api.spot=null
      sound('fuse')
    }
    const age=now-begin, pattern=api.pattern
    const strikes=pattern==='slam' || pattern==='roots'
    if (age<rush) {
      const t=age/rush, ease=t*t*(3-2*t)
      at[0]=from[0]+(to[0]-from[0])*ease
      at[2]=from[1]+(to[1]-from[1])*ease
      // The Leviathan and the Wraith drop out of sight on the way.
      api.dive=Math.sin(Math.PI*t)
      api.face=Math.atan2(px-at[0],pz-at[2])
    } else if (age<lead) {
      if (!api.spot) {
        // Plant, and mark where the attack will land.
        at[0]=to[0]
        at[2]=to[1]
        const dx=px-at[0], dz=pz-at[2]
        api.face=api.aim=Math.atan2(dx,dz)
        api.radius=Math.max(2,Math.hypot(dx,dz))
        const own=api.pattern===signs[id]
        const [x,z]=own ? sign(pattern,px,pz,pos) : strikes ? within(px,pz,leash+2) : [at[0],at[2]]
        api.spot=[x,pos[1],z]
        from=[at[0],at[2]]
        api.dive=0
      }
      api.warn=true
      api.progress=(age-rush)/(lead-rush)
      if (pattern==='slam') {
        // It rears up, then comes down on the mark as the warning ends.
        const t=Math.max(0,(api.progress-.4)/.6)
        at[0]=from[0]+(api.spot[0]-from[0])*t*t
        at[2]=from[1]+(api.spot[2]-from[1])*t*t
        api.leap=Math.sin(Math.PI*Math.min(1,t*1.05))
      }
    } else {
      if (!hit) {
        hit=true
        const bx=px-at[0], bz=pz-at[2], r=Math.hypot(bx,bz)
        const off=Math.hypot(px-api.spot[0],pz-api.spot[2])
        const danger=pattern==='beam' ? Math.abs(bx*Math.cos(api.aim)-bz*Math.sin(api.aim))<1.45 :
          pattern==='freeze' ? !api.patch || Math.hypot(px-api.patch[0],pz-api.patch[2])>patchSize :
          pattern==='wave' ? feet[1]<at[1]+.6 : pattern==='ring' ? Math.abs(r-api.radius)<1.6 :
          off<(pattern==='roots' ? 2.2 : 3.2) && (!aloft || Math.abs(feet[1]-at[1])<3.5)
        if (danger) game.mobs.hurtPlayer(now,id>=5?2:1,'guardian')
        sound(pattern==='slam' ? 'boom' : 'smack')
        if (pattern==='slam') game.impact?.(at,true)
        const own=pattern===signs[id]
        if (own || shell==='Dodge' && !(id===6 && pattern==='wave')) {
          exposed=now+1700*give
          sealed=exposed+900
          blows=0
        }
        clear()
      }
      api.warn=false
      api.leap=0
      // A shelled guardian keeps circling. One that missed is spent, and holds still.
      if (shell!=='Dodge') {
        const bearing=Math.atan2(at[0]-px,at[2]-pz)+side*.7
        glide(...within(px+near*Math.sin(bearing),pz+near*Math.cos(bearing)),(aloft ? 7 : 4.5)*dt)
        api.face=Math.atan2(px-at[0],pz-at[2])
      }
    }
    api.shell=shell
    api.open=now<exposed
    const dodge={roots:'Get off the mark',slam:aloft ? 'Back away from the dive' : 'Get clear of the leap',
      beam:'Sidestep the beam',wave:aloft ? 'Fly above the gust' : 'Jump the wave',ring:'Step off the ring'}[pattern] || api.tip
    api.hint=state.hp+' HP · '+(api.warn || (shell==='Dodge' && !api.open) ? dodge : api.open ? 'Strike!' : now<sealed ? 'Shell growing back' : shell+' to break shell')
  }
  function attack (input,direction,obstacle) {
    if (!api.active || !(input.mine || input.ignite || input.build)) return false
    if (input.ignite && api.warn && (api.pattern==='freeze' || api.roots.length)) {
      counter(input,direction)
      return true
    }
    const [x,y,z]=api.p
    const dx=x+.5-input.origin[0],dy=y+1.6-input.origin[1],dz=z+.5-input.origin[2]
    const d=Math.hypot(dx,dy,dz)
    // Hovering is less exact than standing, so a tyrant can be hit from further off.
    if (d>(api.id>5 ? 6.5 : 5.1) || dx*direction[0]+dy*direction[1]+dz*direction[2]<d*.62 ||
      (obstacle && Math.hypot(...obstacle.p.map((n,i)=>n+.5-input.origin[i]))<d-1.6)) return !!input.ignite // A flame that misses leaves the floor alone.
    return blow(api.shell==='Fire' ? input.ignite : api.shell==='Pickaxe' ? input.mine && gear.held==='pick' :
      api.shell==='Water' && input.build && materials[input.material]?.name==='Water' && gear.count('Water'),
    input.mine || input.finger,gear.held==='sword' ? 3 : gear.held ? 2 : 1,true)
  }
  // Fire breaks a shell of roots, water or ice a molten one and a drill or cannonball rock.
  function shot ({does,hot,hit},time) {
    now=time
    const suits={Fire:hot || does==='fire' || does==='lava',Water:['water','frost','ice'].includes(does),Pickaxe:does==='drill' || does==='rock'}
    blow(!!suits[api.shell],true,Math.max(1,Math.min(3,hit-1)))
  }
  function blow (ok,hits,damage,melee) {
    if (now<ready || now<calm) return true
    if (!api.open) {
      // A broken shell grows back, and takes a moment to harden before it can break again.
      if (now<sealed && api.shell!=='Dodge') {
        gear.notice('The shell is growing back · Dodge!',now)
        return true
      }
      if (ok) {
        if (melee && api.shell==='Pickaxe') gear.wear(now)
        exposed=now+3200*give
        blows=0
        sealed=exposed+2600
        ready=now+280
        sound('opening')
        gear.notice('Shell cracked · Attack!',now)
      } else gear.notice(guardians[api.id][2],now)
      return true
    }
    if (!hits || now<cooldown) return true
    cooldown=now+520
    if (melee) gear.wear(now)
    sound('counter')
    send('hit',api.id*4+damage)
    // Two good hits, or three once it's worn out, and it covers up again. So
    // every stage gets its turn.
    if (signs[api.id] && ++blows>=(api.pattern===signs[api.id] ? 3 : 2)) {
      exposed=now
      sealed=now+3800
    }
    return true
  }
  return api
}
