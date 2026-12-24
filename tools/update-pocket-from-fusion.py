"""Replace exterior/control meshes in the web GLB with the current Fusion STL exports.

Fusion coordinates are mm with +X right, +Y up and +Z toward the front. The web
asset is metres, Y-up, front +Z. Part hierarchy and animation metadata stay intact.
"""
from __future__ import annotations
import json, math, shutil, struct, sys
from pathlib import Path
from pocket_alignment import align_glb

ROOT = Path(__file__).resolve().parents[1]
ASSET = ROOT / 'public/assets/pocket-v2/pocket-v2.glb'
STL_DIR = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT.parent / 'outputs/pocket-fusion/native-guide-export'

def read_stl(path: Path):
    data = path.read_bytes()
    count = struct.unpack_from('<I', data, 80)[0]
    if len(data) != 84 + count * 50:
        raise ValueError(f'{path.name} is not the expected binary STL')
    triangles = []
    for i in range(count):
        values = struct.unpack_from('<12f', data, 84 + i * 50)
        normal = values[:3]
        vertices = [values[3:6], values[6:9], values[9:12]]
        triangles.append((normal, vertices))
    return triangles

def bounds(points):
    return [[min(p[i] for p in points) for i in range(3)],
            [max(p[i] for p in points) for i in range(3)]]

def main():
    raw = ASSET.read_bytes()
    if raw[:4] != b'glTF': raise ValueError('Not a GLB file')
    version, total = struct.unpack_from('<II', raw, 4)
    if version != 2 or total != len(raw): raise ValueError('Unexpected GLB header')
    json_len, json_type = struct.unpack_from('<II', raw, 12)
    if json_type != 0x4E4F534A: raise ValueError('Missing JSON chunk')
    doc = json.loads(raw[20:20+json_len])
    offset = 20 + json_len
    bin_len, bin_type = struct.unpack_from('<II', raw, offset)
    if bin_type != 0x004E4942: raise ValueError('Missing BIN chunk')
    binary = bytearray(raw[offset+8:offset+8+bin_len])

    parents = {}
    for i, node in enumerate(doc['nodes']):
        for child in node.get('children', []): parents[child] = i
    name_to_node = {node.get('name'): (i, node) for i, node in enumerate(doc['nodes'])}
    exports = json.loads((STL_DIR / 'fusion-export.json').read_text())
    if exports['document'] != 'Pocket — Guide-derived Parametric Master': raise ValueError('Wrong Fusion document')
    exported_names={Path(e['file']).name.replace('_1.stl','.stl') for e in exports['exports'] if e['ok']}
    required={'01_Front_housing.stl','02_Rear_cover.stl','03_Removable_battery_shell.stl','Button_Power.stl','Button_Volume_Up.stl','Button_Volume_Down.stl','08_Connector_inserts.stl',
              'Button_A.stl','Button_B.stl','Button_X.stl','Button_Y.stl','Button_Select.stl','Button_Analogue.stl','Button_Start.stl','D-pad.stl','Shoulder_L.stl','Shoulder_R.stl'}
    if not required.issubset(exported_names): raise ValueError('Missing a required Fusion component export')

    accessors, views, meshes = doc['accessors'], doc['bufferViews'], doc['meshes']
    updated = {}

    def append_blob(blob, target):
        while len(binary) % 4: binary.append(0)
        start = len(binary); binary.extend(blob)
        idx = len(views)
        views.append({'buffer': 0, 'byteOffset': start, 'byteLength': len(blob), 'target': target})
        return idx

    def accessor_values(accessor_index):
        accessor=accessors[accessor_index]
        view=views[accessor['bufferView']]
        component={5121:('B',1),5123:('H',2),5125:('I',4),5126:('f',4)}[accessor['componentType']]
        arity={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[accessor['type']]
        stride=view.get('byteStride',component[1]*arity)
        start=view.get('byteOffset',0)+accessor.get('byteOffset',0)
        values=[]
        for i in range(accessor['count']):
            row=struct.unpack_from('<'+component[0]*arity,binary,start+i*stride)
            values.append(row[0] if arity==1 else row)
        return values

    def latest_stl(name):
        latest=STL_DIR/name.replace('.stl','_1.stl')
        return latest if latest.exists() else STL_DIR/name

    def build_primitive(triangles, material, origin_mm=(0, 0, 0)):
        # Deduplicate STL coordinates so the CAD tessellation can have smooth vertex normals.
        vertices, faces, lookup = [], [], {}
        for _, triangle in triangles:
            face = []
            for p in triangle:
                q = tuple((p[k] - origin_mm[k]) / 1000.0 for k in range(3))
                if q not in lookup:
                    lookup[q] = len(vertices); vertices.append(q)
                face.append(lookup[q])
            faces.append(face)
        # Fusion STL stores flat facet normals. Rebuild vertex normals only across
        # shallow angles; averaging every incident triangle across sharp shell rims
        # creates long bright shading spikes in Three.js clear/translucent materials.
        face_normals=[]
        incident={i:[] for i in range(len(vertices))}
        for fi,face in enumerate(faces):
            a,b,c=(vertices[j] for j in face)
            u=[b[k]-a[k] for k in range(3)]; v=[c[k]-a[k] for k in range(3)]
            n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
            length=math.sqrt(sum(x*x for x in n)) or 1.0
            face_normals.append([x/length for x in n])
            for j in face: incident[j].append(fi)
        normals=[]
        cos_crease=math.cos(math.radians(32.0))
        for fi,face in enumerate(faces):
            base=face_normals[fi]
            for j in face:
                n=[0.0,0.0,0.0]
                for adj in incident[j]:
                    other=face_normals[adj]
                    if sum(base[k]*other[k] for k in range(3)) >= cos_crease:
                        for k in range(3): n[k]+=other[k]
                length=math.sqrt(sum(x*x for x in n)) or 1.0
                normals.extend(x/length for x in n)
        render_vertices=[vertices[j] for face in faces for j in face]
        indices=list(range(len(render_vertices)))
        pos_blob=struct.pack('<%sf'%(len(render_vertices)*3), *(x for p in render_vertices for x in p))
        norm_blob=struct.pack('<%sf'%len(normals), *normals)
        ind_blob=struct.pack('<%sI'%len(indices), *indices)
        pos_view=append_blob(pos_blob,34962); norm_view=append_blob(norm_blob,34962); ind_view=append_blob(ind_blob,34963)
        pos_accessor=len(accessors)
        accessors.append({'bufferView':pos_view,'componentType':5126,'count':len(render_vertices),'type':'VEC3','min':bounds(render_vertices)[0],'max':bounds(render_vertices)[1]})
        norm_accessor=len(accessors)
        accessors.append({'bufferView':norm_view,'componentType':5126,'count':len(render_vertices),'type':'VEC3'})
        index_accessor=len(accessors)
        accessors.append({'bufferView':ind_view,'componentType':5125,'count':len(indices),'type':'SCALAR','min':[0],'max':[max(indices)]})
        return {'attributes':{'POSITION':pos_accessor,'NORMAL':norm_accessor},'indices':index_accessor,'material':material,'mode':4},len(vertices),len(indices)//3

    def install(target_node_name, stl_names, *, origin_node=None, reset_transform=False):
        ni,node=name_to_node[target_node_name]
        material_mesh=node.get('mesh')
        if material_mesh is None:
            material_mesh=name_to_node['Shell_Rear_Shell_Polycarbonate'][1]['mesh']
        material=doc['meshes'][material_mesh]['primitives'][0]['material']
        origin=(0.0,0.0,0.0)
        if origin_node:
            parent_i,_=name_to_node[origin_node]
            origin=tuple(doc['nodes'][parent_i].get('translation',[0,0,0])[k]*1000 for k in range(3))
        primitives=[]; vertex_count=tri_count=0; all_bounds=[]
        for stl_name in stl_names:
            actual=latest_stl(stl_name)
            tris=read_stl(actual)
            # These are true, native Fusion cuts in the current master. Preserve the
            # source tessellation as-is instead of patching the openings in the mesh.
            primitive,vc,tc=build_primitive(tris,material,origin)
            primitives.append(primitive);vertex_count+=vc;tri_count+=tc
            all_bounds.extend([tuple((p[k]-origin[k])/1000 for k in range(3)) for _,face in tris for p in face])
        mesh_index=len(meshes)
        meshes.append({'name':target_node_name+'_FusionMesh','primitives':primitives})
        node['mesh']=mesh_index
        if reset_transform:
            node.pop('translation',None);node.pop('rotation',None);node.pop('scale',None)
        updated[target_node_name]={'Fusion files':stl_names,'vertices':vertex_count,'triangles':tri_count,'bounds_m':bounds(all_bounds)}

    install('Shell_Front_Shell_Polycarbonate',['01_Front_housing.stl'],reset_transform=True)
    install('Shell_Rear_Shell_Polycarbonate',['02_Rear_cover.stl'])
    _,legacy_cover=name_to_node['Battery_Cover_Shell_Polycarbonate']
    legacy_cover.pop('mesh',None)
    battery_stl=latest_stl('03_Removable_battery_shell.stl')
    battery_triangles=read_stl(battery_stl)
    battery_points=[p for _,face in battery_triangles for p in face]
    battery_bounds=bounds(battery_points)
    battery_height=battery_bounds[1][1]-battery_bounds[0][1]
    if battery_height>110:
        raise ValueError(f'{battery_stl.name} spans {battery_height:.1f} mm vertically; refusing to replace the partial battery shell with a full-height plate')
    if battery_bounds[0][1]>-70 or battery_bounds[1][1]<10:
        raise ValueError(f'{battery_stl.name} does not match the expected lower panel reaching the shoulder/button band: Y bounds {battery_bounds[0][1]:.1f}..{battery_bounds[1][1]:.1f} mm')
    install('Battery_Cover_Shell_Polycarbonate',['03_Removable_battery_shell.stl'])
    install('Battery_Cover_Fastener_Black',[
        'Rear_screw_-1_screw_upper_y_1.stl','Rear_screw_1_screw_upper_y_1.stl',
        'Rear_screw_-1_screw_lower_y_1.stl','Rear_screw_1_screw_lower_y_1.stl'],reset_transform=True)
    install('Power_Cap',['Button_Power.stl'],origin_node='Button_Power')
    install('Button_Volume_Up_Cap',['Button_Volume_Up.stl'],origin_node='Button_Volume_Up')
    install('Button_Volume_Down_Cap',['Button_Volume_Down.stl'],origin_node='Button_Volume_Down')

    # Use the live Fusion solids for every exposed front/rear control while
    # retaining the Three.js control roots and their independent animations.
    # A/B/X/Y comprise two native solids each, so their separate internal
    # stems travel with the cap as one interactive assembly.
    for label in ('A','B','X','Y'):
        target=f'Button_{label}_Cap'
        install(target,[f'Button_{label}.stl'],origin_node=f'Button_{label}',reset_transform=True)
        _,legacy_flange=name_to_node[f'Button_{label}_Flange']
        legacy_flange.pop('mesh',None)
    for label in ('Select','Analogue','Start'):
        install(f'Button_{label}_Cap',[f'Button_{label}.stl'],origin_node=f'Button_{label}',reset_transform=True)
    install('DPad',['D-pad.stl'],origin_node='DPad_Pivot',reset_transform=True)
    for side in ('L','R'):
        install(f'Shoulder_{side}_Cap',[f'Shoulder_{side}.stl'],origin_node=f'Shoulder_{side}_Pivot',reset_transform=True)

    # The Fusion export contains three disconnected connector bodies in one STL.
    # Split them by shared vertices, identify each by its measured X centre, and
    # replace the corresponding web insert body while preserving its semantic node.
    connector_file=latest_stl('08_Connector_inserts.stl')
    connector_tris=read_stl(connector_file)
    parent_tri=list(range(len(connector_tris)))
    def find_tri(i):
        while parent_tri[i]!=i:
            parent_tri[i]=parent_tri[parent_tri[i]]; i=parent_tri[i]
        return i
    def union_tri(a,b):
        a=find_tri(a); b=find_tri(b)
        if a!=b: parent_tri[b]=a
    seen_vertices={}
    for i,(_,face) in enumerate(connector_tris):
        for point in face:
            key=tuple(round(value,4) for value in point)
            if key in seen_vertices: union_tri(i,seen_vertices[key])
            else: seen_vertices[key]=i
    components={}
    for i,tri in enumerate(connector_tris): components.setdefault(find_tri(i),[]).append(tri)
    for port_name,x,y,z in [('Port_USB_C',0,-74.05,5.5),('Port_Link',-14.5,-74.05,-1.2),('Port_Audio',24.9,-74.1,5.5)]:
        _,port_node=name_to_node[port_name]
        port_node.setdefault('extras',{})['mouthPosition']=[x/1000,y/1000,z/1000]
    _,sd_node=name_to_node['Port_MicroSD']
    sd_node['translation']=[0,0.0205,0.0041]
    sd_node.setdefault('extras',{})['mouthPosition']=[0.0429,0.03350073,0.0055]
    for window_name,light_name,x in [('Window_IR','IR_Lightpipe',16.4),('Window_LED','LED_Lightpipe',11.2)]:
        _,window_node=name_to_node[window_name]
        window_node.setdefault('extras',{})['mouthPosition']=[x/1000,-74.3/1000,5.5/1000]
        _,light_node=name_to_node[light_name]
        light_node['translation']=[x/1000,-73.1/1000,5.5/1000]
    connector_targets=[('Port_Link','Link_Back_Insulator',-14.5,['Link_Shield','Port_Link_Contacts']),
                       ('Port_USB_C','USB_C_Tongue',0.0,['USB_C_Shield','Port_USB_C_Contacts']),
                       ('Port_Audio','Audio_Recess_Back',24.9,['Audio_Barrel'])]
    for root_name,target_name,expected_x,remove_names in connector_targets:
        group=min(components.values(),key=lambda comp:abs(sum(p[0] for _,face in comp for p in face)/(3*len(comp))-expected_x))
        _,node=name_to_node[target_name]
        material=doc['meshes'][node['mesh']]['primitives'][0]['material']
        primitive,vc,tc=build_primitive(group,material)
        mesh_index=len(meshes);meshes.append({'name':target_name+'_FusionMesh','primitives':[primitive]})
        node['mesh']=mesh_index
        node.pop('translation',None);node.pop('rotation',None);node.pop('scale',None)
        for remove_name in remove_names:
            _,removed=name_to_node[remove_name];removed.pop('mesh',None)
        updated[target_name]={'Fusion file':'08_Connector_inserts_1.stl','component':'separate Fusion connector body','vertices':vc,'triangles':tc}

    # The card enters from the right side behind the screen. The legacy display
    # shield had a closed edge exactly across that path; split its edge wall to
    # leave a 12 mm relief aligned with the independent microSD port.
    _,metal_node=name_to_node['LCD_Metal_Back']
    metal_mesh=doc['meshes'][metal_node['mesh']]
    metal_primitive=metal_mesh['primitives'][0]
    local_positions=accessor_values(metal_primitive['attributes']['POSITION'])
    local_indices=accessor_values(metal_primitive['indices'])
    metal_tris=[];removed_wall=[]
    for i in range(0,len(local_indices),3):
        tri=[tuple(value*1000 for value in local_positions[local_indices[i+j]]) for j in range(3)]
        a,b,c=tri
        u=[b[k]-a[k] for k in range(3)];v=[c[k]-a[k] for k in range(3)]
        n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
        length=math.sqrt(sum(q*q for q in n)) or 1.0
        normal=[q/length for q in n]
        center=[sum(point[k] for point in tri)/3 for k in range(3)]
        if center[0]>39.4 and normal[0]>.99:
            removed_wall.append(tri)
        else:
            metal_tris.append((normal,tri))
    if len(removed_wall) not in (2,4):
        raise ValueError(f'Expected the right-edge shield wall for microSD relief, found {len(removed_wall)} triangles')
    x=39.5;z0=-.85;z1=.85; y0=-35.7;y1=35.7; notch0=-7.7;notch1=4.3
    for lo,hi in ((y0,notch0),(notch1,y1)):
        quad=[(x,lo,z0),(x,hi,z0),(x,hi,z1),(x,lo,z1)]
        for face in ((quad[0],quad[1],quad[2]),(quad[0],quad[2],quad[3])):
            metal_tris.append(([1,0,0],face))
    metal_material=metal_primitive['material']
    primitive,vc,tc=build_primitive(metal_tris,metal_material)
    mesh_index=len(meshes);meshes.append({'name':'LCD_Metal_Back_MicroSD_Relief','primitives':[primitive]})
    metal_node['mesh']=mesh_index
    updated['LCD_Metal_Back']={'microSD relief':'12 mm side opening','removed triangles':len(removed_wall),'vertices':vc,'triangles':tc}

    while len(binary)%4: binary.append(0)
    doc['buffers'][0]['byteLength']=len(binary)
    json_bytes=json.dumps(doc,separators=(',',':')).encode('utf8')
    json_bytes += b' ' * ((-len(json_bytes))%4)
    chunks=struct.pack('<I',len(json_bytes))+struct.pack('<I',0x4E4F534A)+json_bytes
    chunks+=struct.pack('<I',len(binary))+struct.pack('<I',0x004E4942)+binary
    result=b'glTF'+struct.pack('<II',2,12+len(chunks))+chunks
    result,alignment=align_glb(result,exports)
    ASSET.write_bytes(result)
    (ASSET.parent/'fusion-alignment.json').write_text(json.dumps(alignment,indent=2))
    (STL_DIR/'threejs-mesh-update.json').write_text(json.dumps({'source_document':exports['document'],'units':'Fusion STL mm; GLB metres','axis_mapping':'Fusion X,Y,Z => GLB X,Y,Z','preserved':'Three.js part hierarchy, materials, control animations, glass, display and internal assembly','updated':updated},indent=2))
    print(json.dumps({'glb_bytes':len(result),'updated':updated},indent=2))

if __name__=='__main__': main()
