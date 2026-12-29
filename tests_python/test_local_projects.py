import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
import build_postprocess
from build_postprocess import _slim_project
from local_projects import merge_local_projects


def test_local_entry_survives_clean_rebuild_and_deduplicates(tmp_path):
    content = tmp_path / "content" / "example"
    (content / "images").mkdir(parents=True)
    (content / "project.json").write_text(json.dumps({
        "id": "local-id", "slug": "example", "folderName": "example_local-id",
        "title": "Locally maintained title",
    }))
    (content / "README.md").write_text("# Example\nPublic setup instructions.")
    (content / "images" / "screen.png").write_bytes(b"fixture")
    (content / "models").mkdir()
    (content / "models" / "display.glb").write_bytes(b"display fixture")
    generated = [{"id": "remote-id", "slug": "other"},
                 {"id": "notion-id", "slug": "example", "title": "Exported title"}]
    destination = tmp_path / "public"
    merged = merge_local_projects(generated, destination, tmp_path / "content")
    assert len(merged) == 2
    assert merged[0] == generated[0]
    assert len(generated) == 2  # No mutation of the caller's records.
    assert merged[1]["readme"]["content"].startswith("# Example")
    assert (destination / "example_local-id/images/screen.png").read_bytes() == b"fixture"
    assert (destination / "example_local-id/models/display.glb").read_bytes() == b"display fixture"
    assert merge_local_projects(merged, destination, tmp_path / "content") == merged


def test_rejects_folder_outside_project_destination(tmp_path):
    import pytest
    source = tmp_path / "content" / "invalid"
    source.mkdir(parents=True)
    (source / "project.json").write_text('{"folderName":"../outside"}')
    with pytest.raises(ValueError):
        merge_local_projects([], tmp_path / "public", tmp_path / "content")
    assert not (tmp_path / "outside").exists()


def test_reviewed_updates_preserve_imported_history_and_are_idempotent(tmp_path):
    content = tmp_path / "content" / "projects"
    content.mkdir(parents=True)
    (content.parent / "project-updates.json").write_text(json.dumps({
        "example": {"summary": "Mobile and web", "resources": [{"url": "/demo"}],
                    "workLogs": [{"id": "release", "title": "Published"}]},
    }))
    original = [{"id": "p", "slug": "example", "summary": "Old", "images": {"hero": "new.png"},
                 "workLogs": [{"id": "imported"}, {"id": "release", "title": "Old duplicate"}]}]
    result = merge_local_projects(original, tmp_path / "public", content)
    assert result[0]["images"] == {"hero": "new.png"}
    assert result[0]["summary"] == "Mobile and web"
    assert [log["id"] for log in result[0]["workLogs"]] == ["release", "imported"]
    assert original[0]["summary"] == "Old"
    assert merge_local_projects(result, tmp_path / "public", content) == result


def test_work_logs_do_not_publish_this_macs_home_folder(tmp_path):
    projects = [{"slug": "a", "workLogs": [{"id": "1", "whatHappened": "Built in /Users/someone/Workspace/Hue Light"}]}]
    merged = merge_local_projects(projects, tmp_path / "public", tmp_path / "content" / "projects")
    assert merged[0]["workLogs"][0]["whatHappened"] == "Built in ~/Workspace/Hue Light"


def test_image_overrides_replace_only_the_named_roles(tmp_path):
    content = tmp_path / "content"
    (content / "projects").mkdir(parents=True)
    (content / "project-updates.json").write_text(json.dumps({"app": {"images": {"hero": "/featured/app-optimized.webp"}}}))
    generated = [{"id": "n1", "slug": "app", "images": {"hero": "old.png", "icon": "icon.png"}}]
    merged = merge_local_projects(generated, tmp_path / "public", content / "projects")
    assert merged[0]["images"] == {"hero": "/featured/app-optimized.webp", "icon": "icon.png"}


def test_presentation_overrides_keep_notion_history_and_unrelated_projects(tmp_path):
    content = tmp_path / "content"
    (content / "projects").mkdir(parents=True)
    (content / "project-updates.json").write_text(json.dumps({"device": {
        "featured": True, "featuredOrder": 6, "disciplines": ["hardware"],
        "caseStudy": {"problem": "Reviewed text.", "validation": ["Compiles."]},
    }}))
    imported_logs = [{"id": "log-1", "title": "Imported session"}]
    generated = [{"id": "n1", "slug": "device", "featured": False, "workLogs": imported_logs},
                 {"id": "n2", "slug": "untouched", "workLogs": [{"id": "log-2"}]}]
    merged = merge_local_projects(generated, tmp_path / "public", content / "projects")
    device = next(p for p in merged if p["slug"] == "device")
    assert device["featured"] is True and device["featuredOrder"] == 6
    assert device["caseStudy"]["validation"] == ["Compiles."]
    assert device["workLogs"] == imported_logs  # automated history is never replaced
    assert next(p for p in merged if p["slug"] == "untouched") == generated[1]
    assert len(merged) == 2


def test_application_metadata_uses_authored_pipeline_without_requiring_fabricated_images(tmp_path):
    content = tmp_path / "content" / "projects"
    source = content / "app"
    source.mkdir(parents=True)
    project = {"id": "stable-id", "slug": "app", "folderName": "app_stable-id",
               "application": {"landingPath": "/app", "platforms": ["Mac (beta)"]}}
    (source / "project.json").write_text(json.dumps(project))
    (source / "README.md").write_text("# Actual app\nRelease pending.")
    merged = merge_local_projects([], tmp_path / "public", content)
    assert merged[0]["application"] == project["application"]
    assert merged[0]["id"] == "stable-id"
    assert "images" not in merged[0]
    assert merge_local_projects(merged, tmp_path / "public", content) == merged


def test_public_project_cover_resolves_rooted_and_relative_media():
    cover = "/projects/example/images/cover-optimized.webp"
    hosted_cover = "https://media.example.org/cover.webp"
    for path in (cover, "images/cover-optimized.webp"):
        project = {"folderName": "example", "images": {"thumbnail": path}}
        assert _slim_project(project, {})["primaryImageUrl"] == cover
        assert _slim_project(project, {cover: hosted_cover})["primaryImageUrl"] == hosted_cover
    project["images"]["thumbnail"] = hosted_cover
    assert _slim_project(project, {})["primaryImageUrl"] == hosted_cover


def test_public_project_cover_falls_back_to_existing_derivative(tmp_path, monkeypatch):
    monkeypatch.setattr(build_postprocess, "PUBLIC_DIR", tmp_path)
    image = tmp_path / "projects/example/images/cover-optimized.webp"
    image.parent.mkdir(parents=True)
    image.write_bytes(b"fixture")
    project = {"folderName": "example", "images": {"thumbnail": "images/cover.tiff"}}
    assert _slim_project(project, {})["primaryImageUrl"] == "/projects/example/images/cover-optimized.webp"


def test_excluded_projects_are_dropped_and_their_outputs_removed(tmp_path):
    from local_projects import remove_excluded_outputs
    content = tmp_path / "content" / "projects"
    (content / "private-app").mkdir(parents=True)
    (content / "private-app" / "project.json").write_text(json.dumps(
        {"id": "local", "slug": "private-app", "folderName": "private-app_local"}))
    (content / "private-app" / "README.md").write_text("# Private")
    (content.parent / "project-exclusions.json").write_text(json.dumps({"slugs": ["private-app", "old-site"]}))
    public = tmp_path / "public"
    (public / "projects" / "old-site_x").mkdir(parents=True)
    (public / "api" / "projects").mkdir(parents=True)
    (public / "api" / "projects" / "old-site.json").write_text("{}")
    previous = [{"slug": "old-site", "folderName": "old-site_x"}, {"slug": "kept", "folderName": "kept_y"}]
    merged = merge_local_projects(previous, public / "projects", content)
    assert [p["slug"] for p in merged] == ["kept"]
    assert not (public / "projects" / "private-app_local").exists()
    assert remove_excluded_outputs(public, previous, merged) == ["old-site"]
    assert not (public / "projects" / "old-site_x").exists()
    assert not (public / "api" / "projects" / "old-site.json").exists()


def test_wolf_project_local_entry_replaces_stale_notion_record(tmp_path):
    """A Notion refresh must not duplicate The Wolf Project or restore its old copy."""
    root = Path(__file__).resolve().parents[1]
    stale = {"id": "346aec94-4d3c-801e-851f-c7e727f0e186", "slug": "the-wolf-project",
             "title": "The Wolf Project",
             "oneLiner": "An unofficial, independent rebuild prototype of The Wolf Project's website.",
             "featured": True, "workLogs": []}
    merged = merge_local_projects([stale], tmp_path / "public", root / "content" / "projects")
    wolf = [p for p in merged if p.get("slug") == "the-wolf-project" or p.get("id") == stale["id"]]
    assert len(wolf) == 1
    entry = wolf[0]
    assert "unofficial" not in json.dumps(entry).lower()
    assert "independent rebuild" not in json.dumps(entry).lower()
    assert entry["resources"][0]["url"] == "https://the-wolf-pack.vercel.app"
    assert entry["featured"] is False
    exclusions = json.loads((root / "content" / "project-exclusions.json").read_text())
    assert "the-wolf-project" not in exclusions["slugs"]
    updates = json.loads((root / "content" / "project-updates.json").read_text())
    assert "the-wolf-project" not in updates  # no stale overlay re-applied after merge


def test_links_to_a_private_repository_are_removed_but_text_stays(tmp_path):
    repo = "https://github.com/example/Demo"
    (tmp_path / "project-updates.json").write_text(json.dumps({"demo": {"privateRepository": repo}}))
    project = {"id": "1", "slug": "demo", "resources": [
        {"type": "github", "url": repo}, {"type": "github", "url": repo + "-Other"}],
        "readme": {"content": f"![Hero](https://raw.githubusercontent.com/example/Demo/main/hero.svg)\n\nSee [docs]({repo}/blob/main/a.md).\n  git clone {repo}\n[Other]({repo}-Other)",
                   "sourceUrl": repo + "/blob/main/README.md"}}
    [result] = merge_local_projects([project], tmp_path / "public", tmp_path / "content")
    assert [r["url"] for r in result["resources"]] == [repo + "-Other"]
    assert result["readme"] == {"content": f"See docs.\n  git clone <repository-url>\n[Other]({repo}-Other)"}
    assert "privateRepository" not in result
    assert project["resources"][0]["url"] == repo
