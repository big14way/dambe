# The six fighters of Dambe, made with MakeHuman (the MPFB add-on in Blender): bare to the waist, each his own build,
# on the Mixamo rig so moves made for that rig can play on them. No clothes or skin pack is needed: the game lays the
# MakeHuman skin texture over the body (every MakeHuman body shares one UV layout) and adds the wrapper and the cord.
# Two empty nodes ride on the head bone where the eyeballs sit, so the game can put eyes there.
#   blender -b --python tools/make-fighters.py -- public/models/fighters
import bpy, sys, os, importlib
from mathutils import Vector

def dynamic_import(pkg, key):
    for name in list(sys.modules):
        if name.endswith(pkg):
            return getattr(importlib.import_module(name), key)
    raise ValueError(pkg)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
out_dir = argv[0] if argv else 'public/models/fighters'
os.makedirs(out_dir, exist_ok=True)

HumanService = dynamic_import("mpfb.services.humanservice", "HumanService")
TargetService = dynamic_import("mpfb.services.targetservice", "TargetService")
HumanObjectProperties = dynamic_import("mpfb.entities.objectproperties", "HumanObjectProperties")
ObjectService = dynamic_import("mpfb.services.objectservice", "ObjectService")
ExportService = dynamic_import("mpfb.services.exportservice", "ExportService")

# gender 1 is male in MakeHuman; age 0.5 is 25 years; the rest run 0..1
MEN = {
    'sani':    dict(age=0.46, muscle=0.66, weight=0.46, height=0.55, proportions=0.7),
    'bala':    dict(age=0.52, muscle=0.72, weight=0.7, height=0.5, proportions=0.6),
    'audu':    dict(age=0.4, muscle=0.7, weight=0.36, height=0.6, proportions=0.8),
    'tanko':   dict(age=0.44, muscle=0.62, weight=0.38, height=0.74, proportions=0.8),
    'garba':   dict(age=0.56, muscle=0.82, weight=0.76, height=0.64, proportions=0.6),
    'danjuma': dict(age=0.48, muscle=0.96, weight=0.56, height=0.7, proportions=0.9),
    # the player's own arms, seen from behind the eyes: everything else is cut away
    'arms':    dict(age=0.46, muscle=0.72, weight=0.48, height=0.55, proportions=0.7),
}
ARM_BONES = ('Arm', 'ForeArm', 'Hand')
only = argv[1:] or list(MEN)

def eye_centres(human):
    """world position and radius of each eyeball helper, read before the helpers are removed"""
    masks = [m for m in human.modifiers if m.type == 'MASK']
    for m in masks: m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    ev = human.evaluated_get(dg)
    me = ev.to_mesh()
    out = {}
    for side, group in (('eye_l', 'helper-l-eye'), ('eye_r', 'helper-r-eye')):
        gi = human.vertex_groups[group].index
        pts = [ev.matrix_world @ me.vertices[v.index].co for v in human.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
        c = sum(pts, Vector()) / len(pts)
        r = max((p - c).length for p in pts)
        out[side] = (c, r)
    ev.to_mesh_clear()
    for m in masks: m.show_viewport = True
    return out

for name in only:
    spec = MEN[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    human = HumanService.create_human()
    for k in ('african', 'asian', 'caucasian'):
        HumanObjectProperties.set_value(k, 1.0 if k == 'african' else 0.0, entity_reference=human)
    HumanObjectProperties.set_value('gender', 1.0, entity_reference=human)
    for k, v in spec.items():
        HumanObjectProperties.set_value(k, v, entity_reference=human)
    TargetService.reapply_macro_details(human)
    HumanService.add_builtin_rig(human, "mixamo")
    eyes = eye_centres(human)
    root = ExportService.create_character_copy(human, name_suffix="_export")
    bm = ObjectService.find_object_of_type_amongst_nearest_relatives(root, "Basemesh")
    ExportService.bake_modifiers_remove_helpers(bm, bake_masks=True, bake_subdiv=False)
    rig = root if root.type == 'ARMATURE' else bm.parent
    if name == 'arms':
        # keep only what the arms and hands carry
        import bmesh
        keep_groups = {g.index for g in bm.vertex_groups if any(g.name.endswith(side + b) or (side + 'Hand') in g.name for side in ('Left', 'Right') for b in ARM_BONES)}
        me = bm.data
        bmx = bmesh.new()
        bmx.from_mesh(me)
        dl = bmx.verts.layers.deform.active
        drop = []
        for v in bmx.verts:
            w = v[dl]
            arm = sum(x for gi, x in w.items() if gi in keep_groups)
            if arm < 0.5: drop.append(v)
        bmesh.ops.delete(bmx, geom=drop, context='VERTS')
        bmx.to_mesh(me)
        bmx.free()
        eyes = {}
    head_bone = next(b.name for b in rig.data.bones if b.name.endswith('Head'))
    # the eyeballs' places, carried by the head bone
    for side, (c, r) in eyes.items():
        e = bpy.data.objects.new(side, None)
        bpy.context.scene.collection.objects.link(e)
        e.parent = rig
        e.parent_type = 'BONE'
        e.parent_bone = head_bone
        bpy.context.view_layer.update()
        e.matrix_world.translation = c
        e.scale = (r, r, r)
        bpy.context.view_layer.update()
    for mat in bpy.data.materials:
        mat.name = 'skin'
    keep = {rig, *rig.children_recursive}
    bpy.ops.object.select_all(action='DESELECT')
    for o in keep: o.select_set(True)
    out = os.path.join(out_dir, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_apply=True, export_animations=False,
        export_yup=True, export_texcoords=True, export_normals=True, export_materials='PLACEHOLDER', export_morph=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=14,
        export_draco_normal_quantization=10, export_draco_texcoord_quantization=12, export_skins=True)
    print("WROTE", out, os.path.getsize(out), 'eyes', {k: (tuple(round(x, 3) for x in v[0]), round(v[1], 4)) for k, v in eyes.items()})
