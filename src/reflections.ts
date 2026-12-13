import * as THREE from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { perimeter } from './rooms'

// Both planar passes use the same geometry and lighting as the eye camera.
// The tile coat blends over the original UVs, grout and baked contact shadows.
function planar(geometry:THREE.BufferGeometry, opacity:number, blur:number) {
  const surface = new Reflector(geometry,{
    textureWidth:768, textureHeight:512, multisample:0,
    shader:{
      uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null}},
      vertexShader:`
        uniform mat4 textureMatrix;
        varying vec4 projected;
        void main(){
          projected=textureMatrix * vec4(position,1.0);
          gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.0);
        }`,
      fragmentShader:`
        uniform sampler2D tDiffuse;
        varying vec4 projected;
        void main(){
          vec2 p=projected.xy/projected.w;
          vec2 d=vec2(${blur.toFixed(5)});
          vec3 reflected=texture2D(tDiffuse,p).rgb*.4;
          reflected+=.15*(texture2D(tDiffuse,p+d).rgb+texture2D(tDiffuse,p-d).rgb
            +texture2D(tDiffuse,p+vec2(d.x,-d.y)).rgb+texture2D(tDiffuse,p+vec2(-d.x,d.y)).rgb);
          gl_FragColor=vec4(reflected,${opacity.toFixed(3)});
          #include <colorspace_fragment>
        }`
    }
  })
  // Standard RGBA works on mobile devices without floating point render targets.
  surface.getRenderTarget().texture.type=THREE.UnsignedByteType
  const material=surface.material as THREE.ShaderMaterial
  material.transparent=true
  material.depthWrite=false
  surface.renderOrder=2
  surface.visible=false
  return surface
}

export function reflections(scene:THREE.Scene) {
  const tileOutline=[...perimeter.slice(0,4),[282,254],[282,766],[360,766],[360,1048],[149,1048],[149,994],[16,994]]
  const shape=new THREE.Shape(tileOutline.map(([x,y])=>new THREE.Vector2(x,-y)))
  const floor=planar(new THREE.ShapeGeometry(shape),.165,.0018)
  floor.rotation.x=-Math.PI/2
  floor.position.y=.13
  const wardrobe=planar(new THREE.PlaneGeometry(20.9,156.6),.97,0)
  wardrobe.position.set(684,78.5,810.3)
  scene.add(floor,wardrobe)

  return (eye?:THREE.PerspectiveCamera)=>{
    // These rooms cannot see each other's reflecting surfaces. Only render
    // the plane in the current area and avoid nested reflection cameras.
    const p=eye?.position
    floor.visible=!!p && (p.x<289 || (p.z>758 && p.x<380))
    wardrobe.visible=!!p && p.x>558 && p.z>810
  }
}
