// Optional CC0 stylised geometry. Only the static, identity-transform GLB
// files in the pinned Low Poly City Kit have been checked with this reader.
// Extract upper surfaces, discard landscaping, and approximate the footprint
// from projection. This is not interior data.
import { readFile,mkdir,writeFile } from 'node:fs/promises'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'

const [dir,out]=process.argv.slice(2)
if (!out || !dir) throw Error('Usage: node dev/diffusion/kit-surfaces.mjs <kit>/models <out>')
const catalog=JSON.parse(await readFile(join(dir,'catalogo.json')))
const sha='7936e2e069c0dee5804eff67b023a3f982af415d'
const allowed=/^(residencial|comercial|publicos|industrial|transporte)\/[a-z_0-9]+$/
const skip=/(_regular|_precario|monumento|cemiterio|porto|canteiro|posto_recarga|feira_livre)$/
const plants=/^(grama|folha|flor|arvore|verde|agua|piso|planta|asfalto|terra|arbusto|cavaco)/

function faces (file) {
  if (file.toString('ascii',0,4)!=='glTF' || file.readUInt32LE(4)!==2 ||
    file.readUInt32LE(8)!==file.length || file.readUInt32LE(16)!==0x4e4f534a) throw Error('Invalid static GLB.')
  const end=20+file.readUInt32LE(12), g=JSON.parse(file.toString('utf8',20,end))
  if (file.readUInt32LE(end+4)!==0x004e4942 || g.buffers.length!==1 || g.nodes.length!==1 ||
    Object.keys(g.nodes[0]).some(k=>k!=='name' && k!=='mesh') || g.nodes[0].mesh!==0) return
  function view (id,vertex) {
    const a=g.accessors[id], v=g.bufferViews[a.bufferView]
    const ctor=vertex ? Float32Array : a.componentType===5123 ? Uint16Array : Uint32Array
    if (v.byteStride || v.buffer || a.sparse ||
      (vertex ? a.type!=='VEC3' || a.componentType!==5126 : a.type!=='SCALAR' || ![5123,5125].includes(a.componentType)))
      throw Error('Unexpected GLB geometry in kit.')
    const offset=end+8+(v.byteOffset||0)+(a.byteOffset||0), n=a.count*(vertex ? 3 : 1)
    if (offset+n*ctor.BYTES_PER_ELEMENT>file.length) throw Error('Truncated GLB.')
    return new ctor(file.buffer,file.byteOffset+offset,n)
  }
  const ground=[],roofs=[]
  for (const primitive of g.meshes[0].primitives) {
    if (plants.test(g.materials[primitive.material].name)) continue
    const vertices=view(primitive.attributes.POSITION,true), indices=view(primitive.indices,false)
    for (let i=0;i<indices.length;i+=3) {
      const triangle=[0,1,2].map(j=>{
        const k=indices[i+j]*3
        return [vertices[k],vertices[k+2],vertices[k+1]-.08]
      })
      const [[a,b],[c,d],[e,f]]=triangle
      if (Math.abs((c-a)*(f-b)-(e-a)*(d-b))<.0001 || triangle.some(p=>p[2]<.32)) continue
      roofs.push([triangle.map(([x,z,h])=>[x*9,z*9,h*7])])
      ground.push([triangle.map(([x,z])=>[x*9,z*9,0])])
    }
  }
  if (roofs.length) return [ground,roofs]
}

const records=[],names=[]
for (const key of Object.keys(catalog).sort()) {
  if (!allowed.test(key) || skip.test(key)) continue
  const result=faces(await readFile(join(dir,key+'.glb')))
  if (result) { records.push(JSON.stringify(result)); names.push(key) }
}
if (!records.length) throw Error('No models found.')
const file='kit.jsonl.gz'
const manifest={ kit:{ file,place:'Low Poly City Kit',split:'train',count:records.length,
  source:'https://github.com/kayquer/kit-cidade-lowpoly/tree/'+sha,licence:'https://creativecommons.org/publicdomain/zero/1.0/',
  changes:'Upper surfaces of static meshes projected onto the ground and rescaled.',names } }
await mkdir(out,{recursive:true})
await writeFile(join(out,file),gzipSync(records.join('\n')+'\n'))
await writeFile(join(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n')
console.log('Projected',names.length,'static building meshes.')
