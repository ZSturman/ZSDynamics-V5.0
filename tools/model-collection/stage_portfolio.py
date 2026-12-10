"""Prepare the local content overlay for the portfolio's 3D modeling page. Does not deploy.

Requires Pillow (the portfolio .venv) and ffmpeg. Inputs come from the collection archive:
  docs/inspection/<id>/model.glb      interactive display model (prepare_previews.py)
  docs/showcase/<id>/beauty.png       studio render (render_showcase.py)
  docs/showcase/<id>/wire.png         clay + topology render (characters)
  docs/showcase/<id>/turntable/*.png  turntable frames (characters)
Editable sources, print files and third-party libraries never leave the archive.
"""
import argparse
import hashlib
import json
import os
import shutil
import struct
import subprocess
import tempfile
import zipfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from frames import png_complete

ROOT = Path(os.environ.get('MODEL_COLLECTION_ROOT', Path(__file__).resolve().parents[3] / '_Collections' / '3D Models Collection')).expanduser().resolve()
parser = argparse.ArgumentParser()
parser.add_argument('--portfolio', type=Path, default=Path(__file__).resolve().parents[2])
args = parser.parse_args()
portfolio = args.portfolio.resolve()
project = next(p for p in json.loads((portfolio / 'public/projects/projects.json').read_text()) if p['slug'] == '3d-models-collection')
catalog = json.loads((ROOT / 'catalog/models.json').read_text())['models']
models = [m for m in catalog if m.get('page')]
by_id = {m['id']: m for m in models}
dest = portfolio / 'content/projects/3d-models-collection'
(dest / 'images').mkdir(parents=True, exist_ok=True)
(dest / 'models').mkdir(exist_ok=True)
base_url = f"/projects/{project['folderName']}"
SHOW = ROOT / 'docs/showcase'
FONT = '/System/Library/Fonts/Helvetica.ttc'

SECTIONS = [  # tab key, label, summary
    ('characters', 'Characters', 'Original characters modeled, rigged and animated in Blender. Animated models play in the viewer; pick a clip above the model.'),
    ('breakdowns', 'Breakdowns', 'Turntables and topology. Each sheet pairs the final render with a clay wireframe pass.'),
    ('motion', 'Motion & simulation', 'Keyframed motion studies and physics simulations, playable in the viewer.'),
    ('environments', 'Environments & props', 'Hard-surface architecture, props and lettering studies.'),
    ('science', 'Science visualization', 'Particle physics and Earth-history models, many designed as printed teaching tokens.'),
    ('products', 'Product design', 'Functional objects designed in Blender for FDM 3D printing. STL downloads are offered only where the file is in millimetres and its geometry checks out.'),
]
CHARACTERS = ['robot', 'vic', 'main-character', 'alien', 'grumpy-old-man', 'mantell']  # turntable reel + breakdowns
DOWNLOAD_NOTE = 'Display GLBs are normalized to a common preview scale.'


def offered_downloads(pg: dict) -> list[str]:
    """Formats the page offers: `page.downloads` minus any `page.download_hold` (ownership, units or geometry review)."""
    held = set((pg.get('download_hold') or {}).get('formats', []))
    return [f for f in pg.get('downloads', []) if f not in held]


def hold_note(pg: dict) -> str:
    held = set((pg.get('download_hold') or {}).get('formats', [])) & set(pg.get('downloads', []))
    if not held:
        return ''
    if 'glb' in held:
        return ' Not offered as a download while its ownership and redistribution rights are reviewed.'
    return ' The STL is withheld until its print dimensions and geometry are verified.'


def copy_download(src: Path, stem: str, suffix: str) -> str:
    name = f'{stem}-{digest(src)}{suffix}'
    shutil.copy2(src, dest / 'models' / name)
    return f'{base_url}/models/{name}'


def stl_download(m: dict) -> Path | None:
    """The exact print file: the source STL(s), or an STL exported from the Blender source."""
    sources = m.get('sources_stl') or m.get('sources', [m['source']])
    if all(s.lower().endswith('.stl') for s in sources):
        if len(sources) == 1:
            return ROOT / sources[0]
        bundle = Path(tempfile.mkdtemp()) / f"{m['id']}.zip"
        with zipfile.ZipFile(bundle, 'w', zipfile.ZIP_DEFLATED) as z:
            for s in sources:
                z.write(ROOT / s, Path(s).name)
        return bundle
    exported = ROOT / 'docs/inspection' / m['id'] / 'print.stl'
    if exported.exists() and exported.stat().st_size > 4_000_000:  # large meshes ship zipped
        bundle = Path(tempfile.mkdtemp()) / f"{m['id']}.zip"
        with zipfile.ZipFile(bundle, 'w', zipfile.ZIP_DEFLATED) as z:
            z.write(exported, f"{m['id']}.stl")
        return bundle
    return exported if exported.exists() else None


def glb_info(glb: Path) -> tuple[int, list[str]]:
    data = glb.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + length])
    return triangles(glb), [a.get('name', '') for a in gltf.get('animations', [])]


def card_loop(mid: str, fps: int) -> str | None:
    frames = sorted((SHOW / mid / 'sequence').glob('*.png'))
    if not frames:
        return None
    with tempfile.TemporaryDirectory() as tmp:
        holds_file = SHOW / mid / 'sequence' / 'holds.json'
        holds = set(json.loads(holds_file.read_text())) if holds_file.exists() else {len(frames) - 1}
        holds.add(len(frames) - 1)
        n = 0
        for i, f in enumerate(frames):  # hold the pose at the end of each move so the card loop breathes
            for _ in range(1 + (round(fps * 0.7) if i in holds else 0)):
                os.symlink(f, Path(tmp) / f'{n:05d}.png')
                n += 1
        out = Path(tmp) / 'loop.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(fps), '-i', f'{tmp}/%05d.png',
                        '-vf', 'scale=960:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '27', '-preset', 'slow',
                        '-movflags', '+faststart', '-an', str(out)], check=True)
        name = f'{mid}-loop-{digest(out)}-optimized.mp4'
        shutil.copy2(out, dest / 'images' / name)
    return f'{base_url}/images/{name}'


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:8]


def publish_image(img: Image.Image, stem: str, width: int | None = None) -> str:
    img = img.convert('RGB')
    if width and img.width > width:
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    with tempfile.NamedTemporaryFile(suffix='.webp', delete=False) as tmp:
        img.save(tmp.name, quality=86, method=6)
        name = f'{stem}-{digest(Path(tmp.name))}-optimized.webp'
        shutil.move(tmp.name, dest / 'images' / name)
    return f'{base_url}/images/{name}'


def triangles(glb: Path) -> int:
    data = glb.read_bytes()
    length = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + length])
    total = 0
    for mesh in gltf.get('meshes', []):
        for prim in mesh['primitives']:
            acc = gltf['accessors'][prim['indices'] if 'indices' in prim else prim['attributes']['POSITION']]
            total += acc['count'] // 3
    return total


def label(img: Image.Image, text: str) -> None:
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(FONT, max(22, img.height // 32))
    pad = img.height // 40
    box = draw.textbbox((0, 0), text, font=font)
    draw.rounded_rectangle((pad, pad, pad + box[2] + pad, pad + box[3] + pad * 0.9), radius=pad // 2, fill=(14, 16, 20))
    draw.text((pad * 1.5, pad * 1.35), text, font=font, fill=(235, 236, 238))


def breakdown(model_id: str) -> Image.Image:
    """16:9 2x2 sheet: render, topology, and concept art or a side view, plus a back view."""
    pw, ph, gap = 1280, 720, 10
    def frame(path, text):
        img = Image.open(path).convert('RGB').resize((pw, ph), Image.LANCZOS)
        label(img, text)
        return img
    tt = SHOW / model_id / 'turntable'
    panels = [frame(SHOW / model_id / 'beauty.png', 'Render'), frame(SHOW / model_id / 'wire.png', 'Topology')]
    concept = by_id[model_id].get('concept_art')
    if concept:
        art = Image.open(ROOT / concept).convert('RGBA')
        art = Image.alpha_composite(Image.new('RGBA', art.size, (255, 255, 255, 255)), art).convert('RGB')
        art.thumbnail((pw, ph))
        panel = Image.new('RGB', (pw, ph), 'white')
        panel.paste(art, ((pw - art.width) // 2, (ph - art.height) // 2))
        label(panel, 'Concept art')
        panels.append(panel)
    else:
        panels.append(frame(tt / '0018.png', 'Side'))
    panels.append(frame(tt / '0036.png', 'Back'))
    sheet = Image.new('RGB', (pw * 2 + gap, ph * 2 + gap), (14, 16, 20))
    for i, panel in enumerate(panels):
        sheet.paste(panel, ((i % 2) * (pw + gap), (i // 2) * (ph + gap)))
    return sheet


def lineup(ids, size) -> Image.Image:
    w, h = size
    cell = w // len(ids)
    out = Image.new('RGB', size)
    for i, mid in enumerate(ids):
        src = Image.open(SHOW / mid / 'beauty.png').convert('RGB')
        scale = h / src.height * 1.08
        src = src.resize((round(src.width * scale), round(src.height * scale)), Image.LANCZOS)
        left = (src.width - cell) // 2
        top = (src.height - h) // 2
        out.paste(src.crop((left, top, left + cell, top + h)), (i * cell, 0))
    return out


def reel(ids) -> str:
    """Concatenate character turntables into one silent H.264 reel."""
    with tempfile.TemporaryDirectory() as tmp:
        n = 0
        for mid in ids:
            for f in sorted((SHOW / mid / 'turntable').glob('*.png')):
                os.symlink(f, Path(tmp) / f'{n:05d}.png')
                n += 1
        if not n:
            raise SystemExit('No turntable frames; run render_showcase.py --turntable 72 for the characters.')
        out = Path(tmp) / 'reel.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', '18', '-i', f'{tmp}/%05d.png',
                        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '22', '-preset', 'slow',
                        '-movflags', '+faststart', '-an', str(out)], check=True)
        name = f'character-turntables-{digest(out)}-optimized.mp4'
        shutil.copy2(out, dest / 'images' / name)
    return f'{base_url}/images/{name}'


def preview_frames(video_url: str, stem: str, count: int = 6) -> list[str]:
    """Evenly spaced stills for the site's hover previews of collection videos."""
    src = dest / 'images' / video_url.rsplit('/', 1)[1]
    duration = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(src)],
                                    capture_output=True, text=True, check=True).stdout.strip())
    frames = []
    with tempfile.TemporaryDirectory() as tmp:
        for i in range(count):
            still = Path(tmp) / f'{i}.png'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{duration * (i + 0.5) / count:.3f}', '-i', str(src),
                            '-frames:v', '1', str(still)], check=True)
            frames.append(publish_image(Image.open(still), f'{stem}-frame{i}', width=640))
    return frames


items, thumbs = {}, {}
for m in models:
    mid, pg = m['id'], m['page']
    offered = offered_downloads(pg)
    summary = pg.get('summary', '') + hold_note(pg)
    resources = []
    if m.get('video'):  # simulations that cannot be exported, shown as their original render
        clip = ROOT / m['source']
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'clip.mp4'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(clip), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                            '-crf', '23', '-movflags', '+faststart', '-an', str(out)], check=True)
            poster = Path(tmp) / 'poster.png'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '1.2', '-i', str(out), '-frames:v', '1', str(poster)], check=True)
            name = f'{mid}-{digest(out)}-optimized.mp4'
            shutil.copy2(out, dest / 'images' / name)
            thumb = publish_image(Image.open(poster), mid, width=1280)
        items[mid] = {'id': mid, 'label': m['title'], 'type': 'video', 'path': f'{base_url}/images/{name}',
                      'thumbnail': thumb, 'oneLiner': pg['one_liner'], 'summary': summary,
                      'resources': [], 'autoPlay': True, 'loop': True,
                      'previewFrames': preview_frames(f'{base_url}/images/{name}', mid), 'previewIntervalMs': 400}
        thumbs[mid] = thumb
        continue
    film_done = SHOW / mid / 'film' / 'DONE.json'
    if m.get('film') and film_done.exists():  # effects shots: show the scene-camera render, offer the GLB
        info = json.loads(film_done.read_text())
        a, b = (int(v) for v in info['frames'].split(':')[0].split('-'))
        step = int(info['frames'].split(':')[1]) if ':' in info['frames'] else 1
        frames = [SHOW / mid / 'film' / f'{fr:04d}.png' for fr in range(a, b + 1, step)]
        missing = [f.name for f in frames if not png_complete(f)]
        if missing:
            raise ValueError(f'{mid}: film has {len(missing)} missing or incomplete frames, e.g. {missing[:3]}')
        with tempfile.TemporaryDirectory() as tmp:
            for i, f in enumerate(frames):
                os.symlink(f, Path(tmp) / f'{i:05d}.png')
            out = Path(tmp) / 'film.mp4'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(info['fps'] / step), '-i', f'{tmp}/%05d.png',
                            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-preset', 'slow',
                            '-movflags', '+faststart', '-an', str(out)], check=True)
            name = f'{mid}-film-{digest(out)}-optimized.mp4'
            shutil.copy2(out, dest / 'images' / name)
        poster = SHOW / mid / 'film' / f"{m['film'].get('poster', a):04d}.png"
        thumb = publish_image(Image.open(poster), mid, width=1280)
        glb = ROOT / 'docs/inspection' / mid / 'model.glb'
        if 'glb' in offered and glb.exists():
            resources.append({'type': 'download', 'category': 'download', 'label': 'Download GLB (animated geometry)',
                              'url': copy_download(glb, mid, '.glb')})
        items[mid] = {'id': mid, 'label': m['title'], 'type': 'video', 'path': f'{base_url}/images/{name}',
                      'thumbnail': thumb, 'oneLiner': pg['one_liner'], 'summary': summary.strip(),
                      'resources': resources, 'autoPlay': True, 'loop': True,
                      'previewFrames': preview_frames(f'{base_url}/images/{name}', mid), 'previewIntervalMs': 400}
        if pg.get('status'):
            items[mid]['status'] = pg['status']
        thumbs[mid] = thumb
        continue
    thumb = publish_image(Image.open(SHOW / mid / 'beauty.png'), mid, width=1600)
    thumbs[mid] = thumb
    glb = ROOT / 'docs/inspection' / mid / 'model.glb'
    if m.get('image_only') or not glb.exists():
        path, kind, clips = publish_image(Image.open(SHOW / mid / 'beauty.png'), f'{mid}-render'), 'image', []
    else:
        if glb.stat().st_size > 15_000_000:
            raise ValueError(f'Display model exceeds 15 MB budget: {mid}')
        tris, clips = glb_info(glb)
        if clips:
            summary += f" Animations: {', '.join(clips)}."
        if not m.get('export_apply'):  # subdivided previews would overstate the base mesh
            summary += f' {tris:,} triangles.'
        path, kind = copy_download(glb, mid, '.glb'), '3d-model'
        if 'stl' in offered:
            stl = stl_download(m)
            if stl is None:
                raise ValueError(f'No print file for {mid}')
            suffix = '.zip' if stl.suffix == '.zip' else '.stl'
            resources.append({'type': 'download', 'category': 'download',
                              'label': ('Download STL files (zip)' if len(m.get('sources_stl') or m.get('sources', [])) > 1 else 'Download STL (zip)') if suffix == '.zip' else 'Download STL',
                              'url': copy_download(stl, f'{mid}-stl', suffix)})
        if 'glb' in offered:
            resources.append({'type': 'download', 'category': 'download',
                              'label': 'Download GLB (animated)' if clips else 'Download GLB', 'url': path})
    still = thumb
    loop = pg.get('card_loop')
    if isinstance(loop, str):
        step = int(loop.rsplit(':', 1)[1]) if loop.startswith('scene:') else 1
        thumb = card_loop(mid, max(8, 24 // step)) or thumb
    item = {'id': mid, 'label': m['title'], 'type': kind, 'path': path, 'thumbnail': thumb,
            'oneLiner': pg['one_liner'], 'summary': summary.strip(), 'resources': resources,
            'autoPlay': True, 'loop': True}
    if thumb != still:  # loop cards keep the beauty still as their poster frame
        item['poster'] = still
    if pg.get('status'):
        item['status'] = pg['status']
    items[mid] = item

breakdowns = [{
    'id': 'character-turntables', 'label': 'Character turntables', 'type': 'video',
    'path': reel(CHARACTERS), 'thumbnail': thumbs['alien'],
    'oneLiner': 'Turntable reel', 'summary': 'Studio turntables of Robot, Vic, Main Character, Alien, Grumpy Old Man and Mantell, rendered in Blender EEVEE.',
    'autoPlay': True, 'loop': True, 'resources': []}]
breakdowns[0].update(previewFrames=preview_frames(breakdowns[0]['path'], 'character-turntables'), previewIntervalMs=400)
for mid in CHARACTERS:
    sheet = publish_image(breakdown(mid), f'{mid}-breakdown')
    extra = 'final render, topology, concept art and back view' if by_id[mid].get('concept_art') else 'final render, topology, side and back views'
    breakdowns.append({'id': f'{mid}-breakdown', 'label': f"{by_id[mid]['title']} breakdown", 'type': 'image',
                       'path': sheet, 'thumbnail': sheet,
                       'oneLiner': 'Render & topology', 'summary': f"{by_id[mid]['title']}: {extra}, with the wireframe drawn over the modeling cage before subdivision.",
                       'resources': []})

def group(label_, summary, entries):
    for i, e in enumerate(entries):
        e['order'] = i
    return {'label': label_, 'summary': summary, 'items': entries}

collections = {}
for key, label_, summary in SECTIONS:
    if key == 'breakdowns':
        entries = breakdowns
    else:
        entries = [items[m['id']] for m in sorted((m for m in models if m['page']['section'] == key),
                                                  key=lambda m: m['page']['order'])]
    collections[label_] = group(label_, summary, entries)
photo_manifest = ROOT / 'catalog/photos.json'
if photo_manifest.exists():
    in_use = []
    for photo in json.loads(photo_manifest.read_text()).get('photos', []):
        if photo['model_id'] not in by_id:
            continue
        name = Path(photo['webp']).name
        shutil.copy2(ROOT / photo['webp'], dest / 'images' / name)
        in_use.append({'id': photo['id'], 'type': 'image', 'label': by_id[photo['model_id']]['title'] + ' — in use',
                       'path': f'{base_url}/images/{name}', 'thumbnail': f'{base_url}/images/{name}',
                       'summary': photo.get('caption', '')})
    if in_use:
        collections['In use'] = group('In use', 'Photographs of the printed designs in use.', in_use)

hero = publish_image(lineup(['robot', 'vic', 'alien', 'main-character'], (2400, 1350)), 'character-lineup-hero')
card = publish_image(lineup(['robot', 'vic', 'alien', 'main-character'], (1920, 1080)), 'character-lineup-card')
n_models = sum(1 for i in items.values() if i['type'] == '3d-model')
n_anim = sum(1 for m in models if m['page'].get('card_loop'))
n_stl = sum(1 for i in items.values() if any(r['url'].endswith(('.stl', '.zip')) for r in i['resources']))
n_print = sum(1 for i in items.values() if 'stl' in by_id.get(i['id'], {}).get('page', {}).get('downloads', []))
project.update({
    'title': 'Blender 3D Modeling', 'name': 'Blender 3D Modeling',
    'subtitle': 'Characters, animation, science models and printable product design in Blender.',
    'oneLiner': 'Original characters, animations, science models and printable designs, all viewable in 3D.',
    'summary': f'{n_models} interactive models: rigged characters with their animation sets, motion and physics studies, science-visualization pieces and {n_print} printable designs, {n_stl} with a downloadable STL. Every model can be orbited in the browser, and breakdowns show the wireframe behind each render.',
    'description': 'Start with Characters: Robot, Main Character and Vic play their full animation sets, and you can switch clips above the model; each clip plays, pauses, then repeats. Motion & simulation holds keyframed and physics studies. Product designs with a verified millimetre STL offer it as a download; other print files are withheld until their dimensions, geometry or ownership are confirmed.',
    'story': 'I use Blender end to end: concept, modeling, rigging, animation, rendering and export to game engines and 3D printers. Vic began as a page of concept sketches and became a lattice-deformed character with an animation set exported for Unity. Robot and Main Character are skinned game characters with idle, locomotion, jump and death animations. Grumpy Old Man and Mantell are caricature sculpts. The science pieces turn particle physics and Earth history into printable tokens, and the product designs solve real problems around the house. Renders, topology passes and web models are produced by a scripted Blender pipeline that isolates each final model from its working scene. In December 2026 I added new animation cycles and two remakes together with Claude; those pieces are credited on each model.',
    'updatedAt': '2026-12-08', 'category': '3D Design',
    'tags': ['Blender', '3D Modeling', 'Character Modeling', 'Rigging', 'Animation', 'Topology', 'Hard Surface', '3D Printing', 'Science Visualization'],
    'mediums': ['3D'], 'images': {'thumbnail': card, 'hero': hero},
    'collection': collections, 'collections': [], 'assets': [],
})
(dest / 'project.json').write_text(json.dumps(project, indent=2, ensure_ascii=False) + '\n')

# Remove generated media this page no longer references.
used = set()
def collect(value):
    if isinstance(value, str) and value.startswith(base_url + '/'):
        used.add(value.removeprefix(base_url + '/'))
    elif isinstance(value, dict):
        for v in value.values():
            collect(v)
    elif isinstance(value, list):
        for v in value:
            collect(v)
collect(project)
for root in (dest, portfolio / 'public/projects' / project['folderName']):
    for sub in ('images', 'models'):
        for media in (root / sub).glob('*'):
            if media.is_file() and media.suffix in {'.webp', '.glb', '.mp4', '.stl', '.zip'} and f'{sub}/{media.name}' not in used:
                media.unlink()

sections_md = []
for key, label_, summary in SECTIONS:
    names = [i['label'] + (f" ({i['status']})" if i.get('status') else '') for i in collections[label_]['items']]
    sections_md.append(f'## {label_}\n\n{summary}\n\n' + ', '.join(names) + '.\n')
(dest / 'README.md').write_text('# Blender 3D Modeling\n\nOriginal characters, animations, science models and printable designs modeled in Blender.\n\n'
                                + '\n'.join(sections_md)
                                + '\n## Downloads\n\nSTL downloads are offered only for designs whose file is a closed mesh in millimetres; others are withheld '
                                'until their dimensions, geometry or ownership are confirmed. No STL has a recorded test print. ' + DOWNLOAD_NOTE + '\n')
print(f'Prepared {sum(len(c["items"]) for c in collections.values())} items in {dest}. No deployment was performed.')
