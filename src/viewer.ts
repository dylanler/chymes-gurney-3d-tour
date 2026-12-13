import { Lighting } from './rendering'
import * as THREE from 'three'
import {loadModel, type Light, type Mode, v3} from './apartment'
import {rooms,perimeter,type Room} from './rooms'
import {roomAt, walkable} from './navigation'

const radians=Math.PI/180
const clamp=THREE.MathUtils.clamp
type Change=(room:Room)=>void
const bounds=perimeter.flatMap(([x,y])=>[-26,133].map(z=>v3([x,y,z])))
const reduced=matchMedia('(prefers-reduced-motion: reduce)')

// Analytical critically damped response. Re-targeting a moving spring retains
// its velocity, including during consecutive trackpad and pinch events.
class Spring {
  target:number
  private speed=0
  constructor(public value:number,private rate=32){
    this.target=value
  }
  snap(){
    this.value=this.target
    this.speed=0
  }
  advance(dt:number){
    const delta=this.value-this.target
    const c=this.speed+this.rate*delta
    const decay=Math.exp(-this.rate*dt)
    this.value=this.target+(delta+c*dt)*decay
    this.speed=(this.speed-this.rate*c*dt)*decay
    if(reduced.matches||Math.abs(this.value-this.target)+Math.abs(this.speed)*.02<.00015){
      this.snap()
      return false
    }
    return true
  }
}

export class Viewer {
  private scene=new THREE.Scene()
  private camera=new THREE.OrthographicCamera(-1,1,1,-1,1,7500)
  private eye=new THREE.PerspectiveCamera(76,1,1,5000)
  private studio:Lighting
  private renderer:THREE.WebGLRenderer
  private model?:Awaited<ReturnType<typeof loadModel>>
  private mode:Mode='doll'
  private light:Light='day'
  private azimuth=new Spring(41,27)
  private elevation=new Spring(51,27)
  private zoom=new Spring(1,24)
  private panX=new Spring(0)
  private panY=new Spring(0)
  private yaw=new Spring(0,42)
  private pitch=new Spring(0,42)
  private lens=new Spring(80,24)
  private springs=[this.azimuth,this.elevation,this.zoom,this.panX,this.panY,this.yaw,this.pitch,this.lens]
  private velocity=new THREE.Vector2()
  private motionTime=0
  private stride=0
  private baseHeight=0
  private lastInput=0
  private dirty=false
  private fence:WebGLSync|null=null
  private submitted=0
  private nextIdle=0
  private active=rooms[0]
  private alternate=false
  private pointer=new Map<number,THREE.Vector2>()
  private keys=new Set<string>()
  private frame=0
  private pinch=0
  private dragLength=0
  private w=0
  private h=0
  private pinEls=[...document.querySelectorAll<HTMLButtonElement>('.pin')]
  private direction=document.querySelector<SVGGElement>('#direction')!
  private compass=document.querySelector<HTMLElement>('#compass svg')!
  constructor(private canvas:HTMLCanvasElement, private onRoom:Change, private interrupt:()=>void) {
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'})
    this.studio=new Lighting(this.renderer,this.scene)
    this.resize()
    this.events()
  }

  async init(){
    this.model=await loadModel(this.scene)
    this.model.setMode(this.mode)
    this.model.illuminate(this.light)
    this.studio.set(this.light,this.mode)
    this.render(performance.now())
    this.dirty=false
    this.schedule()
  }
  private resize=()=>{
    this.w=this.canvas.clientWidth
    this.h=this.canvas.clientHeight
    this.studio.resize(this.w,this.h)
    this.eye.aspect=this.w/this.h
    this.draw()
  }
  setMode(mode:Mode,room:Room,alternate=false){
    const cutChanged=this.mode!==mode
    this.alternate=alternate
    this.mode=mode
    this.active=room
    this.reset(true)
    this.model?.setMode(mode)
    if(cutChanged)this.studio.set(this.light,this.mode)
    if(this.model&&!reduced.matches)this.canvas.animate([{filter:"brightness(.85)"},{filter:"brightness(1)"}],{duration:250,easing:"ease-out"})
    this.draw()
  }
  setLight(l:Light){
    this.light=l
    this.model?.illuminate(l)
    this.studio.set(this.light,this.mode)
    this.draw()
  }
  reset(cut=false){
    this.velocity.set(0,0)
    this.keys.clear()
    this.azimuth.target=41+360*Math.round((this.azimuth.value-41)/360)
    this.elevation.target=51
    this.zoom.target=1
    this.panX.target=this.panY.target=0
    const r=this.alternate && this.active.alternate ? this.active.alternate : this.active
    this.eye.position.copy(v3(r.eye))
    const aim=v3(r.aim).sub(this.eye.position).normalize()
    this.baseHeight=this.eye.position.y
    const angle=Math.atan2(aim.x,-aim.z)
    this.yaw.target=angle+2*Math.PI*Math.round((this.yaw.value-angle)/(2*Math.PI))
    this.pitch.target=Math.asin(aim.y)
    this.lens.target=r.fov
    if(cut)for(const spring of this.springs)spring.snap()
    this.draw()
  }
  guide(elapsed:number){
    this.yaw.target+=elapsed*.024
    this.draw()
  }
  private fit(){
    const {camera:c,w,h}=this
    const plan=this.mode==='plan'
    const mobile=w<=760&&h>520
    const a=(plan?0:this.azimuth.value)*radians,e=(plan?89.999:clamp(this.elevation.value+(mobile?10:w/h>1.65?-6:-2),17,87))*radians
    c.position.set(-Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e)).multiplyScalar(3500)
    c.lookAt(0,0,0)
    c.updateMatrixWorld()
    const box=new THREE.Box3().setFromPoints(bounds.map(p=>p.clone().applyMatrix4(c.matrixWorldInverse)))
    const extent=box.getSize(new THREE.Vector3()),mid=box.getCenter(new THREE.Vector3())
    const bar=h<=520?82:h<=680?108:176
    const top=mobile?210:h<=680?78:103
    const bottom=mobile?209:bar
    const maxWidth=w*(mobile?.94:w<1100?.8:.757)
    const maxHeight=Math.max(h*.44,h-top-bottom)
    const perPixel=Math.max(extent.x/maxWidth,extent.y/maxHeight)/this.zoom.value
    const shiftY=(top-bottom)*.5 + this.panY.value
    const cx=mid.x-this.panX.value*perPixel
    const cy=mid.y+shiftY*perPixel
    c.left=cx-w*perPixel/2;c.right=cx+w*perPixel/2
    c.top=cy+h*perPixel/2;c.bottom=cy-h*perPixel/2
    c.updateProjectionMatrix()
    this.compass.style.transform='rotate('+((plan?0:this.azimuth.value)-20)+'deg)'
    this.pinEls.forEach((button,i)=>{
      const pin=rooms[i].pin
      const v=v3(pin).project(c)
      const x=(1+v.x)*w/2,y=(1-v.y)*h/2
      button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)'
      button.hidden=y<78||y>h-82||x<7||x>w-7
    })
  }
  private render(now:number){
    if(!this.model)return
    this.model.animate(reduced.matches?0:now/1000)
    this.drawScene()
    // Do not queue multiple expensive scenes while the GPU is catching up.
    const gl=this.renderer.getContext() as WebGL2RenderingContext
    if(this.fence)gl.deleteSync(this.fence)
    this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    this.submitted=now
    gl.flush()
  }
  private drawScene(){
    if(this.mode!=='walk'){
      this.fit()
      this.model?.beforeDraw()
      this.studio.draw(this.camera)
      return
    }
    const {eye}=this
    eye.rotation.set(this.pitch.value,-this.yaw.value,0,'YXZ')
    eye.fov=2*Math.atan(Math.tan(this.lens.value*radians/2)/Math.max(1,eye.aspect))*180/Math.PI
    if(eye.aspect<1.3)eye.fov=Math.min(94,eye.fov)
    eye.updateProjectionMatrix()
    this.model?.beforeDraw(eye)
    this.studio.draw(eye)
    this.direction.setAttribute('transform',`translate(${eye.position.x} ${eye.position.z}) rotate(${this.yaw.value/radians})`)
  }
  private schedule(){
    if(!this.frame&&this.model)this.frame=requestAnimationFrame(this.step)
  }
  private draw(){
    this.dirty=true
    this.schedule()
  }
  changeZoom(multiplier:number){
    if(this.mode==='walk')this.lens.target=clamp(this.lens.target/multiplier,45,112)
    else this.zoom.target=clamp(this.zoom.target*multiplier,.62,3.35)
    this.draw()
  }
  private travel(dt:number){
    const key=(a:string,b:string)=>Number(this.keys.has(a)||this.keys.has(b))
    const u=key('w','arrowup')-key('s','arrowdown')
    const v=key('d','arrowright')-key('a','arrowleft')
    if(this.mode==='doll'){
      this.azimuth.target+=v*dt*42
      return
    }
    if(this.mode!=='walk')return
    const speed=110/Math.max(1,Math.hypot(u,v))
    const yaw=this.yaw.value
    const intent=new THREE.Vector2(Math.sin(yaw)*u+Math.cos(yaw)*v,-Math.cos(yaw)*u+Math.sin(yaw)*v)
    this.velocity.lerp(intent.multiplyScalar(speed),1-Math.exp(-dt*22))
    if(this.velocity.lengthSq()<.25)this.velocity.set(0,0)
    const p=this.eye.position
    const x=p.x,z=p.z
    if(walkable(x+this.velocity.x*dt,z))p.x+=this.velocity.x*dt
    if(walkable(p.x,z+this.velocity.y*dt))p.z+=this.velocity.y*dt
    const distance=Math.hypot(p.x-x,p.z-z)
    this.stride+=distance*.14
    const bob=reduced.matches?0:Math.sin(this.stride)*.55*Math.min(distance/(dt*110),1)
    p.y=this.baseHeight+bob
    const r=roomAt(p.x,p.z)
    if(r&&this.active!==r){this.active=r;this.alternate=false;this.onRoom(r)}
  }
  private integrate(now:number){
    let remaining=clamp((now-this.motionTime)*.001,0,.35)
    this.motionTime=now
    // Substeps keep thin door leaves solid during long frames.
    while(remaining>0){
      const step=Math.min(1/80,remaining)
      this.travel(step)
      remaining-=step
    }
  }
  private step=(now:number)=>{
    this.frame=0
    if(document.hidden)return
    const dt=this.lastInput?Math.max(0,(now-this.lastInput)/1000):1/60
    this.lastInput=now
    let moving=this.keys.size>0||this.velocity.lengthSq()>.01
    if(moving)this.integrate(now)
    for(const spring of this.springs)if(spring.advance(dt))moving=true
    const animated=this.mode==='walk'&&!reduced.matches&&!document.querySelector('dialog[open]')
    if(this.fence){
      const gl=this.renderer.getContext() as WebGL2RenderingContext
      if(gl.clientWaitSync(this.fence,0,0)===gl.TIMEOUT_EXPIRED){
        this.schedule()
        return
      }
      gl.deleteSync(this.fence)
      this.fence=null
      const cost=now-this.submitted
      this.nextIdle=this.submitted+Math.max(1000/30,cost>100?cost*4:cost)
    }
    if(this.dirty||moving||(animated&&now>=this.nextIdle)){
      this.render(now)
      this.dirty=moving
    }
    if(moving||animated||this.fence)this.schedule()
    else this.lastInput=0
  }
  move(key:string,down:boolean){
    if(down===this.keys.has(key))return
    const now=performance.now()
    if(this.keys.size)this.integrate(now)
    else this.motionTime=now
    if(down){
      this.interrupt()
      this.keys.add(key)
    }else this.keys.delete(key)
    this.draw()
  }
  private events(){
    const el=this.canvas
    window.addEventListener('resize',this.resize)
    window.addEventListener('blur',()=>this.keys.clear())
    document.addEventListener('visibilitychange',()=>this.draw())
    document.addEventListener('close',()=>this.draw(),true)
    reduced.addEventListener('change',()=>this.draw())
    window.addEventListener('keydown',e=>{
      const k=e.key.toLowerCase()
      if(document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey)return
      if(['arrowup','arrowright','arrowdown','arrowleft','w','a','s','d'].includes(k)){
        e.preventDefault()
        this.move(k,true)
      }
    })
    window.addEventListener('keyup',e=>this.move(e.key.toLowerCase(),false))
    el.addEventListener('contextmenu',e=>e.preventDefault())
    el.addEventListener('wheel',e=>{
      e.preventDefault()
      this.changeZoom(Math.exp(-clamp(e.deltaY,-120,120)*.0016))
    },{passive:false})
    el.addEventListener('pointerdown',e=>{
      this.interrupt()
      el.setPointerCapture(e.pointerId)
      this.dragLength=0
      this.pointer.set(e.pointerId,new THREE.Vector2(e.clientX,e.clientY))
      if(this.pointer.size===2){
        const [p,q]=[...this.pointer.values()]
        this.pinch=p.distanceTo(q)
      }
    })
    el.addEventListener('pointermove',e=>{
      const pt=this.pointer.get(e.pointerId)
      if(!pt)return
      const dx=e.clientX-pt.x,dy=e.clientY-pt.y
      this.dragLength+=Math.abs(dx)+Math.abs(dy)
      pt.set(e.clientX,e.clientY)
      if(this.pointer.size===2){
        const [p,q]=[...this.pointer.values()]
        const distance=p.distanceTo(q)
        if(this.pinch>8)this.changeZoom(distance/this.pinch)
        this.pinch=distance
        this.panX.target+=dx/2;this.panY.target+=dy/2
      }else if(this.mode==='walk'){
        this.yaw.target-=dx*.004
        this.pitch.target=clamp(this.pitch.target+dy*.004,-1.34,1.34)
      }else if(e.buttons===2||e.shiftKey||this.mode==='plan'){
        this.panX.target+=dx;this.panY.target+=dy
      }else{
        this.azimuth.target-=dx*.27
        this.elevation.target=clamp(this.elevation.target+dy*.24,20,86)
      }
      this.draw()
    })
    el.addEventListener('lostpointercapture',e=>this.pointer.delete(e.pointerId))
    el.addEventListener('pointerup',e=>{
      if(this.dragLength<5&&this.mode==='plan'){
        const p=new THREE.Vector3(e.clientX/this.w*2-1,1-e.clientY/this.h*2,0).unproject(this.camera)
        const r=roomAt(p.x,p.z)
        if(r)this.pinEls[rooms.indexOf(r)].click()
      }
    })
  }
}
