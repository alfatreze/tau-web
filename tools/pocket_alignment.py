"""Apply the latest Fusion parameter table to interactive GLB assembly nodes.

The Fusion STL handoff currently omits the face-button and display bodies. This
stage keeps their independent controls, but aligns their transforms and display
envelope to named parameters exported from the same Fusion document.
"""
from __future__ import annotations

import json
import math
import struct
from pathlib import Path


def _unpack_glb(data: bytes):
    if data[:4] != b"glTF":
        raise ValueError("Not a GLB")
    version, total = struct.unpack_from("<II", data, 4)
    if version != 2 or total != len(data):
        raise ValueError("Unexpected GLB header")
    json_len, json_type = struct.unpack_from("<II", data, 12)
    if json_type != 0x4E4F534A:
        raise ValueError("Missing JSON chunk")
    doc = json.loads(data[20:20 + json_len])
    offset = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<II", data, offset)
    if bin_type != 0x004E4942:
        raise ValueError("Missing BIN chunk")
    binary = data[offset + 8:offset + 8 + bin_len]
    return doc, binary


def _pack_glb(doc, binary: bytes) -> bytes:
    while len(binary) % 4:
        binary += b"\0"
    doc["buffers"][0]["byteLength"] = len(binary)
    json_bytes = json.dumps(doc, separators=(",", ":")).encode("utf8")
    json_bytes += b" " * ((-len(json_bytes)) % 4)
    chunks = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    chunks += struct.pack("<II", len(binary), 0x004E4942) + binary
    return b"glTF" + struct.pack("<II", 2, 12 + len(chunks)) + chunks


def _accessor_bounds(doc, node_name):
    names = {node.get("name"): node for node in doc["nodes"]}
    node = names[node_name]
    mesh = doc["meshes"][node["mesh"]]
    accessor = doc["accessors"][mesh["primitives"][0]["attributes"]["POSITION"]]
    return accessor["min"], accessor["max"]


def _set_transform(node, *, translation=None, scale=None):
    if translation is not None:
        node["translation"] = [float(v) / 1000.0 for v in translation]
    if scale is not None:
        node["scale"] = [float(v) for v in scale]


def align_glb(data: bytes, fusion_export: dict) -> tuple[bytes, dict]:
    doc, binary = _unpack_glb(data)
    params = {p["name"]: p["value_mm"] for p in fusion_export["parameters"]}
    names = {node.get("name"): node for node in doc["nodes"]}

    def require(*node_names):
        missing = [name for name in node_names if name not in names]
        if missing:
            raise ValueError("GLB missing alignment nodes: " + ", ".join(missing))

    require("Button_A", "Button_B", "Button_X", "Button_Y", "DPad_Pivot",
            "Button_Select", "Button_Analogue", "Button_Start", "Screen_Content",
            "Screen_Surface", "Lens_Black_Border", "Cover_Lens", "Lens_Label",
            "Shoulder_L_Pivot", "Shoulder_R_Pivot", "Shoulder_L_Cap", "Shoulder_R_Cap")

    face_x, face_y, pitch = params["face_x"], params["face_y"], params["button_pitch"]
    face_centres = {
        "Button_A": (face_x + pitch, face_y),
        "Button_B": (face_x, face_y - pitch),
        "Button_X": (face_x, face_y + pitch),
        "Button_Y": (face_x - pitch, face_y),
    }
    for name, (x, y) in face_centres.items():
        node = names[name]
        old = node.get("translation", [0, 0, 0])
        _set_transform(node, translation=(x, y, old[2] * 1000))

    dpad = names["DPad_Pivot"]
    old = dpad.get("translation", [0, 0, 0])
    _set_transform(dpad, translation=(params["dpad_x"], params["dpad_y"], old[2] * 1000))
    dpad_mesh = names["DPad"]
    dpad_extent = _accessor_bounds(doc, "DPad")
    dpad_x_span = dpad_extent[1][0] - dpad_extent[0][0]
    dpad_y_span = dpad_extent[1][1] - dpad_extent[0][1]
    dpad_scale = [params["dpad_span"] / (dpad_x_span * 1000),
                  params["dpad_span"] / (dpad_y_span * 1000), 1]
    _set_transform(dpad_mesh, scale=dpad_scale)

    menu_pitch, menu_y = params["menu_pitch"], params["menu_y"]
    for name, x in (("Button_Select", -menu_pitch), ("Button_Analogue", 0), ("Button_Start", menu_pitch)):
        node = names[name]
        old = node.get("translation", [0, 0, 0])
        _set_transform(node, translation=(x, menu_y, old[2] * 1000))

    # Fusion's named lens dimensions define the screen stack. The display is
    # under the bonded glass; the glass begins 0.05 mm above the shell datum.
    active_w, active_h = params["active_width"], params["active_height"]
    lens_w, lens_h, lens_y = params["lens_width"], params["lens_height"], params["lens_y"]
    surf_min, surf_max = _accessor_bounds(doc, "Screen_Surface")
    old_w, old_h = (surf_max[0] - surf_min[0]) * 1000, (surf_max[1] - surf_min[1]) * 1000
    old_cy, old_z = (surf_max[1] + surf_min[1]) * 500, (surf_min[2] + surf_max[2]) * 500
    _set_transform(names["Screen_Content"],
                   translation=(0, lens_y - old_cy, params["front_depth"] - 0.05 - old_z),
                   scale=(active_w / old_w, active_h / old_h, 1))

    border_min, border_max = _accessor_bounds(doc, "Lens_Black_Border")
    border_w = (border_max[0] - border_min[0]) * 1000
    border_h = (border_max[1] - border_min[1]) * 1000
    border_d = (border_max[2] - border_min[2]) * 1000
    border_z = params["front_depth"] + params["lens_bond"] / 2
    _set_transform(names["Lens_Black_Border"],
                   translation=(0, lens_y, border_z),
                   scale=(lens_w / border_w, lens_h / border_h,
                          params["lens_bond"] / border_d))

    glass_min, glass_max = _accessor_bounds(doc, "Cover_Lens")
    glass_w = (glass_max[0] - glass_min[0]) * 1000
    glass_h = (glass_max[1] - glass_min[1]) * 1000
    glass_d = (glass_max[2] - glass_min[2]) * 1000
    glass_node = names["Cover_Lens"]
    _set_transform(glass_node,
                   translation=(0, lens_y, params["front_depth"] + params["lens_bond"] + params["lens_thickness"] / 2),
                   scale=(lens_w / glass_w, lens_h / glass_h,
                          params["lens_thickness"] / glass_d))
    label_min, label_max = _accessor_bounds(doc, "Lens_Label")
    label_node = names["Lens_Label"]
    label_translation = label_node.get("translation", [0, 0, 0])
    label_top_local = label_max[2] * 1000
    _set_transform(label_node,
                   translation=(label_translation[0] * 1000, lens_y - params["lens_y"],
                                params["front_depth"] + params["lens_bond"] + params["lens_thickness"] - label_top_local))

    # The parametric Fusion guide places the shoulder caps as mirrored capsules.
    # Re-use the interactive pivot nodes but set their cap envelopes to those
    # Fusion dimensions, so both rear controls share the same datum.
    cap_w, cap_h = params["shoulder_width"], params["shoulder_height"]
    for sign, pivot_name, cap_name in ((-1, "Shoulder_L_Pivot", "Shoulder_L_Cap"),
                                       (1, "Shoulder_R_Pivot", "Shoulder_R_Cap")):
        cap_min, cap_max = _accessor_bounds(doc, cap_name)
        local_w = (cap_max[0] - cap_min[0]) * 1000
        local_h = (cap_max[1] - cap_min[1]) * 1000
        local_d = (cap_max[2] - cap_min[2]) * 1000
        sx, sy, sz = cap_w / local_w, cap_h / local_h, (params["rear_depth"] + params["shoulder_front"]) / local_d
        local_cx = (cap_min[0] + cap_max[0]) * 500
        local_top_y = cap_max[1] * 1000
        center_x = sign * params["shoulder_x"]
        root_x = center_x - local_cx * sx
        root_y = params["shoulder_y"] + cap_h / 2 - local_top_y * sy
        root_z = (-params["rear_depth"] + params["shoulder_front"]) / 2
        _set_transform(names[pivot_name], translation=(root_x, root_y, root_z))
        _set_transform(names[cap_name], scale=(sx, sy, sz))

    alignment = {
        "source": "latest Fusion fusion-export.json parameter table",
        "units": "mm",
        "screen": {"active_mm": [active_w, active_h], "center_y_mm": lens_y,
                   "active_z_mm": params["front_depth"] - 0.05,
                   "lens_mm": [lens_w, lens_h],
                   "glass_z_mm": [params["front_depth"] + params["lens_bond"],
                                  params["front_depth"] + params["lens_bond"] + params["lens_thickness"]]},
        "face_button_centres_mm": {name: [x, y] for name, (x, y) in face_centres.items()},
        "dpad_center_mm": [params["dpad_x"], params["dpad_y"]],
        "menu_centres_mm": {name: [x, menu_y] for name, x in (("Select", -menu_pitch), ("Analogue", 0), ("Start", menu_pitch))},
        "shoulder_dimensions_mm": {"width": cap_w, "height": cap_h, "depth": params["rear_depth"] + params["shoulder_front"]},
        "note": "Fusion shell and exported side-control meshes remain source geometry. Missing face controls and screen solids are retained as separate interactive meshes but transformed to the same exported Fusion datums."
    }
    return _pack_glb(doc, binary), alignment


def main():
    root = Path(__file__).resolve().parents[1]
    export_path = root.parent / "outputs/pocket-fusion/manual-fusion-export/fusion-export.json"
    asset_path = root / "public/assets/pocket-v2/pocket-v2.glb"
    source = json.loads(export_path.read_text())
    updated, alignment = align_glb(asset_path.read_bytes(), source)
    asset_path.write_bytes(updated)
    (asset_path.parent / "fusion-alignment.json").write_text(json.dumps(alignment, indent=2))
    print(json.dumps(alignment, indent=2))


if __name__ == "__main__":
    main()
