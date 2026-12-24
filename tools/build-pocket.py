"""Reproducible visual Pocket assembly. Blender 5.x: --background --python tools/build-pocket.py.
All authoring values below are millimetres; exported GLB is metres, Y-up, front +Z.
Only envelope/display specs are manufacturer-backed; small geometry is estimated.
"""
import bpy, bmesh, math, random, json
from pathlib import Path
from mathutils import Vector, Quaternion
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/assets/pocket-v2'; OUT.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
bpy.context.scene.unit_settings.system='METRIC'
bpy.context.scene.unit_settings.length_unit='MILLIMETERS'
MM=.001

def xyz(p): return Vector((p[0]*MM,-p[2]*MM,p[1]*MM))
def mat(name,color,metal=0,rough=.4,trans=0):
 m=bpy.data.materials.new(name); m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(*color,1)
 bs.inputs['Metallic'].default_value=metal; bs.inputs['Roughness'].default_value=rough
 bs.inputs['Transmission Weight'].default_value=trans; bs.inputs['IOR'].default_value=1.46
 m.diffuse_color=(*color,1); return m
shell=mat('Shell_Polycarbonate',(.12,.15,.16),0,.3)
controls=mat('Controls_Polymer',(.025,.032,.037),0,.32)
power=mat('Power_Green',(.38,.72,.23),0,.42)
lightpipe=mat('Lightpipe_Clear',(.65,.72,.68),0,.2,.45)
glass=mat('Cover_Glass',(.92,.97,1),0,.08,1)
engraving=mat('Controls_Engraving',(.004,.006,.005),0,.68)
black=mat('Bezel_Black',(.003,.004,.006),0,.25)
pcb=mat('PCB_Soldermask',(.018,.026,.024),.1,.53)
chip=mat('IC_Packages',(.025,.029,.035),.08,.45)
fastener=mat('Fastener_Black',(.012,.014,.016),.72,.34)
silver=mat('Metal_Shields',(.45,.49,.51),.85,.27)
gold=mat('Contact_Gold',(.56,.35,.10),.8,.32)
ceramic=mat('Capacitor_Ceramic',(.27,.19,.11),.1,.52)
rubber=mat('Silicone_Membrane',(.18,.19,.2),0,.77)
battery=mat('Battery_Wrap',(.045,.048,.052),.05,.6)
copper=mat('Flex_Copper',(.4,.18,.035),.5,.43)
ink=mat('Silkscreen',(.58,.62,.59),0,.65)
screen=mat('Screen_Emission',(.012,.035,.04),0,.5)
bs=screen.node_tree.nodes.get('Principled BSDF');bs.inputs['Emission Color'].default_value=(.05,.8,.55,1);bs.inputs['Emission Strength'].default_value=.35
parts=[]
def group(name,explode=(0,0,0),kind='internal'):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o)
 o['part']=kind;o['explode']=list(v*MM for v in explode);o['dimensionStatus']='photo-estimated'
 parts.append(o);return o

def finish(o,name,material,parent=None):
 o.name=name
 if material:o.data.materials.append(material)
 if parent:o.parent=parent
 return o

def bevel(o,width,segments=3):
 mod=o.modifiers.new('Machined edge radii','BEVEL');mod.width=width*MM;mod.segments=segments
 bpy.context.view_layer.objects.active=o;bpy.ops.object.modifier_apply(modifier=mod.name)
 # Weighted normals preserve planar faces and smooth the small edge bevels.
 for p in o.data.polygons:p.use_smooth=True
 normal=o.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL');normal.keep_sharp=True
 bpy.ops.object.modifier_apply(modifier=normal.name)
 return o

def box(name,size,pos,material,parent=None,r=.3):
 bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(pos));o=bpy.context.object
 o.dimensions=(size[0]*MM,size[2]*MM,size[1]*MM)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if r:bevel(o,min(r,min(size)/2-.001))
 return finish(o,name,material,parent)

def cyl(name,r,depth,pos,material,parent=None,axis='front',verts=48):
 bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r*MM,depth=depth*MM,location=xyz(pos));o=bpy.context.object
 if axis=='front':o.rotation_euler[0]=math.pi/2
 elif axis=='side':o.rotation_euler[1]=math.pi/2
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 bevel(o,min(.15,depth/4),2)
 return finish(o,name,material,parent)

def polygon_mesh(name,vertices,faces,material,parent=None):
 me=bpy.data.meshes.new(name);me.from_pydata(vertices,[],faces);me.update()
 bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
 ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
 return finish(ob,name,material,parent)

def rounded_profile(w,h,r,segments=12):
 points=[]
 for cx,cy,start in [(w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)]:
  for i in range(segments+1):
   t=math.radians(start+i*90/segments);points.append((cx+r*math.cos(t),cy+r*math.sin(t)))
 return points

def housing_profile(w,h,top=1.6,bottom=6.0):
 points=[]
 for sx,sy,start,r in [(1,1,0,top),(-1,1,90,top),(-1,-1,180,bottom),(1,-1,270,bottom)]:
  for i in range(17):
   t=math.radians(start+i*90/16)
   points.append((sx*(w/2-r)+r*math.cos(t),sy*(h/2-r)+r*math.sin(t)))
 return points

def prism(name,outline,length,pos,material,parent=None,axis='bottom'):
 # Plane coordinates: bottom=u:X,v:depth; side=u:depth,v:height; front=u:X,v:height.
 vs=[]
 for t in [-length/2,length/2]:
  for u,v in outline:
   point=(u+pos[0],pos[1]+t,v+pos[2]) if axis=='bottom' else (pos[0]+t,v+pos[1],u+pos[2]) if axis=='side' else (u+pos[0],v+pos[1],pos[2]+t)
   vs.append(xyz(point))
 n=len(outline);faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
 return polygon_mesh(name,vs,faces,material,parent)

def cap_mesh(name,r,curve,parent):
 # Shallow +/- curvature rather than removing a large sphere from the cap.
 profile=[(0,-1.1),(r-.16,-1.1),(r,-.94),(r,.94),(r-.16,1.1)]
 for i in range(1,13):
  rr=(r-.16)*(1-i/12);profile.append((rr,1.1+curve*(1-(rr/(r-.16))**2)))
 verts=[];loops=[]
 for radius,z in profile:
  if radius<1e-6:
   loops.append([len(verts)]);verts.append(xyz((0,0,z)));continue
  indices=[]
  for j in range(64):
   t=2*math.pi*j/64;indices.append(len(verts));verts.append(xyz((radius*math.cos(t),radius*math.sin(t),z)))
  loops.append(indices)
 faces=[]
 for first,second in zip(loops,loops[1:]):
  for j in range(64):
   k=(j+1)%64
   if len(first)==1:faces.append((first[0],second[k],second[j]))
   elif len(second)==1:faces.append((first[j],first[k],second[0]))
   else:faces.append((first[j],first[k],second[k],second[j]))
 return polygon_mesh(name,verts,faces,controls,parent)

def cut(target,cutter):
 bpy.context.view_layer.objects.active=target
 mod=target.modifiers.new('Opening','BOOLEAN');mod.operation='DIFFERENCE';mod.solver='EXACT';mod.object=cutter
 bpy.ops.object.modifier_apply(modifier=mod.name);bpy.data.objects.remove(cutter,do_unlink=True)

def ring(name,r1,r2,depth,pos,material,parent):
 o=cyl(name,r1,depth,pos,material,parent)
 cut(o,cyl('bore',r2,depth+2,pos,None));return o

def text(name,body,pos,size,material,parent=None,back=False):
 cu=bpy.data.curves.new(name,'FONT');cu.body=body;cu.size=size*MM;cu.extrude=0
 ob=bpy.data.objects.new(name,cu);bpy.context.collection.objects.link(ob);ob.location=xyz(pos)
 ob.rotation_euler=(math.pi/2,0,math.pi if back else 0)
 if back:ob.rotation_euler=(math.pi/2,0,math.pi)
 cu.materials.append(material)
 if parent:ob.parent=parent
 # Curves converted for portable glTF labels.
 bpy.context.view_layer.objects.active=ob;ob.select_set(True)
 for other in list(bpy.context.selected_objects):
  if other!=ob:other.select_set(False)
 bpy.ops.object.convert(target='MESH');return bpy.context.object

# Full front tray with genuine cavity, top display aperture and control bores.
front=group('Shell_Front',(0,0,30),'shell')
f=prism('Front_Tray',housing_profile(88,149),9.5,(0,0,4.75),shell,front,axis='front');bevel(f,.28)
cut(f,prism('Inner_Cavity',housing_profile(84.8,145.8,.8,4.8),18,(0,0,-1.1),None,axis='front'))
cut(f,box('Display_Opening',(80,73.5,22),(0,35.4,5),None,r=.5))
cut(f,box('Upper_Front_Depth_Trim',(94,60,12),(0,51.5,-6),None,r=0))
# Cross opening and matching one-piece D-pad.
DX,DY=-24.5,-26.5
cut(f,box('Cross_H',(23.2,8.0,22),(DX,DY,4),None,r=.6))
cut(f,box('Cross_V',(8.0,23.2,22),(DX,DY,4),None,r=.6))
positions={'Button_A':(33.15,-26.5),'Button_B':(24.5,-35.15),'Button_X':(24.5,-17.85),'Button_Y':(15.85,-26.5)}
for name,(x,h) in positions.items():cut(f,cyl('Button_Bore',4.7,24,(x,h,4),None))
for x in [-7.8,0,7.8]:cut(f,cyl('Menu_Bore',2.65,24,(x,-60.2,4),None))
# Bottom apertures and connector mouths share profiles/datums. Looking at the
# front: Link, USB-C, LED, IR, 3.5mm audio; all insertion axes point down (-Y).
USB_X,LINK_X,LED_X,IR_X,AUDIO_X=0,-16.0,11.5,16.4,24.5
PORT_Z=-.3
usb_aperture=rounded_profile(9.9,4.3,2.05)
link_aperture=[(-5.8,2.35),(5.8,2.35),(5.8,-.9),(3.9,-2.35),(-3.9,-2.35),(-5.8,-.9)]
for name,profile,x in [('USB',usb_aperture,USB_X),('Link',link_aperture,LINK_X)]:
 cut(f,prism(name+'_Aperture',profile,8,(x,-74,PORT_Z),None))
for name,x,radius in [('Audio',AUDIO_X,2.3),('IR',IR_X,.65),('LED',LED_X,.65)]:
 cut(f,cyl(name+'_Aperture',radius,8,(x,-74,PORT_Z),None,axis='up'))
# A shared capsule opening accommodates two separate volume caps.
for name,h,length in [('Power',26.4,9.6),('Volume',39,9.6)]:
 cut(f,prism(name+'_Aperture',rounded_profile(5.6,length,2.8),8,(-43.5,h,4.5),None,axis='side'))
cut(f,prism('SD_Aperture',rounded_profile(1.7,12.3,.4),8,(43.5,13,1.4),None,axis='side'))
# Production housings have rows of circular speaker holes, above the side controls.
for side in [-1,1]:
 for i in range(7):cut(f,cyl('Speaker_Hole',.70,8,(side*43,49+i*2.8,4.5),None,axis='side',verts=24))
# The circular D-pad support is UNDER the face plate, not an exposed washer.
ring('DPad_Internal_Guide',14.1,12.35,2,(DX,DY,4.85),shell,front)
for x,h in positions.values():ring('Action_Internal_Guide',5.7,4.7,2,(x,h,4.85),shell,front)
# Thin ledge around the screen, and concealed ribs/bosses visible through clear shells.
for x in [-39.5,39.5]:
 box('Display_Support',(1.6,72,1.6),(x,35,6.4),shell,front,.35)
 for h in [-65,-4,67]:ring('Front_Screw_Boss',2.6,1.1,3 if h>21 else 6,(x,h,3.5 if h>21 else 2),shell,front)
for h in [-51,-7]:box('Front_Inner_Rib',(72,1.2,2),(0,h,4.9),shell,front,.2)
text('Front_Mark','pocket',(-37,-66.5,9.58),2.3,controls,front)

# Rear silhouette calibrated to the production rear photograph. The upper
# cartridge well is a continuous shallow floor with raised side rails.
rear=group('Shell_Rear',(0,0,-30),'shell')
r=prism('Rear_Tray',housing_profile(88,146.5,1.2,6),11,(0,-1.25,-5.5),shell,rear,axis='front');bevel(r,.28)
cut(r,prism('Rear_Cavity',housing_profile(84.8,143.3,.8,4.8),15,(0,-1.25,-2),None,axis='front'))
cut(r,prism('Battery_Cover_Opening',housing_profile(85,90.5,1.5,5.7),12,(0,-27.5,-10),None,axis='front'))
# Bottom sockets cross the mid-depth shell seam.
for profile,x in [(usb_aperture,USB_X),(link_aperture,LINK_X)]:
 cut(r,prism('Rear_Port_Clearance',profile,8,(x,-74,PORT_Z),None))
for x,radius in [(AUDIO_X,2.3),(IR_X,.65),(LED_X,.65)]:
 cut(r,cyl('Rear_Indicator_Clearance',radius,8,(x,-74,PORT_Z),None,axis='up'))
cut(r,box('Upper_Back_Depth_Step',(94,60,14),(0,51.5,-7),None,r=0))
cut(r,box('Cartridge_Well_Clearance',(64,56,12),(0,47.8,-12),None,r=.35))
# Asymmetric corners follow the outer shoulders; mirror the profile for L/R.
def shoulder_profile(side,clearance=0):
 w,h=11.6+clearance*2,6.6+clearance*2
 radii=[.65,2.5,1.8,.65] if side<0 else [2.5,.65,.65,1.8]
 points=[]
 for (sx,sy,start),radius in zip([(1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)],radii):
  radius+=clearance
  cx=sx*(w/2-radius);cy=sy*(h/2-radius)
  for k in range(13):
   t=math.radians(start+k*7.5);points.append((cx+radius*math.cos(t)+side*.65,cy+radius*math.sin(t)))
 return points
for side in [-1,1]:
 cut(r,prism('Shoulder_Rear_Aperture',shoulder_profile(side,.23),14,(side*37.7,18,-8.5),None,axis='front'))
floor=box('Cartridge_Well_Floor',(62.2,52.6,1.4),(0,47.5,1.7),shell,rear,.12)
# Narrow sloping transitions into the raised side rails, avoiding the prior
# freestanding rectangular rails and open slit at the top of the device.
for side in [-1,1]:
 box('Upper_Back_Rail',(12.88,52.6,1.4),(side*37.55,47.5,.7),shell,rear,.18)
 profile=[(side*32,0),(side*31.1,1),(side*31.1,2.4),(side*32,2.4)]
 prism('Cartridge_Rail_Chamfer',profile,52.6,(0,47.5,0),shell,rear)
box('Cartridge_Lower_Lip',(63,1.0,3.8),(0,18.5,-9.0),shell,rear,.16)
shelf=box('Cartridge_Shelf',(63,1.0,11),(0,18.5,-5.5),shell,rear,.12)
cut(shelf,prism('Cartridge_Shelf_Slot',rounded_profile(55.5,2.8,.25),5,(0,18.5,-4.8),None))
# A shallow outlined insertion arrow is molded into the well floor.
triangle=[(-3.2,32.4),(0,26.8),(3.2,32.4)]
cut(floor,prism('Arrow_Outline_Cut',triangle,.28,(0,0,.95),None,axis='front'))
inner=[(x*.82,30.53+(h-30.53)*.82) for x,h in triangle]
prism('Arrow_Centre',inner,.22,(0,0,1.11),shell,rear,axis='front')
# Actual rail lettering, kept subtle and rear-facing. No invented serial or marks.
for name,body,x in [('Origin_Label','Designed in USA/UK  Made in China',37.7),('Website_Label','analogue.co',37.7),('Rear_Wordmark','Analogue Pocket',-37.7)]:
 ob=text(name,body,(0,0,0),1.15,shell,rear,back=True)
 ob.rotation_mode='QUATERNION';ob.rotation_quaternion=Quaternion((0,1,0),-math.pi/2)@ob.rotation_euler.to_quaternion()
 ob.location=xyz((x,68 if name!='Website_Label' else 36,-.035))
# Lower battery cover: ribbing is on the OUTSIDE, not only inside the shell.
cover=group('Battery_Cover',(0,-6,-52),'shell')
cv=prism('Battery_Cover_Tray',housing_profile(84.6,90,1.4,5.5),4.2,(0,-27.5,-8.9),shell,cover,axis='front');bevel(cv,.35)
cut(cv,prism('Cover_Cavity',housing_profile(81.6,87,.8,4.2),6,(0,-27.5,-6.4),None,axis='front'))
for side in [-1,1]:
 cut(cv,prism('Cover_Shoulder_Relief',shoulder_profile(side,.38),12,(side*37.7,18,-9),None,axis='front'))
for i in range(17):
 h=-7.6-i*3.55
 # Shallow V grooves, keeping the broad lands flat and the ends inset.
 cutter=prism('Cover_Grip_Groove',[(-11.32,-.19),(-10.82,0),(-11.32,.19)],78.6,(0,h,0),None,axis='side')
 cut(cv,cutter)
# Shallow molded Analogue symbol, matching the material of the cover.
def rotated_profile(points,x,h,angle):
 c,s=math.cos(angle),math.sin(angle)
 return [(x+u*c-v*s,h+u*s+v*c) for u,v in points]
pill=rotated_profile(rounded_profile(6.2,14,3.1),-2,1.5,-math.pi/6)
prism('Cover_Analogue_Pill',pill,.07,(0,0,-11.025),shell,cover,axis='front')
cyl('Cover_Analogue_Dot',3.1,.07,(4,-2.8,-11.025),shell,cover)
# Four recessed black T6 heads replace the bright, exposed slotted screws.
for x in [-33.2,33.2]:
 for h in [-67,-3]:
  cut(cv,cyl('Cover_Counterbore',2.3,1.5,(x,h,-11.1),None,verts=64))
  ring('Cover_Inside_Boss',2.6,1.1,3,(x,h,-7.8),shell,cover)
  sc=cyl('Cover_Torx_Head',1.65,.46,(x,h,-10.55),fastener,cover,verts=64)
  torx=[]
  for k in range(96):
   t=2*math.pi*k/96;radius=.61+.10*math.cos(t*6);torx.append((radius*math.cos(t),radius*math.sin(t)))
  cut(sc,prism('T6_Six_Lobe_Recess',torx,.38,(x,h,-10.78),None,axis='front'))
# Main board, larger packages and connector placement are render/teardown estimates.
main=group('Main_PCB',(0,0,-3));main.location=xyz((0,0,3))
board=box('Main_Board',(81,141,1.15),(0,0,-.6),pcb,main,2)
# Clearance behind the bottom-mounted connectors: PCB cannot fill their throats.
for x,w in [(USB_X,10.0),(LINK_X,11.8),(AUDIO_X,5.0)]:
 cut(board,box('Connector_Board_Clearance',(w,10,4),(x,-70,-.6),None,r=.2))
for x in [-37.5,37.5]:
 for h in [-66,0,66]:
  cut(board,cyl('Mount_Hole',1.1,4,(x,h,-.6),None))
  ring('Mount_Gold',2,1.15,.08,(x,h,.02),gold,main)
# Large logic packages under LCD; two FPGA visual masses.
for name,size,pos in [('Primary_FPGA',(24,24,1.7),(-13,43,1)),('System_FPGA',(12,12,1.3),(17,48,.8)),('SDRAM',(10,16,1),(18,25,.6)),('PSRAM',(9,12,1),(-17,18,.6)),('Power_Management',(8,9,1),(-29,61,.6))]:
 box(name,size,pos,chip,main,.3)
 if 'FPGA' in name:text(name+'_Mark','ALTERA\n'+('CYCLONE V' if name=='Primary_FPGA' else 'FPGA'),(pos[0]-size[0]/2+1,pos[1],pos[2]+size[2]/2+.02),1.5,ink,main)
# Deterministic component field, avoiding button footprints and main packages.
rng=random.Random(1706)
blocks=[(-13,43,28,28),(17,48,16,16),(18,25,14,20),(-17,18,13,16),(-29,61,12,13),(DX,DY,30,30),(24.5,-27,27,27),(0,-60,25,10)]
for i in range(200):
 x=rng.uniform(-36,36);h=rng.uniform(-66,66)
 if any(abs(x-a)<w/2 and abs(h-b)<hh/2 for a,b,w,hh in blocks):continue
 w=rng.choice([1.2,1.6,2.2,3.2]);hh=rng.choice([.8,1.1,1.8]);dep=rng.uniform(.4,.85)
 box('SMD_%03d'%i,(w,hh,dep),(x,h,.2+dep/2),ceramic if i%3 else chip,main,.08)
 for off in [-w/2,w/2]:box('SMD_Terminal',(w*.19,hh,.14),(x+off*.86,h,.24+dep),silver,main,.025)
# Small ICs and visible perimeter headers.
for x,h in [(-33,3),(31,3),(-6,9),(5,17),(-29,-49),(27,-49),(11,-9),(-9,-7)]:
 box('Peripheral_IC',(5,6,1),(x,h,.6),chip,main,.2)
 for k in range(6):
  for dx in [-3,3]:box('IC_Pin',(.6,.45,.25),(x+dx,h-2.5+k, .25),silver,main,.04)
for side in [-1,1]:
 for i in range(16):box('Edge_Test_Pad',(1.3,1,.08),(side*38, -53+i*5.5,.04),gold,main,.1)
# Control caps use a 12.23 mm adjacent pitch and 9 mm diameters: no overlap.
mem=group('Control_Membranes',(0,0,9))
prism('Action_Membrane_Web',[(0,16.1),(16.1,0),(0,-16.1),(-16.1,0)],.85,(24.5,-26.5,2.0),rubber,mem,axis='front')
for name,(x,h) in positions.items():
 cyl(name+'_Membrane',4.8,1.2,(x,h,2.5),rubber,mem)
 cyl(name+'_Stem',2.3,3.5,(x,h,4.0),rubber,mem)
 g=group(name,(0,0,38),'control');g.location=xyz((x,h,9.8));g['action']={'Button_A':'play','Button_B':'meters','Button_X':'meters','Button_Y':'theme'}[name];g['pressAxis']=[0,0,-1];g['travel']=.0005
 g['capRadius']=.0045;g['apertureRadius']=.0047;g['surfaceCurve']= -.00022 if name in ['Button_X','Button_Y'] else .00014
 cap_mesh(name+'_Cap',4.5,-.22 if name in ['Button_X','Button_Y'] else .14,g)
 # Retention flange stays behind the shell at rest AND during the press.
 cyl(name+'_Flange',5.35,.6,(0,0,-2.5),controls,g)
dpad=group('DPad_Pivot',(0,0,38),'control');dpad.location=xyz((DX,DY,10.0));dpad['action']='browse';dpad['pressAxis']=[0,0,-1];dpad['travel']=.0004
outline=[(-3.7,-11.3),(3.7,-11.3),(3.7,-3.7),(11.3,-3.7),(11.3,3.7),(3.7,3.7),(3.7,11.3),(-3.7,11.3),(-3.7,3.7),(-11.3,3.7),(-11.3,-3.7),(-3.7,-3.7)]
d=prism('DPad',outline,2.2,(0,0,0),controls,dpad,axis='front');bevel(d,.28,3)
cyl('DPad_Retention_Disc',12.7,.7,(0,0,-2.55),controls,dpad)
cyl('DPad_Membrane',13.2,1,(DX,DY,2.3),rubber,mem)
for ox,oh in [(0,7),(0,-7),(7,0),(-7,0)]:cyl('DPad_Contact',2.4,1.5,(DX+ox,DY+oh,3),rubber,mem)
prism('Menu_Membrane_Web',rounded_profile(22.8,6.5,3.2),.8,(0,-60.2,3.1),rubber,mem,axis='front')
for name,x,action in [('Button_Select',-7.8,'previous'),('Button_Analogue',0,'play'),('Button_Start',7.8,'next')]:
 g=group(name,(0,0,38),'control');g.location=xyz((x,-60.2,9.75));g['action']=action;g['pressAxis']=[0,0,-1];g['travel']=.00035
 cyl(name+'_Cap',2.35,1.6,(0,0,0),controls,g)
 cyl(name+'_Flange',2.9,.5,(0,0,-2.3),controls,g)
 cyl(name+'_Stem',1.5,2.0,(x,-60.2,4.2),rubber,mem)
 if name=='Button_Analogue':
  mark=box('Analogue_Pill_Groove',(2.05,.65,.035),(-.2,.35,.818),engraving,g,.25);mark.rotation_euler[1]=-.55
  cyl('Analogue_Dot_Groove',.38,.035,(.5,-.6,.818),engraving,g)
# Power is a tall capsule, not a short rectangular block.
g=group('Button_Power',(-12,0,0),'control');g.location=xyz((-43.85,26.4,4.5));g['action']='power';g['pressAxis']=[1,0,0];g['travel']=.00035
ob=prism('Power_Cap',rounded_profile(5.2,9.2,2.6),1.1,(0,0,0),power,g,axis='side');bevel(ob,.12,3)
# Clip a common rounded capsule at the central gap to make independent +/- halves.
volume_outline=rounded_profile(5.2,9.2,2.6)
def clip_half(points,sign):
 result=[]
 for a,b in zip(points,points[1:]+points[:1]):
  da=sign*a[1]-.13;db=sign*b[1]-.13
  if da>=0:result.append(a)
  if (da>=0)!=(db>=0):
   t=da/(da-db);result.append((a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])))
 return result
for name,sign,action in [('Button_Volume_Up',1,'volume-up'),('Button_Volume_Down',-1,'volume-down')]:
 g=group(name,(-12,0,0),'control');centre=sign*2.365;g.location=xyz((-43.85,39+centre,4.5));g['action']=action;g['pressAxis']=[1,0,0];g['travel']=.0003
 points=[(u,v-centre) for u,v in clip_half(volume_outline,sign)]
 ob=prism(name+'_Cap',points,1.1,(0,0,0),controls,g,axis='side');bevel(ob,.1,2)
 box(name+'_Minus_Groove',(.035,.23,1.5),(-.568,sign*.12,0),engraving,g,.03)
 if sign>0:box(name+'_Plus_Groove',(.035,1.5,.23),(-.568,.12,0),engraving,g,.03)
# Rounded mirror-image shoulder caps. Back-face camber and the small return
# flange make these edge controls rather than thick rectangular rear blocks.
shoulderpcb=group('Shoulder_PCB',(0,4,-18))
board_outline=[(-41.5,13.0),(-31.4,13.0),(-31.4,17.5),(31.4,17.5),(31.4,13.0),(41.5,13.0),(41.5,20.8),(-41.5,20.8)]
prism('Shoulder_Board',board_outline,.8,(0,0,-4.9),pcb,shoulderpcb,axis='front')
for side,label in [(-1,'L'),(1,'R')]:
 g=group('Shoulder_'+label+'_Pivot',(side*9,4,-18),'control');g.location=xyz((side*37.7,21.3,-5.8));g['action']='previous' if label=='L' else 'next'
 g['pressAxis']=[0,0,1];g['travel']=.00020;g['hingeAxis']=[1,0,0];g['hingeAngle']=.035
 outline=[(x,h-3.3) for x,h in shoulder_profile(side)]
 cap=prism('Shoulder_'+label+'_Cap',outline,10.4,(0,0,0),controls,g,axis='front');bevel(cap,.85,6)
 # Rounded actuation edge protrudes only a fraction beyond the rear body plane.
 flange=prism('Shoulder_'+label+'_Return',[(x*.96,h) for x,h in outline],.5,(0,0,4.8),controls,g,axis='front')
 box('Shoulder_'+label+'_Actuator',(3.4,3.0,2.0),(0,-3.6,6.0),controls,g,.35)
 cyl('Shoulder_'+label+'_Axle',.7,8,(side*37.7,20.4,-1.2),silver,shoulderpcb,axis='side')
 box('Shoulder_'+label+'_Switch',(3.8,3.6,1.6),(side*37.7,17.6,-5),chip,shoulderpcb,.25)
# Shoulder flex and centre connector remain with their own board in exploded mode.
box('Shoulder_ZIF',(4.8,3.0,1.6),(-6,19.2,-4),black,shoulderpcb,.2)
# Dedicated port groups retain names and share insertion axes with their apertures.
ports=group('Port_Assembly',(0,0,-3))
def port_group(name,pos):
 ob=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(ob);ob.parent=ports
 ob['openingAxis']=[0,-1,0];ob['insertionAxis']=[0,1,0];ob['mouthPosition']=[v*MM for v in pos]
 return ob
usb=port_group('Port_USB_C',(USB_X,-74.05,PORT_Z))
outer=rounded_profile(9.1,3.4,1.65);inner=rounded_profile(8.3,2.75,1.3)
o=prism('USB_C_Shield',outer,7.4,(USB_X,-70.35,PORT_Z),silver,usb)
cut(o,prism('USB_C_Through_Cavity',inner,8.5,(USB_X,-70.35,PORT_Z),None))
box('USB_C_Tongue',(6.6,4.4,.58),(USB_X,-70.8,PORT_Z),black,usb,.15)
for i in range(12):
 for sign in [-1,1]:box('USB_C_Contact',(.22,1.55,.05),(USB_X-2.75+i*.5,-71.8,PORT_Z+sign*.315),gold,usb,.02)
link=port_group('Port_Link',(LINK_X,-74.05,PORT_Z))
outer=[(-5.4,1.95),(5.4,1.95),(5.4,-.7),(3.7,-1.95),(-3.7,-1.95),(-5.4,-.7)]
inner=[(-4.9,1.5),(4.9,1.5),(4.9,-.45),(3.5,-1.5),(-3.5,-1.5),(-4.9,-.45)]
o=prism('Link_Shield',outer,7.4,(LINK_X,-70.35,PORT_Z),silver,link)
cut(o,prism('Link_Through_Cavity',inner,8.6,(LINK_X,-70.35,PORT_Z),None))
box('Link_Back_Insulator',(9.3,1,3),(LINK_X,-66.5,PORT_Z),black,link,.2)
for i in range(6):box('Link_Contact',(.6,4.6,.25),(LINK_X-3.75+i*1.5,-70.1,PORT_Z+.85),gold,link,.04)
audio=port_group('Port_Audio',(AUDIO_X,-74.1,PORT_Z))
o=cyl('Audio_Barrel',2.2,8,(AUDIO_X,-70.1,PORT_Z),black,audio,axis='up',verts=64)
cut(o,cyl('Audio_Bore',1.75,10,(AUDIO_X,-70.1,PORT_Z),None,axis='up',verts=64))
cyl('Audio_Recess_Back',1.74,.3,(AUDIO_X,-66,PORT_Z),chip,audio,axis='up')
# Two distinct round windows between USB-C and audio, visible through real bores.
for name,x,material in [('IR',IR_X,black),('LED',LED_X,lightpipe)]:
 window=port_group('Window_'+name,(x,-74.3,PORT_Z))
 cyl(name+'_Lightpipe',.55,2.4,(x,-73.1,PORT_Z),material,window,axis='up',verts=32)
sd=bpy.data.objects.new('Port_MicroSD',None);bpy.context.collection.objects.link(sd);sd.parent=ports;sd['openingAxis']=[1,0,0];sd['insertionAxis']=[-1,0,0];sd['mouthPosition']=[.0436,.013,.0014]
o=box('MicroSD_Shield',(5.6,12,2.5),(40.5,13,1.4),silver,sd,.2)
cut(o,box('MicroSD_Throat',(6,11.7,1.4),(41.3,13,1.4),None,r=.15))
box('MicroSD_Black_Recess',(1,11.6,1.3),(38,13,1.4),black,sd,.1)
for x in [-39,39]:box('Speaker_Enclosure',(5,24,3),(x,57.4,.6),chip,main,.6)
# Recessed 32-pin connector: the contacts face into the insertion slot.
# They must not appear as a gold comb painted across the rear opening.
cart=group('Cartridge_Connector',(0,5,-14))
socket=box('Cartridge_Socket',(58.5,7.2,5.0),(0,17.8,-4.9),chip,cart,.35)
cut(socket,box('Cartridge_Insert_Slot',(55.5,5.0,2.1),(0,21,-4.8),None,r=.15))
for i in range(32):box('Cartridge_Internal_Contact',(.65,2.4,.16),(-25.1+i*1.62,19.5,-4.4),gold,cart,.06)
for x in [-14,14]:
 tab=prism('Cartridge_Retention_Tab',rounded_profile(4.2,.6,.28),.22,(x,20.2,-7.45),silver,cart,axis='front')
# Battery is separate from its outer cover, with foil edges and connector lead.
bat=group('Battery',(0,-4,-29))
box('LiPo_Foil',(60,64,6),(0,-35,-5.2),silver,bat,1.2)
box('LiPo_Wrap',(59.4,63.4,5.5),(0,-35,-5.2),battery,bat,1)
# Geometry labels on the rear-facing battery face.
ob=text('Battery_Label','ANALOGUE\n4300 mAh\nLi-ion rechargeable',(-23,-25,-8.3),2.3,ink,bat)
ob.rotation_euler=(math.pi/2,0,math.pi) # rear-facing label; decorative estimate
# Amber flat flex between LCD and mainboard, tucked behind LCD.
flex=group('Display_Flex',(0,0,1))
box('LCD_Ribbon',(12,32,.22),(12,6,1.9),copper,flex,.2)
for i in range(11):box('Flex_Trace',(.14,29,.02),(7+i,6,2.03),gold,flex,.01)
box('Display_ZIF',(15,4,2),(12,-8,1),black,main,.2)
# Independently addressable display stack.
lcd=group('LCD_Module',(0,0,42),'display')
box('LCD_Metal_Back',(79,72,2.3),(0,35.2,4.8),silver,lcd,.3)
box('LCD_Black_Frame',(82,75.8,1.5),(0,35.2,6.6),black,lcd,.2)
bezel=group('Screen_Bezel',(0,0,48),'display')
bz=box('Lens_Black_Border',(87.6,78.2,.08),(0,35.2,9.54),black,bezel,.15)
cut(bz,box('Active_Window',(66.08,59.47,3),(0,35.2,9.54),None,r=.03))
content=group('Screen_Content',(0,0,48),'screen')
# An explicit four-vertex plane gives stable full-range 0..1 screen UVs.
verts=[xyz((-33.04,5.465,9.53)),xyz((33.04,5.465,9.53)),xyz((33.04,64.935,9.53)),xyz((-33.04,64.935,9.53))]
me=bpy.data.meshes.new('LCD_UV_10_9');me.from_pydata(verts,[],[(0,1,2,3)]);me.uv_layers.new(name='UVMap')
for i,uv in enumerate([(0,0),(1,0),(1,1),(0,1)]):me.uv_layers.active.data[i].uv=uv
ob=bpy.data.objects.new('Screen_Surface',me);bpy.context.collection.objects.link(ob);finish(ob,ob.name,screen,content)
sg=group('Screen_Glass',(0,0,53),'glass')
box('Cover_Lens',(87.6,78.2,1.5),(0,35.2,10.30),glass,sg,.16)
text('Lens_Label','Analogue Pocket',(-39,0,11.10),1.3,ink,sg)

# Merge only passive microgeometry within each assembly/material for fewer draw calls.
for parent in parts:
 if parent['part'] in ['internal','shell'] and parent.name!='Port_Assembly':
  buckets={}
  for o in list(parent.children):
   if o.type=='MESH' and o.data.materials:buckets.setdefault(o.data.materials[0].name,[]).append(o)
  for material,objects in buckets.items():
   if len(objects)<2:continue
   bpy.ops.object.select_all(action='DESELECT')
   for o in objects:o.select_set(True)
   bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();bpy.context.object.name=parent.name+'_'+material
for pg in ports.children:
 contacts=[o for o in pg.children if o.type=='MESH' and 'Contact' in o.name]
 if len(contacts)>1:
  bpy.ops.object.select_all(action='DESELECT')
  for ob in contacts:ob.select_set(True)
  bpy.context.view_layer.objects.active=contacts[0];bpy.ops.object.join();bpy.context.object.name=pg.name+'_Contacts'
# Recompute weighted normals after booleans and joining, so broad perforated faces
# remain flat rather than shading as a giant bevel around every aperture.
for o in list(bpy.context.scene.objects):
 if o.type=='MESH':
  for poly in o.data.polygons:poly.use_smooth=True
  bpy.context.view_layer.objects.active=o
  mod=o.modifiers.new('Final weighted normals','WEIGHTED_NORMAL');mod.keep_sharp=True;mod.weight=100
  bpy.ops.object.modifier_apply(modifier=mod.name)
# Metadata is exported as glTF extras on assembly roots.
manifest={'version':2,'revision':'2.7-orthographic-review','units':'metres','front':'+Z','up':'+Y','envelope_mm':[88,149,22], 'status':'visual reconstruction; internal dimensions estimated','parts':[]}
for g in parts:
 manifest['parts'].append({'name':g.name,'kind':g['part'],'action':g.get('action'),'explode_m':list(g['explode'])})
(OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
# A dedicated collection of model objects keeps lights/camera out of GLB.
bpy.ops.object.select_all(action='DESELECT')
for o in bpy.context.scene.objects:
 if o.type in ['MESH','EMPTY']:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'pocket-v2.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_materials='EXPORT')
# Studio preview cameras for source inspection. GLB excludes this setup.
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24
scene.render.resolution_x=1500;scene.render.resolution_y=1500;scene.render.resolution_percentage=100
scene.world.color=(.14,.14,.14)
scene.view_settings.view_transform='AgX'
world=scene.world;world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.12,.15,.19,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.5
for name,pos,power_,size in [('Key',(-140,170,230),3,.22),('Fill',(180,50,140),2,.18),('Rim',(-50,100,-180),4,.12)]:
 bpy.ops.object.light_add(type='AREA',location=xyz(pos));l=bpy.context.object;l.name=name;l.data.energy=power_;l.data.shape='DISK';l.data.size=size
 direction=Vector((0,0,0))-l.location;l.rotation_euler=direction.to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=xyz((180,130,290)));camera=bpy.context.object;camera.name='Assembly_Camera';scene.camera=camera;camera.data.type='ORTHO';camera.data.ortho_scale=.235
camera.rotation_euler=(xyz((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'pocket-v2.blend'))
scene.render.filepath=str(OUT/'assembled.png');bpy.ops.render.render(write_still=True)
# Rear inspection preview.
front_location=camera.location.copy();front_rotation=camera.rotation_euler.copy()
camera.location=xyz((110,75,-290));camera.rotation_euler=(xyz((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(OUT/'rear.png');bpy.ops.render.render(write_still=True)
camera.location=xyz((270,65,-130));camera.rotation_euler=(xyz((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(OUT/'side.png');bpy.ops.render.render(write_still=True)
camera.location=front_location;camera.rotation_euler=front_rotation
# Exploded illustration saved as a preview, leaving master in assembled state.
for g in parts:
 e=g['explode'];g.location+=Vector((e[0],-e[2],e[1]))
camera.data.ortho_scale=.30
scene.render.filepath=str(OUT/'exploded.png');bpy.ops.render.render(write_still=True)
print('POCKET BUILD COMPLETE',OUT)
