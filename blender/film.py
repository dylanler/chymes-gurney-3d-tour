"""Render Blender camera moves with the same Embree meshes as the light bake."""
import ctypes as ct
import subprocess
import time
from pathlib import Path
import cv2
import numpy as np
from mathutils import Vector

WORK=Path('.work')
def address(a):
    return ct.c_void_p(a.ctypes.data)

def render_movie(scene,parts,scale,set_view,textures,reflections,preview=False,first=0):
    lib=WORK/'film.so'
    subprocess.run(['g++','-shared','-fPIC','-O3','-march=native','-fopenmp',
                    '-ffast-math','blender/film.cpp','-lembree3','-o',str(lib)],check=True)
    film=ct.CDLL(str(lib.resolve()))
    film.beginFilm()
    arrays=[]  # Keep the buffers referenced by Embree alive until finishFilm().
    maps={}
    def linear(data):
        return np.ascontiguousarray((data.astype('f')/255)**2.2)
    for layer,mat,p,n,c,uv,f in parts:
        mask=3 if layer in ('unit','lowpaint') else 2 if layer=='cap' else 1
        color=linear(c)
        arrays.append(color)
        tex=None
        if mat in textures:
            if mat not in maps:
                name='daylight' if mat=='kl' else mat
                maps[mat]=linear(cv2.imread(f'public/{name}.jpg')[:,:,::-1])
            tex=maps[mat]
        h,w=tex.shape[:2] if tex is not None else (0,0)
        gain={'lit':3.8,'kl':1.32,'mirror':.044,'smoke':.19}.get(mat,1)
        opacity={'glass':.05,'smoke':.54}.get(mat,1)
        film.mesh(mask,len(p),len(f),address(p),address(n),address(color),address(uv),
                  address(f),address(tex) if w else None,w,h,
                  ct.c_float(reflections.get(mat,(0,))[0]),ct.c_float(opacity),ct.c_float(gain))
    film.commitFilm()
    w,h=960,540
    pixels=np.empty((h,w,3),'f')
    frames=[0,42,81,108,176,232,291,403,600,639,750] if preview else range(first,792)
    folder=WORK/('bench' if preview else 'frames')
    folder.mkdir(exist_ok=True)
    cv2.setNumThreads(2)
    for f in frames:
        start=time.monotonic()
        set_view(scene,f)
        cam=scene.camera
        rot=cam.rotation_euler.to_matrix()
        ortho=cam.data.type=='ORTHO'
        width=cam.data.ortho_scale/scale if ortho else 36/cam.data.lens
        camera=np.array([cam.location/scale,rot@Vector((0,0,-1)),
                         rot@Vector((width/w,0,0)),rot@Vector((0,-width/w,0))],'f')
        camera[:,1]*=-1
        film.frame(w,h,int(ortho),address(camera),address(pixels))
        glow=cv2.resize(pixels,(w//4,h//4),interpolation=cv2.INTER_AREA)
        glow=cv2.GaussianBlur(np.maximum(glow-1,0),(17,17),2.3)
        pixels+=.22*cv2.resize(glow,(w,h))
        np.power(np.clip(pixels,0,1),1/2.2,out=pixels)
        path=folder/f'{f:04}.jpg'
        if not cv2.imwrite(str(path),np.uint8(pixels[:,:,::-1]*255+.5),[cv2.IMWRITE_JPEG_QUALITY,97]):
            raise IOError(path)
        print(f'{path} {time.monotonic()-start:.3f}s',flush=True)
    film.finishFilm()
