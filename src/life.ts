import * as THREE from 'three'
import { surface,randomSource,type Finish } from './finishes'
import type { Light } from './apartment'

const tau=Math.PI*2
function flag(){
  return surface(512,c=>{
    c.fillStyle='#fffdf3'
    c.fillRect(0,0,512,512)
    c.fillStyle='#ce2633'
    for(let i=0;i<14;i+=2)c.fillRect(0,512*i/14,512,512/14)
    c.fillStyle='#0d2464'
    c.fillRect(0,0,256,512*8/14)
    c.save()
    c.scale(1,2)
    for(const [x,r,color] of [[105,57,'#ffcd3b'],[118,52,'#0d2464']] as const){
      c.fillStyle=color
      c.beginPath()
      c.arc(x,73,r,0,tau)
      c.fill()
    }
    c.beginPath()
    for(let j=0;j<28;j++){
      const a=tau*j/28,r=j%2?18:45
      c.lineTo(164+Math.sin(a)*r,73-Math.cos(a)*r)
    }
    c.closePath()
    c.fillStyle='#ffcd3b'
    c.fill()
    c.restore()
  })
}

// The exported ceiling is one irradiance batch. Isolate just the four
// blades and housing, sharing its positions, colors and normals.
export function ceilingFan(ceiling:THREE.Mesh){
  const geometry=ceiling.geometry
  const index=geometry.getIndex()!
  const pos=geometry.attributes.position
  const blade:number[]=[],fixed:number[]=[]
  for(let i=0;i<index.count;i+=3){
    const k=index.getX(i)
    const isFan=Math.abs(pos.getX(k)-150)<64&&Math.abs(pos.getZ(k)-396)<64&&pos.getY(k)<200
    const target=isFan?blade:fixed
    target.push(k,index.getX(i+1),index.getX(i+2))
  }
  geometry.setIndex(fixed)
  const geo=new THREE.BufferGeometry()
  for(const [name,attr] of Object.entries(geometry.attributes))geo.setAttribute(name,attr)
  geo.setIndex(blade)
  const fan=new THREE.Mesh(geo,ceiling.material)
  const pivot=new THREE.Group()
  pivot.position.set(150,193,396)
  fan.position.copy(pivot.position).negate()
  pivot.add(fan)
  ceiling.add(pivot)
  return pivot
}

export function atmosphere(scene:THREE.Scene,finish:Finish,glow:THREE.Texture){
  const room=new THREE.Group()
  const rand=randomSource(241)
  const flagStand=new THREE.Group()
  flagStand.position.set(33,127.5,396)
  flagStand.rotation.y=Math.PI/2-.33
  const brass=finish('brass',0xeaba6a)
  for(const [radius,h,y] of [[4.5,1.2,.6],[.42,29,14.5],[.88,1.5,29]]){
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,h,20),brass)
    pole.position.y=y
    flagStand.add(pole)
  }
  const cloth=new THREE.PlaneGeometry(22,11,22,6)
  const banner=new THREE.Mesh(cloth,finish('weave',0xffffff,flag()))
  banner.position.set(11,21.4,0)
  flagStand.add(banner)
  room.add(flagStand)

  const tea=new THREE.Mesh(new THREE.CircleGeometry(3.82,32,0,tau),
    new THREE.MeshStandardMaterial({color:0x7a2d09,metalness:.25,roughness:.15}))
  tea.rotation.x=-Math.PI/2
  tea.position.set(127,37.56,377)
  room.add(tea)
  const steam=Array.from({length:10},()=>{
    const wisp=new THREE.Sprite(new THREE.SpriteMaterial({
      map:glow,transparent:true,depthWrite:false,color:0xffe6c0,blending:THREE.AdditiveBlending
    }))
    room.add(wisp)
    return wisp
  })
  const dust=new THREE.BufferGeometry()
  const points=new Float32Array(3*115)
  for(let i=0;i<points.length;i+=3){
    points[i]=40+rand()*218
    points[i+1]=25+rand()*175
    points[i+2]=265+rand()*222
  }
  dust.setAttribute('position',new THREE.BufferAttribute(points,3))
  const motes=new THREE.Points(dust,new THREE.PointsMaterial({
    size:.84,color:0xffc374,transparent:true,map:glow,opacity:.42,
    depthWrite:false,blending:THREE.AdditiveBlending
  }))
  room.add(motes)
  scene.add(room)
  return {
    room,
    light(l:Light){motes.material.opacity=l==='gold'?.52:.29},
    update(t:number){
      const p=cloth.attributes.position
      const uv=cloth.attributes.uv
      for(let i=0;i<p.count;i++){
        const u=uv.getX(i),v=uv.getY(i)
        p.setZ(i,u*(.67*Math.sin(9*u-v+t*3.5)+.38*Math.sin(u*14+t*2)))
        p.setY(i,(v-.5)*11-u*u*(1.4+.36*Math.sin(11*u+t*3)))
      }
      p.needsUpdate=true
      cloth.computeVertexNormals()
      steam.forEach((sprite,i)=>{
        const f=(t*.47+i/steam.length)%1
        sprite.position.set(127+Math.sin(9*f-t*2)*f*3,38+f*17,377+Math.sin(f*5+t*1.5)*f)
        sprite.material.opacity=Math.sin(f*Math.PI)*(1-f)*.105
        sprite.scale.set(2+6*f,5+6*f,1)
      })
      tea.rotation.y=.024*Math.sin(t*4)
      motes.position.set(7*Math.cos(t*.3),8*Math.sin(t*.25),6*Math.sin(t*.15))
    }
  }
}
