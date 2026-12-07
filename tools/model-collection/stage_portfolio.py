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
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(os.environ.get('MODEL_COLLECTION_ROOT', Path(__file__).resolve().parents[3] / '_Collections' / '3D Models Collection')).expanduser().resolve()
parser = argparse.ArgumentParser()
parser.add_argument('--portfolio', type=Path, default=Path(__file__).resolve().parents[2])
args = parser.parse_args()
portfolio = args.portfolio.resolve()
project = next(p for p in json.loads((portfolio / 'public/projects/projects.json').read_text()) if p['slug'] == '3d-models-collection')
catalog = json.loads((ROOT / 'catalog/models.json').read_text())['models']
models = sorted([m for m in catalog if m['section'] == 'selected'], key=lambda m: m.get('order', 99))
by_id = {m['id']: m for m in models}
dest = portfolio / 'content/projects/3d-models-collection'
(dest / 'images').mkdir(parents=True, exist_ok=True)
(dest / 'models').mkdir(exist_ok=True)
base_url = f"/projects/{project['folderName']}"
SHOW = ROOT / 'docs/showcase'
FONT = '/System/Library/Fonts/Helvetica.ttc'

# Portfolio copy. Technique claims are limited to what the source files show.
COPY = {
    'robot': ('Rigged player character', 'A hard-surface cartoon robot built as a game player character: one skinned mesh on a 27-bone armature, shown with its 24-frame walk cycle. Open it to orbit the model while the walk plays.'),
    'vic': ('Concept art → rigged model', 'An original character developed from hand-drawn concept sheets into a Blender model. The body uses a lattice for squash and stretch, the eyes have separate lids for expression, and the cap is a parented accessory. Its archive also holds a B-bone animation set (idle, walk, run, swim, out of breath) exported to FBX for Unity.'),
    'main-character': ('Rigged character · walk cycle', 'A stylized human character with a full armature and a walk cycle, modeled with clothing, hair and accessories as part of a single deforming mesh.'),
    'alien': ('Subdivision modeling · control rig', 'A stylized alien modeled with a mirrored subdivision cage, separate eyelid geometry for expressive blinks and a control rig with custom bone widgets.'),
    'grumpy-old-man': ('Character sculpt', 'An exaggerated caricature sculpt focused on facial expression: heavy brow, sagging cheeks and a pursed mouth over a clean, evenly distributed mesh. Shown in clay because the original texture images are missing.'),
    'mantell': ('Caricature modeling', 'A tall caricature combining a detailed sculpted head with a light, mirrored body, plus separate hair, sideburn, brow and eye pieces.'),
    'mansion': ('Hard-surface architecture', 'A multi-storey house modeled floor by floor, with basement, stairs, balconies, garage and window frames as separate, organized parts.'),
    'mushrooms': ('Organic sculpt', 'A small organic study of a mushroom cluster on a sculpted base.'),
    'belt-holder': ('Designed for 3D printing', 'A wall-mounted organizer for hanging belts, modeled as a single printable part.'),
    'purse-holder': ('Designed for 3D printing', 'A compact wall hook with a curved support, refined from a taller earlier version to this shorter printable part.'),
    'microscope-holder': ('Designed for 3D printing', 'A clamp-style mount that holds a microscope by its barrel and attaches through a single bolt hole.'),
    'under-desk-drawer': ('Multi-part printable assembly', 'A small under-desk drawer made of four printed parts: a top plate with screw holes, two rails and a sliding drawer, shown partly open.'),
}
CHARACTERS = ['robot', 'vic', 'main-character', 'alien', 'grumpy-old-man', 'mantell']
ENVIRONMENTS = ['mansion', 'mushrooms']
PRODUCTS = ['belt-holder', 'purse-holder', 'microscope-holder', 'under-desk-drawer']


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


items, thumbs = {}, {}
for mid in CHARACTERS + ENVIRONMENTS + PRODUCTS:
    m = by_id[mid]
    one_liner, summary = COPY[mid]
    thumb = publish_image(Image.open(SHOW / mid / 'beauty.png'), mid, width=1600)
    thumbs[mid] = thumb
    inspected = ROOT / 'docs/inspection' / mid
    report = json.loads((inspected / 'inspection.json').read_text())
    image_only = m.get('image_only') or bool(report['missing_images'])
    if image_only:
        path, kind = publish_image(Image.open(SHOW / mid / 'beauty.png'), f'{mid}-render'), 'image'
    else:
        glb = inspected / 'model.glb'
        if glb.stat().st_size > 15_000_000:
            raise ValueError(f'Display model exceeds 15 MB budget: {mid}')
        tris = triangles(glb)
        if not m.get('export_apply'):  # subdivided previews would overstate the base mesh
            summary += f' {tris:,} triangles.'
        name = f'{mid}-{digest(glb)}.glb'
        shutil.copy2(glb, dest / 'models' / name)
        path, kind = f'{base_url}/models/{name}', '3d-model'
    items[mid] = {'id': mid, 'label': m['title'], 'type': kind, 'path': path, 'thumbnail': thumb,
                  'oneLiner': one_liner, 'summary': summary, 'resources': [],
                  'autoPlay': bool(m.get('action')), 'loop': bool(m.get('action'))}

breakdowns = [{
    'id': 'character-turntables', 'label': 'Character turntables', 'type': 'video',
    'path': reel(CHARACTERS), 'thumbnail': thumbs['alien'],
    'oneLiner': 'Turntable reel', 'summary': 'Studio turntables of Robot, Vic, Main Character, Alien, Grumpy Old Man and Mantell, rendered in Blender EEVEE.',
    'autoPlay': True, 'loop': True, 'resources': []}]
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

collections = {
    'Characters': group('Characters', 'Original stylized characters, modeled, rigged and animated in Blender. Open any model to orbit it in 3D.', [items[i] for i in CHARACTERS]),
    'Breakdowns': group('Breakdowns', 'Turntables and topology. Each sheet pairs the final render with a clay wireframe pass.', breakdowns),
    'Environments & props': group('Environments & props', 'Hard-surface architecture and organic studies.', [items[i] for i in ENVIRONMENTS]),
    'Product design': group('Product design', 'Functional objects designed in Blender for FDM 3D printing, shown as product renders.', [items[i] for i in PRODUCTS]),
}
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
project.update({
    'title': 'Blender 3D Modeling', 'name': 'Blender 3D Modeling',
    'subtitle': 'Character modeling, rigging, topology and product design in Blender.',
    'oneLiner': 'Original characters, environments and printable product designs modeled in Blender.',
    'summary': 'Six original characters with rigs, walk cycles and clean subdivision topology, plus hard-surface architecture and functional parts designed for 3D printing. Every model can be orbited in the browser, and breakdowns show the wireframe behind each render.',
    'description': 'Start with Characters to orbit the rigged models (Robot and Main Character play their walk cycles), then open Breakdowns for turntables and topology. Product designs are shown as renders of the exact parts prepared for printing.',
    'story': 'I use Blender end to end: concept, modeling, rigging, animation, rendering and export to game engines and 3D printers. Vic began as a page of concept sketches and became a lattice-deformed character with an animation set exported for Unity. Robot and Main Character are skinned and animated characters, while Grumpy Old Man and Mantell are caricature sculpts. The product designs solve real problems around the house and are modeled as printable parts. Renders and topology passes are produced by a scripted Blender pipeline that isolates each final model from its working scene.',
    'updatedAt': '2026-12-07', 'category': '3D Design',
    'tags': ['Blender', '3D Modeling', 'Character Modeling', 'Rigging', 'Animation', 'Topology', 'Hard Surface', '3D Printing'],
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
            if media.is_file() and media.suffix in {'.webp', '.glb', '.mp4'} and f'{sub}/{media.name}' not in used:
                media.unlink()

(dest / 'README.md').write_text('''# Blender 3D Modeling

Original characters, environments and printable product designs modeled in Blender.

## Characters

Robot, Vic, Main Character, Alien, Grumpy Old Man and Mantell. Robot and Main Character
are skinned to armatures and play their walk cycles in the viewer. Vic was developed
from hand-drawn concept art; its archive includes an animation set exported
to FBX for Unity. Grumpy Old Man is shown in clay because its texture images are missing.

## Breakdowns

A turntable reel and, for each character, a sheet pairing the final render with a clay
wireframe pass drawn over the modeling cage (before subdivision).

## Environments & props

Mansion (hard-surface architecture) and a mushroom study.

## Product design

Belt Holder, Purse Holder, Microscope Holder and a four-part Under Desk Drawer, modeled
for FDM printing and shown as product renders. Display models use normalized preview
scale and are not dimension-verified print files.
''')
print(f'Prepared {sum(len(c["items"]) for c in collections.values())} items in {dest}. No deployment was performed.')
