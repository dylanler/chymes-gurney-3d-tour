import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface, randomSource, type Finish } from './finishes'
import { atmosphere } from './life'
import { songket, peranakan, print } from './craft'
import type { Light,Mode } from './apartment'

const {sin,cos,PI,abs,pow}=Math
const tau=2*PI
type Material=THREE.Material
type Point=[number,number,number]

function patch(cols:number,rows:number,point:(u:number,v:number)=>Point,repeat=1){
  const geo=new THREE.PlaneGeometry(1,1,cols,rows)
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i)
    position.setXYZ(i,...point(u,v))
    uv.setXY(i,u*repeat,v)
  }
  geo.computeVertexNormals()
  return geo
}

// Static pieces with a common finish share a single draw. The two visibility
// layers correspond to the architectural section and the full-height interior.
function batch(root:THREE.Group){
  root.updateMatrixWorld()
  const groups=new Map<Material,THREE.BufferGeometry[]>()
  root.traverse(obj=>{
    if(!(obj instanceof THREE.Mesh))return
    const geo=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry
    geo.applyMatrix4(obj.matrixWorld)
    if(!groups.has(obj.material))groups.set(obj.material,[])
    groups.get(obj.material)!.push(geo)
  })
  root.clear()
  for(const [mat,parts] of groups){
    const mesh=new THREE.Mesh(mergeGeometries(parts),mat)
    mesh.castShadow=mesh.receiveShadow=!mat.transparent
    root.add(mesh)
    for(const part of parts)part.dispose()
  }
}

export function furnish(scene:THREE.Scene,finish:Finish){
  const rand=randomSource(946)
  const unit=new THREE.Group(),upper=new THREE.Group()
  const walnut=finish('grain',0x5b3221)
  const brass=finish('brass',0xeeb66b)
  const cane=finish('grain',0xc48642)
  const charcoal=finish('steel',0x202122)
  const cream=finish('weave',0xf4dfba)
  const sheet=finish('quilt',0xe6dac9)
  const porcelain=finish('china',0xffedcc)
  const teal=finish('china',0x13535a)
  const moss=finish('weave',0x185759)
  const ochre=finish('weave',0xe8923c)
  const gold=finish('weave',0xdab16d)
  const emerald=finish('linen',0xffffff,songket())
  const spice=finish('linen',0xffffff,songket(true))
  const warm=new THREE.MeshBasicMaterial()
  const lanterns:THREE.Group[]=[]
  const glow=surface(128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64)
    gradient.addColorStop(0,'#fff')
    gradient.addColorStop(.45,'#ffffff95')
    gradient.addColorStop(1,'#fff0')
    c.fillStyle=gradient
    c.fillRect(0,0,128,128)
  })
  const ambient=atmosphere(scene,finish,glow)
  const ao=new THREE.MeshBasicMaterial({map:glow,color:0x190d08,transparent:true,depthWrite:false,opacity:.78})

  function put(root:THREE.Group,geo:THREE.BufferGeometry,mat:Material,x:number,y:number,z:number){
    const obj=new THREE.Mesh(geo,mat)
    obj.position.set(x,y,z)
    root.add(obj)
    return obj
  }
  function group(root:THREE.Group,x:number,y:number,z:number,angle=0){
    const obj=new THREE.Group()
    obj.position.set(x,y,z)
    obj.rotation.y=angle
    root.add(obj)
    return obj
  }
  function box(root:THREE.Group,w:number,h:number,d:number,x:number,y:number,z:number,mat:Material,r=.45){
    return put(root,new RoundedBoxGeometry(w,h,d,1,r),mat,x,y,z)
  }
  function disk(root:THREE.Group,r:number,h:number,x:number,y:number,z:number,mat:Material,top=r){
    return put(root,new THREE.CylinderGeometry(top,r,h,32),mat,x,y,z)
  }
  function shade(root:THREE.Group,x:number,y:number,z:number,w:number,d:number){
    put(root,new THREE.PlaneGeometry(w,d),ao,x,y,z).rotation.x=-PI/2
  }
  function ring(root:THREE.Group,r:number,t:number,x:number,y:number,z:number,mat:Material){
    put(root,new THREE.TorusGeometry(r,t,5,36),mat,x,y,z).rotation.x=PI/2
  }
  function cushion(root:THREE.Group,x:number,y:number,z:number,w:number,h:number,mat:Material,tilt=.28,roll=0){
    const pad=group(root,x,y,z)
    pad.rotation.set(tilt,0,roll)
    for(const face of [-1,1]){
      const geo=patch(14,13,(u,v)=>{
        const s=2*u-1,t=2*v-1
        const puff=pow((1-s*s)*(1-t*t),.56)
        const crease=sin(s*19)*pow(t,6)+cos(t*16)*pow(s,6)
        return [s*(.455+.045*t*t)*w,t*(.45+.05*s*s)*h,face*puff*(h*.26+crease*2)]
      })
      put(pad,geo,mat,0,0,0)
    }
  }
  function bed(x:number,z:number,w:number,angle:number,queen:boolean){
    const root=group(unit,x,0,z,angle)
    const throwMat=queen?emerald:spice
    // Parametric duvet bends over the mattress edges. The runner follows
    // the same folds to keep the gold woven borders in contact.
    function spread(from:number,length:number,offset:number,mat:Material,repeat=1){
      const geo=patch(40,length<5?2:length<45?10:23,(u,v)=>{
        const a=(u-.5)*(w+20)
        const b=from+v*length
        const side=Math.max(0,abs(a)-w/2+3),end=Math.max(0,-b-74)
        const fall=Math.max(end,side)
        const wrinkle=sin(a*.36+b*.029)*(.55+fall*.056)+.32*sin(a*.22-b*.17)+.25*cos(a*.53+b*.22)
        const height=45.7+wrinkle+offset-Math.pow(fall,1.26)*.89+Math.max(0,1-abs(b-31)*.2)*2.3
        return [a-Math.sign(a)*side*.48+Math.sign(a)*offset*side*.045,height,b+end*.42-.035*end*offset]
      },repeat)
      put(root,geo,mat,0,0,0)
    }
    spread(-88,131,0,sheet)
    spread(21,20,1.5,cream,4)
    spread(-61,38,1.7,throwMat,queen?3.5:2.3)
    for(const start of [-61,-25])spread(start,2,2.15,gold)
    if(!queen)box(root,w,65,4,0,34,74,walnut,1.8)
    for(const i of queen?[-1,1]:[0]){
      const a=i*28
      shade(root,a,41,57,66,45)
      cushion(root,a,56,60,57,35,cream,.58,i*.065)
      cushion(root,a,54,44,41,27,queen?moss:ochre,.39,-i*.08)
    }
    if(queen)cushion(root,0,54,33,28,26,spice,.48,.05)
  }
  bed(503,663,122,0,true)
  bed(602,968,73,0,false)
  bed(718,1007,74,PI/2,false)

  for(const [x,z,a,w] of [[243,374,-PI/2,164],[188,501,0,126]]){
    const seat=group(unit,x,0,z,a)
    for(const side of [-1,1]){
      const corner=group(seat,side*(w/2-28),0,0,side*.32)
      shade(corner,0,35.23,-3,51,38)
      cushion(corner,0,49,0,34,35,side===1?ochre:cream,.21,side*.21)
      cushion(corner,-12*side,45,-11,28,27,emerald,.35,-side*.15)
    }
  }

  function picture(x:number,y:number,z:number,width:number,index:number,angle:number){
    const frame=group(upper,x,y,z,angle)
    box(frame,width+3,width+3,2,0,0,0,walnut)
    box(frame,width+1,width+1,1,0,0,1,brass)
    put(frame,new THREE.PlaneGeometry(width,width),finish('linen',0xffffff,print(index)),0,0,1.56)
  }
  picture(279.9,113,373,56,0,-PI/2)
  picture(279.9,113,442,56,1,-PI/2)
  picture(500,123,749.4,60,2,PI)
  picture(610,127,1046,70,3,PI)
  picture(26,127,627,57,2,PI/2)

  // Layered runners, porcelain settings, bowls and brass cutlery.
  const runner=songket()
  runner.repeat.y=5
  box(unit,17,.58,128,120,62.3,695,finish('linen',0xffffff,runner),.15)
  for(const s of [-1,1])for(const t of [-1,1]){
    const place=group(unit,120+19*s,62.17,695+26*t)
    disk(place,13.7,.53,0,.31,0,cane)
    ring(place,12.7,.21,0,.6,0,walnut)
    disk(place,8,1.2,0,1.3,0,porcelain,11)
    ring(place,10.85,.22,0,1.91,0,brass)
    disk(place,4,3.3,0,3,0,teal,7)
    disk(place,6.6,.2,0,4.7,0,porcelain)
    for(let i=0;i<2;i++)box(place,15,.51,.54,0,1,12+1.4*i,brass,.21)
  }
  const tiles=peranakan()
  tiles.repeat.set(12,2)
  const backsplash=finish('bath',0xffffff,tiles)
  put(upper,new THREE.PlaneGeometry(198,33),backsplash,250,87,1044.2).rotation.y=PI
  box(upper,151,.9,2,229,116.4,1016,warm)
  for(const [k,x,z,y] of [[0,334,1021,69],[1,322,1024,69],[2,312,1022,69],[1,320,1026,118],[0,335,1024,118],[2,321,1024,147],[0,336,1022,147]]){
    const root=y>69?upper:unit
    const h=10+3*k
    disk(root,5,h,x,y+h/2,z,[teal,porcelain,walnut][k])
    ring(root,5,.24,x,y+2,z,brass)
    disk(root,5.2,1.7,x,y+h,z,cane)
    disk(root,1.3,1.7,x,y+h+1,z,brass)
  }
  const mat=peranakan()
  mat.repeat.set(3,2)
  box(unit,68,.68,46,79,.45,954,finish('linen',0xffffff,mat),.22)
  const plate=surface(512,c=>{
    c.fillStyle='#163536'
    c.fillRect(0,0,512,512)
    c.lineWidth=12
    c.strokeStyle=c.fillStyle='#fcd591'
    c.strokeRect(18,18,476,476)
    c.font='bold 90px Georgia'
    c.textAlign='center'
    c.fillText('SELAMAT',256,223)
    c.fillText('DATANG',256,355)
  })
  put(upper,new THREE.PlaneGeometry(33,22),finish('brass',0xffffff,plate),78,117,992).rotation.y=PI

  // Tropical foliage, curved ribs and alternating shades on each leaf.
  const veins=surface(256,c=>{
    const g=c.createLinearGradient(0,0,256,0)
    for(const [t,color] of [[0,'#b4bf97'],[.49,'#edf2c8'],[.51,'#c9c99d'],[1,'#f6f9d4']] as const)g.addColorStop(t,color)
    c.fillStyle=g
    c.fillRect(0,0,256,256)
    c.lineWidth=3
    c.strokeStyle='#ffffd899'
    c.beginPath()
    c.moveTo(128,0)
    c.lineTo(128,256)
    c.stroke()
    c.lineWidth=1
    c.strokeStyle='#68744e8c'
    for(let j=0;j<32;j++){
      c.beginPath()
      c.moveTo(0,10*j-50)
      c.quadraticCurveTo(44,j*10-18,128,j*10)
      c.quadraticCurveTo(203,j*10-18,256,j*10-50)
      c.stroke()
    }
  })
  const foliage=[0x295633,0x458444,0x5e833a,0x255a32,0x8b9f43].map(h=>finish('plaster',h,veins))
  function plant(x:number,z:number,scale:number,y=0){
    const pot=group(y>100?upper:unit,x,y,z)
    pot.scale.setScalar(scale)
    shade(pot,0,.22,0,64,64)
    disk(pot,12.4,28,0,14,0,teal,17)
    disk(pot,16.5,1,0,27.5,0,walnut)
    for(const h of [3,23,26,28])ring(pot,12.5+h*.16,.58,0,h,0,brass)
    for(let j=0;j<24;j++){
      const a=j*2.4,reach=36-j*.87+rand()*6,height=37+j*2.66
      const stem=new THREE.Vector3(reach*.53*cos(a),height,reach*.53*sin(a))
      const tube=new THREE.LineCurve3(new THREE.Vector3(0,24,0),stem)
      put(pot,new THREE.TubeGeometry(tube,1,.51,4),foliage[0],0,0,0)
      const leaf=patch(4,9,(u,t)=>{
        const v=u*2-1
        const scallop=.96+.04*cos(t*10*PI)
        const width=v*(5+reach*.17)*pow(sin(PI*t),.68)*scallop
        const d=t*(14+reach*.53)
        const h=t*j*1.46+sin(t*PI)*10-14*t*t-abs(width)*.46
        return [d*cos(a)-width*sin(a),h,d*sin(a)+width*cos(a)]
      })
      put(pot,leaf,foliage[j%5],stem.x,stem.y,stem.z)
    }
  }
  plant(63,209,1.08)
  plant(211,277,.66)
  plant(250,687,.72)
  plant(644,686,.96)
  plant(421,724,.65)
  plant(751,901,.8)
  plant(42,308,.29,34)
  plant(221,1024,.29,69)
  plant(88,743,.19,62)
  plant(439,862,.34,133)

  // Rattan shades with two interleaved sets of curved cane ribs.
  function lamp(x:number,z:number,y:number,hung=false,size=1){
    const pivot=group(hung?upper:unit,x,hung?221:y,z)
    const height=hung?y-221:0
    if(hung){
      lanterns.push(pivot)
      disk(pivot,.46,-height,0,height/2,0,charcoal)
    }else{
      disk(pivot,11*size,2,0,1,0,brass)
      shade(pivot,0,.2,0,45*size,45*size)
    }
    const root=group(pivot,0,height,0)
    root.scale.setScalar(size)
    const profile=(t:number)=>new THREE.Vector2(9+6*pow(sin(PI*t),.72),2+29*t)
    put(root,new THREE.LatheGeometry(Array.from({length:17},(_,i)=>profile(i/16)),40),warm,0,0,0)
    for(let k=0;k<=10;k++){
      const row=profile(k/10)
      ring(root,row.x+.18,k===0||k===10?.87:.26,0,row.y,0,cane)
    }
    for(let j=0;j<24;j++){
      const nodes=Array.from({length:9},(_,i)=>{
        const p=profile(i/8)
        const a=tau*j/24+sin(i*.4)*.28
        return new THREE.Vector3((p.x+.58)*cos(a),p.y,(p.x+.58)*sin(a))
      })
      put(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(nodes),10,.37,4),cane,0,0,0)
    }
    disk(root,8,2,0,32,0,brass)
  }
  lamp(110,229,135,true,1.1)
  lamp(155,251,157,true,.78)
  lamp(63,262,0,false,1.15)
  lamp(697,827,0,false,1.08)
  lamp(609,721,43,false,.6)
  lamp(267,525,0,false,1.08)
  lamp(44,706,156,true,.74)
  // Merge stationary parts separately so swinging lamps retain their pivots.
  for(const lamp of lanterns)upper.remove(lamp)
  batch(upper)
  batch(unit)
  for(const lamp of lanterns){
    const pivot=lamp.position.clone()
    lamp.position.set(0,0,0)
    batch(lamp)
    lamp.position.copy(pivot)
    upper.add(lamp)
  }
  scene.add(unit,upper)
  return {
    setMode(mode:Mode){upper.visible=ambient.room.visible=mode==='walk'},
    illuminate(light:Light){
      ambient.light(light)
      warm.color.setRGB(6.8,2.63,.52).multiplyScalar(light==='day'?.4:1)
    },
    animate(time:number){
      ambient.update(time)
      lanterns.forEach((lamp,i)=>{
        lamp.rotation.z=.027*sin(i+time*.94)
        lamp.rotation.x=.016*sin(i*.4+time*.79)
      })
    }
  }
}
