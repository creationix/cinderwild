// Write encoded video, and sound if there is any, as an MP4 that starts playing
// before it has all arrived. Each track: { kind:'video'|'audio', codec, config,
// scale, width, height, rate, channels, samples:[{ data, long, key }] }, with
// times in units of 1/scale seconds. No frame may depend on a later one.
const u8 = (...n) => Buffer.from(n)
const u16 = (...n) => Buffer.concat(n.map(v => { const b = Buffer.alloc(2); b.writeUInt16BE(v); return b }))
const u32 = (...n) => Buffer.concat(n.map(v => { const b = Buffer.alloc(4); b.writeUInt32BE(v>>>0); return b }))
const box = (name,...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length+8),Buffer.from(name,'latin1'),body]) }
const full = (name,flags,...parts) => box(name,u32(flags),...parts)
const matrix = u32(0x10000,0,0,0,0x10000,0,0,0,0x40000000)
const sum = list => list.reduce((a,b) => a+b,0)

function entry (t) {
  if (t.kind==='video') return box('avc1',Buffer.alloc(6),u16(1),Buffer.alloc(16),u16(t.width,t.height),u32(0x480000,0x480000,0),u16(1),Buffer.alloc(32),u16(24,0xffff),box('avcC',t.config))
  const head = [Buffer.alloc(6),u16(1),Buffer.alloc(8),u16(t.channels,16,0,0),u32(t.rate*65536)]
  if (t.codec==='aac') {
    const part = (tag,...b) => { const d = Buffer.concat(b); return Buffer.concat([u8(tag,d.length),d]) }
    return box('mp4a',...head,full('esds',0,part(3,u16(1),u8(0),part(4,u8(0x40,0x15,0,0,0),u32(320000,256000),part(5,t.config)),part(6,u8(2)))))
  }
  // The Opus header is the one an Ogg file has, with its numbers the other way round.
  const c = t.config
  return box('Opus',...head,box('dOps',u8(0,c[9]),u16(c.readUInt16LE(10)),u32(c.readUInt32LE(12)),u16(c.readUInt16LE(16)),u8(c[18])))
}
export function mp4 (tracks) {
  const movie = 1000
  // About half a second of each track at a time.
  const pieces = []
  tracks.forEach((t,track) => {
    let at = 0, piece
    for (const s of t.samples) {
      if (!piece || at-piece.at>=t.scale/2) pieces.push(piece = { track,at,when:at/t.scale,samples:[] })
      piece.samples.push(s)
      at += s.long
    }
    t.long = at
  })
  pieces.sort((a,b) => a.when-b.when)
  const head = box('ftyp',Buffer.from('isom'),u32(512),Buffer.from('isomiso2avc1mp41'))
  function moov (start) {
    let at = start
    for (const p of pieces) { p.offset = at; at += sum(p.samples.map(s => s.data.length)) }
    const long = Math.max(...tracks.map(t => t.long/t.scale))
    return box('moov',full('mvhd',0,u32(0,0,movie,Math.round(long*movie),0x10000),u16(0x100,0),u32(0,0),matrix,Buffer.alloc(24),u32(tracks.length+1)),
      ...tracks.map((t,i) => {
        const mine = pieces.filter(p => p.track===i), video = t.kind==='video', times = [], chunks = []
        for (const s of t.samples) times.at(-1)?.[1]===s.long ? times.at(-1)[0]++ : times.push([1,s.long])
        mine.forEach((p,n) => { if (chunks.at(-1)?.[1]!==p.samples.length) chunks.push([n+1,p.samples.length,1]) })
        const keys = t.samples.flatMap((s,n) => s.key ? [n+1] : [])
        return box('trak',
          full('tkhd',3,u32(0,0,i+1,0,Math.round(t.long/t.scale*movie),0,0),u16(0,0,video ? 0 : 0x100,0),matrix,u32((t.width || 0)*65536,(t.height || 0)*65536)),
          box('mdia',full('mdhd',0,u32(0,0,t.scale,t.long),u16(0x55c4,0)),
            full('hdlr',0,u32(0),Buffer.from(video ? 'vide' : 'soun'),Buffer.alloc(12),u8(0)),
            box('minf',video ? full('vmhd',1,Buffer.alloc(8)) : full('smhd',0,u32(0)),box('dinf',full('dref',0,u32(1),full('url ',1))),
              box('stbl',full('stsd',0,u32(1),entry(t)),full('stts',0,u32(times.length,...times.flat())),
                ...video ? [full('stss',0,u32(keys.length,...keys))] : [],
                full('stsc',0,u32(chunks.length,...chunks.flat())),full('stsz',0,u32(0,t.samples.length,...t.samples.map(s => s.data.length))),
                full('stco',0,u32(mine.length,...mine.map(p => p.offset)))))))
      }))
  }
  const size = moov(0).length
  return Buffer.concat([head,moov(head.length+size+8),box('mdat',...pieces.flatMap(p => p.samples.map(s => s.data)))])
}
