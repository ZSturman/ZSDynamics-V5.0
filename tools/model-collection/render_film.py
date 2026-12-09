"""Render a catalog entry's source scene as authored: its own camera, lights, materials and particles.

Run inside Blender, preferably through render_job.py, which watches progress:

    python3 render_job.py run --id big-bang -- --frames 30-150:2 --res 960 --samples 16

Used for effects shots (catalog `film`) whose look depends on things a GLB cannot carry.
Frames are written to <collection>/docs/showcase/<id>/film/<scene frame>.png. Complete frames are
kept and skipped (a truncated PNG is rendered again), so a stopped render resumes where it left off and a later pass at a finer step
only renders the missing frames. Prints `PROGRESS <done>/<total> frame <n>` after each frame.
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from frames import png_complete  # noqa: E402

ROOT = Path(os.environ.get('MODEL_COLLECTION_ROOT', Path(__file__).resolve().parents[3] / '_Collections' / '3D Models Collection')).expanduser().resolve()
ap = argparse.ArgumentParser()
ap.add_argument('--id', required=True)
ap.add_argument('--frames', default='', help='"start-end:step" in scene frames (default: catalog film.frames or the scene range)')
ap.add_argument('--res', type=int, default=960, help='output width; height keeps the scene aspect')
ap.add_argument('--samples', type=int, default=16)
args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
spec = next(m for m in json.loads((ROOT / 'catalog/models.json').read_text())['models'] if m['id'] == args.id)
film = spec.get('film') or {}

bpy.ops.wm.open_mainfile(filepath=str(ROOT / spec['source']), load_ui=False, use_scripts=False)
scene = bpy.context.scene
if film.get('camera'):
    scene.camera = bpy.data.objects[film['camera']]
r = scene.render
aspect = r.resolution_y / r.resolution_x
r.resolution_x, r.resolution_y, r.resolution_percentage = args.res, round(args.res * aspect / 2) * 2, 100
if hasattr(r.image_settings, 'media_type'):
    r.image_settings.media_type = 'IMAGE'
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'
r.use_compositing = r.use_sequencer = False
if hasattr(scene, 'eevee'):
    scene.eevee.taa_render_samples = args.samples
if r.engine == 'CYCLES':
    scene.cycles.samples = args.samples

text = args.frames or film.get('frames') or f'{scene.frame_start}-{scene.frame_end}:1'
rng, _, step = text.partition(':')
a, b = (int(v) for v in rng.split('-'))
frames = list(range(a, b + 1, int(step or 1)))
out = ROOT / 'docs/showcase' / spec['id'] / 'film'
out.mkdir(parents=True, exist_ok=True)
(out / 'DONE.json').unlink(missing_ok=True)

for done, fr in enumerate(frames, 1):
    path = out / f'{fr:04d}.png'
    if png_complete(path):
        print(f'PROGRESS {done}/{len(frames)} frame {fr} kept', flush=True)
        continue
    t = time.time()
    scene.frame_set(fr)
    tmp = out / f'.{fr:04d}.partial.png'  # never leave a truncated frame under the final name
    r.filepath = str(tmp)
    bpy.ops.render.render(write_still=True)
    tmp.rename(path)
    print(f'PROGRESS {done}/{len(frames)} frame {fr} {time.time() - t:.1f}s', flush=True)

(out / 'DONE.json').write_text(json.dumps({'frames': text, 'fps': scene.render.fps, 'count': len(frames),
                                           'res': [r.resolution_x, r.resolution_y], 'samples': args.samples}))
print('FILM_OK', spec['id'], len(frames), flush=True)
