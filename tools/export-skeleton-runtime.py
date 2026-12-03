"""Blender --background --python tools/export-skeleton-runtime.py -- Viewer.html output.glb."""
import base64
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

source, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
html = source.read_text()
meta = json.loads(html.split('id="meta" type="application/json">', 1)[1].split("</script>", 1)[0])
data = base64.b64decode(html.split('id="data" type="application/octet-stream">', 1)[1].split("</script>", 1)[0])
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

scale = 1.36 / (meta["max"][1] - meta["min"][1])
ground = meta["min"][1]

def blender_point(p):
    x, y, z = p
    return Vector((x * scale, -z * scale, (y - ground) * scale))

def node(name, position, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = position - (parent.matrix_world.translation if parent else Vector())
    bpy.context.view_layer.update()
    return obj

pelvis = node("PelvisPivot", blender_point((0, -.625, .008)))
pelvis["grip"] = json.dumps(meta["anim"], separators=(",", ":"))
waist = node("Waist", blender_point(meta["joints"]["Waist"]["p"]), pelvis)
chest = node("RibcagePivot", blender_point((0, -.32, -.012)), waist)
neck = node("NeckPivot", blender_point((0, -.228, -.003)), chest)
nodes = {"Waist": waist}
for name, info in meta["joints"].items():
    if name == "Waist":
        continue
    parent = neck if name == "Head" else chest if info["parent"] == "Waist" else nodes.get(info["parent"], pelvis)
    nodes[name] = node(name, blender_point(info["p"]), parent)

bone = bpy.data.materials.new("Bone vertex color")
bone.use_nodes = True
bsdf = bone.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Roughness"].default_value = .84
color = bone.node_tree.nodes.new("ShaderNodeVertexColor")
color.layer_name = "BoneColor"
bone.node_tree.links.new(color.outputs["Color"], bsdf.inputs["Base Color"])

pieces = {}
for m in meta["meshes"]:
    parent = nodes.get(m["joint"], pelvis)
    if m["name"].startswith("Cervical"):
        parent = neck
    if m["name"].startswith(("Ribcage", "Thoracic")):
        parent = chest
    offset, size = m["pos"]
    pos = np.frombuffer(data, "<f4", count=size//4, offset=offset).reshape(-1, 3)
    pos = pos[:, [0, 2, 1]].copy()
    pos[:, 1] *= -1
    pos[:, 2] -= ground
    pos *= scale
    pos -= np.asarray(parent.matrix_world.translation)
    offset, size = m["idx"]
    indices = np.frombuffer(data, "<u4", count=size//4, offset=offset).reshape(-1, 3)
    offset, size = m["color"]
    rgba = np.frombuffer(data, "u1", count=size, offset=offset).reshape(-1, 4)
    # The viewer's approved color mode converts linear RGB to sRGB on display.
    # Store the original linear values in glTF COLOR_0.
    mesh = bpy.data.meshes.new(m["name"])
    mesh.from_pydata(pos.tolist(), [], indices.tolist())
    attribute = mesh.color_attributes.new(name="BoneColor", type="BYTE_COLOR", domain="POINT")
    attribute.data.foreach_set("color", (rgba.astype(np.float32) / 255).flatten())
    mesh.polygons.foreach_set("use_smooth", np.ones(len(indices), dtype=np.bool_))
    obj = bpy.data.objects.new(m["name"], mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    mesh.materials.append(bone)
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new("Runtime decimation", "DECIMATE")
    target = 4300 if m["name"] == "Skull_approved" else 2600 if m["name"] == "Ribcage_4_pairs" else max(110, min(1000, len(indices)//95))
    modifier.ratio = min(1, target / len(indices))
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    pieces.setdefault(parent, []).append(obj)

for parent, objects in pieces.items():
    if len(objects) == 1:
        continue
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = parent.name + "_surface"

bpy.ops.export_scene.gltf(filepath=str(output.resolve()), export_format="GLB", export_extras=True, export_yup=True, export_animations=False, export_texcoords=False, export_all_vertex_colors=True)
