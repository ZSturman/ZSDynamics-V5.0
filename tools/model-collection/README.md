# Local 3D collection tools

These tools manage the authoring archive and prepare its portfolio overlay. They
are local utilities, not a public upload service. Editable models and original
photos stay outside the web repository.

Set `MODEL_COLLECTION_ROOT` to the archive containing `catalog/models.json` and its
source assets. The default is the existing sibling `_Collections/3D Models Collection`
directory. `models.json` here records the release's exact selections and rationales;
the archive's catalog remains the editable working copy.

From the portfolio root, with Blender installed in `/Applications/Blender.app` and
Pillow in the existing Python environment:

```sh
python3 tools/model-collection/prepare_previews.py --id robot
.venv/bin/python tools/model-collection/stage_portfolio.py
npm run sync:local-projects
.venv/bin/python tools/model-collection/photo_upload.py
```

The photo picker opens at http://127.0.0.1:8767. Pick an item and real photographs;
the tool retains originals in the archive, strips EXIF from optimized WebPs, and
syncs a captioned **In use** collection. It never commits or deploys. HEIC/HEIF uses
macOS `sips`. See `CURATION.md` for remaining print-release checks.

`render_showcase.py` takes `--sequence` (action clips) or `--scene-frames` (timeline) to render
the frames that `stage_portfolio.py` encodes into animated card loops. Page sections, copy,
status badges and downloads come from each catalog entry's `page` block; see the archive README.
`page.download_hold` withholds formats listed in `page.downloads` (ownership, units or geometry not yet confirmed); see
[the download audit](../../docs/3d-models-download-audit.md). `tests_python/test_model_downloads.py` keeps the page in step.

Effects shots whose look depends on particles, volumes or an animated camera (catalog `film`,
for example Big Bang) render through the scene's own camera with `render_film.py`, and the
page shows that render as a video with the GLB as a download.

Run long renders through `render_job.py`, never a bare Blender call plus a wait loop:

```sh
python3 tools/model-collection/render_job.py run --id big-bang --script render_film.py
python3 tools/model-collection/render_job.py run --id robot -- --sequence "Walking:1-25x2" --resume
python3 tools/model-collection/render_job.py status   # running, finished and abandoned jobs
```

It stays in the foreground until Blender exits, records the PID, progress and outcome in
`docs/showcase/<id>.job.json`, and stops the process group after 15 minutes without a new frame
(`--stall`) or 6 hours overall (`--timeout`). `render_film.py` keeps finished frames, and
`render_showcase.py --resume` does the same, so a stopped render continues where it left off.
To wait on a render from another shell, check its PID with `kill -0`; do not use
`pgrep -f "<command text>"`, because the waiting shell's own command line contains the text
and matches itself forever. That happened on December 8: two wait loops for the Big Bang render
kept running for about 20 hours after the render had finished.

Source scenes are never saved. Curated Blender exports require explicit object
allowlists, and static print previews use explicit STL sets. Animation exports use
only the chosen actions and frame ranges, one glTF animation per clip. Display GLBs have normalized scale and
must not be used as dimensionally verified print files.
