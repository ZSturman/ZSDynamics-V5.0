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


def apply_slots(spec):
    """`look_slots`: recolor source materials by name, keeping every other material as authored."""
    for name, cfg in spec.get('look_slots', {}).items():
        mat = bpy.data.materials.get(name)
        if not mat:
            continue
        mat.use_nodes = True
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None:
            continue
        for link in list(bsdf.inputs['Base Color'].links):  # drop missing-texture links
            mat.node_tree.links.remove(link)
        bsdf.inputs['Base Color'].default_value = (*cfg['color'][:3], 1)
        bsdf.inputs['Roughness'].default_value = cfg.get('rough', 0.5)
        bsdf.inputs['Metallic'].default_value = cfg.get('metal', 0.0)
        mat.diffuse_color = (*cfg['color'][:3], 1)


def apply_zones(spec):
    """`look_zones`: paint an unmaterialed mesh by region. Each zone gives fractions of the
    object's bounds: `z` (height) and optionally `ax` (distance from the center line, 0-1);
    the first matching zone wins, so list specific regions first."""
    from mathutils import Vector
    for obj_name, zones in spec.get('look_zones', {}).items():
        obj = bpy.data.objects[obj_name]
        mesh = obj.data
        if mesh.users > 1:
            obj.data = mesh = mesh.copy()
        corners = [Vector(c) for c in obj.bound_box]
        lo = Vector([min(c[i] for c in corners) for i in range(3)])
        hi = Vector([max(c[i] for c in corners) for i in range(3)])
        size = hi - lo
        up = 2 if size.z >= size.y else 1  # local up axis (Z unless the mesh was modeled Y-up)
        mesh.materials.clear()
        for i, zone in enumerate(zones):
            mesh.materials.append(material(f'{obj_name} zone {i}', zone['color'], zone.get('rough', 0.55)))
        cx = (lo.x + hi.x) / 2
        half = max(size.x / 2, 1e-6)
        for poly in mesh.polygons:
            c = poly.center
            h = (c[up] - lo[up]) / max(size[up], 1e-6)
            ax = abs(c.x - cx) / half
            for i, zone in enumerate(zones):
                z0, z1 = zone.get('z', (0, 1))
                a0, a1 = zone.get('ax', (0, 1))
                if z0 <= h <= z1 and a0 <= ax <= a1:
                    poly.material_index = i
                    break
            else:
                poly.material_index = len(zones) - 1
