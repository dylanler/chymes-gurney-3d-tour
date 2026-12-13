"""Build the model, light it once, and render with Blender Cycles.

blender -b -t 8 -P blender/build_chymes_gurney.py -- bake web test
Targets: bake web test check photos movie save. See blender/README.md.
"""
import sys
import os
import pathlib
import site
import subprocess
import struct
import json
import gzip
import time
import math
import ctypes
import bpy
from mathutils import Vector
site.addsitedir(site.getusersitepackages())
ROOT=pathlib.Path(__file__).resolve().parents[1]
os.chdir(ROOT)
sys.path.insert(0,str(ROOT/'blender'))
import numpy as np
import geometry as model

WORK=ROOT/'.work'
WORK.mkdir(exist_ok=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['bake','web','test']
S=model.SCALE
def cache():
    model.construct()
    all_p=[];all_n=[];tris=[];parts=[];start=0
    for (layer,mat),(p,n,c,uv,f) in model.batches.items():
        all_p.append(p);all_n.append(n)
        faces=np.array(f,'uint32')
        if layer in ['unit','tall'] and mat not in ['glass','smoke','lit']:
            tris.append(faces+start)
        parts.append((layer,mat,np.array(p,'f'),np.array(n,'f'),np.array(c,'f')/255,np.array(uv,'f'),faces,start))
        start+=len(p)
    so=WORK/'light.so'
    subprocess.run(['g++','-fPIC','-shared','-O3','-ffast-math','-fopenmp','blender/light.cpp','-o',str(so),'-lembree3'],check=True)
    pos=np.concatenate(all_p,dtype='f');norm=np.concatenate(all_n,dtype='f')
    index=np.concatenate(tris)
    lamps=np.array(model.lights,'f')
    rgb=np.empty_like(pos)
    print('Precomputing light on',len(pos),'vertices',flush=True)
    ptr=lambda a: ctypes.c_void_p(a.ctypes.data)
    ctypes.CDLL(str(so)).bake(len(pos),len(index),ptr(pos),ptr(norm),ptr(index),len(lamps),ptr(lamps),ptr(rgb),48 if 'draft' in args else 144)
    result=[]
    for layer,mat,p,n,c,uv,f,start in parts:
        light=rgb[start:start+len(p)]
        if mat in ('lit','kl') or layer=='cap':light=np.ones_like(light)
        if mat in ('grain','stone','linen'):light*=1.33
        if mat=='linen': light*=1.13
        if mat=='velvet': light*=1.55
        if mat in ('glass','smoke','mirror'):light=np.ones_like(light)
        # Mild shoulder to retain near-white detail.
        if mat not in ('lit','kl','smoke','glass','mirror') and layer!='cap':
            light*=.709
        col=(c**2.2)*light
        bright=np.max(col,axis=1,keepdims=True)
        col*=np.where(bright>.79,(.79+.21*(1-np.exp(-4*np.maximum(0,bright-.79))))/np.maximum(bright,.01),1)
        result.append((layer,mat,p,n,np.uint8(np.clip(col**(1/2.2)*255,0,255)),uv,f))
    import pickle
    with open(WORK/'baked','wb') as fh:pickle.dump(result,fh,protocol=5)
    return result

def web(parts):
    # Compact interleaved arrays in a gzip envelope. Normals are used in baking only.
    with gzip.open('public/apartment.bin','wb',compresslevel=8) as file:
        for layer,mat,p,n,c,uv,f in parts:
            file.write(struct.pack('<12s12sII',layer.encode(),mat.encode(),len(p),len(f)))
            file.write(np.int16(p*16).tobytes() if mat!='kl' else np.int16(p*4).tobytes())
            file.write(np.int16(uv*2048).tobytes())
            file.write(c.tobytes())
            file.write(f[:,[0,2,1]].tobytes())
    subprocess.run(["node","blender/optimize.mjs","public/apartment.bin","public/apartment.bin"],check=True)
    print('Model published',flush=True)

REFLECTIONS={'floor':(.154,.048),'mirror':(.94,.0),'screen':(.055,.04),
                'brass':(.34,.12),'steel':(.034,.08),'china':(.16,.11),
                'smoke':(.68,.034),'quilt':(.026,.07)}
TEXTURES=['kl','linen','grain','stone','floor','bath','butcher','cushion','quilt','chevron','velvet','mocha']

def shader(mat):
    m=bpy.data.materials.new(mat or 'Solid')
    m.use_nodes=True
    nodes=m.node_tree.nodes;nodes.clear()
    link=m.node_tree.links.new
    color=nodes.new('ShaderNodeVertexColor').outputs[0]
    m.cycles.use_multiple_importance_sampling=False
    if mat in TEXTURES:
        texture='daylight' if mat=='kl' else mat
        img=nodes.new('ShaderNodeTexImage')
        img.image=bpy.data.images.load(str(ROOT/f'public/{texture}.jpg'),check_existing=True)
        mix=nodes.new('ShaderNodeMixRGB')
        mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
        link(color,mix.inputs[1]);link(img.outputs[0],mix.inputs[2])
        color=mix.outputs[0]
    emit=nodes.new('ShaderNodeEmission')
    link(color,emit.inputs[0])
    if mat=='lit':emit.inputs[1].default_value=3.8
    if mat=='kl':emit.inputs[1].default_value=1.32
    out=emit.outputs[0]
    # Add the reflected ray to the baked diffuse pass. The bedroom floors
    # have a low sheen, with the stronger reflections confined to porcelain.
    if mat in REFLECTIONS:
        strength,roughness=REFLECTIONS[mat]
        spec=nodes.new('ShaderNodeBsdfGlossy')
        spec.inputs[1].default_value=roughness
        spec.inputs[0].default_value=(strength,)*3+(1,)
        if mat=='mirror':emit.inputs[1].default_value=.044
        if mat=='smoke':emit.inputs[1].default_value=.19
        if mat=='floor':
            coord=nodes.new('ShaderNodeSeparateXYZ')
            link(nodes.new('ShaderNodeTexCoord').outputs['UV'],coord.inputs[0])
            def op(name,a,b):
                node=nodes.new('ShaderNodeMath');node.operation=name
                link(a,node.inputs[0])
                if isinstance(b,float):node.inputs[1].default_value=b
                else:link(b,node.inputs[1])
                return node.outputs[0]
            hall=op('LESS_THAN',coord.outputs[0],.253)
            kitchen=op('MULTIPLY',op('GREATER_THAN',coord.outputs[1],.257),op('LESS_THAN',coord.outputs[0],.316))
            polished=op('MAXIMUM',hall,kitchen)
            link(op('ADD',op('MULTIPLY',polished,strength-.018),.018),spec.inputs[0])
            link(op('SUBTRACT',op('MULTIPLY',polished,-.075),-.955),emit.inputs[1])
        add=nodes.new('ShaderNodeAddShader')
        link(out,add.inputs[0]);link(spec.outputs[0],add.inputs[1]);out=add.outputs[0]
    if mat in ('glass','smoke'):
        mix=nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value=.05 if mat=='glass' else .54
        link(nodes.new('ShaderNodeBsdfTransparent').outputs[0],mix.inputs[1])
        link(out,mix.inputs[2]);out=mix.outputs[0]
    link(out,nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return m

def blender_scene(parts):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.use_denoising=False
    scene.cycles.max_bounces=1
    scene.cycles.glossy_bounces=1
    scene.view_settings.view_transform="Standard"
    scene.cycles.transparent_max_bounces=14
    scene.cycles.use_adaptive_sampling=False
    scene.cycles.sample_clamp_direct=0
    scene.render.fps=24
    scene.render.use_persistent_data=True
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'
    scene.render.image_settings.compression=12
    scene.world=bpy.data.worlds.new('Studio')
    scene.world.color=(.86,.84,.80)
    mats={}
    for layer,mat,p,n,c,uv,f in parts:
        mesh=bpy.data.meshes.new(layer+'_'+mat)
        obj=bpy.data.objects.new(mesh.name,mesh)
        scene.collection.objects.link(obj)
        if mat not in mats:mats[mat]=shader(mat)
        mesh.materials.append(mats[mat])
        xyz=(p*np.array([S,-S,S],dtype='f'))
        loops=f[:,[0,2,1]].flatten().astype('i')
        mesh.vertices.add(len(p))
        mesh.vertices.foreach_set('co',xyz.ravel())
        mesh.loops.add(len(loops))
        mesh.loops.foreach_set('vertex_index',loops)
        mesh.polygons.add(len(f))
        mesh.polygons.foreach_set('loop_start',np.arange(0,len(loops),3,dtype='i'))
        mesh.polygons.foreach_set('loop_total',np.full(len(f),3,dtype='i'))
        mesh.update()
        if mat in ('smoke','china','brass'):
            mesh.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
        colors=mesh.vertex_colors.new()
        rgba=np.ones((len(c),4),'f');rgba[:,:3]=c/255
        colors.data.foreach_set('color',rgba[loops].ravel())
        tex=mesh.uv_layers.new()
        uv=uv.copy()
        uv[:,1]=1-uv[:,1]
        tex.data.foreach_set('uv',uv[loops].ravel())
    cam=bpy.data.cameras.new('Architectural')
    scene.camera=bpy.data.objects.new('Camera',cam)
    scene.collection.objects.link(scene.camera)
    cam.clip_start=.012
    cam.clip_end=170
    return scene

# In-room dolly paths. Cuts between discrete setups avoid passing through partitions.
# (Start frame, exclusive end, start eye, end eye, first and last aim, horizontal FOV.)
shots=[
 (0,42,(78,928,120),(88,831,118),(144,537,96),(153,467,97),82),
 (42,82,(93,309,108),(85,354,117),(214,713,109),(202,712,110),84),
 (82,164,(220,792,117),(315,864,110),(243,984,90),(222,984,86),84),
 (164,206,(384,1027,98),(402,1011,95),(423,895,69),(416,898,72),93),
 (206,271,(265,564,115),(215,557,113),(102,742,98),(108,750,101),85),
 (271,362,(51,622,137),(56,536,126),(163,361,78),(165,324,81),92),
 (362,451,(380,521,107),(483,509,96),(539,699,91),(520,726,93),82),
 (451,501,(366,487,112),(352,449,106),(361,393,78),(377,370,111),106),
 (501,536,(332,805,118),(423,810,115),(521,818,102),(515,846,93),86),
 (536,582,(495,853,116),(496,880,110),(518,945,68),(510,977,66),95),
 (582,622,(768,970,105),(712,958,104),(620,824,84),(618,811,80),87),
 (622,670,(583,810,118),(648,835,107),(729,972,78),(733,987,77),88),
 (670,698,(902,912,142),(929,877,136),(806,841,64),(806,831,62),76),
]
def pose(f):
    for start,end,p,q,u,v,angle in shots:
        if start<=f<end:
            t=(f-start)/(end-start-1);t=t*.55+.45*t*t*(3-2*t)
            return tuple(np.array(p)*(1-t)+np.array(q)*t),tuple(np.array(u)*(1-t)+np.array(v)*t),angle
    return None

def set_view(scene,f):
    cam=scene.camera
    def world(p):return Vector((p[0]*S,-p[1]*S,p[2]*S))
    view=pose(f)
    for ob in scene.objects:
        if ob.type!='MESH':continue
        layer=ob.name.split('_')[0]
        ob.hide_render=layer=='cap' if view else layer not in ['unit','cap','lowpaint']
    if view:
        p,u,angle=view
        cam.data.type='PERSP'
        cam.data.lens=18/math.tan(math.radians(angle/2))
        cam.location=world(p)
        cam.rotation_euler=(world(u)-world(p)).to_track_quat('-Z','Y').to_euler()
    else:
        t=(f-698)/93
        a=math.radians(27+28*t)
        e=math.radians(49+18*t)
        ray=Vector((-math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))
        rot=(-ray).to_track_quat('-Z','Y')
        bounds=np.array([rot.inverted()@world((x,y,z)) for x,y in model.outline for z in [-14,138]])
        mid=(bounds.max(axis=0)+bounds.min(axis=0))*.5
        ext=bounds.max(axis=0)-bounds.min(axis=0)
        cam.data.type='ORTHO'
        cam.data.ortho_scale=max(ext[0],ext[1]*16/9)*1.08
        cam.location=rot@Vector(mid)+ray*35
        cam.rotation_euler=rot.to_euler()
def render(f,path,w,samples=4):
    set_view(scene,f)
    scene.render.resolution_x=w;scene.render.resolution_y=int(w*9/16)
    scene.cycles.samples=samples
    scene.render.filepath=str(ROOT/path)
    bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    if 'bake' in args or not (WORK/'baked').exists():
        parts=cache()
    else:
        import pickle
        with open(WORK/'baked','rb') as fh:parts=pickle.load(fh)
    if 'web' in args:web(parts)
    scene=blender_scene(parts)
    if 'save' in args:
        set_view(scene,750)
        bpy.ops.wm.save_as_mainfile(filepath=str(WORK/'chymes.blend'))
    if 'review' in args:
        for f in [291,232,108,403,639,600,176,670]:
            render(f,f'.work/test/{f}.png',864,3)
    if 'angles' in args:
        for f in [271,303,361,232,126,403,623,33,362,450,750]:
            render(f,f'.work/test/{f}.png',736,2)
    if 'preview' in args:
        for f in [303,232,126,403,623,33,362,450,750]:
            render(f,f'.work/test/{f}.png',800,2)
    if 'bench' in args:
        for f in [0,3,5,230,289,490,600,750]:
            render(f,f'.work/bench/{f}.png',960,2)
    if 'test' in args:
        for f in [310,405,744,33,120,186,240,476,516,554,620,680]:
            render(f,f'.work/test/{f}.png',640,3)
    if 'retake' in args:
        for f in (164,205,451,500,663,697):
            render(f,f'.work/check/{f:04}.png',480,2)
    if 'check' in args:
        for f in [v for start,end,*_ in shots for v in (start,end-1)]+[698,791]:
            render(f,f'.work/check/{f:04}.png',480,2)
    if 'photos' in args:
        for name,f in [('living',291),('dining',232),('kitchen',108),('master',403)]:
            render(f,f'public/renders/{name}.png',1920,12)
        for name,f in [('foyer',33),('yard',189),('ensuite',464),('bath',552),('bedroom',639),('overview',752)]:
            render(f,f'.work/thumbs/{name}.png',800,6)
    if 'movie' in args or 'sample' in args:
        from film import render_movie
        first=next((int(a.split('=')[1]) for a in args if a.startswith('first=')),0)
        render_movie(scene,parts,S,set_view,TEXTURES,REFLECTIONS,'sample' in args,first)
