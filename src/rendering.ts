import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import type { Light, Mode } from './apartment'

// RenderKit order: linear scene with PMREM, PCF and MSAA, then bright-pass,
// diffusion and a single ACES/sRGB resolve. Keep premultiplied alpha for
// the cutaway, including the portion of a light halo outside its silhouette.
const vertexShader = `
  varying vec2 vUv;
  void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`
const blurShader = `
  varying vec2 vUv;
  uniform sampler2D source, depthMap;
  uniform vec4 projection;
  uniform vec2 stepSize;
  uniform float threshold;
  // Recover view-space distances for either lens. Opposite horizon samples
  // cancel on sloped surfaces. Large depth jumps cannot cast contact shadows.
  float viewZ(vec2 uv){
    float z=texture2D(depthMap,uv).r*2.-1.;
    return (projection.y-projection.w*z)/(projection.x-projection.z*z);
  }
  float horizon(float delta,float span){
    return clamp(delta/span,-1.,1.)*(1.-smoothstep(9.,36.,abs(delta)));
  }
  float contact(){
    float z=viewZ(vUv);
    float ao=0.;
    vec2 axis=vec2(.916,.4);
    float scale=projection.w>.5?1.:clamp(235./z,.55,2.);
    for(int i=0;i<6;i++){
      float radius=(2.+float(i)*1.8);
      vec2 tap=axis*radius*scale*stepSize;
      float a=horizon(z-viewZ(vUv+tap),radius);
      float b=horizon(z-viewZ(vUv-tap),radius);
      ao+=clamp(a+b-.16,0.,1.);
      axis=mat2(.362,.932,-.932,.362)*axis;
    }
    return 1.-ao*.109;
  }
  vec3 sampleAt(vec2 offset){
    vec3 c=texture2D(source,vUv+offset*stepSize).rgb;
    float l=max(.0001, dot(c,vec3(.2126,.7152,.0722)));
    return min(c,vec3(8.))*max(0.,1.-threshold/l);
  }
  void main(){
    vec3 c=.25*sampleAt(vec2(0.));
    c+=.125*(sampleAt(vec2(1.,0.))+sampleAt(vec2(-1.,0.))
          +sampleAt(vec2(0.,1.))+sampleAt(vec2(0.,-1.)));
    c+=.0625*(sampleAt(vec2(1.,1.))+sampleAt(vec2(-1.,1.))
          +sampleAt(vec2(-1.,-1.))+sampleAt(vec2(1.,-1.)));
    gl_FragColor=vec4(c,threshold>0.?contact():1.);
  }`
const outputShader = `
  varying vec2 vUv;
  uniform sampler2D beauty, nearGlow, farGlow, shade;
  void main(){
    vec4 raw=texture2D(beauty,vUv);
    raw.rgb*=texture2D(shade,vUv).a;
    vec3 bloom=texture2D(nearGlow,vUv).rgb*.28+texture2D(farGlow,vUv).rgb*.51;
    float halo=clamp(max(max(bloom.r,bloom.g),bloom.b)*1.8,0.,1.);
    float alpha=raw.a+halo*(1.-raw.a);
    gl_FragColor=vec4((raw.rgb+bloom)/max(alpha,.001),alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb*=alpha;
  }`

class Highlights {
  private target = (samples=0) => new THREE.WebGLRenderTarget(1,1,{
    type:THREE.HalfFloatType,samples,depthBuffer:samples>0,
    depthTexture:samples?new THREE.DepthTexture(1,1):null
  })
  private beauty=this.target(4)
  private levels=[this.target(),this.target(),this.target(),this.target()]
  private blur=new THREE.ShaderMaterial({
    vertexShader,fragmentShader:blurShader,depthTest:false,depthWrite:false,
    uniforms:{
      source:{value:null},threshold:{value:0},stepSize:{value:new THREE.Vector2()},
      depthMap:{value:this.beauty.depthTexture},projection:{value:new THREE.Vector4()}
    }
  })
  private output=new THREE.ShaderMaterial({
    vertexShader,fragmentShader:outputShader,depthTest:false,depthWrite:false,
    uniforms:{
      beauty:{value:this.beauty.texture},nearGlow:{value:this.levels[1].texture},
      farGlow:{value:this.levels[3].texture},shade:{value:this.levels[0].texture}
    }
  })
  private quad=new FullScreenQuad(this.output)

  resize(w:number,h:number){
    this.beauty.setSize(w,h)
    for(const target of this.levels){
      w=Math.max(1,w>>1)
      h=Math.max(1,h>>1)
      target.setSize(w,h)
    }
  }

  render(renderer:THREE.WebGLRenderer,scene:THREE.Scene,camera:THREE.Camera){
    renderer.setRenderTarget(this.beauty)
    renderer.render(scene,camera)
    this.quad.material=this.blur
    const u=this.blur.uniforms
    const e=camera.projectionMatrix.elements
    u.projection.value.set(e[10],e[14],e[11],e[15])
    let prev=this.beauty
    for(const level of this.levels){
      u.source.value=prev.texture
      u.threshold.value=prev===this.beauty?1.28:0
      u.stepSize.value.set(1/prev.width,1/prev.height)
      renderer.setRenderTarget(level)
      this.quad.render(renderer)
      prev=level
    }
    renderer.setRenderTarget(null)
    this.quad.material=this.output
    this.quad.render(renderer)
  }
}

const looks={
  day:{sun:0xffefd0,key:2.95,env:1.05,rim:0xb8ddff,fill:.82,exposure:1.05},
  gold:{sun:0xffb361,key:4.25,env:.36,rim:0x8dbaff,fill:.91,exposure:1.02},
  night:{sun:0x86acff,key:1.68,env:.34,rim:0x719eff,fill:.75,exposure:1.05}
}

export class Lighting {
  private sun=new THREE.DirectionalLight()
  private rim=new THREE.DirectionalLight()
  private post?:Highlights
  private position=new THREE.Vector3(427,35,671)
  constructor(private renderer:THREE.WebGLRenderer,private scene:THREE.Scene){
    renderer.outputColorSpace=THREE.SRGBColorSpace
    renderer.toneMapping=THREE.ACESFilmicToneMapping
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=THREE.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate=false
    const {sun,rim}=this
    sun.castShadow=true
    sun.target.position.copy(this.position)
    sun.shadow.mapSize.set(2048,2048)
    Object.assign(sun.shadow.camera,{left:-700,right:700,top:700,bottom:-700,near:10,far:2700})
    sun.shadow.normalBias=.48
    sun.shadow.bias=-.00016
    sun.shadow.camera.updateProjectionMatrix()
    rim.position.set(-.75,.36,.63)
    scene.add(sun,rim,sun.target)
    const env=new RoomEnvironment()
    const pmrem=new THREE.PMREMGenerator(renderer)
    scene.environment=pmrem.fromScene(env,.025,.1,100,{size:128}).texture
    pmrem.dispose()
    env.dispose()
    if(renderer.extensions.has('EXT_color_buffer_float'))this.post=new Highlights()
  }
  resize(w:number,h:number){
    const r=this.renderer
    r.setPixelRatio(Math.min(2,window.devicePixelRatio||1))
    r.setSize(w,h,false)
    this.post?.resize(r.domElement.width,r.domElement.height)
  }
  set(light:Light,mode:Mode){
    const {sun,rim,scene,renderer}=this
    const look=looks[light]
    const walk=mode==='walk'
    scene.environmentIntensity=look.env*(walk?1.23:1)
    sun.color.setHex(look.sun)
    sun.intensity=look.key
    sun.position.set(650,light==='day'?1080:535,-970).add(this.position)
    rim.color.setHex(look.rim)
    rim.intensity=look.fill
    renderer.toneMappingExposure=look.exposure
    renderer.shadowMap.needsUpdate=true
  }
  draw(camera:THREE.Camera){
    if(this.post)this.post.render(this.renderer,this.scene,camera)
    else this.renderer.render(this.scene,camera)
  }
}
