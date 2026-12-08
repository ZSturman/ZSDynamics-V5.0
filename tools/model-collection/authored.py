"""Keyframe new animation clips onto an existing rig from a compact catalog description.

Clips listed under `authored_clips` in catalog/models.json are built in memory (source
files are never saved) and can then be referenced from `clips` like any other action:

    {"name": "Claude Wave", "rig": "Armature", "frames": 48,
     "base": {"action": "Walking", "frame": 1},          # optional starting pose
     "keys": {"Hand.R": [[1, {}], [12, {"at": [0.9, -0.1, 1.2]}], ...],
              "Torso": [[1, {}], [24, {"loc": [0, 0, -0.03], "rot": [0, 0, 5]}], [48, {}]]}}

Key values use world axes: `loc` offsets the bone from the base pose, `at` places a
parentless control bone's head at an absolute armature-space position, `rot` rotates the
bone by Euler degrees about world axes. An empty dict means "the base pose". Bones without keys hold
the base pose. Interpolation is Bezier, so ending on the starting key makes a seamless cycle.
"""
import math

import bpy
from mathutils import Euler, Vector


def _snapshot(rig):
    return {pb.name: (pb.location.copy(), pb.rotation_quaternion.copy(), pb.rotation_euler.copy())
            for pb in rig.pose.bones}


def _assign(rig, action):
    rig.animation_data_create()
    rig.animation_data.action = action
    if action is not None and action.slots:
        rig.animation_data.action_slot = action.slots[0]


def build(spec):
    """Create every authored action for a catalog entry; returns their names."""
    made = []
    for clip in spec.get('authored_clips', []):
        rig = bpy.data.objects[clip['rig']]
        scene = bpy.context.scene
        base_spec = clip.get('base')
        if base_spec:
            _assign(rig, bpy.data.actions[base_spec['action']])
            scene.frame_set(base_spec.get('frame', 1))
        else:
            _assign(rig, None)
            for pb in rig.pose.bones:
                pb.location = (0, 0, 0)
                pb.rotation_quaternion = (1, 0, 0, 0)
                pb.rotation_euler = (0, 0, 0)
        base = _snapshot(rig)
        action = bpy.data.actions.new(clip['name'])
        _assign(rig, action)
        keyed = clip['keys']
        world = rig.matrix_world.to_3x3().normalized()  # key rotations/offsets are given in world axes
        to_arm = world.inverted()

        def pose(bone, values):
            pb = rig.pose.bones[bone]
            rest = rig.data.bones[bone].matrix_local.to_3x3()
            inv = rest.inverted()
            loc, quat, eul = base[bone]
            new_loc = loc.copy()
            if 'loc' in values:
                new_loc = loc + inv @ (to_arm @ Vector(values['loc'])) / rig.matrix_world.to_scale()[0]
            if 'at' in values:
                new_loc = inv @ (Vector(values['at']) - rig.data.bones[bone].head_local)
            off = to_arm @ Euler([math.radians(v) for v in values.get('rot', (0, 0, 0))], 'XYZ').to_matrix() @ world
            local = (inv @ off @ rest).to_quaternion()
            pb.location = new_loc
            if pb.rotation_mode == 'QUATERNION':
                pb.rotation_quaternion = local @ quat
            elif pb.rotation_mode != 'AXIS_ANGLE':
                pb.rotation_euler = (local.to_matrix() @ eul.to_matrix()).to_euler(pb.rotation_mode)
            pb.keyframe_insert('location', frame=frame)
            pb.keyframe_insert('rotation_quaternion' if pb.rotation_mode == 'QUATERNION' else 'rotation_euler', frame=frame)

        for pb in rig.pose.bones:  # everything else holds the base pose
            if pb.name not in keyed:
                frame = 1
                pose(pb.name, {})
        for bone, keys in keyed.items():
            for frame, values in keys:
                pose(bone, values)
        made.append(action.name)
        _assign(rig, None)
    return made


def build_explode(spec, objects):
    """`explode`: {"frames": 96} animates each part from assembled to its display offset and back."""
    cfg = spec.get('explode')
    if not cfg:
        return
    n = cfg.get('frames', 96)
    offsets = spec.get('display_offsets', {})
    for obj in objects:
        if obj.name not in offsets:
            continue
        home = obj.location.copy()
        for frame, amount in ((1, 0), (round(n * 0.12), 0), (round(n * 0.42), 1), (round(n * 0.62), 1), (round(n * 0.92), 0), (n, 0)):
            obj.location = home + Vector(offsets[obj.name]) * amount
            obj.keyframe_insert('location', frame=frame)
        obj.location = home
