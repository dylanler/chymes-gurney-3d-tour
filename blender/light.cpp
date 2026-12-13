// Precompute diffuse irradiance on the architectural mesh for both renderers.
// All distances in reference-plan pixels. The ceiling is a soft light source.
#include <embree3/rtcore.h>
#include <cmath>
#include <algorithm>
#include <cstdint>
#include <vector>
using namespace std;
#include "vector.h"
struct Lamp{V center; float strength,radius;};
static RTCScene scene;
static float distanceTo(V p,V d,float len){
    RTCIntersectContext ctx;
    rtcInitIntersectContext(&ctx);
    RTCRayHit ray{};
    ray.ray={p.x,p.y,p.z,.11f,d.x,d.y,d.z,0,len,0xffffffff,0,0};
    ray.hit.geomID=RTC_INVALID_GEOMETRY_ID;
    rtcIntersect1(scene,&ctx,&ray);
    return ray.ray.tfar;
}
extern "C" void bake(int count,int faces,V* positions,V* normals, unsigned* triangles,
                     int lights,Lamp* lamp,V* output,int N){
    RTCDevice device=rtcNewDevice(nullptr);
    scene=rtcNewScene(device);
    auto geom=rtcNewGeometry(device,RTC_GEOMETRY_TYPE_TRIANGLE);
    rtcSetSharedGeometryBuffer(geom,RTC_BUFFER_TYPE_VERTEX,0,RTC_FORMAT_FLOAT3,positions,0,12,count);
    rtcSetSharedGeometryBuffer(geom,RTC_BUFFER_TYPE_INDEX,0,RTC_FORMAT_UINT3,triangles,0,12,faces);
    rtcCommitGeometry(geom);rtcAttachGeometry(scene,geom);rtcReleaseGeometry(geom);rtcCommitScene(scene);
    vector<V> rays;
    for(int i=0;i<N;++i){
        float a=i*2.399963f,u=(i+.5f)/N;
        rays.push_back({sqrtf(u)*cosf(a),sqrtf(u)*sinf(a),sqrtf(1-u)});
    }
    #pragma omp parallel for schedule(dynamic,256)
    for(int i=0;i<count;++i){
        V n=normals[i],p=positions[i]+n*.25f;
        V s=n.cross(abs(n.z)<.9f?V{0,0,1}:V{0,1,0}).unit(),t=n.cross(s);
        float ao=0, sky=0;
        for(auto q:rays){
            V d=s*q.x+t*q.y+n*q.z;
            float r=distanceTo(p,d,460);
            ao+=r/(r+34);
            if (r>459 && d.z>-.12f) sky+=1;
        }
        ao/=N;sky/=N;
        float a=(.28f+.61f*ao+.16f*sky)*(.26f+.78f*ao)*(.96f+.15f*n.z);
        V rgb=V{1,.992f,.988f}*a;
        V sun={.53f,-.745f,.41f};
        if(n.dot(sun)>0 && p.z<222){
            float sunlit=0;
            for(int j=0;j<20;++j){
                V d=sun+rays[j]*(.135f);
                if (distanceTo(p,d,730)>=730) sunlit+=.05;
            }
            rgb=rgb+V{.76f,.89f,1.f}*(sunlit*.26f*n.dot(sun));
        }
        for(int j=0;j<lights;++j){
            auto l=lamp[j];V offset=l.center-p; float r=sqrtf(offset.dot(offset)); V d=offset.unit();
            float f=l.strength/(1+r*r/(l.radius*l.radius));
            if (r>l.radius*5||n.dot(d)<=0||f<.02f) continue;
            float open=0;
            for(int k=0;k<8;k++){
                V q=offset+rays[k*2]*min(12.f,r*.22f);
                if(distanceTo(p,q.unit(),sqrtf(q.dot(q))-1)>=sqrtf(q.dot(q))-1)open+=.125;
            }
            rgb=rgb+(l.radius>120?V{.72f,.88f,1.13f}:V{1,.827f,.646f})*(f*.74f*open*n.dot(d));
        }
        output[i]=rgb;
    }
    rtcReleaseScene(scene);rtcReleaseDevice(device);
}
