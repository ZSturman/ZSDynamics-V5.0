"""Export an explicit reviewed object/assembly selection, never a whole scene."""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path
import os

import bpy
from mathutils import Vector

TOOL_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(TOOL_DIR))
ROOT = Path(os.environ.get('MODEL_COLLECTION_ROOT', Path(__file__).resolve().parents[3] / '_Collections' / '3D Models Collection')).expanduser().resolve()
parser = argparse.ArgumentParser()
parser.add_argument('--id', required=True)
args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
spec = next(m for m in json.loads((ROOT/'catalog/models.json').read_text())['models'] if m['id']==args.id)
from look import apply_look  # shared with render_showcase.py
out = ROOT/'docs/inspection'/spec['id']
out.mkdir(parents=True, exist_ok=True)
sources = spec.get('sources', [spec['source']])
if sources[0].lower().endswith('.blend'):
    if len(sources) != 1 or not spec.get('objects'):
        raise ValueError('Blender exports require an explicit object allowlist')
    if spec.get('clean_scene'):
        from look import append_clean
        append_clean(ROOT/sources[0], spec['objects'])
    else:
        try:
            bpy.ops.wm.open_mainfile(filepath=str(ROOT/sources[0]), load_ui=False, use_scripts=False)
        except RuntimeError as exc:  # legacy files report repaired shape keys but still load
            print('LOAD_WARNING', exc)
    missing = set(spec['objects'])-set(bpy.data.objects.keys())
    if missing:
        raise ValueError(f'Selected objects missing: {missing}')
    chosen = [bpy.data.objects[name] for name in spec['objects']]
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    chosen = []
    for filename in sources:
        before = set(bpy.data.objects)
        bpy.ops.wm.stl_import(filepath=str(ROOT/filename))
        added = list(set(bpy.data.objects)-before)
        if len(added)!=1:
            raise ValueError(f'Expected one STL mesh: {filename}')
        added[0].name = Path(filename).stem
        chosen.extend(added)

scene = bpy.context.scene
for extra in spec.get('append_actions', []):  # same-rig clips saved in sibling files
    with bpy.data.libraries.load(str(ROOT/extra['source']), link=False) as (src, dst):
        dst.actions = [a for a in src.actions if a in extra['actions']]
    for action in dst.actions:
        if action is not None:
            action.name = extra.get('rename', {}).get(action.name.split('.')[0], action.name)
apply_look(spec, chosen)
import look as _look
_look.apply_slots(spec)
_look.apply_zones(spec)
if spec.get('authored_clips') or spec.get('explode'):
    import authored
    authored.build(spec)
    authored.build_explode(spec, chosen)
for obj in chosen:
    if obj.name in spec.get('display_offsets', {}) and not spec.get('explode'):
        obj.location += Vector(spec['display_offsets'][obj.name])
# Objects bone-parented to a bone that no longer exists are dropped by the glTF
# exporter; keep them where they appear in the scene by parenting to the object.
for obj in chosen:
    if (obj.parent and obj.parent_type == 'BONE' and obj.parent.type == 'ARMATURE'
            and obj.parent_bone not in obj.parent.data.bones):
        world = obj.matrix_world.copy()
        obj.parent_type = 'OBJECT'
        obj.matrix_world = world
# Include only necessary ancestors for transforms and skeletal deformation.
for obj in list(chosen):
    parent = obj.parent
    while parent:
        if parent not in chosen:
            chosen.append(parent)
        parent = parent.parent
for collection in bpy.data.collections:
    collection.hide_render = False
    collection.hide_viewport = False
def enable_layers(layer):
    layer.exclude = False
    layer.hide_viewport = False
    for child in layer.children:
        enable_layers(child)
enable_layers(bpy.context.view_layer.layer_collection)

def isolate():
    for obj in scene.objects:
        keep = obj in chosen
        obj.hide_render = not keep
        obj.hide_viewport = False
        obj.hide_set(not keep)
        obj.select_set(keep)
isolate()
geometry = [obj for obj in chosen if obj.type in {'MESH','CURVE','FONT','SURFACE','META'}]
if spec.get('smooth_shading'):  # in memory only; the source file is never saved
    for obj in geometry:
        if obj.type == 'MESH':
            obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))

if not geometry:
    raise ValueError('Selection has no geometry')
for obj in chosen:
    for modifier in obj.modifiers:
        if modifier.type in {'SOFT_BODY','CLOTH'} and spec.get('kind')=='functional':
            modifier.show_viewport = modifier.show_render = False
    if obj.animation_data and not spec.get('scene_animation'):
        for track in obj.animation_data.nla_tracks:
            track.mute = True
        obj.animation_data.action = None
clips = spec.get('clips', [])
scene_anim = spec.get('scene_animation')
morph = spec.get('bake_morph')
def clip_parts(clip):
    """A clip is one action or a 'sequence' of actions played back to back."""
    return clip.get('sequence') or [{'action': clip['action'], 'frames': clip.get('frames')}]
first_part = clips and clip_parts(clips[0])[0]
action_spec = spec.get('action') or (clips and {'object': spec['clip_owner'], 'name': first_part['action'],
                                                'frames': first_part.get('frames')})
if scene_anim:
    for obj in chosen:  # keep the objects' own keyed actions
        pass
    scene.frame_start, scene.frame_end = scene_anim['frames']
    action_spec = None
if action_spec:
    owner = bpy.data.objects[action_spec['object']]
    if owner not in chosen:
        raise ValueError('Animation owner is not selected')
    action = bpy.data.actions[action_spec['name']]
    owner.animation_data_create()
    owner.animation_data.action = action
    if action.slots:
        owner.animation_data.action_slot = action.slots[0]
    start, end = action_spec.get('frames') or list(action.frame_range)
    scene.frame_start,scene.frame_end = math.ceil(start),math.floor(end)
elif not scene_anim:
    scene.frame_start=scene.frame_end=spec.get('frame',1)

def points_at(frame):
    scene.frame_set(frame)
    graph=bpy.context.evaluated_depsgraph_get()
    return [obj.matrix_world @ Vector(corner) for original in geometry
            for obj in [original.evaluated_get(graph)] for corner in obj.bound_box]
def use_action(owner, name):
    action = bpy.data.actions[name]
    owner.animation_data_create()
    owner.animation_data.action = action
    if action.slots:
        owner.animation_data.action_slot = action.slots[0]
    return action
def clip_frames(clip):
    action = bpy.data.actions[clip['action']]
    a, b = clip.get('frames') or list(action.frame_range)
    return math.ceil(a), math.floor(b)
if clips:
    owner = bpy.data.objects[spec['clip_owner']]
    points = []
    for clip in clips:
        for part in clip_parts(clip):
            use_action(owner, part['action'])
            a, b = clip_frames(part)
            points += [p for frame in range(a, b + 1, max(1, (b - a) // 12 or 1)) for p in points_at(frame)]
    use_action(owner, first_part['action'])
    scene.frame_start, scene.frame_end = clip_frames(first_part)
else:
    frames = list(range(scene.frame_start, scene.frame_end+1, max(1, (scene.frame_end-scene.frame_start)//24 or 1))) if (action_spec or scene_anim) else [scene.frame_start]
    points = [point for frame in frames for point in points_at(frame)]
low=Vector(tuple(min(p[i] for p in points) for i in range(3)))
high=Vector(tuple(max(p[i] for p in points) for i in range(3)))
center=(low+high)/2
span=max(high-low)
if span<=0 or not math.isfinite(span):
    raise ValueError('Invalid selected bounds')
scene.frame_set(spec.get('render_frame',round((scene.frame_start+scene.frame_end)/2)))
for obj in geometry:
    for slot in obj.material_slots:
        material=slot.material
        if material and material.use_nodes:
            shader=next((node for node in material.node_tree.nodes if node.type=='BSDF_PRINCIPLED'),None)
            if shader and not shader.inputs['Base Color'].is_linked:
                material.diffuse_color=shader.inputs['Base Color'].default_value

camera_data=bpy.data.cameras.new('CuratedCamera')
camera=bpy.data.objects.new('CuratedCamera',camera_data)
scene.collection.objects.link(camera)
direction=Vector(spec.get('view_direction',[1.4,-1.8,1.1])).normalized()
camera.location=center+direction*max(span*3,1)
camera.rotation_euler=(center-camera.location).to_track_quat('-Z','Y').to_euler()
camera_data.type='ORTHO'
camera_data.ortho_scale=max(span*spec.get('camera_margin',1.35),.001)
camera_data.clip_start=max(span/10000,.000001)
camera_data.clip_end=max(span*100,1000)
scene.camera=camera
scene.render.engine='BLENDER_WORKBENCH'
scene.render.resolution_x=scene.render.resolution_y=960
scene.render.resolution_percentage=100
scene.render.film_transparent=False
scene.render.use_compositing=scene.render.use_sequencer=False
if hasattr(scene.render.image_settings,'media_type'):
    scene.render.image_settings.media_type='IMAGE'
scene.render.image_settings.file_format='PNG'
scene.display.shading.light='STUDIO'
scene.display.shading.color_type='MATERIAL'
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type='BOTH'
scene.display.shading.background_type='WORLD'
scene.world=bpy.data.worlds.new('CuratedWorld')
scene.world.color=(.035,.045,.065)
scene.render.filepath=str(out/'preview.png')
bpy.ops.render.render(write_still=True)
if action_spec:
    for i,frame in enumerate(sorted({scene.frame_start,scene.frame_start+(scene.frame_end-scene.frame_start)//4,
                                   (scene.frame_start+scene.frame_end)//2,
                                   scene.frame_end-(scene.frame_end-scene.frame_start)//4,scene.frame_end})):
        scene.frame_set(frame)
        scene.render.filepath=str(out/f'motion-{i+1:02}.png')
        bpy.ops.render.render(write_still=True)

used_materials={slot.material for obj in geometry for slot in obj.material_slots if slot.material}
used_images={node.image for material in used_materials if material.use_nodes for node in material.node_tree.nodes
             if node.type=='TEX_IMAGE' and node.image}
missing_images=[im.filepath for im in used_images if im.source=='FILE' and not im.packed_file and im.filepath
                and not Path(bpy.path.abspath(im.filepath)).exists()]
report={'source':str(ROOT/sources[0]),'sources':[{'path':p,'sha256':hashlib.sha256((ROOT/p).read_bytes()).hexdigest()} for p in sources],
        'selection':[o.name for o in chosen],'geometry':[o.name for o in geometry],
        'selection_reason':spec['selection_reason'],'action':action_spec,
        'spec_sha256':hashlib.sha256(json.dumps(spec,sort_keys=True).encode()).hexdigest(),
        'display_offsets':spec.get('display_offsets', {}),
        'frame_range':[scene.frame_start,scene.frame_end], 'fps':scene.render.fps/scene.render.fps_base,
        'source_bounds':[list(low),list(high)],'missing_images':missing_images,
        'display_export':{'normalized_max_dimension':2.5,'printing_units':False},
        'tool_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}

if not spec.get('image_only'):
    neutral=bpy.data.materials.new('NeutralPreview')
    neutral.use_nodes=True
    shader=neutral.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=(.48,.58,.68,1)
    shader.inputs['Metallic'].default_value=0
    shader.inputs['Roughness'].default_value=.65
    for obj in geometry:
        if not obj.data.materials:
            obj.data.materials.append(neutral)
        elif spec.get('neutral_material'):
            for i in range(len(obj.data.materials)):
                obj.data.materials[i]=neutral
    finish = spec.get('showcase', {}).get('finish')
    if finish and not spec.get('look'):  # the web model wears the same printed-part color as the render
        printed = bpy.data.materials.new('PrintedPart')
        printed.use_nodes = True
        bsdf = printed.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Base Color'].default_value = (*finish, 1)
        bsdf.inputs['Roughness'].default_value = .45
        for obj in geometry:
            if hasattr(obj.data, 'materials'):
                obj.data.materials.clear()
                obj.data.materials.append(printed)
                for poly in getattr(obj.data, 'polygons', []):
                    poly.material_index = 0
    for obj in geometry:  # legacy files can carry empty UV layers that crash the glTF exporter
        if obj.type == 'MESH':
            for uv in list(obj.data.uv_layers):
                if len(uv.data) != len(obj.data.loops):
                    obj.data.uv_layers.remove(uv)
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    if spec.get('stl_export'):  # print file in source units, modifiers applied
        for obj in scene.objects:
            obj.select_set(False)
        for obj in geometry:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = geometry[0]
        scene.frame_set(scene.frame_start)
        bpy.ops.wm.stl_export(filepath=str(out/'print.stl'), export_selected_objects=True, apply_modifiers=True,
                              global_scale=1.0, ascii_format=False)
        isolate()
    ratio = spec.get('decimate')
    if ratio:
        for obj in geometry:
            if obj.type == 'MESH' and len(obj.data.polygons) > spec.get('decimate_min_faces', 20000):
                mod = obj.modifiers.new('WebDecimate', 'DECIMATE')
                mod.ratio = ratio
    if clips:
        owner = bpy.data.objects[spec['clip_owner']]
        owner.animation_data_create()
        for track in list(owner.animation_data.nla_tracks):
            owner.animation_data.nla_tracks.remove(track)
        owner.animation_data.action = None
        for clip in clips:
            track = owner.animation_data.nla_tracks.new()
            track.name = clip['label']
            start = 1
            for i, part in enumerate(clip_parts(clip)):
                a, b = clip_frames(part)
                strip = track.strips.new(f"{clip['label']}{i}", start, bpy.data.actions[part['action']])
                strip.action_frame_start, strip.action_frame_end = a, b
                strip.frame_start, strip.frame_end = start, start + b - a
                strip.extrapolation = 'HOLD_FORWARD'
                start += b - a + 1
            track.mute = False
    if morph:  # bake non-glTF deformation (lattice, mesh deform, B-bones) into morph targets
        body = bpy.data.objects[morph['object']]
        owner = bpy.data.objects[morph['owner']]
        deformers = [m for m in body.modifiers if m.type in {'LATTICE', 'MESH_DEFORM', 'ARMATURE', 'SURFACE_DEFORM'}]
        if body.data.shape_keys:
            raise ValueError('Morph bake expects a mesh without shape keys')
        samples = []  # sample every pose before adding shape keys, which would feed back into evaluation
        for clip in morph['clips']:
            use_action(owner, clip['action'])
            a, b = clip_frames(clip)
            step = clip.get('step', morph.get('step', 2))
            poses = []
            for frame in list(range(a, b + 1, step)) + ([b] if (b - a) % step else []):
                scene.frame_set(frame)
                graph = bpy.context.evaluated_depsgraph_get()
                ev = body.evaluated_get(graph)
                mesh = ev.to_mesh()
                if len(mesh.vertices) != len(body.data.vertices):
                    raise ValueError('Deformation changes vertex count; cannot bake morphs')
                coords = [0.0] * (len(mesh.vertices) * 3)
                mesh.vertices.foreach_get('co', coords)
                ev.to_mesh_clear()
                poses.append((frame - a + 1, f"{clip['label']}_{frame:03d}", coords))
            samples.append((clip, poses))
        body.shape_key_add(name='Basis', from_mix=False)
        baked = []
        for clip, poses in samples:
            keys = []
            for frame, name, coords in poses:
                key = body.shape_key_add(name=name, from_mix=False)
                key.data.foreach_set('co', coords)
                keys.append((frame, key))
            baked.append((clip, keys))
        owner.animation_data.action = None
        # The basis is what shows at zero weight (e.g. while a clip fades in), so make it the first baked pose.
        first = baked[0][1][0][1]
        coords = [0.0] * (len(body.data.vertices) * 3)
        first.data.foreach_get('co', coords)
        body.data.shape_keys.reference_key.data.foreach_set('co', coords)
        body.data.vertices.foreach_set('co', coords)
        for mod in deformers:
            body.modifiers.remove(mod)
        sk = body.data.shape_keys
        sk.animation_data_create()
        for clip, keys in baked:
            action = bpy.data.actions.new(f"{clip['label']}_morph")
            sk.animation_data.action = action
            frames = [f for f, _ in keys]
            for i, (frame, key) in enumerate(keys):
                for f in sorted({frames[max(i - 1, 0)], frame, frames[min(i + 1, len(frames) - 1)]}):
                    key.value = 1.0 if f == frame else 0.0
                    key.keyframe_insert('value', frame=f)
            sk.animation_data.action = None
            track = sk.animation_data.nla_tracks.new()
            track.name = clip['label']
            track.strips.new(clip['label'], 1, action)
        clips = morph['clips']
        if owner in chosen and owner is not body:
            chosen.remove(owner)
            owner.animation_data.action = None
            for track in list(owner.animation_data.nla_tracks):
                owner.animation_data.nla_tracks.remove(track)
    if scene_anim:
        scene.name = scene_anim.get('label', 'Animation')
    display=bpy.data.objects.new('DisplayTransform',None)
    scene.collection.objects.link(display)
    roots=[o for o in chosen if o.parent not in chosen]
    for obj in roots:
        world=obj.matrix_world.copy()
        obj.parent=display
        obj.matrix_world=world
    scale=2.5/span
    display.scale=(scale,scale,scale)
    display.location=-center*scale
    bpy.context.view_layer.update()
    isolate()
    display.hide_set(False)
    display.hide_render=False
    display.select_set(True)
    scene.frame_set(scene.frame_start)
    bpy.context.view_layer.objects.active=geometry[0]
    bpy.ops.export_scene.gltf(filepath=str(out/'model.glb'),export_format='GLB',
                              use_selection=True,use_visible=False,use_renderable=False,use_active_scene=True,
                              export_cameras=False,export_lights=False,export_apply=bool(spec.get('export_apply') or spec.get('decimate')),
                              export_animations=bool(action_spec or clips or scene_anim or morph),
                              export_animation_mode='NLA_TRACKS' if (clips or morph) else ('SCENE' if scene_anim else 'ACTIVE_ACTIONS'),
                              export_frame_range=not (clips or morph),
                              export_anim_scene_split_object=False,export_anim_slide_to_zero=True,
                              export_nla_strips_merged_animation_name=(scene_anim or {}).get('label') or (action_spec['name'] if action_spec else 'Static'))
(out/'inspection.json').write_text(json.dumps(report,indent=2)+'\n')
print('CURATED_OK',spec['id'],report['geometry'],action_spec,flush=True)
