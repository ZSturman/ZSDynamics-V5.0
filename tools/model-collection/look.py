"""Display materials for catalog entries whose source materials are missing or untextured.

`look` in catalog/models.json maps an object name (or "*" for every other selected
mesh) to {"color": [r, g, b], "rough": 0.5, "metal": 0.0, "emission": 0.0}.
Values are linear RGB. Only the in-memory scene changes; source files are never saved.
"""
import bpy

_cache = {}


def material(name, color, rough=0.5, metal=0.0, emission=0.0):
    key = (name, tuple(color), rough, metal, emission)
    if key in _cache:
        return _cache[key]
    mat = bpy.data.materials.new(f'Look {name}')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color[:3], 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*color[:3], 1)
        bsdf.inputs['Emission Strength'].default_value = emission
    mat.diffuse_color = (*color[:3], 1)
    _cache[key] = mat
    return mat


def apply_look(spec, objects):
    look = spec.get('look')
    if not look:
        return
    for obj in objects:
        if not hasattr(obj.data, 'materials') or obj.type not in {'MESH', 'CURVE', 'FONT', 'SURFACE', 'META'}:
            continue
        cfg = look.get(obj.name) or look.get('*')
        if not cfg:
            continue
        mat = material(obj.name if obj.name in look else '*', cfg['color'], cfg.get('rough', 0.5),
                       cfg.get('metal', 0.0), cfg.get('emission', 0.0))
        if obj.type == 'MESH' and obj.data.users > 1:
            obj.data = obj.data.copy()
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for poly in getattr(obj.data, 'polygons', []):
            poly.material_index = 0


def append_clean(filepath, names):
    """Load objects (and every action) into an empty scene, for files whose own scene will not render."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(str(filepath), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in names]
        dst.actions = list(src.actions)
    for obj in dst.objects:
        bpy.context.scene.collection.objects.link(obj)
