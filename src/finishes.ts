import * as THREE from 'three'

export function surface(size:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  draw(canvas.getContext('2d')!)
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.anisotropy=2
  return map
}

export function randomSource(seed:number){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
}

const roughness:Record<string,number>={
  plaster:.9,steel:.32,brass:.28,china:.24,smoke:.14,glass:.16,screen:.17,mirror:.12,
  grain:.56,linen:.95,butcher:.4,bath:.35,floor:.48,mocha:.32,stone:.69,velvet:.89
}
const metal:Record<string,number>={brass:.85,steel:.69,smoke:.62,screen:.25,glass:.3,mirror:.94}

export function finishes(maps:Map<string,THREE.Texture>){
  const random=randomSource(925)
  // Preserve the registered plank, tile and upholstery UVs from Blender.
  // Sample the albedo into linear microheight (R) and microsurface roughness (G).
  const channels=new Map<THREE.Texture,THREE.Texture>()
  for(const kind of ['plaster','brushed','weave']){
    const map=surface(512,c=>{
      const data=c.createImageData(512,512)
      const pixels=data.data
      for(let y=0;y<512;y++){
        const grain=random()-.5
        for(let x=0;x<512;x++){
          const thread=(x%4<2?1:-1)*(y%4<2?1:-1)
          const n=kind==='brushed'?grain*20:kind==='weave'?thread*11:0
          const col=244+n+(random()-.5)*22
          const k=(x+y*512)*4
          pixels[k]=pixels[k+1]=pixels[k+2]=col
          pixels[k+3]=255
        }
      }
      c.putImageData(data,0,0)
    })
    maps.set(kind,map)
  }
  function relief(map:THREE.Texture){
    const existing=channels.get(map)
    if(existing)return existing
    const size=Math.min(1024,map.image.width)
    const detail=surface(size,c=>{
      c.drawImage(map.image,0,0,size,size)
      const samples=c.getImageData(0,0,size,size)
      const d=samples.data
      for(let i=0;i<d.length;i+=4){
        const h=(d[i]+2*d[i+1]+d[i+2])/4
        d[i]=h
        d[i+1]=199+(240-h)*.29+40*random()
        d[i+2]=0
      }
      c.putImageData(samples,0,0)
    })
    detail.flipY=map.flipY
    detail.colorSpace=THREE.NoColorSpace
    detail.anisotropy=1
    channels.set(map,detail)
    return detail
  }

  function material(kind:string,color:THREE.ColorRepresentation=0xffffff,albedo?:THREE.Texture){
    const metalness=metal[kind]??0
    const base=metalness?'brushed':['linen','velvet','quilt'].includes(kind)?'weave':'plaster'
    const map=albedo??maps.get(kind)??maps.get(base)!
    const micro=relief(map)
    const cloth=['linen','velvet','chevron','quilt','cushion'].includes(kind)
    const bumpScale=metalness?.045:cloth?.38:kind==='floor'?1.7:kind==='bath'?.65:.21
    return new THREE.MeshStandardMaterial({
      color,map,roughnessMap:micro,bumpMap:micro,bumpScale,
      roughness:roughness[kind]??.84,metalness,side:THREE.DoubleSide
    })
  }
  return material
}
export type Finish=ReturnType<typeof finishes>
