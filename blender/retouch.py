"""Retouch palette UVs of existing GLBs, preserving their geometry and rig.
Run with Blender: blender -b --python blender/retouch.py
Writes to a separate folder for review rather than overwriting approved assets.
"""
import bpy, os, math
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'retouched'
OUT.mkdir(exist_ok=True)
def swatch(index,size):
    return ((index % (size//8)*8+4)/size,(index//(size//8)*8+4)/size)
for path in [*sorted((ROOT/'models/vehicles').glob('*.glb')), *sorted((ROOT/'models/drivers').glob('*.glb')), ROOT/'models/props/pine.glb', ROOT/'models/props/round_tree.glb']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    count=0
    for obj in bpy.context.scene.objects:
        if obj.type!='MESH': continue
        mesh=obj.data; uv=mesh.uv_layers.active
        if not uv: continue
        # Keep exact palette swatch coordinates. Alternate dark rubber tread facets.
        if obj.name.startswith('wheel_'):
            old=swatch(4,64); new=swatch(12,64)
            for poly in mesh.polygons:
                center=poly.center
                angle=math.atan2(center.y,center.z)
                if int((angle+math.pi)*8/math.tau)%2: continue
                if all((uv.data[i].uv.x-old[0])**2+(uv.data[i].uv.y-old[1])**2<0.000001 for i in poly.loop_indices):
                    for i in poly.loop_indices: uv.data[i].uv=new
                    count+=1
        if path.parent.name == 'drivers' and path.stem != 'skeleton' and obj.name == 'body':
            # A narrow knitted cuff on the sleeve: use the approved darker palette
            # on the outer arm facet, not on fur, facial textures or the head.
            colors={14:15, 3:18, 19:20, 24:15, 25:15, 42:15}
            for poly in mesh.polygons:
                c=poly.center
                if not (.13 < abs(c.x) < .26 and -.26 < c.y < -.12 and .20 < c.z < .32): continue
                for old,new in colors.items():
                    pos=swatch(old,128)
                    if all((uv.data[i].uv.x-pos[0])**2+(uv.data[i].uv.y-pos[1])**2<0.000001 for i in poly.loop_indices):
                        for i in poly.loop_indices: uv.data[i].uv=swatch(new,128)
                        count+=1
                        break
        if path.parent.name == 'props':
            old,new=(28,29) if path.stem=='pine' else (30,31)
            # Deeper undersides on foliage help silhouettes read in the distance.
            for poly in mesh.polygons:
                if poly.normal.z > -.15: continue
                pos=swatch(old,64)
                if all((uv.data[i].uv.x-pos[0])**2+(uv.data[i].uv.y-pos[1])**2<0.000001 for i in poly.loop_indices):
                    for i in poly.loop_indices: uv.data[i].uv=swatch(new,64)
                    count+=1
        # Existing pixel texture is retained; flat palette vertices remain compatible with paint unlocks.
    if count:
        target=OUT/path.name
        bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True)
        print(path.name,count,target)
