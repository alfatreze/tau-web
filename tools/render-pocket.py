# Renders the front view of the Pocket used by the player previews, and writes where its screen and buttons are.
#   Blender -b --python tools/render-pocket.py -- <black|white> <out.png> [samples]
# Source: public/assets/pocket-assembly/pocket-body.glb (Abel Santos, MIT). A straight-on view without perspective, so positions in millimetres map to the picture exactly.
import bpy, json, sys
from pathlib import Path
from mathutils import Vector
ROOT = Path(__file__).resolve().parents[1]
finish, out, samples = (sys.argv[sys.argv.index('--') + 1:] + ['64'])[:3]
W, H, PX = 92.0, 153.0, 12                      # millimetres shown, and picture points per millimetre
CX, CZ = 0.0, -0.125
KEYS = {'A': 'a', 'B': 'b', 'X': 'x', 'Y': 'y', 'Select': 'select', 'Start': 'start', 'Analogue': 'analogue', 'D-pad': 'dpad'}
KEEP = set(KEYS) | {'Front shell', 'Cover glass', 'LCD panel', 'Flush back shell', 'Volume up', 'Volume down', 'Power', 'Indicator LED window', 'Infrared transceiver window'}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/pocket-assembly/pocket-body.glb'))
def box(o):
    c = [o.matrix_world @ Vector(v) for v in o.bound_box]
    return [min(p.x for p in c) * 1000, max(p.x for p in c) * 1000, min(p.z for p in c) * 1000, max(p.z for p in c) * 1000]
def place(x0, x1, z0, z1): return {'left': round((x0 - CX + W / 2) / W * 100, 3), 'top': round((CZ + H / 2 - z1) / H * 100, 3), 'width': round((x1 - x0) / W * 100, 3), 'height': round((z1 - z0) / H * 100, 3)}
where = {}
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH': continue
    if o.name not in KEEP: bpy.data.objects.remove(o); continue
    if o.name in KEYS: where[KEYS[o.name]] = place(*box(o))
    if o.name == 'LCD panel':
        i = next(k for k, m in enumerate(o.data.materials) if m.name == 'LCD_CONTENT'); v = {n for p in o.data.polygons if p.material_index == i for n in p.vertices}
        w = [o.matrix_world @ o.data.vertices[n].co for n in v]; where['screen'] = place(min(p.x for p in w) * 1000, max(p.x for p in w) * 1000, min(p.z for p in w) * 1000, max(p.z for p in w) * 1000)
def plain(name, colour, rough, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*colour, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .2
    return m
shell, cap = {'black': ((.0075, .008, .0085), (.011, .0115, .0125)), 'white': ((.78, .78, .76), (.70, .70, .68))}[finish]
MAT = {'shell': plain('shell', shell, .42), 'cap': plain('cap', cap, .3, .25), 'glass': plain('glass', (.004, .004, .005), .06, .5), 'lcd': plain('lcd', (0, 0, 0), .5)}
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    use = MAT['glass' if o.name == 'Cover glass' else 'lcd' if o.name == 'LCD panel' else 'cap' if o.name in KEYS or 'Volume' in o.name or o.name == 'Power' else 'shell']
    for k in range(len(o.data.materials)): o.data.materials[k] = use
sc = bpy.context.scene
def light(name, at, size, power, colour=(1, 1, 1)):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = power; d.color = colour
    o = bpy.data.objects.new(name, d); o.location = at; o.rotation_euler = (Vector((0, 0, 0)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
k = 1.0 if finish == 'black' else .22
light('key', (-.26, -.16, .34), (.20, .12), 7.5 * k); light('fill', (.32, -.26, .02), (.10, .34), .7 * k, (.86, .95, 1)); light('left edge', (-.30, -.02, .0), (.05, .36), 5.0 * k, (.80, 1, .93)); light('right edge', (.30, -.02, .06), (.05, .36), 4.0 * k); light('low', (0, -.28, -.30), (.3, .08), .35 * k)
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .6, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .07 if finish == 'black' else .35
cam = bpy.data.cameras.new('front'); cam.type = 'ORTHO'; cam.ortho_scale = H / 1000; co = bpy.data.objects.new('front', cam); co.location = (CX / 1000, -.5, CZ / 1000); co.rotation_euler = (1.5707963, 0, 0); sc.collection.objects.link(co); sc.camera = co
r = sc.render; r.engine = 'CYCLES'; r.film_transparent = True; r.resolution_x, r.resolution_y, r.resolution_percentage = int(W * PX), int(H * PX), 100; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGBA'; r.filepath = out
sc.cycles.samples = int(samples); sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - High Contrast'
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
except Exception as e: print('no GPU:', e)
bpy.ops.render.render(write_still=True)
Path(out).with_suffix('.json').write_text(json.dumps({'width': W, 'height': H, **where}, indent=1) + '\n'); print('WHERE', json.dumps(where))
