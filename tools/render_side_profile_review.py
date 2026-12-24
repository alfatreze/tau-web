import json,struct
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
root=Path(__file__).resolve().parents[2]; glb=root/'tau-web/public/assets/pocket-v2/pocket-v2.glb'; b=glb.read_bytes();jl=struct.unpack_from('<I',b,12)[0];j=json.loads(b[20:20+jl]);bo=20+jl;bl=struct.unpack_from('<I',b,bo)[0];binary=b[bo+8:bo+8+bl]
# projection mm -> image; x is shell depth, y is device height
S=7; left=-15; top=80; W=420; H=1120; ox=40; oy=20
im=Image.new('RGBA',(W,H),(19,23,24,255)); d=ImageDraw.Draw(im,'RGBA')
def xy(depth,height):return (ox+round((depth-left)*S),oy+round((top-height)*S))
# grid
for mm in range(-14,16,2):
 x=xy(mm,0)[0];d.line((x,oy,x,H-20),fill=(100,110,108,45),width=1)
for mm in range(-75,76,5):
 y=xy(0,mm)[1];d.line((ox,y,W-20,y),fill=(100,110,108,35),width=1)
 if mm%10==0:d.text((4,y-6),str(mm),fill=(154,163,158,180))
# DXF parse function

def dxf_entity(file,ent):
 ls=file.read_text(errors='ignore').splitlines();q=list(zip(ls[::2],ls[1::2]));on=False;n=-1;ps=[]
 for i,(c,v) in enumerate(q):
  c=c.strip();v=v.strip()
  if c=='0' and v=='SECTION' and i+1<len(q) and q[i+1][1].strip()=='ENTITIES':on=True
  elif on and c=='0' and v=='ENDSEC':break
  elif on and c=='0':n+=1
  elif on and n==ent:ps.append((c,v))
 pts=[]
 for i,(c,v) in enumerate(ps):
  if c=='10':pts.append((float(ps[i+1][1]),float(v))) # (depth,y) after swapping
 return pts
leftD=root/'outputs/pocket-fusion/Guide-Left-mm.dxf'; rightD=root/'outputs/pocket-fusion/Guide-Right-mm.dxf'
front=dxf_entity(rightD,0); rear=dxf_entity(rightD,10)
# model shell components; triangle fill faintly and projected wire silhouettes
names={n.get('name'):n for n in j['nodes']}
colors={'Shell_Front_Shell_Polycarbonate':(104,171,193,90),'Shell_Rear_Shell_Polycarbonate':(225,130,93,130),'Battery_Cover_Shell_Polycarbonate':(229,196,101,150)}
for name,col in colors.items():
 n=names[name];mesh=j['meshes'][n['mesh']];pr=mesh['primitives'][0];acc=j['accessors'][pr['attributes']['POSITION']];v=j['bufferViews'][acc['bufferView']];off=v.get('byteOffset',0)+acc.get('byteOffset',0);arr=struct.unpack_from('<%df'%(acc['count']*3),binary,off)
 # node/parent transforms are identity here; plot all side triangles by depth/height
 for i in range(0,len(arr),9):
  pts=[xy(arr[i+k+2]*1000,arr[i+k+1]*1000) for k in (0,3,6)]
  d.polygon(pts,fill=col)
# overlay source profiles as paths
for pts,col,w in [(front,(117,206,231,255),3),(rear,(245,165,119,255),3)]:
 p=[xy(x,y) for x,y in pts];d.line(p+[p[0]],fill=col,width=w,joint='curve')
# labels
font=ImageFont.load_default();d.text((8,8),'Guide DXF silhouettes over web shell meshes | side section | mm',fill='white',font=font)
d.text((W-170,25),'Front shell: cyan',fill=(117,206,231,255));d.text((W-170,42),'Rear profile: orange',fill=(245,165,119,255));d.text((W-170,59),'Web meshes: translucent fill',fill=(230,230,225,255))
out=root/'outputs/pocket-fusion/Side-DXF-vs-Web-geometry.png';im.convert('RGB').save(out);print(out)
