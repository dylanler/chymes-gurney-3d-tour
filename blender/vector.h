#pragma once
#include <cmath>
struct V {
    float x,y,z;
    V operator+(V v)const{return {x+v.x,y+v.y,z+v.z};}
    V operator-(V v)const{return {x-v.x,y-v.y,z-v.z};}
    V operator*(float k)const{return {x*k,y*k,z*k};}
    float dot(V v)const{return x*v.x+y*v.y+z*v.z;}
    V cross(V v)const{return {y*v.z-z*v.y,z*v.x-x*v.z,x*v.y-y*v.x};}
    V unit()const{return *this*(1.f/sqrtf(dot(*this)+1e-15f));}
};
