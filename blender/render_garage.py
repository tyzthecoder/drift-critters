"""Render the actual exported GLB models for the driver selector and reference sheets.
Run: blender -b -t 4 --python blender/render_garage.py
"""
import bpy, math, os
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
OUT=Path(os.environ.get("DRIFT_RENDER_OUT","/tmp/drift-angles"))
OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action="SELECT");bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine="CYCLES";scene.cycles.samples=64;scene.cycles.use_denoising=False
scene.render.threads_mode="FIXED";scene.render.threads=4
scene.render.resolution_percentage=100
scene.render.image_settings.color_mode="RGBA"
scene.render.film_transparent=True
scene.world.color=(.4,.4,.4)
scene.view_settings.view_transform="Standard"
def aim(obj,point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat("-Z","Y").to_euler()
def light(name,where,energy,size,color):
    data=bpy.data.lights.new(name,"AREA");data.energy=energy;data.shape="DISK";data.size=size;data.color=color
    o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.location=where;aim(o,(0,0,.5));return o
light("Key",(2,-3,4),150,3,(1,.92,.8))
light("Fill",(-3,-2,2),85,3,(.8,.94,1))
light("Rim",(1,3,3),140,2,(1,1,.94))
cam=bpy.data.objects.new("Camera",bpy.data.cameras.new("Camera"));scene.collection.objects.link(cam);scene.camera=cam
cam.data.type="ORTHO"
def load(folder,id):
    old=set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/"models"/folder/(id+".glb")),disable_bone_shape=True)
    objs=[o for o in bpy.data.objects if o not in old]
    for o in list(objs):
        if o.name.startswith("Cube"):
            bpy.data.objects.remove(o,do_unlink=True);objs.remove(o)
    root=next(o for o in objs if o.parent is None)
    return root,objs
def clean(objs):
    for o in objs:
        if o.name in bpy.data.objects:bpy.data.objects.remove(o,do_unlink=True)
def render(path,angle,scale,target,height=1.5,size=360):
    rad=math.radians(angle);cam.location=(3.5*math.sin(rad),-3.5*math.cos(rad),height)
    aim(cam,(0,0,target));cam.data.ortho_scale=scale
    scene.render.resolution_x=size;scene.render.resolution_y=size
    scene.render.image_settings.file_format=path.suffix[1:].upper()
    scene.render.filepath=str(path);bpy.ops.render.render(write_still=True)
new={"frog":"kart","toucan":"car","elf":"truck"}
only=set(os.environ.get("DRIFT_RENDER_ONLY","").split(","))-{""}
for id in ("cat","dog","skeleton","elf","toucan","sloth","frog","otter","starsky","merlor"):
    if only and id not in only: continue
    root,objs=load("drivers",id)
    render(OUT/(id+"-portrait.webp"),20,{"otter":1.27,"merlor":1.42}.get(id,1.1),{"otter":.55,"merlor":.6}.get(id,.46),1.05,240)
    if id in new:
        for name,angle in (("front",0),("side",90),("back",180)):
            render(OUT/(id+"-"+name+".png"),angle,1.2,.44,1.02,380)
        ride,ride_objs=load("vehicles",new[id]);seat=next(o for o in ride_objs if o.name.startswith("seat"))
        root.location=seat.matrix_world.translation
        for name,angle in (("car-front",25),("car-back",155)):
            render(OUT/(id+"-"+name+".png"),angle,2.5, .62 if id!="elf" else .85,2.1,460)
        clean(ride_objs)
    clean(objs)
