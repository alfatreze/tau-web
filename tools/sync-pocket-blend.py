"""Create an editable Blender snapshot of the current Fusion-refined web GLB."""
import bpy
from pathlib import Path
root = Path('/Users/abel.santos/Downloads/DEV PROJECTS/Tau Alpha/tau-web')
glb = root / 'public/assets/pocket-v2/pocket-v2.glb'
out = root / 'public/assets/pocket-v2/pocket-v2.blend'
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=str(glb))
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.length_unit = 'MILLIMETERS'
scene.render.engine = 'BLENDER_EEVEE'
scene['source_file'] = 'Fusion-refined pocket-v2.glb'
scene['units_note'] = 'GLB coordinates are metres; Blender scene units display millimetres.'
bpy.ops.wm.save_as_mainfile(filepath=str(out))
