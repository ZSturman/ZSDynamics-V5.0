"""Studio showcase renders for one catalog entry: beauty, clay+wire topology, optional turntable.

Run inside Blender (see render_all_showcase.py). Never saves the source file.
Outputs to <collection>/docs/showcase/<id>/: beauty.png, wire.png (characters), turntable/####.png.
"""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from look import apply_look  # noqa: E402
from frames import png_complete  # noqa: E402

ROOT = Path(os.environ.get('MODEL_COLLECTION_ROOT', Path(__file__).resolve().parents[3] / '_Collections' / '3D Models Collection')).expanduser().resolve()
ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True)
ap.add_argument('--turntable', type=int, default=0, help='frames for a 360-degree turntable (0 = none)')
ap.add_argument('--res', type=int, default=1920)
ap.add_argument('--samples', type=int, default=64)
ap.add_argument('--scene-frames', default='', help='render a fixed-camera loop of the scene timeline, e.g. "1-120:2"')
ap.add_argument('--resume', action='store_true', help='keep frames already rendered (turntable/sequence) and render only missing ones')
ap.add_argument('--sequence', default='', help='actions to play in order, e.g. "Walking:1-25x2,StretchUp:1-8" (armature = spec action owner)')
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
spec = next(m for m in json.loads((ROOT / 'catalog/models.json').read_text())['models'] if m['id'] == args.id)
show = spec.get('showcase', {})
out = ROOT / 'docs/showcase' / spec['id']
out.mkdir(parents=True, exist_ok=True)

# ---------- load and isolate the reviewed selection ----------
sources = spec.get('sources', [spec['source']])
if sources[0].lower().endswith('.blend'):
    if spec.get('clean_scene'):
        from look import append_clean
        append_clean(ROOT / sources[0], spec['objects'])
    else:
        try:
            bpy.ops.wm.open_mainfile(filepath=str(ROOT / sources[0]), load_ui=False, use_scripts=False)
        except RuntimeError as exc:  # legacy files report repaired shape keys but still load
            print('LOAD_WARNING', exc)
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':  # files saved in edit mode
        bpy.ops.object.mode_set(mode='OBJECT')
    chosen = [bpy.data.objects[n] for n in spec['objects']]
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    chosen = []
    for f in sources:
        before = set(bpy.data.objects)
        bpy.ops.wm.stl_import(filepath=str(ROOT / f))
        new = list(set(bpy.data.objects) - before)
        new[0].name = Path(f).stem
        chosen += new
scene = bpy.context.scene
for extra in spec.get('append_actions', []):
    with bpy.data.libraries.load(str(ROOT / extra['source']), link=False) as (src, dst):
        dst.actions = [a for a in src.actions if a in extra['actions']]
apply_look(spec, chosen)
import look as _look
_look.apply_slots(spec)
_look.apply_zones(spec)
if spec.get('authored_clips') or spec.get('explode'):
    import authored
    authored.build(spec)
    authored.build_explode(spec, chosen)
for o in chosen:
    if o.name in spec.get('display_offsets', {}) and not spec.get('explode'):
        o.location += Vector(spec['display_offsets'][o.name])
for o in list(chosen):
    p = o.parent
    while p:
        if p not in chosen:
            chosen.append(p)
        p = p.parent
for c in bpy.data.collections:
    c.hide_render = c.hide_viewport = False
def _enable(layer):
    layer.exclude = False
    layer.hide_viewport = False
    for ch in layer.children:
        _enable(ch)
_enable(bpy.context.view_layer.layer_collection)
for o in list(scene.objects):
    keep = o in chosen
    o.hide_render = not keep
    o.hide_viewport = not keep
    if not keep and o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o)
geometry = [o for o in chosen if o.type in {'MESH', 'CURVE', 'FONT', 'SURFACE', 'META'}]
for o in chosen:
    o.hide_set(False)
    if o.animation_data and not spec.get('scene_animation'):
        for t in o.animation_data.nla_tracks:
            t.mute = True
        o.animation_data.action = None
act = spec.get('action')
if not act and spec.get('clips'):
    first = spec['clips'][0]
    act = {'object': spec['clip_owner'], 'name': (first.get('sequence') or [first])[0]['action']}
if not act and spec.get('bake_morph'):
    act = {'object': spec['bake_morph']['owner'], 'name': spec['bake_morph']['clips'][0]['action']}
if act:
    owner = bpy.data.objects[act['object']]
    a = bpy.data.actions[act['name']]
    owner.animation_data_create()
    owner.animation_data.action = a
    if a.slots:
        owner.animation_data.action_slot = a.slots[0]
frame = show.get('frame', spec.get('render_frame', 1))
scene.frame_set(frame)

# ---------- materials ----------
def principled(name, color, rough=0.5, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if 'Coat Weight' in b.inputs:
        b.inputs['Coat Weight'].default_value = coat
    return m

def has_missing_image(mat):
    if not mat or not mat.use_nodes:
        return False
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image and n.image.source == 'FILE' and not n.image.packed_file:
            if not Path(bpy.path.abspath(n.image.filepath)).exists():
                return True
    return False

clay = principled('ShowcaseClay', (0.62, 0.60, 0.58), rough=0.55)
finish = show.get('finish')  # e.g. printed-part color for functional designs
finish_mat = principled('ShowcaseFinish', tuple(finish), rough=0.42, coat=0.15) if finish else None
for o in geometry:
    if not hasattr(o.data, 'materials'):
        continue
    if finish_mat or not o.data.materials:
        o.data.materials.clear() if finish_mat else None
        o.data.materials.append(finish_mat or clay)
        for slot in o.material_slots:
            slot.link = 'DATA'
        continue
    for slot in o.material_slots:
        if slot.material is None or has_missing_image(slot.material):
            slot.material = clay

# ---------- bounds at the render frame ----------
def world_points(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    pts = []
    for o in objs:
        ev = o.evaluated_get(dg)
        if o.type == 'MESH' and len(ev.data.vertices) < 400000:
            mw = ev.matrix_world
            pts += [mw @ v.co for v in ev.data.vertices]
        else:
            pts += [ev.matrix_world @ Vector(c) for c in ev.bound_box]
    return pts
def parse_sequence(text, shot=0):
    seq = []
    for chunk in filter(None, (c.strip() for c in text.split(','))):
        name, rng = chunk.split(':')
        rng, _, rep = rng.partition('x')
        a, b = (int(v) for v in rng.split('-'))
        hold = not name.endswith('+')  # '+' = flows straight into the next chunk (no pause in the card loop)
        name = name.rstrip('+')
        seq.append((name.rstrip('!'), a, b, int(rep or 1), name.endswith('!'), shot, hold))  # '!' = camera follows, not framed
    return seq
sequence = [s for i, group in enumerate(args.sequence.split('|')) for s in parse_sequence(group, i)]  # '|' starts a new shot
def use_action(name):
    owner = bpy.data.objects[act['object']]
    a = bpy.data.actions[name]
    owner.animation_data.action = a
    if a.slots:
        owner.animation_data.action_slot = a.slots[0]
pts = world_points(geometry)
if sequence:  # frame the whole performance, not one pose
    for name, a, b, _, follow, shot, _h in sequence:
        if follow or shot:  # the stills use the first shot's framing
            continue
        use_action(name)
        for fr in range(a, b + 1, 2):
            scene.frame_set(fr)
            pts += world_points(geometry)
    use_action(act['name'])
    scene.frame_set(frame)
lo = Vector([min(p[i] for p in pts) for i in range(3)])
hi = Vector([max(p[i] for p in pts) for i in range(3)])
center = (lo + hi) / 2
size = hi - lo
span = max(size)

# ---------- studio: cyclorama, lights, world ----------
az = math.radians(show.get('azimuth', 35))         # camera azimuth around the subject (0 = front, -Y)
elev = math.radians(show.get('elevation', 14))
cam_dir = Vector((math.sin(az) * math.cos(elev), -math.cos(az) * math.cos(elev), math.sin(elev)))
R = span * 6
bm = bmesh.new()
profile = [(-R * 2, 0.0)]  # (depth, height); quarter-circle sweep into the back wall
for i in range(13):
    t = i / 12 * math.pi / 2
    profile.append((R * math.sin(t), R * (1 - math.cos(t))))
profile.append((R, R * 3))
rows = []
for x in (-R * 3, R * 3):
    rows.append([bm.verts.new((x, y, z)) for y, z in profile])
for i in range(len(profile) - 1):
    bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
me = bpy.data.meshes.new('Cyclorama')
bm.to_mesh(me)
for p in me.polygons:
    p.use_smooth = True
cyc = bpy.data.objects.new('Cyclorama', me)
scene.collection.objects.link(cyc)
cyc.location = (center.x, center.y, lo.z)
cyc.rotation_euler = (0, 0, az)  # back wall sits opposite the camera
bg = show.get('backdrop', (0.16, 0.17, 0.19))
cyc.data.materials.append(principled('Backdrop', tuple(bg), rough=0.9))

def area(name, energy, color, size_, direction, dist):
    L = bpy.data.lights.new(name, 'AREA')
    L.energy = energy * span * span
    L.color = color
    L.shape = 'DISK'
    L.size = size_ * span
    o = bpy.data.objects.new(name, L)
    scene.collection.objects.link(o)
    d = Vector(direction).normalized()
    o.location = center + d * span * dist
    o.rotation_euler = (center - o.location).to_track_quat('-Z', 'Y').to_euler()
    return o
def rot(v, ang):
    return Vector((v.x * math.cos(ang) - v.y * math.sin(ang), v.x * math.sin(ang) + v.y * math.cos(ang), v.z))
key = area('Key', 140, (1.0, 0.95, 0.88), 1.2, rot(Vector((-0.9, -1.0, 1.1)), az), 2.2)
fill = area('Fill', 35, (0.85, 0.92, 1.0), 2.0, rot(Vector((1.2, -0.8, 0.4)), az), 2.6)
rim = area('Rim', 160, (1.0, 1.0, 1.0), 0.8, rot(Vector((0.4, 1.4, 1.0)), az), 2.0)
world = bpy.data.worlds.new('ShowcaseWorld')
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.05, 0.055, 0.065, 1)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
scene.world = world

# ---------- camera fit (perspective, 16:9) ----------
cam = bpy.data.objects.new('ShowcaseCam', bpy.data.cameras.new('ShowcaseCam'))
scene.collection.objects.link(cam)
cam.data.lens = show.get('lens', 70)
cam.data.clip_start = span / 500
cam.data.clip_end = span * 200
scene.camera = cam
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = args.res, round(args.res * 9 / 16), 100
fill_frac = show.get('fill', 0.78)
sample = pts if len(pts) < 20000 else pts[:: max(1, len(pts) // 20000)]
roll = math.radians(show.get('roll', 0))  # tip tall, thin subjects (a sword) diagonally across the 16:9 frame


def aim(target):
    q = (target - cam.location).to_track_quat('-Z', 'Y')
    if roll:
        from mathutils import Quaternion
        q = q @ Quaternion((0, 0, 1), roll)
    cam.rotation_euler = q.to_euler()


def fit():
    dist = span * 3
    target = center.copy()
    for _ in range(6):
        cam.location = target + cam_dir * dist
        aim(target)
        bpy.context.view_layer.update()
        ndc = [world_to_camera_view(scene, cam, p) for p in sample]
        xs = [v.x for v in ndc]; ys = [v.y for v in ndc]
        w, h = max(xs) - min(xs), max(ys) - min(ys)
        cx, cy = (max(xs) + min(xs)) / 2 - 0.5, (max(ys) + min(ys)) / 2 - 0.5
        right = cam.matrix_world.to_3x3() @ Vector((1, 0, 0))
        up = cam.matrix_world.to_3x3() @ Vector((0, 1, 0))
        fw = 2 * dist * math.tan(cam.data.angle / 2)  # sensor fit is horizontal for 16:9
        target += right * cx * fw + up * cy * fw * 9 / 16
        dist *= max(w / fill_frac, h / (fill_frac * 0.92))
    cam.location = target + cam_dir * dist
    aim(target)
fit()

# ---------- render settings ----------
for engine in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try:
        r.engine = engine
        break
    except TypeError:
        continue
ee = scene.eevee
ee.taa_render_samples = args.samples
if hasattr(ee, 'light_threshold'):
    ee.light_threshold = 0.01  # some legacy scenes save 1.0, which culls studio lights
for attr, val in (('use_raytracing', True), ('use_shadows', True), ('use_gtao', True), ('shadow_ray_count', 2), ('shadow_step_count', 8)):
    if hasattr(ee, attr):
        setattr(ee, attr, val)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.0
scene.view_settings.gamma = 1.0
scene.view_settings.use_curve_mapping = False
scene.display_settings.display_device = 'sRGB'
scene.view_settings.look = show.get('look', 'AgX - Medium High Contrast')
r.film_transparent = False
r.use_compositing = r.use_sequencer = False
if hasattr(r.image_settings, 'media_type'):
    r.image_settings.media_type = 'IMAGE'
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'

rendered = 0


def render(path):
    global rendered
    rendered += 1
    if args.resume and path.name != 'beauty.png' and png_complete(path):
        print(f'PROGRESS {rendered} {path.parent.name}/{path.name} kept', flush=True)
        return
    r.filepath = str(path)
    bpy.ops.render.render(write_still=True)
    print(f'PROGRESS {rendered} {path.parent.name}/{path.name}', flush=True)

render(out / 'beauty.png')

# ---------- turntable (final look, before the topology pass) ----------
if args.turntable:
    from mathutils import Matrix
    pivot = Vector((center.x, center.y, lo.z))
    rig = [cam, key, fill, rim, cyc]
    base = {o.name: (o.location.copy(), o.matrix_world.to_3x3().normalized()) for o in rig}
    tdir = out / 'turntable'
    tdir.mkdir(exist_ok=True)
    for f in ([] if args.resume else tdir.glob('*.png')):
        f.unlink()
    r.resolution_x, r.resolution_y = 1280, 720
    ee.taa_render_samples = max(16, args.samples // 2)
    for i in range(args.turntable):
        R = Matrix.Rotation(2 * math.pi * i / args.turntable, 3, 'Z')
        for o in rig:
            loc, rot3 = base[o.name]
            o.location = pivot + R @ (loc - pivot)
            o.rotation_euler = (R @ rot3).to_euler()
        render(tdir / f'{i:04d}.png')
    for o in rig:
        loc, rot3 = base[o.name]
        o.location = loc
        o.rotation_euler = rot3.to_euler()
    r.resolution_x, r.resolution_y = args.res, round(args.res * 9 / 16)
    ee.taa_render_samples = args.samples

# ---------- scene timeline loop (fixed camera) ----------
if args.scene_frames:
    rng, _, step = args.scene_frames.partition(':')
    a, b = (int(v) for v in rng.split('-'))
    sdir = out / 'sequence'
    sdir.mkdir(exist_ok=True)
    for f in ([] if args.resume else sdir.glob('*.png')):
        f.unlink()
    r.resolution_x, r.resolution_y = 1280, 720
    ee.taa_render_samples = max(16, args.samples // 2)
    for n, fr in enumerate(range(a, b + 1, int(step or 1))):
        scene.frame_set(fr)
        render(sdir / f'{n:04d}.png')
    scene.frame_set(frame)
    r.resolution_x, r.resolution_y = args.res, round(args.res * 9 / 16)
    ee.taa_render_samples = args.samples

# ---------- action sequence (fixed camera) ----------
if sequence:
    sdir = out / 'sequence'
    sdir.mkdir(exist_ok=True)
    for f in ([] if args.resume else sdir.glob('*.png')):
        f.unlink()
    r.resolution_x, r.resolution_y = 1280, 720
    ee.taa_render_samples = max(16, args.samples // 2)
    n = 0
    def mid_z():
        zs = [q.z for q in world_points(geometry)]
        return (min(zs) + max(zs)) / 2
    current_shot = None
    holds = []
    for name, a, b, rep, follow, shot, hold in sequence:
        if shot != current_shot:  # refit the camera for each shot
            current_shot = shot
            shot_pts = []
            for n2, a2, b2, _, f2, s2, _h2 in sequence:
                if s2 == shot and not f2:
                    use_action(n2)
                    for fr in range(a2, b2 + 1, 2):
                        scene.frame_set(fr)
                        shot_pts += world_points(geometry)
            sample = shot_pts[:: max(1, len(shot_pts) // 20000)]
            center = (Vector([min(q[i] for q in shot_pts) for i in range(3)]) + Vector([max(q[i] for q in shot_pts) for i in range(3)])) / 2
            use_action(name)
            scene.frame_set(a)
            fit()
            cam_home = cam.location.copy()
            z_home = mid_z()
        use_action(name)
        for _ in range(rep):
            for fr in range(a, b + 1):
                scene.frame_set(fr)
                cam.location = cam_home + Vector((0, 0, max(0.0, mid_z() - z_home) if follow else 0.0))
                render(sdir / f'{n:04d}.png')
                n += 1
        if hold:
            holds.append(n - 1)
    (sdir / 'holds.json').write_text(json.dumps(holds))
    cam.location = cam_home
    use_action(act['name'])
    scene.frame_set(frame)
    r.resolution_x, r.resolution_y = args.res, round(args.res * 9 / 16)
    ee.taa_render_samples = args.samples

# ---------- topology pass: clay + wireframe over the modelling cage ----------
if show.get('wire'):
    wire_mat = principled('Wire', (0.02, 0.025, 0.03), rough=0.6)
    clay_w = principled('WireClay', (0.70, 0.70, 0.70), rough=0.6)
    stored = {}
    for o in geometry:
        if o.type != 'MESH':
            continue
        stored[o.name] = [s.material for s in o.material_slots]
        for s in o.material_slots:
            s.link = 'OBJECT'
            s.material = clay_w
        if not o.material_slots:
            o.data.materials.append(clay_w)
    dg = bpy.context.evaluated_depsgraph_get()
    hidden_sub = []
    for o in geometry:
        for m in o.modifiers:
            if m.type in {'SUBSURF', 'MULTIRES'} and m.show_render:
                m.show_render = m.show_viewport = False
                hidden_sub.append(m)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    limit = span * show.get('wire_max_edge', 0.25)
    for o in geometry:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        bm = bmesh.new()
        bm.from_mesh(ev.to_mesh())
        ev.to_mesh_clear()
        bm.transform(o.matrix_world)
        long_edges = [e for e in bm.edges if e.calc_length() > limit]
        bmesh.ops.delete(bm, geom=long_edges, context='EDGES')
        loose = [v for v in bm.verts if not v.link_edges]
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
        wm = bpy.data.meshes.new(o.name + '_wire')
        bm.to_mesh(wm)
        bm.free()
        wm.materials.append(wire_mat)
        for poly in wm.polygons:
            poly.material_index = 0
        w = bpy.data.objects.new(o.name + '_wire', wm)
        scene.collection.objects.link(w)
        wf = w.modifiers.new('Wire', 'WIREFRAME')
        wf.thickness = span * show.get('wire_thickness', 0.0011)
        wf.use_even_offset = False
        wf.use_replace = True
        wf.use_boundary = True
        w.location += (cam.location - center).normalized() * span * 0.0015
    for m in hidden_sub:
        m.show_render = m.show_viewport = True
    render(out / 'wire.png')

print('SHOWCASE_OK', spec['id'], [o.name for o in geometry], 'span', round(span, 4))
