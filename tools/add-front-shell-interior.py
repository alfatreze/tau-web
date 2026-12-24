"""Add photo-estimated molded interior details to the front shell GLB.

Dimensions are editable below in millimetres. Details are parented to the
Fusion-derived front housing and kept within the existing 88 x 149 x 22 mm
envelope. The supplied teardown photograph is evidence for feature placement,
not scale; these dimensions remain visual estimates.
"""
import bpy, math
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
ASSET=ROOT/'public/assets/pocket-v2/pocket-v2.glb'
OUT=ROOT/'public/assets/pocket-v2/pocket-v2.with-front-interior.glb'
MM=.001

def bl(x,y,z):
    """Map web model coordinates (x, up, front) to Blender (x, depth, up)."""
    return (x*MM,-z*MM,y*MM)

bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(ASSET))
by_name={o.name:o for o in bpy.context.scene.objects}
front=by_name.get('Shell_Front')
assert front is not None, 'Fusion front housing is required'
shellmat=next((m for m in bpy.data.materials if m.name=='Shell_Polycarbonate'),None)
assert shellmat, 'shared translucent shell material is required'

def cube(name,w,h,d,x,y,z,bevel_mm=.25):
    bpy.ops.mesh.primitive_cube_add(size=1,location=bl(x,y,z))
    o=bpy.context.object; o.name=name
    o.dimensions=(w*MM,d*MM,h*MM)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(shellmat)
    if bevel_mm:
        mod=o.modifiers.new('Molded rib edge','BEVEL');mod.width=bevel_mm*MM;mod.segments=2
        bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=mod.name)
    o.parent=front;o.matrix_parent_inverse=front.matrix_world.inverted()
    o['photoEstimate']=True;o['source']='User supplied iFixit interior teardown photo'
    return o

def ring(name,x,y,outer,inner,d0=.0018,d1=.004,segments=48):
    verts=[]
    for d,r in ((d0,outer),(d1,outer),(d0,inner),(d1,inner)):
        for i in range(segments):
            a=2*math.pi*i/segments
            verts.append(bl(x+r*math.cos(a),y+r*math.sin(a),d))
    faces=[]
    for i in range(segments):
        j=(i+1)%segments
        # outer wall, inner wall and the small attached lip at the shell end
        faces.extend(((i,j,segments+j,segments+i),
                      (2*segments+j,2*segments+i,3*segments+i,3*segments+j),
                      (segments+i,segments+j,3*segments+j,3*segments+i)))
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.materials.append(shellmat);mesh.update()
    o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
    o.parent=front;o.matrix_parent_inverse=front.matrix_world.inverted()
    o['photoEstimate']=True;o['source']='User supplied iFixit interior teardown photo'
    return o

# Perimeter ribs sit inside the housing and leave openings around connectors.
for side in (-1,1):
    cube(f'FrontShell_InnerSideRib_{"L" if side<0 else "R"}',2.2,133,1.15,side*41.0,0,.0026,.35)
    # Small bridges stiffen the upper speaker and lower control regions.
    cube(f'FrontShell_UpperCrossRib_{"L" if side<0 else "R"}',15,1.5,1.0,side*31.5,.068,.0025,.3)
    cube(f'FrontShell_LowerCrossRib_{"L" if side<0 else "R"}',18,1.5,1.0,side*30,-.052,.0025,.3)

# Retaining rails around the copper-backed LCD pocket, placed just outside the
# screen stack. The short ends leave the flex-cable path clear.
for side in (-1,1):
    cube(f'FrontShell_LCD_Retainer_{"L" if side<0 else "R"}',2.0,61,1.0,side*35.0,.034,.0032,.25)
cube('FrontShell_LCD_Retainer_Top',66,1.8,1.0,0,.066,.0032,.25)

# Shallow speaker seating pads and circular driver ledges at the upper corners.
for side in (-1,1):
    sx=side*31.0
    cube(f'FrontShell_SpeakerSeat_{"L" if side<0 else "R"}',13,13,1.2,sx,.064,.0030,.6)
    ring(f'FrontShell_SpeakerLedge_{"L" if side<0 else "R"}',sx,.064,4.2,3.1,.0018,.0040)

# Annular button retainers: the independent caps remain clear of the inner lip.
for name,(x,y) in {
    'A':(33.40257,-25.48412),'B':(24.88787,-33.99882),
    'X':(24.88787,-16.96942),'Y':(16.37317,-25.48412),
}.items(): ring(f'FrontShell_ButtonRetainer_{name}',x,y,5.6,4.9)
ring('FrontShell_DPadRetainer',-26.90929,-25.48412,13.7,11.9)
for label,x in (('Select',-7.99844),('Analogue',0),('Start',7.99844)):
    ring(f'FrontShell_{label}Retainer',x,-60.48455,3.5,2.9)

bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_extras=True,export_yup=True,export_materials='EXPORT')
print(f'Wrote {OUT}')
