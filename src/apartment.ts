import * as THREE from 'three'
import { perimeter, type Position } from './rooms'
import { reflections } from './reflections'
import { finishes } from './finishes'
import { ceilingFan } from './life'

export type Light = 'day' | 'gold' | 'night'
export type Mode = 'doll' | 'walk' | 'plan'
export const v3 = ([x,y,z]:Position) => new THREE.Vector3(x,z,y)

const geometry = new TextDecoder()
const textureNames = ['floor','grain','linen','stone','bath','dusk','midnight','daylight','chevron','quilt','butcher','velvet','mocha']

interface Surface {
  mesh: THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial|THREE.MeshStandardMaterial>
  layer: string
  kind: string
  day: Float32Array
}

// Each batch shares a material and visibility layer. Keep indexed triangles
// and re-use the same mesh when changing floor, light or walkthrough mode.
export async function loadModel(scene:THREE.Scene) {
  const loader = new THREE.TextureLoader()
  const textures = new Map<string,THREE.Texture>()
  const ready = Promise.all(textureNames.map(async name => {
    const texture = await loader.loadAsync('/'+name+(['dusk','midnight'].includes(name)?'.webp':'.jpg'))
    texture.colorSpace=THREE.SRGBColorSpace
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping
    texture.flipY=false
    texture.anisotropy=2
    textures.set(name,texture)
  }))
  const response=await fetch('/apartment.bin')
  if(!response.ok || !response.body) throw new Error('Unable to load apartment')
  const bytes = await response.blob()
  const header = new Uint8Array(await bytes.slice(0,2).arrayBuffer())
  const data = header[0]===31 && header[1]===139 ? await new Response(bytes.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : await bytes.arrayBuffer()
  const view=new DataView(data)
  let offset=0
  const name=()=>{
    const s=geometry.decode(new Uint8Array(data,offset,12)).replace(/\0/g,'')
    offset+=12
    return s
  }
  const count=()=>{offset+=4;return view.getUint32(offset-4,true)}
  const number=()=>{offset+=2;return view.getInt16(offset-2,true)}
  const table=Float32Array.from({length:256},(_,i)=>THREE.ColorManagement.colorSpaceToWorking(new THREE.Color(i/255,0,0),THREE.SRGBColorSpace).r)
  const surfaces:Surface[]=[]
  await ready
  const finish=finishes(textures)
  while(offset<data.byteLength) {
    const layer=name(), kind=name(), verts=count(), faces=count()
    const meshData=new THREE.BufferGeometry()
    const xyz=new Float32Array(verts*3), uv=new Float32Array(verts*2), day=new Float32Array(verts*3)
    const scale=kind==='kl'?4:16
    for(let i=0;i<xyz.length;i+=3){
      xyz[i]=number()/scale;xyz[i+2]=number()/scale;xyz[i+1]=number()/scale
    }
    for(let i=0;i<uv.length;i++)uv[i]=number()/2048
    // Align the twin towers with the open bay between the living-room drapes.
    if(kind==='kl'){
      for(let i=0;i<verts;i++){
        const angle=Math.atan2(xyz[i*3]-400,615-xyz[i*3+2])
        const u=(angle-.18)/1.53+.255
        uv[i*2]=1-Math.abs((u+4)%2-1)
      }
    }
    for(let i=0;i<day.length;i++)day[i]=table[view.getUint8(offset++)]
    const index=new Uint32Array(data.slice(offset,offset+faces*12))
    offset+=faces*12
    meshData.setIndex(new THREE.BufferAttribute(index,1))
    meshData.setAttribute('position',new THREE.BufferAttribute(xyz,3))
    meshData.setAttribute('uv',new THREE.BufferAttribute(uv,2))
    meshData.setAttribute('color',new THREE.BufferAttribute(day.slice(),3))
    const luminous=kind==='lit'||kind==='kl'
    const transparent=kind==='glass'||kind==='smoke'
    meshData.computeVertexNormals()
    const material=luminous?new THREE.MeshBasicMaterial({side:THREE.DoubleSide}):
      finish(layer==='cap'?'grain':kind||'plaster')
    material.vertexColors=true
    if(transparent){
      material.transparent=true
      material.depthWrite=false
      material.opacity=kind==='glass'?.055:.37
      material.forceSinglePass=true
    }
    if(kind==='lit')material.color.setRGB(10,5.4,1.9)
    const mesh=new THREE.Mesh(meshData,material)
    mesh.name=layer+'.'+kind
    mesh.castShadow=mesh.receiveShadow=!transparent&&!luminous
    scene.add(mesh)
    surfaces.push({mesh,layer,kind,day})
  }
  const fan=ceilingFan(surfaces.find(s=>s.layer==='ceiling'&&!s.kind)!.mesh)
  // Dark walnut section with a recessed illuminated brass line.
  const outline=new THREE.Shape(perimeter.map(([x,y])=>new THREE.Vector2(x,-y)))
  const plinth=new THREE.Group()
  for(const [height,depth,width] of [[-17,15,5],[-20,2,4],[-26,5,6]]){
    const trim=depth===2
    const material=finish(trim?'brass':'grain',trim?0xffbc5f:0x48332d)
    if(trim)material.emissive.setRGB(2.8,1.04,.2)
    const geo=new THREE.ExtrudeGeometry(outline,{
      depth,bevelEnabled:true,bevelSize:width,bevelThickness:trim?.4:1,bevelSegments:4
    })
    const uv=geo.getAttribute('uv')
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/180,uv.getY(i)/180)
    const edge=new THREE.Mesh(geo,material)
    edge.rotation.x=-Math.PI/2
    edge.position.y=height
    plinth.add(edge)
  }
  plinth.add(shadow())
  scene.add(plinth)
  const mirrors=reflections(scene)
  let mode:Mode='doll'
  return {
    beforeDraw(eye?:THREE.PerspectiveCamera){
      mirrors(eye)
    },
    animate(t:number){
      fan.rotation.y=t*.83
    },
    setMode(next:Mode) {
      mode=next
      for(const {mesh,layer,kind} of surfaces){
        mesh.visible=mode==='walk'?layer!=='cap':['unit','cap','lowpaint'].includes(layer)
        if(kind==='glass')mesh.material.opacity=mode==='walk'?.035:.22
      }
      plinth.visible=mode==='doll'
    },
    illuminate(light:Light) {
      const night=light==='night'
      for(const {mesh,kind,day,layer} of surfaces){
        const attr=mesh.geometry.getAttribute('color')
        const pos=mesh.geometry.getAttribute('position')
        const colors=attr.array
        if(kind==='kl'){
          mesh.material.map=textures.get(light==='day'?'daylight':night?'midnight':'dusk')!
          mesh.material.color.setScalar(night?1.28:1.52)
          continue
        }
        if(['lit','glass','steel','brass','smoke','mirror'].includes(kind))continue
        if(light==='day'||layer==='cap'){
          attr.array.set(day)
        } else {
          // The original ray bake already contains contact AO. Modulate the
          // indirect light by the pool of each practical in plan units.
          for(let i=0;i<day.length;i+=3){
            const x=pos.array[i], z=pos.array[i+1], y=pos.array[i+2]
            const window=Math.max(0,1-(y-86-x*.61-.00053*x*x)/335)
            let lamp=0
            for(const [u,v,h] of fixtures){
              const d=1+((x-u)**2+(y-v)**2+(z-h)**2)/5300
              if(d<13)lamp+=1/(d*d)-.0059
            }
            colors[i]=day[i]*(night?.34+lamp*5.6:.68+window*.16+lamp*3.5)
            colors[i+1]=day[i+1]*(night?.39+lamp*2:.72+window*.09+lamp*1.18)
            colors[i+2]=day[i+2]*(night?.52+lamp*.56+window*.19:.8+lamp*.19)
          }
        }
        attr.needsUpdate=true
      }
    }
  }
}
const fixtures=[
  [63,262,27],[110,229,136],[166,251,161],[267,525,31],[44,706,166],[120,660,145],[120,730,145],[69,436,209],[213,343,209],[218,540,209],
  [697,827,38],[662,813,112],[642,655,110],[593,731,101],[607,731,117],[461,559,198],[694,919,183],[773,1003,200],
  [213,1026,93],[322,1023,93],[239,999,113],[536,914,143],[331,442,121],[77,901,187],[426,965,166]
]
function shadow() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1536
  const ctx=canvas.getContext('2d')!
  ctx.translate(266,204)
  ctx.beginPath()
  perimeter.forEach(([x,y])=>ctx.lineTo(x,y))
  ctx.closePath()
  for(const [blur,opacity,dy] of [[88,.92,44],[34,.72,22],[16,.58,4]]){
    ctx.save()
    ctx.filter='blur('+blur+'px)'
    ctx.translate(-dy,dy)
    ctx.fillStyle='rgba(0,2,9,'+opacity+')'
    ctx.fill()
    ctx.restore()
  }
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(1536,1536),new THREE.MeshBasicMaterial({
    map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false
  }))
  plane.rotation.x=-Math.PI/2
  plane.position.set(502,-30,564)
  plane.renderOrder=-1
  return plane
}
