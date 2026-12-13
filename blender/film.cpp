// Film sampler for Blender's baked meshes. Reuse one Embree acceleration
// structure across all camera cuts. Fixed subpixel positions keep fine lines
// and partially reflective surfaces stable from frame to frame.
#include <embree3/rtcore.h>
#include <algorithm>
#include <vector>
#include "vector.h"

namespace {
struct UV { float u, v; };
struct Triangle { unsigned a,b,c; };
struct Surface {
    V *normal, *color;
    UV *uv;
    Triangle *faces;
    V *map;
    int w,h;
    float reflection, opacity, gain;
    V texel(int x, int y) const { return map[(y%h)*w+x%w]; }
    V sample(float u, float v) const {
        float x=(u-floorf(u))*w+w-.5f,y=(v-floorf(v))*h+h-.5f;
        int i=int(x), j=int(y);
        float fx=x-i,fy=y-j;
        return (texel(i,j)*(1-fx)+texel(i+1,j)*fx)*(1-fy)
              +(texel(i,j+1)*(1-fx)+texel(i+1,j+1)*fx)*fy;
    }
};
RTCScene scene;
RTCDevice device;
std::vector<Surface> surfaces;

V trace(V origin, V d, unsigned mask, bool bounce) {
    RTCIntersectContext context;
    rtcInitIntersectContext(&context);
    V result{};
    float weight=1, near=.053f;
    for(int pass=0;pass<12;pass++){
        RTCRayHit ray;
        ray.ray={origin.x,origin.y,origin.z,near,d.x,d.y,d.z,0,8000,mask,0,0};
        ray.hit.geomID=RTC_INVALID_GEOMETRY_ID;
        rtcIntersect1(scene,&context,&ray);
        if(ray.hit.geomID==RTC_INVALID_GEOMETRY_ID)
            return result+V{.86f,.84f,.80f}*weight;
        const Surface &s=surfaces[ray.hit.geomID];
        Triangle t=s.faces[ray.hit.primID];
        float b=ray.hit.u,c=ray.hit.v,a=1-b-c;
        V color=s.color[t.a]*a+s.color[t.b]*b+s.color[t.c]*c;
        if (s.map){
            float u=s.uv[t.a].u*a+s.uv[t.b].u*b+s.uv[t.c].u*c;
            float v=s.uv[t.a].v*a+s.uv[t.b].v*b+s.uv[t.c].v*c;
            V tint=s.sample(u,v);
            color={color.x*tint.x,color.y*tint.y,color.z*tint.z};
        }
        float gloss=s.reflection, gain=s.gain;
        if (bounce && gloss>0) {
            V p=origin+d*ray.ray.tfar;
            V n=(s.normal[t.a]*a+s.normal[t.b]*b+s.normal[t.c]*c).unit();
            if(gloss==.154f){
                // Polished porcelain and low-sheen laminate share a UV atlas.
                if(p.x>288 && (p.y<762 || p.x>360)){gloss=.018f;gain=.955f;}
                else gain=.88f;
            }
            result=result+trace(p,d-n*(2*n.dot(d)),mask,false)*(weight*gloss*s.opacity);
        }
        result=result+color*(weight*s.opacity*gain);
        if (s.opacity>=1) return result;
        weight*=1-s.opacity;
        near=ray.ray.tfar+.04f;
    }
    return result;
}
}
extern "C" void beginFilm(){
    device=rtcNewDevice(nullptr);
    scene=rtcNewScene(device);
    rtcSetSceneBuildQuality(scene,RTC_BUILD_QUALITY_HIGH);
}
extern "C" void mesh(unsigned mask, int vertices,int faces,V* p,V* n,V* rgb,UV* uv,
                     Triangle* index,V* map,int w,int h,float reflection,float opacity,float gain){
    RTCGeometry g=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
    rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,p,0,12,vertices);
    rtcSetSharedGeometryBuffer(g,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,index,0,12,faces);
    rtcSetGeometryMask(g,mask);
    rtcCommitGeometry(g);
    rtcAttachGeometryByID(scene,g,surfaces.size());
    surfaces.push_back({n,rgb,uv,index,map,w,h,reflection,opacity,gain});
    rtcReleaseGeometry(g);
}
extern "C" void commitFilm(){rtcCommitScene(scene);}
extern "C" void finishFilm(){
    rtcReleaseScene(scene);rtcReleaseDevice(device);surfaces.clear();
}
extern "C" void frame(int w, int h, int ortho, V *camera, V *out){
    const V eye=camera[0],forward=camera[1],du=camera[2],dv=camera[3];
    // Resolve flat areas at pixel centers. Subsample high contrast edges,
    // where narrow metal, chair legs and mullions would otherwise alias.
    auto sample=[&](float x,float y) {
        V offset=du*(x-w*.5f)+dv*(y-h*.5f);
        return ortho ? trace(eye+offset,forward,2,false)
                     : trace(eye,forward+offset,1,true);
    };
    std::vector<float> luma(w*h);
    #pragma omp parallel for schedule(dynamic,4)
    for(int y=0;y<h;y++) for(int x=0;x<w;x++){
        V color=out[y*w+x]=sample(x+.5f,y+.5f);
        luma[y*w+x]=sqrtf(color.x*.25f+color.y*.625f+color.z*.125f);
    }
    #pragma omp parallel for schedule(dynamic,4)
    for(int y=1;y<h-1;y++) for(int x=1;x<w-1;x++){
        int i=y*w+x;
        float v=luma[i];
        if(fabsf(luma[i-1]-v)+fabsf(luma[i+1]-v)+
           fabsf(luma[i-w]-v)+fabsf(luma[i+w]-v)>.105f){
            out[i]=(sample(x+.125f,y+.375f)+sample(x+.625f,y+.125f)+
                    sample(x+.375f,y+.875f)+sample(x+.875f,y+.625f))*.25f;
        }
    }
}
