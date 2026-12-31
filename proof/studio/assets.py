"""Run from the project root using Blender 4.5 in background mode."""
import bpy
import numpy as np
from pathlib import Path
from math import sin, cos, pi

out = Path("static/studio").resolve()
resources = Path("proof/kitchen/resources").resolve()
scene = bpy.context.scene
scene.render.image_settings.file_format = "WEBP"
scene.render.image_settings.quality = 86
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "Standard"
for name, source, size in [
        ("garden", "garden.hdr", (1024, 512)), ("walnut", "walnut.jpg", (768, 768))]:
    image = bpy.data.images.load(str(resources / source))
    image.scale(*size)
    image.save_render(str(out / (name+".webp")))

# Seamless layered limestone with mineral streaks and small pores.
rng = np.random.default_rng(42)
n = 1024
y, x = np.indices((n,n))/n
def noise(w,h,warp=0):
    a = rng.standard_normal((h,w))
    j,i = ((y+warp)*h)%h,(x*w)%w
    u,v = i.astype(int),j.astype(int)
    s,t = i-u,j-v
    return ((1-t)*(a[v,u]*(1-s)+a[v,(u+1)%w]*s)
            + t*(a[(v+1)%h,u]*(1-s)+a[(v+1)%h,(u+1)%w]*s))
warp = .016*noise(4,4)+.003*noise(16,16)+.001*noise(48,48)
veins = noise(4,8,warp) + .32*noise(12,30,warp) + .1*noise(64,156,warp)
base = .53+.067*noise(4,8)+.05*noise(9,40,warp)+.039*noise(25,168,warp)
base += .052*np.exp(-np.abs(veins)*9) - .033*np.abs(veins)
pits = np.maximum(0,noise(340,700)+.48*noise(12,82,warp)-1.12)
base += .032*noise(160,520,warp)+.033*noise(n,n)-.23*pits
rgba = np.ones((n,n,4),dtype=np.float32)
rgba[:,:,:3] = np.clip(base[:,:,None]*[1,.89,.76],.045,.95)
stone = bpy.data.images.new("Travertine",width=n,height=n,float_buffer=True)
stone.pixels.foreach_set(rgba.ravel())
scene.render.image_settings.quality=80
stone.save_render(str(out/"limestone.webp"))
# Graphite marble with a broken, branching white mineral seam.
crack = noise(5,5,warp)+.29*noise(12,18,warp)+.06*noise(52,70,warp)
seam = np.exp(-np.abs(crack)*39)*np.maximum(0,.35+.21*noise(6,7))
dark = .068+.012*noise(6,8)+.012*noise(38,42,warp)+.009*noise(n,n)+.04*np.exp(-np.abs(crack)*4)+seam
rgba[:,:,:3]=np.clip(dark[:,:,None]*[1,.965,.925],.008,.94)
stone.pixels.foreach_set(rgba.ravel())
stone.save_render(str(out/"graphite.webp"))

# Wall-hung ceramic body and lid with a straight back and curved front.
bpy.ops.wm.read_factory_settings(use_empty=True)
def ceramic(name, sections):
    verts,faces=[],[]
    count=64
    for z, width, length in sections:
        for i in range(count):
            angle=2*pi*i/count
            a,b=cos(angle),sin(angle)
            verts.append((width*np.sign(a)*abs(a)**.72,-length*(1+np.sign(b)*abs(b)**(.76 if b>0 else .22))/2,z))
    for j in range(len(sections)-1):
        for i in range(count):
            a=j*count+i
            b=j*count+(i+1)%count
            faces.append((a,a+count,b+count,b))
    faces.extend([tuple(range(count)),tuple(reversed(range(len(verts)-count,len(verts))))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    for poly in mesh.polygons: poly.use_smooth=True
    sub=obj.modifiers.new("Porcelain","SUBSURF")
    sub.levels=1
ceramic("Bowl",[(.123,.09,.24),(.124,.105,.28),(.15,.128,.35),(.20,.139,.45),(.32,.18,.535),(.395,.181,.54),(.404,.18,.54),(.407,.175,.53),(.407,.15,.49)])
ceramic("Seat",[(.412,.165,.51),(.415,.179,.535),(.438,.18,.535),(.445,.178,.535),(.446,.168,.52),(.446,.12,.43)])
bpy.ops.export_scene.gltf(filepath=str(out/"wc.glb"),export_apply=True,export_texcoords=False)
