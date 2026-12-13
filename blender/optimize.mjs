// Compact the dense irradiance sampling grids after the Blender web export.
// Protect UV seams and use the baked RGB as an error metric for collapses.
import { MeshoptSimplifier as simplify } from 'meshoptimizer'
import { gunzipSync,gzipSync } from 'node:zlib'
import { readFileSync,writeFileSync } from 'node:fs'

await simplify.ready
const [src,dst]=process.argv.slice(2)
const bytes=gunzipSync(readFileSync(src))
const chunks=[]
let total=0
for(let k=0;k<bytes.length;){
  const header=Buffer.from(bytes.subarray(k,k+32))
  const layer=header.toString('ascii',0,12).split('\0')[0]
  const kind=header.toString('ascii',12,24).split('\0')[0]
  const n=header.readUInt32LE(24),faces=header.readUInt32LE(28)
  const end=k+32+n*13+faces*12
  if(kind==='cushion'){
    k=end
    continue
  }
  if(faces<1800||['velvet','lit','smoke','brass'].includes(kind)){
    chunks.push(bytes.subarray(k,end))
    k=end
    total+=faces
    continue
  }
  k+=32
  const xyz=bytes.subarray(k,k+6*n)
  const uv=bytes.subarray(k+6*n,k+10*n)
  const rgb=bytes.subarray(k+10*n,k+13*n)
  const pos=Float32Array.from({length:n*3},(_,i)=>xyz.readInt16LE(i*2)/16)
  const attr=Float32Array.from(rgb,v=>v/255)
  const index=new Uint32Array(bytes.buffer.slice(bytes.byteOffset+k+13*n,bytes.byteOffset+end))
  const [triangles]=simplify.simplifyWithAttributes(
    index,pos,3,attr,3,[.055,.055,.055],null,3*Math.ceil(faces*.19),.00083,
    ['RegularizeLight','PreserveFolds'])
  const [remap,count]=simplify.compactMesh(triangles)
  header.writeUInt32LE(count,24)
  header.writeUInt32LE(triangles.length/3,28)
  chunks.push(header)
  for(const data of [xyz,uv,rgb]){
    const stride=data.length/n
    const out=Buffer.alloc(count*stride)
    for(let i=0;i<n;i++)if(remap[i]<count)data.copy(out,remap[i]*stride,i*stride,(i+1)*stride)
    chunks.push(out)
  }
  chunks.push(Buffer.from(triangles.buffer,triangles.byteOffset,triangles.byteLength))
  total+=triangles.length/3
  console.log(layer,kind,faces,'->',triangles.length/3)
  k=end
}
writeFileSync(dst,gzipSync(Buffer.concat(chunks),{level:9}))
console.log('Triangles',total)
