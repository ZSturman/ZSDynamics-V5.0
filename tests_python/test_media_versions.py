"""Content-hashed media names (lib/media_versions.py)."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "lib"))

import media_versions as mv  # noqa: E402

FOLDER = "demo_1"


def make_public(tmp_path: Path) -> Path:
    public = tmp_path / "public"
    folder = public / "projects" / FOLDER
    (folder / "images").mkdir(parents=True)
    (folder / "thumbnail-optimized.webp").write_bytes(b"opt-1")
    (folder / "thumbnail-thumb.webp").write_bytes(b"thumb-1")
    (folder / "thumbnail.png").write_bytes(b"local original")  # git-ignored in the repo
    (folder / "images" / "shot.webp").write_bytes(b"shot")
    (folder / "images" / "model-1a2b3c4d.glb").write_bytes(b"glb")
    (folder / "README.md").write_text("![Shot](images/shot.webp)\n")
    (tmp_path / "app").mkdir()
    return public


def project() -> dict:
    return {
        "id": "demo", "slug": "demo", "folderName": FOLDER,
        "images": {"thumbnail": "thumbnail.png"},
        "assets": [{"id": "m", "path": f"/projects/{FOLDER}/images/model-1a2b3c4d.glb", "label": "model.glb"}],
        "readme": {"content": "![Shot](images/shot.webp)"},
    }


def run(public: Path, projects: list[dict]) -> mv.Plan:
    return mv.version_media(projects, [], public, root=public.parent)


def names(public: Path) -> set[str]:
    return {p.relative_to(public / "projects" / FOLDER).as_posix()
            for p in (public / "projects" / FOLDER).rglob("*") if p.is_file()}


def test_renames_group_and_rewrites_references(tmp_path):
    public = make_public(tmp_path)
    projects = [project()]
    run(public, projects)
    thumb = projects[0]["images"]["thumbnail"]
    assert mv.OUR_VERSION.match(Path(thumb).stem)
    stem = Path(thumb).stem
    assert {f"{stem}-optimized.webp", f"{stem}-thumb.webp", f"{stem}.png"} <= names(public)
    # README and its JSON copy point at the versioned screenshot.
    readme = (public / "projects" / FOLDER / "README.md").read_text()
    assert "images/shot-v" in readme and "images/shot-v" in projects[0]["readme"]["content"]
    # Generator-hashed files and display labels are left alone.
    assert projects[0]["assets"][0]["path"].endswith("model-1a2b3c4d.glb")
    assert projects[0]["assets"][0]["label"] == "model.glb"


def test_second_run_is_a_no_op_and_plain_sources_resolve(tmp_path):
    public = make_public(tmp_path)
    run(public, [project()])
    before = names(public)
    projects = [project()]  # sources keep plain names, as overlays do
    plan = run(public, projects)
    assert names(public) == before
    assert not plan.stale and not plan.unresolved
    assert mv.OUR_VERSION.match(Path(projects[0]["images"]["thumbnail"]).stem)


def test_name_ignores_local_only_original(tmp_path):
    """CI checkouts lack git-ignored originals; the name must not depend on them."""
    public = make_public(tmp_path)
    with_original = [project()]
    run(public, with_original)
    folder = public / "projects" / FOLDER
    for original in folder.glob("thumbnail-v*.png"):
        original.unlink()
    without_original = [project()]
    run(public, without_original)
    assert without_original[0]["images"]["thumbnail"] == with_original[0]["images"]["thumbnail"]


def test_changed_variant_gets_new_name_and_old_version_is_removed(tmp_path):
    public = make_public(tmp_path)
    projects = [project()]
    run(public, projects)
    folder = public / "projects" / FOLDER
    old_stem = Path(projects[0]["images"]["thumbnail"]).stem
    (folder / f"{old_stem}-optimized.webp").write_bytes(b"opt-2")  # regenerated in place
    run(public, projects)
    new_stem = Path(projects[0]["images"]["thumbnail"]).stem
    assert new_stem != old_stem
    assert not any(name.startswith(old_stem) for name in names(public))
    assert (folder / f"{new_stem}-optimized.webp").read_bytes() == b"opt-2"


def test_stale_cleanup_keeps_files_without_replacement(tmp_path):
    public = make_public(tmp_path)
    folder = public / "projects" / FOLDER
    (folder / "thumbnail-v00000000.png").write_bytes(b"older local original")
    (folder / "thumbnail.png").unlink()
    projects = [project()]
    run(public, projects)
    # No newer .png exists, so the old local-only original is kept, moved to
    # the current version rather than deleted.
    stem = Path(projects[0]["images"]["thumbnail"]).stem
    assert (folder / f"{stem}.png").read_bytes() == b"older local original"


def test_code_referenced_files_are_not_renamed(tmp_path):
    public = make_public(tmp_path)
    (tmp_path / "app" / "page.tsx").write_text(f'<img src="/projects/{FOLDER}/images/shot.webp" />')
    projects = [project()]
    plan = run(public, projects)
    assert "images/shot.webp" in names(public)
    assert plan.skipped_code


def test_article_body_with_encoded_names_is_rewritten(tmp_path):
    public = make_public(tmp_path)
    article = public / "articles" / "notes"
    (article / "images").mkdir(parents=True)
    (article / "images" / "1 Create project.mp4").write_bytes(b"video")
    (article / "index.md").write_text(
        "![Clip](/articles/notes/images/1%20Create%20project.mp4)\n![Same](images/1 Create project.mp4)\n")
    run(public, [project()])
    body = (article / "index.md").read_text()
    [versioned] = [p.name for p in (article / "images").iterdir()]
    assert versioned.startswith("1 Create project-v")
    assert versioned.replace(" ", "%20") in body and f"images/{versioned}" in body
    assert "project.mp4" not in body


def test_collection_item_reference_resolves_in_its_own_folder_first(tmp_path):
    """Same file name at the project root and in an item folder (Frontend Collection)."""
    public = make_public(tmp_path)
    item_dir = public / "projects" / FOLDER / "Sites" / "item-1"
    item_dir.mkdir(parents=True)
    (item_dir / "thumbnail-optimized.webp").write_bytes(b"item thumbnail")
    projects = [project()]
    projects[0]["collection"] = {"Sites": {"items": [{"id": "item-1", "type": "url-link", "thumbnail": "thumbnail.png"}]}}
    run(public, projects)
    item_thumb = projects[0]["collection"]["Sites"]["items"][0]["thumbnail"]
    assert item_thumb != projects[0]["images"]["thumbnail"]
    assert (item_dir / item_thumb.replace(".png", "-optimized.webp")).read_bytes() == b"item thumbnail"


def test_external_url_ending_like_a_local_path_is_untouched(tmp_path):
    public = make_public(tmp_path)
    projects = [project()]
    link = "https://raw.githubusercontent.com/example/repo/main/images/shot.webp"
    projects[0]["readme"]["content"] = f"![Shot](images/shot.webp) ![Remote]({link})"
    run(public, projects)
    assert link in projects[0]["readme"]["content"]
    assert "](images/shot-v" in projects[0]["readme"]["content"]
