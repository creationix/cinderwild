// A 384-house fixture needs 720 MiB of noise, even before loading the
// network. Freeze a fingerprint per seed, then replay one house at a time.
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {seededRandom} from '../../libs/noise.js'
import {lotSize} from '../../schematics/lot-roles.js'

export function noise (seed,passes) {
  if (!Number.isInteger(passes) || passes<1 || passes>1024) throw Error('Invalid pass count')
  const bytes=new ArrayBuffer(lotSize*10)
  const frames=new Uint16Array(bytes,0,lotSize)
  const draws=new Float64Array(bytes,2*lotSize,lotSize)
  const random=seededRandom(seed)
  for (let n=0;n<lotSize;n++) {
    let step=1
    while (step<passes && random(n,step,661)>=1/(passes-step+1)) step++
    frames[n]=step
    draws[n]=random(n,step,662)
  }
  const buffer=Buffer.from(bytes)
  return {frames,draws,buffer,hash:createHash('sha256').update(buffer).digest('hex')}
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const {records,passes,drawHashes}=JSON.parse(await readFile(process.argv[2]))
  if (records.length!==drawHashes.length) throw Error('Wrong number of frozen draws')
  for (const [i,{seed}] of records.entries()) {
    const {buffer,hash}=noise(seed,passes)
    if (hash!==drawHashes[i]) throw Error('The sampling draws changed for '+seed)
    if (!process.stdout.write(buffer)) await once(process.stdout,'drain')
  }
}
