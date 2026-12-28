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
// The Star Eater borrows them all from those beaten on the way, and starts at once.
const signs = [['cage'],['flood'],['hurl'],['freeze'],['lava'],['cage','hurl','flood','freeze','lava'],['gale'],['coil'],['split']]
// What to do about each, before and after Fire has done its part.
const advice = {
  cage:['Use Fire on the roots to get out','Run through the gap!'],
  freeze:['Use Fire on the floor to melt a safe spot','Stand where the ice melted!'],
  gale:['Fly against the wind, away from the lightning'],
  flood:['Climb onto a rock before the flood'],
  hurl:['Hide behind a boulder!'],
  lava:['Pour water on the floor for a safe spot','Stand where it cooled!'],
  coil:['Get out through the gap in its coils!'],
  split:['Strike the one with a shadow!','That was only a copy. Look for the shadow!']
}
const signTime = 4200, windSpeed = 5, patchSize = 1.9, coilSize = 6.4
export function encounter (game,sound,send) {
  const gear=game.gear
  const api={tick,attack,shot,reset,blocks,trail:[],roots:[]}
  let now=0, calm=0, beat=0, turn=0, blows=0, begin, rush, lead, next, ready, exposed, sealed, hit, stage, round, cooldown, feet, at, from, to, side=1, give=1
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
    api.roots=[]
    api.fakes=[]
    api.patch=api.wind=api.safe=api.call=null
  }
  // Whether this is over one of the Magma King's own pools, or at its edge.
  function pool (x,z) {
    const a=Math.abs(x-api.home[0]), b=Math.abs(z-api.home[2]), r=Math.hypot(a,b)
    return r>2.5 && r<8 && Math.min(a,b)>1
  }
  // Roots stand in the way of the one player they grew around.
  function blocks (x,y,z) {
    if (api.crust && y===api.home[1]-1 && feet[1]>=api.home[1]-.1 && pool(x,z)) return true
    return api.roots.some(r=>r[0]===x && r[2]===z && y>=r[1] && y<r[1]+r[3])
  }
  function advise (step) {
    // The page shows the call large, in the middle of things.
    api.call=api.tip=advice[api.pattern][step]
    gear.notice(api.tip,now)
  }
  // Rocks or coral, `size` blocks across and `tall`, at up to three of these
  // places: the nearest to the player that wouldn't grow on anybody.
  function raise (places,size,tall,keep) {
    const px=feet[0]-.5, pz=feet[2]-.5, far=p=>Math.hypot(p[0]-px,p[1]-pz)
    const found=places.filter(p=>far(p)>keep && Math.hypot(p[0]-at[0],p[1]-at[2])>keep).sort((a,b)=>far(a)-far(b)).slice(0,3)
    for (const [x,z] of found) for (let a=0;a<size;a++) for (let b=0;b<size;b++) {
      api.roots.push([Math.round(x-(size-1)/2)+a,at[1],Math.round(z-(size-1)/2)+b,tall])
    }
    return found[0]
  }
  // Mark where a guardian's own move lands, and which way is safe.
  function sign (pattern,px,pz,pos) {
    advise(0)
    const dx=px-at[0], dz=pz-at[2], d=Math.hypot(dx,dz) || 1
    const round=(n,r,x=pos[0],z=pos[2])=>Array.from({length:n},(_,i)=>[x+r*Math.sin(i*2*Math.PI/n),z+r*Math.cos(i*2*Math.PI/n)])
    if (pattern==='gale') {
      // It blows across the roost, toward where the lightning will strike.
      api.aim=Math.atan2(pos[0]-px,pos[2]-pz)+side*.6
      const u=Math.sin(api.aim), v=Math.cos(api.aim)
      api.wind=[u*windSpeed,0,v*windSpeed]
      api.safe=[px-u*5,pos[1],pz-v*5]
      return [px+u*5,pz+v*5]
    }
    if (pattern==='flood') {
      // Coral on the four dry paths and in the middle, clear of the pools.
      const [x,z]=raise([[pos[0],pos[2]],...round(4,5)],3,1,3)
      api.safe=[x,pos[1],z]
    } else if (pattern==='hurl') {
      const [x,z]=raise(round(6,4.5),2,3,2.6), r=Math.hypot(x-at[0],z-at[2])
      api.safe=[x+(x-at[0])/r*2,pos[1],z+(z-at[2])/r*2]
      return [at[0],at[2]]
    } else if (pattern==='coil') {
      // A wall of cloud all round, but for one gap.
      api.aim=Math.atan2(pos[0]-px,pos[2]-pz)+side
      for (const [x,z] of round(60,coilSize,px,pz)) {
        const root=[Math.round(x),pos[1]-7,Math.round(z),16]
        if ((x-px)*Math.sin(api.aim)+(z-pz)*Math.cos(api.aim)<coilSize*.93 && !blocks(...root)) api.roots.push(root)
      }
      api.trail=round(16,coilSize,px,pz).map(([x,z])=>[x,pos[1],z]).filter(p=>blocks(Math.round(p[0]),pos[1],Math.round(p[2])))
      api.safe=[px+9*Math.sin(api.aim),pos[1],pz+9*Math.cos(api.aim)]
      return [px,pz]
    } else if (pattern==='split') {
      // Three of it, and the real one could be any of them.
      const all=round(3,range[8][0],px,pz).map(([x,z])=>[x,pos[1],z])
      at.splice(0,3,...all.splice(Math.floor(Math.random()*3),1)[0])
      api.fakes=all
      return [px,pz]
    } else if (pattern==='cage') {
      const x=Math.floor(feet[0]), z=Math.floor(feet[2])
      for (const [a,b] of round(24,3,x,z)) {
        const root=[Math.round(a),pos[1],Math.round(b),3]
        if (!blocks(...root)) api.roots.push(root)
      }
      api.safe=[x+dx/d*5,pos[1],z+dz/d*5]
      return [x,z]
    }
    return [pos[0],pos[2]]
  }
  // Fire burns a gap in the roots or melts a patch of the frozen floor, and
  // water cools a patch of the burning one.
  function counter ({ origin:[x,y,z] },[u,v,w]) {
    const flat=Math.hypot(u,w) || 1
    if (api.pattern==='cage') {
      const facing=r=>((r[0]+.5-x)*u+(r[2]+.5-z)*w)/flat
      const near=api.roots.reduce((a,b)=>facing(b)>facing(a) ? b : a)
      api.roots=api.roots.filter(r=>Math.hypot(r[0]-near[0],r[2]-near[2])>1.6)
    } else {
      const reach=Math.min(2.5,v<0 ? (y-at[1])*flat/-v : 2.5)
      api.patch=[x-.5+u/flat*reach,at[1],z-.5+w/flat*reach]
      // Never over the Magma King's own pools.
      if (api.id===4 && pool(api.patch[0],api.patch[2])) api.patch=[x-.5,at[1],z-.5]
    }
    sound(api.pattern==='lava' ? 'pour' : 'fire')
    advise(1)
  }
  // Striking the real one ends the trick. A copy bursts.
  function unmask ([x,y,z],[u,v,w]) {
    const facing=([a,b,c])=>{
      const dx=a+.5-x, dy=b+1.6-y, dz=c+.5-z
      return (dx*u+dy*v+dz*w)/Math.hypot(dx,dy,dz)
    }
    const best=[at,...api.fakes].reduce((a,b)=>facing(b)>facing(a) ? b : a)
    if (facing(best)<.75) return false
    // A blow already on its way when it split doesn't count.
    if (now<ready || api.progress<.1) return true
    ready=now+600
    if (best===at) return caught()
    api.fakes=api.fakes.filter(p=>p!==best)
    sound('smack')
    advise(1)
    return true
  }
  function caught () {
    hit=true
    lead=now-begin
    exposed=now+3000*give
    sealed=next=exposed+900
    blows=0
    sound('opening')
    clear()
    gear.notice('You found it · Attack!',now)
    return true
  }
  // Whether a rock stands between the guardian and the player.
  function sheltered (bx,bz) {
    const d=bx*bx+bz*bz
    return api.roots.some(r=>{
      const a=r[0]-at[0], b=r[2]-at[2], t=(a*bx+b*bz)/d
      return t>0 && t<1 && Math.hypot(a-t*bx,b-t*bz)<.85
    })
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
    // The burning floor hides those pools, so a crust covers them until it's
    // over and the player has stepped off.
    api.crust=id===4 && (api.pattern==='lava' || api.crust && pool(px,pz))
    if (!gear.survival || Math.hypot(px-pos[0],pz-pos[2])>(aloft ? 26 : 14) || Math.abs(feet[1]-pos[1]-1)>(aloft ? 6 : 5)) {
      // A fall from the arena is a way out: nothing can be dodged from down there.
      // At rest it paces its lair, or circles its roost.
      if (api.active) reset()
      const a=now*(aloft ? .0007 : .0004), w=aloft ? 4.5 : 1.6
      glide(pos[0]+w*Math.sin(a),pos[2]+w*Math.cos(a),6*dt)
      return
    }
    const full=guardians[id][4]
    const phase=Math.max(0,Math.min(2,Math.floor(3*(full-state.hp)/full)))
    if (!api.active || stage!==id*3+phase) {
      const broke=api.active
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
      } else turn=0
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
      const move=signs[id][turn%signs[id].length]
      // Nobody is asked for water they don't have.
      const due=id===5 ? round%2===0 : phase && round%(4-phase)===0, own=due && (move!=='lava' || gear.count('Water'))
      if (due) turn++
      clear()
      api.pattern=own ? move : patterns[id][beat++%patterns[id].length]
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
        const [x,z]=advice[pattern] ? sign(pattern,px,pz,pos) : strikes ? within(px,pz,leash+2) : [at[0],at[2]]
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
          // The lightning catches anybody the wind has carried that far, or past it.
          pattern==='gale' ? (px-api.spot[0])*Math.sin(api.aim)+(pz-api.spot[2])*Math.cos(api.aim)>-3.2 :
          pattern==='split' ? true : pattern==='coil' ? off<coilSize+.7 :
          pattern==='flood' ? feet[1]<at[1]+.9 : pattern==='hurl' ? !sheltered(bx,bz) :
          pattern==='freeze' || pattern==='lava' ? !api.patch || Math.hypot(px-api.patch[0],pz-api.patch[2])>patchSize :
          pattern==='wave' ? feet[1]<at[1]+.6 : pattern==='ring' ? Math.abs(r-api.radius)<1.6 :
          off<(pattern==='roots' ? 2.2 : 3.2) && (!aloft || Math.abs(feet[1]-at[1])<3.5)
        if (danger) game.mobs.hurtPlayer(now,id>=5?2:1,'guardian')
        sound(pattern==='slam' ? 'boom' : 'smack')
        if (pattern==='slam') game.impact?.(at,true)
        if (advice[pattern] || shell==='Dodge' && !(id===6 && pattern==='wave')) {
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
    const water=input.build && materials[input.material]?.name==='Water' && gear.count('Water')
    if (api.warn) {
      if (api.pattern==='split') return unmask(input.origin,direction)
      if (api.pattern==='lava' ? water : input.ignite && (api.pattern==='freeze' || api.pattern==='cage' && api.roots.length)) {
        // The first patch stays where it is, however often they try.
        if (!api.patch) counter(input,direction)
        return true
      }
    }
    const [x,y,z]=api.p
    const dx=x+.5-input.origin[0],dy=y+1.6-input.origin[1],dz=z+.5-input.origin[2]
    const d=Math.hypot(dx,dy,dz)
    // Hovering is less exact than standing, so a tyrant can be hit from further off.
    if (d>(api.id>5 ? 6.5 : 5.1) || dx*direction[0]+dy*direction[1]+dz*direction[2]<d*.62 ||
      (obstacle && Math.hypot(...obstacle.p.map((n,i)=>n+.5-input.origin[i]))<d-1.6)) return !!input.ignite || !!water // What misses leaves the floor alone.
    return blow(api.shell==='Fire' ? input.ignite : api.shell==='Pickaxe' ? (input.mine || input.finger) && gear.held==='pick' :
      api.shell==='Water' && water,
    input.mine || input.finger,gear.held==='sword' ? 3 : gear.held ? 2 : 1,true)
  }
  // Fire breaks a shell of roots, water or ice a molten one and a drill or cannonball rock.
  function shot ({does,hot,hit},time) {
    now=time
    if (api.warn && api.pattern==='split') return caught()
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
    if (++blows>=(advice[api.pattern] ? 3 : 2)) {
      exposed=now
      sealed=now+3800
    }
    return true
  }
  return api
}
