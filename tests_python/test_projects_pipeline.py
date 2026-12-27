import hashlib
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path
from typing import Tuple
from urllib.error import URLError
from urllib.parse import quote
from unittest.mock import patch

# Allow `from projects_pipeline import ...`
sys.path.insert(0, str((Path(__file__).resolve().parent.parent / "lib")))

from projects_pipeline import (  # noqa: E402
    build_projects_from_json,
    configure_storage_project_roots,
    determine_collection_item_type,
    make_project_folder_name,
    rewrite_github_readme_markdown,
    root_path_health_warning,
)


class FakeUrlopenResponse:
    def __init__(self, body: bytes, *, url: str, content_type: str) -> None:
        self._body = body
        self.url = url
        self.headers = {"Content-Type": content_type}

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> "FakeUrlopenResponse":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        return None


class TestProjectsPipeline(unittest.TestCase):
    def test_readme_links_in_angle_brackets_resolve_and_links_outside_the_repo_become_text(self) -> None:
        base = "https://github.com/o/r/blob/main/"

        def rewrite(markdown: str) -> str:
            return rewrite_github_readme_markdown(
                markdown, html_url=f"{base}README.md", raw_url=None, readme_path="README.md"
            )

        self.assertEqual(rewrite("[next](<docs/NEXT_STEPS.md>)"), f"[next]({base}docs/NEXT_STEPS.md)")
        self.assertEqual(rewrite("[a](<docs/a file.md>)"), f"[a]({base}docs/a%20file.md)")
        self.assertEqual(rewrite("See [the parent README](<../README.md>)."), "See the parent README.")
        self.assertEqual(rewrite("[plain](docs/x.md) [web](https://e.com/)"), f"[plain]({base}docs/x.md) [web](https://e.com/)")

    def setUp(self) -> None:
        self.urlopen_patcher = patch("projects_pipeline.urlopen", side_effect=URLError("offline"))
        self.urlopen_patcher.start()

    def tearDown(self) -> None:
        self.urlopen_patcher.stop()

    def test_determine_collection_item_type(self) -> None:
        cases = [
            ("File", "clip.mov", "video"),
            ("3d", "model.obj", "3d-model"),
            ("URL", "https://example.com", "url-link"),
            ("folio", None, "folio"),
            ("png", None, "image"),
            (None, "file:///tmp/audio.mp3", "audio"),
            (None, "unknown.bin", "image"),
        ]
        for raw_type, path_val, expected in cases:
            with self.subTest(raw_type=raw_type, path_val=path_val):
                self.assertEqual(determine_collection_item_type(raw_type, path_val), expected)

    def test_missing_local_notion_image_is_refreshed_and_restored(self) -> None:
        """A Notion asset restores its declared local source path before copying."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)
            missing_path = temp_root / "Assets" / "NOAA" / "hero.png"
            input_json = temp_root / "new_projects.json"
            input_json.write_text(
                json.dumps(
                    {
                        "config": {"root_path": str(temp_root)},
                        "projects": [
                            {
                                "id": "project-noaa",
                                "title": "NOAA",
                                "summary": "Weather decision support.",
                                "thumbnail": {
                                    "id": "asset-hero-id",
                                    "filename": "hero.png",
                                    "relativePath": str(missing_path),
                                    "raw": {
                                        # This expired URL is intentionally present to
                                        # prove that the API response is preferred.
                                        "property_preview": [
                                            {"name": "hero.png", "url": "https://expired.example/hero.png"}
                                        ]
                                    },
                                },
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )

            def fake_urlopen(request, timeout=0):
                url = request.full_url
                if url == "https://api.notion.com/v1/pages/asset-hero-id":
                    self.assertEqual(request.get_header("Authorization"), "Bearer test-notion-key")
                    self.assertEqual(request.get_header("Notion-version"), "2022-06-28")
                    return FakeUrlopenResponse(
                        json.dumps(
                            {
                                "properties": {
                                    "Preview": {
                                        "type": "files",
                                        "files": [
                                            {
                                                "name": "hero.png",
                                                "type": "file",
                                                "file": {"url": "https://cdn.notion.test/noaa-hero.png"},
                                            }
                                        ],
                                    }
                                }
                            }
                        ).encode("utf-8"),
                        url=url,
                        content_type="application/json",
                    )
                if url == "https://cdn.notion.test/noaa-hero.png":
                    self.assertIsNone(request.get_header("Authorization"))
                    return FakeUrlopenResponse(b"notion-image", url=url, content_type="image/png")
                raise AssertionError(f"Unexpected request: {url}")

            with patch.dict("projects_pipeline.os.environ", {"NOTION_API_KEY": "test-notion-key"}, clear=False), patch(
                "projects_pipeline.urlopen", side_effect=fake_urlopen
            ):
                result = build_projects_from_json(
                    input_json_path=input_json,
                    temp_public_projects_root=out_dir,
                )

            self.assertEqual(missing_path.read_bytes(), b"notion-image")
            self.assertEqual(result["projects"][0]["images"]["thumbnail"], "hero.png")
            self.assertEqual((out_dir / "noaa_project-noaa" / "hero.png").read_bytes(), b"notion-image")

    # -- Better Projects storage-mode compatibility (Project/Workspace/Local) --
    #
    # These characterize resolve_source_path()'s storage-aware behavior, added
    # so the website understands the same Project/Workspace asset-storage
    # semantics as the Better Projects app instead of only ever resolving
    # relativePath against a single shared root_path.

    def test_configure_storage_project_roots_only_includes_available_local_projects(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str:
            temp_root = Path(temp_root_str)
            local_dir = temp_root / "LocalProject"
            local_dir.mkdir()
            missing_dir = temp_root / "DoesNotExist"

            source_projects = [
                # Explicit storage="Local" with a directory that exists on this machine.
                {"id": "p-local", "storage": "Local", "localDirectory": str(local_dir)},
                # Legacy: no storage value at all, but a directory is set (implied Local).
                {"id": "p-legacy", "projectPageId": "page-legacy", "localDirectory": str(local_dir)},
                # storage="Remote" must never be used as a root, even though a stray
                # localDirectory value is present (mirrors Better Projects' own rule).
                {"id": "p-remote", "storage": "Remote", "localDirectory": str(local_dir)},
                # storage="Local" but the directory does not exist on this machine.
                {"id": "p-missing-dir", "storage": "Local", "localDirectory": str(missing_dir)},
                # No localDirectory at all.
                {"id": "p-no-dir", "storage": "Local"},
            ]

            roots = configure_storage_project_roots(source_projects)

            self.assertEqual(roots.get("p-local"), local_dir)
            self.assertEqual(roots.get("p-legacy"), local_dir)
            self.assertEqual(roots.get("page-legacy"), local_dir)
            self.assertNotIn("p-remote", roots)
            self.assertNotIn("p-missing-dir", roots)
            self.assertNotIn("p-no-dir", roots)

    def test_project_storage_asset_resolves_against_its_storage_projects_root(self) -> None:
        """storage="Project" assets resolve relativePath against the named
        storage project's own local directory, not the shared workspace root_path,
        and never cross-contaminate with a same-named file under the shared root."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            # The shared/workspace root_path has a *different* file at the same
            # relative path, to prove the project-storage root wins and there is
            # no accidental fallback to the wrong file.
            (temp_root / "Assets").mkdir()
            (temp_root / "Assets" / "hero.png").write_bytes(b"wrong-workspace-file")

            storage_project_root = temp_root / "SomeOtherFolder" / "Signals"
            (storage_project_root / "Assets").mkdir(parents=True)
            (storage_project_root / "Assets" / "hero.png").write_bytes(b"correct-project-file")

            input_json = temp_root / "new_projects.json"
            input_json.write_text(
                json.dumps(
                    {
                        "config": {"root_path": str(temp_root)},
                        "projects": [
                            {
                                "id": "project-signals",
                                "title": "Signals",
                                "summary": "Uses Project-storage media.",
                                "storage": "Local",
                                "localDirectory": str(storage_project_root),
                                "thumbnail": {
                                    "id": "asset-hero-id",
                                    "filename": "hero.png",
                                    "relativePath": "Assets/hero.png",
                                    "storage": "Project",
                                    "storageProjectId": "project-signals",
                                },
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )

            result = build_projects_from_json(input_json_path=input_json, temp_public_projects_root=out_dir)

            copied = next(out_dir.glob("*/hero.png"))
            self.assertEqual(copied.read_bytes(), b"correct-project-file")
            self.assertEqual(result["projects"][0]["images"]["thumbnail"], "hero.png")

    def test_workspace_and_legacy_assets_still_resolve_against_shared_root_path(self) -> None:
        """Assets without storage="Project" (Workspace, legacy Local, or unset)
        keep resolving against the shared root_path exactly as before — this is
        the regression guard proving the storage-aware change is purely additive."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)
            (temp_root / "Assets").mkdir()
            (temp_root / "Assets" / "hero.png").write_bytes(b"shared-workspace-file")

            input_json = temp_root / "new_projects.json"
            input_json.write_text(
                json.dumps(
                    {
                        "config": {"root_path": str(temp_root)},
                        "projects": [
                            {
                                "id": "project-a",
                                "title": "Workspace Asset",
                                "summary": "Uses Workspace-storage media.",
                                "thumbnail": {
                                    "filename": "hero.png",
                                    "relativePath": "Assets/hero.png",
                                    "storage": "Workspace",
                                },
                            },
                            {
                                "id": "project-b",
                                "title": "Legacy Asset",
                                "summary": "Predates the storage taxonomy entirely.",
                                "hero": {
                                    "filename": "hero.png",
                                    "relativePath": "Assets/hero.png",
                                },
                            },
                        ],
                    }
                ),
                encoding="utf-8",
            )

            result = build_projects_from_json(input_json_path=input_json, temp_public_projects_root=out_dir)

            for project in result["projects"]:
                image_key = "thumbnail" if project["id"] == "project-a" else "hero"
                copied_dir = next(out_dir.glob(f"*{project['id']}"))
                self.assertEqual((copied_dir / "hero.png").read_bytes(), b"shared-workspace-file")
                self.assertEqual(project["images"][image_key], "hero.png")

    def test_project_storage_asset_with_unresolvable_storage_project_falls_back_gracefully(self) -> None:
        """A storage="Project" asset whose storage project has no resolvable
        local directory (remote-only, missing, or simply absent from this
        export) must not crash the build — it falls back to the shared
        root_path exactly like a Workspace/legacy asset would."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)
            (temp_root / "Assets").mkdir()
            (temp_root / "Assets" / "hero.png").write_bytes(b"shared-fallback-file")

            input_json = temp_root / "new_projects.json"
            input_json.write_text(
                json.dumps(
                    {
                        "config": {"root_path": str(temp_root)},
                        "projects": [
                            {
                                "id": "project-remote",
                                "title": "Remote Only",
                                "summary": "No local directory is resolvable for this project.",
                                "storage": "Remote",
                                "thumbnail": {
                                    "filename": "hero.png",
                                    "relativePath": "Assets/hero.png",
                                    "storage": "Project",
                                    "storageProjectId": "project-remote",
                                },
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )

            result = build_projects_from_json(input_json_path=input_json, temp_public_projects_root=out_dir)

            copied = next(out_dir.glob("*/hero.png"))
            self.assertEqual(copied.read_bytes(), b"shared-fallback-file")
            self.assertEqual(result["projects"][0]["images"]["thumbnail"], "hero.png")

    def test_zero_projects_input_refuses_to_build_rather_than_writing_an_empty_manifest(self) -> None:
        """A Notion query/filter regression that returns zero eligible rows
        must fail loudly, not silently overwrite a populated live
        projects.json with an empty one."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)
            input_json = temp_root / "new_projects.json"
            input_json.write_text(
                json.dumps({"config": {"root_path": str(temp_root)}, "projects": []}),
                encoding="utf-8",
            )
            with self.assertRaisesRegex(ValueError, "zero projects"):
                build_projects_from_json(input_json_path=input_json, temp_public_projects_root=out_dir)

    def test_apostrophe_variant_in_relative_path_still_resolves(self) -> None:
        """Notion's editor auto-converts straight apostrophes to curly ones;
        a relativePath typed there must still resolve against a filesystem
        entry using the plain ASCII apostrophe (or vice versa)."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)
            (temp_root / "Creative" / "Down-n'-out").mkdir(parents=True)
            (temp_root / "Creative" / "Down-n'-out" / "Down-and-Out.pdf").write_bytes(b"%PDF-fake")

            input_json = temp_root / "new_projects.json"
            input_json.write_text(
                json.dumps(
                    {
                        "config": {"root_path": str(temp_root)},
                        "projects": [
                            {
                                "id": "project-quote",
                                "title": "Down-n’-out",
                                "summary": "relativePath uses the curly apostrophe Notion writes.",
                                "thumbnail": {
                                    "filename": "Down-and-Out.pdf",
                                    "relativePath": "Creative/Down-n’-out/Down-and-Out.pdf",
                                },
                            }
                        ],
                    }
                ),
                encoding="utf-8",
            )

            result = build_projects_from_json(input_json_path=input_json, temp_public_projects_root=out_dir)
            self.assertEqual(result["root_path_resolution_stats"]["missing"], 0)
            copied = next(out_dir.glob("*/Down-and-Out.pdf"))
            self.assertEqual(copied.read_bytes(), b"%PDF-fake")

    def test_root_path_health_warning_flags_all_redownloaded_with_no_local_hits(self) -> None:
        warning = root_path_health_warning(
            Path("/some/wrong/root"),
            {"local": 0, "redownloaded": 6, "missing": 2},
        )
        self.assertIsNotNone(warning)
        self.assertIn("0 of 8", warning)

    def test_root_path_health_warning_is_silent_for_a_healthy_run(self) -> None:
        warning = root_path_health_warning(
            Path("/correct/root"),
            {"local": 40, "redownloaded": 1, "missing": 0},
        )
        self.assertIsNone(warning)

    def test_root_path_health_warning_ignores_small_samples(self) -> None:
        # A brand-new project with only 1-2 assets, none resolved locally yet,
        # is not enough signal to flag root_path itself as wrong.
        warning = root_path_health_warning(
            Path("/correct/root"),
            {"local": 0, "redownloaded": 2, "missing": 0},
        )
        self.assertIsNone(warning)

    def test_build_pipeline_schema_copy_rewrite_and_determinism(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out1_str, tempfile.TemporaryDirectory() as out2_str:
            temp_root = Path(temp_root_str)
            out1 = Path(out1_str)
            out2 = Path(out2_str)

            assets_dir = temp_root / "Technology" / "Top Note" / "FolioAssets"
            assets_dir.mkdir(parents=True)

            image_file = assets_dir / "file.png"
            thumb_file = assets_dir / "thumbnail.png"
            download_file = assets_dir / "Spec Sheet.pdf"
            video_file = assets_dir / "video clip.mp4"

            image_file.write_bytes(b"png")
            thumb_file.write_bytes(b"thumb")
            download_file.write_text("download", encoding="utf-8")
            video_file.write_bytes(b"video")

            video_uri = f"file://{quote(str(video_file))}"

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-a",
                        "projectPageId": "proj-a-page",
                        "title": "Top Note",
                        "summary": "Project summary",
                        "domain": None,
                        "featured": True,
                        "featuredOrder": 3,
                        "category": ["application"],
                        "status": "Complete",
                        "phase": "Regular updates",
                        "startedAt": "2026-02-13T10:00:00.000Z",
                        "lastUpdateAt": "2026-02-20T18:30:00.000Z",
                        "startDate": "2026-02-13",
                        "thumbnail": {
                            "relativePath": "Technology/Top Note/FolioAssets/thumbnail.png"
                        },
                        "tags": ["iOS", "Widgets"],
                        "resources": [
                            {
                                "label": "Github Repo",
                                "type": "repo",
                                "icon": "github",
                                "url": "github.com/ZSturman/TopNote",
                            },
                            {
                                "label": "Spec",
                                "type": "local-download",
                                "category": "download",
                                "url": "Technology/Top Note/FolioAssets/Spec Sheet.pdf",
                            },
                            {
                                "label": "Related Project",
                                "type": "folio",
                                "url": "proj-b-page",
                            },
                        ],
                        "collections": [
                            {
                                "name": "Assets",
                                "label": "Assets",
                                "summary": "Collection summary",
                                "items": [
                                    {
                                        "id": "item-1",
                                        "label": "Image",
                                        "type": "image",
                                        "relativePath": "Technology/Top Note/FolioAssets/file.png",
                                        "thumbnail": {
                                            "relativePath": "Technology/Top Note/FolioAssets/thumbnail.png"
                                        },
                                        "resources": [
                                            {
                                                "label": "Website",
                                                "type": "view",
                                                "url": "zachary-sturman.com",
                                            }
                                        ],
                                    },
                                    {
                                        "id": "item-2",
                                        "label": "Video",
                                        "type": "file",
                                        "filePath": video_uri,
                                        "order": 10,
                                    },
                                    {
                                        "id": "item-3",
                                        "label": "Internal",
                                        "type": "folio",
                                        "url": "proj-b-page",
                                    },
                                ],
                            }
                        ],
                    },
                    {
                        "id": "proj-b",
                        "projectPageId": "proj-b-page",
                        "title": "Second Project",
                        "summary": "Second summary",
                        "domain": "Technology",
                        "category": ["application"],
                        "status": "In Progress",
                        "phase": "Build",
                        "startedAt": "2025-01-01T00:00:00.000Z",
                        "startDate": "2025-01-01",
                        "collections": [],
                        "resources": [],
                    },
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result1 = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out1,
            )
            result2 = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out2,
            )

            self.assertEqual(len(result1["projects"]), 2)
            self.assertEqual(
                json.dumps(result1["projects"], sort_keys=True),
                json.dumps(result2["projects"], sort_keys=True),
            )

            proj_a = next(p for p in result1["projects"] if p["id"] == "proj-a")
            proj_b = next(p for p in result1["projects"] if p["id"] == "proj-b")

            # Schema + normalization
            required_keys = {
                "id",
                "slug",
                "href",
                "title",
                "name",
                "summary",
                "domain",
                "category",
                "status",
                "phase",
                "featured",
                "createdAt",
                "updatedAt",
                "images",
                "resources",
                "collection",
                "folderName",
            }
            self.assertTrue(required_keys.issubset(set(proj_a.keys())))
            self.assertEqual(proj_a["title"], "Top Note")
            self.assertEqual(proj_a["name"], "Top Note")
            self.assertEqual(proj_a["domain"], "Unknown Domain")
            self.assertEqual(proj_a["folderName"], make_project_folder_name("Top Note", "proj-a"))
            self.assertEqual(proj_a["slug"], "top-note")
            self.assertEqual(proj_a["href"], "/projects/top-note")
            self.assertEqual(proj_b["slug"], "second-project")
            self.assertEqual(proj_b["href"], "/projects/second-project")
            self.assertEqual(proj_a["createdAt"], "2026-02-13T10:00:00.000Z")
            self.assertEqual(proj_a["updatedAt"], "2026-02-20T18:30:00.000Z")
            self.assertEqual(proj_b["createdAt"], "2025-01-01T00:00:00.000Z")
            self.assertIsNone(proj_b["updatedAt"])

            # Top-level image copied + rewritten to filename
            self.assertEqual(proj_a["images"]["thumbnail"], "thumbnail.png")
            self.assertTrue((out1 / proj_a["folderName"] / "thumbnail.png").exists())

            # Resource normalization
            resources = proj_a["resources"]
            github = next(r for r in resources if r["label"] == "Github Repo")
            self.assertEqual(github["type"], "github")
            self.assertEqual(github["url"], "https://github.com/ZSturman/TopNote")

            spec = next(r for r in resources if r["label"] == "Spec")
            self.assertEqual(spec["url"], f"/projects/{proj_a['folderName']}/Spec Sheet.pdf")
            self.assertTrue((out1 / proj_a["folderName"] / "Spec Sheet.pdf").exists())

            internal = next(r for r in resources if r["label"] == "Related Project")
            self.assertEqual(internal["type"], "local-link")
            self.assertEqual(internal["url"], proj_b["href"])

            # Collection structure + item defaults
            self.assertIn("Assets", proj_a["collection"])
            collection = proj_a["collection"]["Assets"]
            self.assertEqual(collection["label"], "Assets")
            self.assertIn("items", collection)
            self.assertEqual(len(collection["items"]), 3)

            item1 = next(i for i in collection["items"] if i["id"] == "item-1")
            self.assertEqual(item1["order"], 0)
            self.assertEqual(item1["type"], "image")
            self.assertEqual(item1["filePath"], "file.png")
            self.assertEqual(item1["thumbnail"], "thumbnail.png")
            self.assertEqual(item1["resource"]["url"], "https://zachary-sturman.com")

            item2 = next(i for i in collection["items"] if i["id"] == "item-2")
            self.assertEqual(item2["order"], 10)
            self.assertEqual(item2["type"], "video")
            self.assertEqual(item2["filePath"], "video clip.mp4")

            item3 = next(i for i in collection["items"] if i["id"] == "item-3")
            self.assertEqual(item3["type"], "url-link")
            self.assertEqual(item3["url"], proj_b["href"])

            # Paths are rewritten to public references, not local absolute paths
            result_json = json.dumps(result1["projects"])
            self.assertNotIn(str(temp_root), result_json)

            # Basic sanity for second project included
            self.assertEqual(proj_b["id"], "proj-b")

    def test_validation_fail_fast_for_duplicate_ids(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {"id": "dup", "title": "First"},
                    {"id": "dup", "title": "Second"},
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(payload), encoding="utf-8")

            with self.assertRaises(ValueError):
                build_projects_from_json(
                    input_json_path=input_json,
                    temp_public_projects_root=out_dir,
                )

    def test_external_project_links_generate_capture_backups(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-preview",
                        "title": "Preview Project",
                        "summary": "Preview coverage",
                        "resources": [
                            {
                                "label": "Live Site",
                                "type": "website",
                                "url": "https://example.com/app",
                            }
                        ],
                        "assets": [
                            {
                                "id": "asset-preview",
                                "label": "Standalone Site",
                                "type": "URL",
                                "url": "https://example.com/app",
                            }
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            def fake_capture(url: str, output_path: Path, warnings):  # type: ignore[no-untyped-def]
                output_path.parent.mkdir(parents=True, exist_ok=True)
                output_path.write_bytes(b"png")
                return output_path

            with patch(
                "projects_pipeline._build_generic_link_preview",
                return_value={
                    "provider": "example.com",
                    "title": "Example App",
                    "siteName": "Example",
                    "hostname": "example.com",
                    "displayUrl": "example.com/app",
                },
            ), patch("projects_pipeline._capture_link_preview_screenshot", side_effect=fake_capture):
                result = build_projects_from_json(
                    input_json_path=input_json,
                    temp_public_projects_root=out_dir,
                )

            project = result["projects"][0]
            resource = project["resources"][0]
            asset = project["assets"][0]

            self.assertEqual(resource["linkPreview"]["imageSource"], "capture")
            self.assertTrue(resource["linkPreview"]["image"].startswith(f"/projects/{project['folderName']}/previews/"))
            self.assertEqual(asset["thumbnail"], resource["linkPreview"]["image"])
            self.assertEqual(asset["linkPreview"]["imageSource"], "capture")

            preview_name = Path(resource["linkPreview"]["image"]).name
            self.assertTrue((out_dir / project["folderName"] / "previews" / preview_name).exists())

    def test_external_project_links_fall_back_to_metadata_cards_when_capture_fails(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-preview-fallback",
                        "title": "Preview Fallback Project",
                        "summary": "Fallback coverage",
                        "resources": [
                            {
                                "label": "Live Site",
                                "type": "website",
                                "url": "https://example.com/app",
                            }
                        ],
                        "assets": [
                            {
                                "id": "asset-preview-fallback",
                                "label": "Standalone Site",
                                "type": "URL",
                                "url": "https://example.com/app",
                            }
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            with patch(
                "projects_pipeline._build_generic_link_preview",
                return_value={
                    "provider": "example.com",
                    "title": "Example App",
                    "description": "Metadata-only fallback",
                    "siteName": "Example",
                    "hostname": "example.com",
                    "displayUrl": "example.com/app",
                    "image": "https://cdn.example.com/example.png",
                    "imageSource": "metadata",
                },
            ), patch("projects_pipeline._capture_link_preview_screenshot", return_value=None):
                result = build_projects_from_json(
                    input_json_path=input_json,
                    temp_public_projects_root=out_dir,
                )

            project = result["projects"][0]
            resource = project["resources"][0]
            asset = project["assets"][0]

            self.assertNotIn("thumbnail", asset)
            self.assertEqual(resource["linkPreview"]["imageSource"], "metadata")
            self.assertEqual(asset["linkPreview"]["imageSource"], "metadata")
            self.assertEqual(asset["linkPreview"]["image"], "https://cdn.example.com/example.png")

    def test_external_project_links_do_not_reuse_preview_captures_from_different_urls(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            exact_url = "https://the-wolf-project-14stqkkgr-zsturmans-projects.vercel.app"
            unrelated_url = "https://the-wolf-pack.vercel.app"
            project_id = "proj-preview-exact"
            project_title = "Exact Preview Match Project"
            project_folder_name = make_project_folder_name(project_title, project_id)
            preview_dir = out_dir / project_folder_name / "previews"
            preview_dir.mkdir(parents=True, exist_ok=True)

            unrelated_hash = hashlib.sha1(unrelated_url.encode("utf-8")).hexdigest()[:12]
            unrelated_preview = preview_dir / f"the-wolf-pack.vercel.app-{unrelated_hash}.png"
            unrelated_preview.write_bytes(b"png")

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": project_id,
                        "title": project_title,
                        "summary": "Exact preview coverage",
                        "assets": [
                            {
                                "id": "asset-preview-exact",
                                "label": "Dev Site",
                                "type": "URL",
                                "url": exact_url,
                            }
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            with patch(
                "projects_pipeline._build_generic_link_preview",
                return_value={
                    "provider": "the-wolf-project-14stqkkgr-zsturmans-projects.vercel.app",
                    "title": "Dev Site",
                    "siteName": "Wolf Project Dev Site",
                    "hostname": "the-wolf-project-14stqkkgr-zsturmans-projects.vercel.app",
                    "displayUrl": "the-wolf-project-14stqkkgr-zsturmans-projects.vercel.app",
                },
            ), patch("projects_pipeline._capture_link_preview_screenshot", return_value=None):
                result = build_projects_from_json(
                    input_json_path=input_json,
                    temp_public_projects_root=out_dir,
                )

            project = result["projects"][0]
            asset = project["assets"][0]

            self.assertEqual(project["folderName"], project_folder_name)
            self.assertTrue(unrelated_preview.exists())
            self.assertNotIn("thumbnail", asset)
            self.assertNotIn("image", asset["linkPreview"])
            self.assertNotIn("imageSource", asset["linkPreview"])

    def test_only_embeddable_project_links_generate_previews(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-preview-skip",
                        "title": "Preview Skip Project",
                        "summary": "Skip coverage",
                        "resources": [
                            {
                                "label": "Repo",
                                "type": "repo",
                                "url": "https://github.com/ZSturman/example",
                            }
                        ],
                        "assets": [
                            {
                                "id": "asset-local",
                                "label": "Internal Link",
                                "type": "URL",
                                "projectId": "proj-preview-skip-related",
                            }
                        ],
                    },
                    {
                        "id": "proj-preview-skip-related",
                        "title": "Related Preview Project",
                        "summary": "Related coverage",
                    },
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            with patch("projects_pipeline._build_generic_link_preview") as build_preview, patch(
                "projects_pipeline._capture_link_preview_screenshot"
            ) as capture_preview:
                result = build_projects_from_json(
                    input_json_path=input_json,
                    temp_public_projects_root=out_dir,
                )

            project = next(project for project in result["projects"] if project["id"] == "proj-preview-skip")
            self.assertNotIn("linkPreview", project["resources"][0])
            self.assertNotIn("linkPreview", project["assets"][0])
            build_preview.assert_not_called()
            capture_preview.assert_not_called()

    def test_collection_item_project_link_inherits_target_thumbnail_and_resources(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            parent_assets_dir = temp_root / "Technology" / "Parent" / "FolioAssets"
            target_assets_dir = temp_root / "Technology" / "Target" / "FolioAssets"
            parent_assets_dir.mkdir(parents=True)
            target_assets_dir.mkdir(parents=True)

            (parent_assets_dir / "parent-thumb.png").write_bytes(b"parent-thumb")
            (target_assets_dir / "target-thumb.png").write_bytes(b"target-thumb")
            (target_assets_dir / "Target Guide.pdf").write_text("guide", encoding="utf-8")

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-parent",
                        "projectPageId": "proj-parent-page",
                        "title": "Parent Project",
                        "summary": "Parent summary",
                        "domain": "Technology",
                        "category": ["application"],
                        "status": "Complete",
                        "phase": "Build",
                        "startDate": "2026-02-14",
                        "thumbnail": {"relativePath": "Technology/Parent/FolioAssets/parent-thumb.png"},
                        "collections": [
                            {
                                "name": "Related Projects",
                                "items": [
                                    {
                                        "id": "item-target-project",
                                        "label": "Target Project",
                                        "type": "URL",
                                        "projectId": "proj-target-page",
                                    }
                                ],
                            }
                        ],
                        "resources": [],
                    },
                    {
                        "id": "proj-target",
                        "projectPageId": "proj-target-page",
                        "title": "Target Project",
                        "summary": "Target summary from project page",
                        "domain": "Technology",
                        "category": ["application"],
                        "status": "Complete",
                        "phase": "Ship",
                        "startDate": "2026-01-01",
                        "thumbnail": {"relativePath": "Technology/Target/FolioAssets/target-thumb.png"},
                        "resources": [
                            {
                                "label": "Target Site",
                                "type": "website",
                                "url": "https://example.com/target",
                            },
                            {
                                "label": "Target Guide",
                                "type": "local-download",
                                "category": "download",
                                "url": "Technology/Target/FolioAssets/Target Guide.pdf",
                            },
                        ],
                        "collections": [],
                    },
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            parent_project = next(p for p in result["projects"] if p["id"] == "proj-parent")
            target_project = next(p for p in result["projects"] if p["id"] == "proj-target")
            related_collection = parent_project["collection"]["Related Projects"]
            linked_item = related_collection["items"][0]

            self.assertEqual(linked_item["type"], "url-link")
            self.assertEqual(linked_item["url"], target_project["href"])
            self.assertEqual(linked_item["thumbnail"], "target-thumb.png")
            self.assertEqual(linked_item["summary"], "Target summary from project page")

            inherited_labels = {resource["label"] for resource in linked_item["resources"]}
            self.assertIn("Target Site", inherited_labels)
            self.assertIn("Target Guide", inherited_labels)

            inherited_download = next(r for r in linked_item["resources"] if r["label"] == "Target Guide")
            self.assertEqual(
                inherited_download["url"],
                f"/projects/{target_project['folderName']}/Target Guide.pdf",
            )
            self.assertTrue((out_dir / target_project["folderName"] / "Target Guide.pdf").exists())
            self.assertTrue(
                (
                    out_dir
                    / parent_project["folderName"]
                    / "Related Projects"
                    / "item-target-project"
                    / "target-thumb.png"
                ).exists()
            )

    def test_fallback_builds_project_collections_from_relation_ids(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            assets_dir = temp_root / "Technology" / "Frontend" / "FolioAssets"
            assets_dir.mkdir(parents=True)
            (assets_dir / "frontend-thumb.png").write_bytes(b"frontend-thumb")
            (assets_dir / "proj-a-thumb.png").write_bytes(b"proj-a-thumb")
            (assets_dir / "proj-b-thumb.png").write_bytes(b"proj-b-thumb")

            collection_id = "collection-frontend"

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-front",
                        "projectPageId": "proj-front-page",
                        "title": "Frontend Collection",
                        "oneLiner": "Frontend versions",
                        "summary": "Owner summary",
                        "domain": "Technology",
                        "category": ["web"],
                        "status": "Complete",
                        "phase": "Maintained",
                        "startDate": "2024-01-01",
                        "thumbnail": {"relativePath": "Technology/Frontend/FolioAssets/frontend-thumb.png"},
                        "collections": [],
                        "collectionIds": [collection_id],
                        "resources": [],
                        "raw": {
                            "property_collections": [collection_id],
                            "property_as_an_item_in_collection": [],
                        },
                    },
                    {
                        "id": "proj-a",
                        "projectPageId": "proj-a-page",
                        "title": "ZSDynamics 1.0",
                        "summary": "Project A summary",
                        "domain": "Technology",
                        "category": ["web"],
                        "status": "Complete",
                        "phase": "Archived",
                        "startDate": "2023-01-01",
                        "thumbnail": {"relativePath": "Technology/Frontend/FolioAssets/proj-a-thumb.png"},
                        "collections": [],
                        "resources": [{"label": "Project A Site", "type": "visit", "url": "https://example.com/a"}],
                        "raw": {
                            "property_collections": [],
                            "property_as_an_item_in_collection": [collection_id],
                        },
                    },
                    {
                        "id": "proj-b",
                        "projectPageId": "proj-b-page",
                        "title": "Towardbetter.me",
                        "summary": "Project B summary",
                        "domain": "Technology",
                        "category": ["web"],
                        "status": "Complete",
                        "phase": "Archived",
                        "startDate": "2023-02-01",
                        "thumbnail": {"relativePath": "Technology/Frontend/FolioAssets/proj-b-thumb.png"},
                        "collections": [],
                        "resources": [{"label": "Project B Site", "type": "visit", "url": "https://example.com/b"}],
                        "raw": {
                            "property_collections": [],
                            "property_as_an_item_in_collection": [collection_id],
                        },
                    },
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            owner_project = next(p for p in result["projects"] if p["id"] == "proj-front")
            project_a = next(p for p in result["projects"] if p["id"] == "proj-a")
            self.assertIn("Frontend Collection", owner_project["collection"])

            collection = owner_project["collection"]["Frontend Collection"]
            self.assertEqual(collection["label"], "Frontend Collection")
            self.assertEqual(collection["summary"], "Frontend versions")

            items = collection["items"]
            self.assertEqual({item["id"] for item in items}, {"proj-a", "proj-b"})
            for item in items:
                self.assertEqual(item["type"], "url-link")
                self.assertTrue(item["url"].startswith("/projects/"))
                self.assertIn("thumbnail", item)
                self.assertIn("resources", item)

            item_a = next(item for item in items if item["id"] == "proj-a")
            self.assertEqual(item_a["url"], project_a["href"])
            self.assertEqual(item_a["summary"], "Project A summary")
            self.assertEqual(item_a["resource"]["label"], "Project A Site")

    def test_generated_assets_exclude_reused_and_preview_media(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            assets_dir = temp_root / "Technology" / "Demo" / "FolioAssets"
            assets_dir.mkdir(parents=True)

            media_files = {
                "thumbnail.png": b"thumb",
                "banner.png": b"banner",
                "hero.png": b"hero",
                "poster.png": b"poster",
                "icon.png": b"icon",
                "video-thumb.png": b"video-thumb",
                "spec-cover.png": b"spec-cover",
                "unique.png": b"unique",
                "explicit.png": b"explicit",
                "intro.mp4": b"intro-video",
            }
            for filename, content in media_files.items():
                (assets_dir / filename).write_bytes(content)

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-assets",
                        "title": "Asset Demo",
                        "summary": "Asset coverage",
                        "domain": "Technology",
                        "category": ["application"],
                        "status": "Complete",
                        "phase": "Build",
                        "startDate": "2026-02-14",
                        "thumbnail": {"relativePath": "Technology/Demo/FolioAssets/thumbnail.png"},
                        "resources": [
                            {
                                "label": "Spec",
                                "type": "local-download",
                                "category": "download",
                                "url": "Technology/Demo/FolioAssets/spec-cover.png",
                            }
                        ],
                        "collections": [
                            {
                                "name": "Showcase",
                                "items": [
                                    {
                                        "id": "video-item",
                                        "label": "Intro Video",
                                        "type": "video",
                                        "relativePath": "Technology/Demo/FolioAssets/intro.mp4",
                                        "thumbnail": {
                                            "relativePath": "Technology/Demo/FolioAssets/video-thumb.png"
                                        },
                                    },
                                    {
                                        "id": "asset-explicit",
                                        "label": "Explicit Asset",
                                        "type": "image",
                                        "relativePath": "Technology/Demo/FolioAssets/explicit.png",
                                    },
                                ],
                            }
                        ],
                        "assets": [
                            {
                                "id": "asset-thumb",
                                "label": "Project Thumbnail",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/thumbnail.png",
                            },
                            {
                                "id": "asset-banner",
                                "label": "Project Banner",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/banner.png",
                            },
                            {
                                "id": "asset-hero",
                                "label": "Project Hero",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/hero.png",
                            },
                            {
                                "id": "asset-poster",
                                "label": "Project Poster",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/poster.png",
                            },
                            {
                                "id": "asset-icon",
                                "label": "Project Icon",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/icon.png",
                            },
                            {
                                "id": "asset-video-thumb",
                                "label": "Video Thumbnail",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/video-thumb.png",
                            },
                            {
                                "id": "asset-download-cover",
                                "label": "Spec Cover",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/spec-cover.png",
                            },
                            {
                                "id": "asset-explicit",
                                "label": "Explicit Asset",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/explicit.png",
                            },
                            {
                                "id": "asset-unique",
                                "label": "Unique Asset",
                                "type": "image",
                                "relativePath": "Technology/Demo/FolioAssets/unique.png",
                                "oneLiner": "Standalone asset one-liner",
                                "resources": [
                                    {
                                        "label": "Asset Site",
                                        "type": "website",
                                        "url": "https://example.com/asset-unique",
                                    }
                                ],
                                "raw": {
                                    "property_summary": "Standalone asset summary from raw data",
                                },
                            },
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            self.assertEqual(len(result["projects"]), 1)
            project = result["projects"][0]

            # Project media roles are still assigned.
            self.assertEqual(project["images"]["thumbnail"], "thumbnail.png")
            self.assertEqual(project["images"]["banner"], "banner.png")
            self.assertEqual(project["images"]["hero"], "hero.png")
            self.assertEqual(project["images"]["poster"], "poster.png")
            self.assertEqual(project["images"]["icon"], "icon.png")

            # Explicit collection items remain intact.
            showcase = project["collection"]["Showcase"]
            showcase_ids = {item["id"] for item in showcase["items"]}
            self.assertIn("asset-explicit", showcase_ids)

            # Auto-generated assets now live at the top level and keep per-item metadata.
            self.assertNotIn("assets", project["collection"])
            generated_assets = project["assets"]
            generated_asset_ids = {item["id"] for item in generated_assets}
            self.assertEqual(generated_asset_ids, {"asset-unique"})
            generated_asset = generated_assets[0]
            self.assertEqual(generated_asset["summary"], "Standalone asset summary from raw data")
            self.assertEqual(generated_asset["oneLiner"], "Standalone asset one-liner")
            self.assertEqual(generated_asset["resource"]["label"], "Asset Site")
            self.assertEqual(generated_asset["resources"][0]["url"], "https://example.com/asset-unique")

    def test_project_dates_only_use_started_and_last_update_columns(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-dates",
                        "title": "Date Rules",
                        "startDate": "2001-01-01",
                        "lastUpdateDate": "2002-02-02",
                        "startedAt": "2026-02-01T12:00:00.000Z",
                        "lastUpdateAt": "2026-03-01T10:45:00.000Z",
                        "raw": {
                            "property_start_date": "1999-01-01",
                            "property_created_time": "1998-01-01T00:00:00.000Z",
                            "property_last_update_date": "1997-01-01",
                            "property_last_edited_time": "1996-01-01T00:00:00.000Z",
                        },
                    },
                    {
                        "id": "proj-dates-missing",
                        "title": "Date Missing",
                        "startDate": "2001-01-01",
                        "lastUpdateDate": "2002-02-02",
                        "raw": {
                            "property_start_date": "1999-01-01",
                            "property_last_update_date": "1997-01-01",
                        },
                    },
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            project_by_id = {project["id"]: project for project in result["projects"]}
            self.assertEqual(project_by_id["proj-dates"]["createdAt"], "2026-02-01T12:00:00.000Z")
            self.assertEqual(project_by_id["proj-dates"]["updatedAt"], "2026-03-01T10:45:00.000Z")
            self.assertIsNone(project_by_id["proj-dates-missing"]["createdAt"])
            self.assertIsNone(project_by_id["proj-dates-missing"]["updatedAt"])

    def test_collection_falls_back_to_assets_when_items_is_empty_list(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            pages_dir = temp_root / "Creative" / "Coloring Book"
            pages_dir.mkdir(parents=True)
            (pages_dir / "1_In The Beginning.PNG").write_bytes(b"page-image")

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-history",
                        "title": "History of Everything Coloring Book",
                        "collections": [
                            {
                                "name": "Pages",
                                "items": [],
                                "assets": [
                                    {
                                        "id": "page-1",
                                        "label": "1. In The Beginning",
                                        "type": "image",
                                        "relativePath": "Creative/Coloring Book/1_In The Beginning.PNG",
                                    }
                                ],
                            }
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            self.assertEqual(len(result["projects"]), 1)
            project = result["projects"][0]
            self.assertIn("Pages", project["collection"])
            pages = project["collection"]["Pages"]
            self.assertEqual(len(pages["items"]), 1)
            page_item = pages["items"][0]
            self.assertEqual(page_item["id"], "page-1")
            self.assertEqual(page_item["filePath"], "1_In The Beginning.PNG")

    def test_source_path_fallback_handles_collection_filename_mismatches(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            pages_dir = temp_root / "Creative" / "Coloring Book"
            pages_dir.mkdir(parents=True)
            (pages_dir / "23_Mesopotamia :: Indus Valley.PNG").write_bytes(b"mesopotamia")
            (pages_dir / "5_Earth Science.PNG").write_bytes(b"earth-science")

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-history-paths",
                        "title": "History Paths",
                        "collections": [
                            {
                                "name": "Pages",
                                "items": [],
                                "assets": [
                                    {
                                        "id": "page-mesopotamia",
                                        "label": "23_Mesopotamia // Indus Valley.PNG",
                                        "type": "image",
                                        "relativePath": "Creative/Coloring Book/23_Mesopotamia // Indus Valley.PNG",
                                    },
                                    {
                                        "id": "page-earth",
                                        "label": "5. Earth Science",
                                        "type": "image",
                                        "relativePath": "5_Earth Science.PNG",
                                    },
                                ],
                            }
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            project = result["projects"][0]
            pages = project["collection"]["Pages"]["items"]
            page_by_id = {item["id"]: item for item in pages}

            self.assertEqual(page_by_id["page-mesopotamia"]["filePath"], "23_Mesopotamia :: Indus Valley.PNG")
            self.assertEqual(page_by_id["page-earth"]["filePath"], "5_Earth Science.PNG")

    def test_svg_assets_are_preserved_not_rasterized(self) -> None:
        """SVG files should be copied as SVGs throughout the pipeline, never converted to .webp."""
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            assets_dir = temp_root / "Technology" / "SVG Project" / "FolioAssets"
            assets_dir.mkdir(parents=True)

            svg_content = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>'
            (assets_dir / "icon.svg").write_text(svg_content, encoding="utf-8")
            (assets_dir / "thumbnail.svg").write_text(svg_content, encoding="utf-8")
            (assets_dir / "banner.png").write_bytes(b"png-data")

            input_payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-svg",
                        "projectPageId": "proj-svg-page",
                        "title": "SVG Project",
                        "summary": "Has SVG assets",
                        "domain": "Technology",
                        "category": ["design"],
                        "status": "Complete",
                        "phase": "Build",
                        "startDate": "2026-03-01",
                        "thumbnail": {"relativePath": "Technology/SVG Project/FolioAssets/thumbnail.svg"},
                        "collections": [
                            {
                                "name": "Icons",
                                "items": [
                                    {
                                        "id": "item-svg",
                                        "label": "Icon",
                                        "type": "image",
                                        "relativePath": "Technology/SVG Project/FolioAssets/icon.svg",
                                    },
                                ],
                            }
                        ],
                        "resources": [],
                    },
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(input_payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            proj = result["projects"][0]
            folder = proj["folderName"]

            # Thumbnail should remain .svg (not renamed to .webp)
            self.assertEqual(proj["images"]["thumbnail"], "thumbnail.svg")
            self.assertTrue(proj["images"]["thumbnail"].endswith(".svg"))
            self.assertTrue((out_dir / folder / "thumbnail.svg").exists())

            # Collection item should keep its .svg extension
            collection_item = proj["collection"]["Icons"]["items"][0]
            self.assertEqual(collection_item["filePath"], "icon.svg")
            self.assertTrue(collection_item["filePath"].endswith(".svg"))

    def test_project_articles_normalize_to_internal_article_routes(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            manifest_path = temp_root / "articles.json"
            manifest_path.write_text(
                json.dumps(
                    [
                        {
                            "slug": "first-article",
                            "title": "First Article",
                            "summary": "One",
                            "publishedAt": "2026-03-10",
                            "sourceUrl": "https://github.com/ZSturman/Articles/blob/main/articles/first-article/index.md",
                            "href": "/articles/first-article",
                        },
                        {
                            "slug": "second-article",
                            "title": "Second Article",
                            "summary": "Two",
                            "publishedAt": "2026-03-09",
                            "sourceUrl": "https://github.com/ZSturman/Articles/blob/main/articles/second-article/index.md",
                            "href": "/articles/second-article",
                        },
                        {
                            "slug": "designing-a-notion-linear-sync-engine-that-could-actually-be-trusted",
                            "title": "Designing a Notion-Linear Sync Engine That Could Actually Be Trusted",
                            "summary": "Three",
                            "publishedAt": "2026-03-16",
                            "sourceUrl": "https://github.com/ZSturman/Articles/blob/main/designing-a-notion-linear-sync-engine-that-could-actually-be-trusted/index.md",
                            "href": "/articles/designing-a-notion-linear-sync-engine-that-could-actually-be-trusted",
                        },
                    ]
                ),
                encoding="utf-8",
            )

            payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-articles",
                        "title": "Article Project",
                        "summary": "Has article links",
                        "articles": [
                            "/first-article",
                            "second-article/index.md",
                            "https://github.com/ZSturman/Articles/blob/main/articles/first-article/index.md",
                            {
                                "url": "https://raw.githubusercontent.com/ZSturman/Articles/main/articles/second-article/index.md"
                            },
                            "/articles/designing-a-notion-linear-sync-engine-that-could-actually-be-trusted",
                            "https://github.com/ZSturman/Articles/blob/main/articles/Designing-a-Notion%E2%80%93Linear-Sync-Engine-That-Could-Actually-Be-Trusted.md",
                            "https://github.com/ZSturman/Articles/blob/main/articles/missing-article/index.md",
                            "https://github.com/ZSturman/Articles/blob/main/articles/first-article/index.md",
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
                articles_manifest_path=manifest_path,
            )

            self.assertEqual(len(result["projects"]), 1)
            project = result["projects"][0]
            self.assertEqual(
                project["articles"],
                [
                    {
                        "title": "First Article",
                        "slug": "first-article",
                        "href": "/articles/first-article",
                        "sourceUrl": "/first-article",
                    },
                    {
                        "title": "Second Article",
                        "slug": "second-article",
                        "href": "/articles/second-article",
                        "sourceUrl": "second-article/index.md",
                    },
                    {
                        "title": "Designing a Notion-Linear Sync Engine That Could Actually Be Trusted",
                        "slug": "designing-a-notion-linear-sync-engine-that-could-actually-be-trusted",
                        "href": "/articles/designing-a-notion-linear-sync-engine-that-could-actually-be-trusted",
                        "sourceUrl": "/articles/designing-a-notion-linear-sync-engine-that-could-actually-be-trusted",
                    },
                ],
            )
            self.assertTrue(
                any("missing from manifest" in warning for warning in result["warnings"])
            )

    def test_article_manifest_reverse_links_projects_without_explicit_articles(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            manifest_path = temp_root / "articles.json"
            manifest_path.write_text(
                json.dumps(
                    [
                        {
                            "slug": "wolf-article",
                            "title": "The Wolf Project Article",
                            "summary": "Linked from article manifest projectIds",
                            "sourceUrl": "https://github.com/ZSturman/Articles/blob/main/articles/wolf-article/index.md",
                            "href": "/articles/wolf-article",
                            "coverImage": "/articles/wolf-article/cover.png",
                            "projectIds": ["proj-wolf"],
                        }
                    ]
                ),
                encoding="utf-8",
            )

            payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-wolf",
                        "title": "The Wolf Project",
                        "summary": "Project summary",
                        "resources": [],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
                articles_manifest_path=manifest_path,
            )

            self.assertEqual(len(result["projects"]), 1)
            project = result["projects"][0]
            self.assertEqual(
                project["articles"],
                [
                    {
                        "title": "The Wolf Project Article",
                        "slug": "wolf-article",
                        "href": "/articles/wolf-article",
                        "sourceUrl": "https://github.com/ZSturman/Articles/blob/main/articles/wolf-article/index.md",
                        "coverImage": "/articles/wolf-article/cover.png",
                    }
                ],
            )

    def test_reverse_article_links_dedupe_against_explicit_project_articles(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            manifest_path = temp_root / "articles.json"
            manifest_path.write_text(
                json.dumps(
                    [
                        {
                            "slug": "first-article",
                            "title": "First Article",
                            "summary": "One",
                            "sourceUrl": "https://github.com/ZSturman/Articles/blob/main/articles/first-article/index.md",
                            "href": "/articles/first-article",
                            "coverImage": "/articles/first-article/cover.png",
                            "projectIds": ["proj-dedupe"],
                        }
                    ]
                ),
                encoding="utf-8",
            )

            payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-dedupe",
                        "title": "Deduped Project",
                        "summary": "Project summary",
                        "articles": ["/first-article"],
                        "resources": [],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
                articles_manifest_path=manifest_path,
            )

            project = result["projects"][0]
            self.assertEqual(len(project["articles"]), 1)
            self.assertEqual(project["articles"][0]["slug"], "first-article")
            self.assertEqual(project["articles"][0]["sourceUrl"], "/first-article")
            self.assertEqual(project["articles"][0]["coverImage"], "/articles/first-article/cover.png")

    def test_external_resource_favicons_are_cached_for_non_github_urls(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-favicon",
                        "title": "Favicon Project",
                        "summary": "Resource icon coverage",
                        "resources": [
                            {"label": "Website", "type": "website", "url": "https://example.com/docs"},
                            {"label": "Repo", "type": "github", "url": "https://github.com/ZSturman/example"},
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(payload), encoding="utf-8")

            def fake_urlopen(request, timeout=15):  # type: ignore[no-untyped-def]
                url = request.full_url if hasattr(request, "full_url") else str(request)
                if url == "https://example.com/docs":
                    return FakeUrlopenResponse(
                        b"<html><head><link rel='icon' href='/favicon-32x32.png'></head></html>",
                        url=url,
                        content_type="text/html; charset=utf-8",
                    )
                if url == "https://example.com/favicon-32x32.png":
                    return FakeUrlopenResponse(
                        b"png-bytes",
                        url=url,
                        content_type="image/png",
                    )
                raise AssertionError(f"Unexpected favicon fetch: {url}")

            self.urlopen_patcher.stop()
            try:
                with patch("projects_pipeline.urlopen", side_effect=fake_urlopen):
                    result = build_projects_from_json(
                        input_json_path=input_json,
                        temp_public_projects_root=out_dir,
                    )
            finally:
                self.urlopen_patcher.start()

            resources = result["projects"][0]["resources"]
            website = next(resource for resource in resources if resource["label"] == "Website")
            github = next(resource for resource in resources if resource["label"] == "Repo")

            self.assertEqual(website["iconUrl"], "/icons/favicons/example.com.png")
            self.assertNotIn("iconUrl", github)
            self.assertTrue((out_dir.parent / "icons" / "favicons" / "example.com.png").exists())

    def test_favicon_fetch_failures_do_not_block_project_build(self) -> None:
        with tempfile.TemporaryDirectory() as temp_root_str, tempfile.TemporaryDirectory() as out_str:
            temp_root = Path(temp_root_str)
            out_dir = Path(out_str)

            payload = {
                "config": {"root_path": str(temp_root)},
                "projects": [
                    {
                        "id": "proj-favicon-failure",
                        "title": "Favicon Failure",
                        "summary": "Should still build",
                        "resources": [
                            {"label": "Website", "type": "website", "url": "https://offline.example.com"},
                        ],
                    }
                ],
            }

            input_json = temp_root / "new_projects.json"
            input_json.write_text(json.dumps(payload), encoding="utf-8")

            result = build_projects_from_json(
                input_json_path=input_json,
                temp_public_projects_root=out_dir,
            )

            self.assertEqual(len(result["projects"]), 1)
            resource = result["projects"][0]["resources"][0]
            self.assertNotIn("iconUrl", resource)
            self.assertTrue(
                any("favicon" in warning.lower() for warning in result["warnings"])
            )


class TestMediaOptimizer(unittest.TestCase):
    """Test the media optimizer SVG handling."""

    def _import_media_optimizer(self):
        """Import a fresh media-optimizer module instance with its
        content-hash cache redirected to an isolated temp directory — the
        real module points at <repo>/tmp/media-optimizer-cache by default,
        which must never be touched by a test run."""
        import importlib.util
        spec = importlib.util.spec_from_file_location(
            "media_optimizer",
            str(Path(__file__).resolve().parent.parent / "lib" / "media-optimizer.py"),
        )
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        cache_dir = tempfile.mkdtemp(prefix="media-optimizer-cache-test-")
        self.addCleanup(shutil.rmtree, cache_dir, ignore_errors=True)
        mod._OPTIMIZER_CACHE_ROOT = Path(cache_dir)
        return mod

    def test_optimize_svg_full_creates_svg_variants(self) -> None:
        """optimize_svg_full should create -optimized.svg and -thumb.svg, not .webp."""
        mod = self._import_media_optimizer()

        with tempfile.TemporaryDirectory() as tmpdir:
            output_dir = Path(tmpdir)
            svg_content = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'
            src = output_dir / "icon.svg"
            src.write_text(svg_content, encoding="utf-8")

            results = mod.optimize_svg_full(src, output_dir)

            # Should produce SVG variants, not WebP
            self.assertEqual(results["optimized"], "icon-optimized.svg")
            self.assertEqual(results["thumbnail"], "icon-thumb.svg")
            self.assertEqual(results["original"], "icon.svg")

            # Files should exist on disk
            self.assertTrue((output_dir / "icon-optimized.svg").exists())
            self.assertTrue((output_dir / "icon-thumb.svg").exists())

            # Content should be preserved
            self.assertEqual(
                (output_dir / "icon-optimized.svg").read_text(encoding="utf-8"),
                svg_content,
            )

    def test_optimize_image_full_dispatches_svg_to_svg_handler(self) -> None:
        """optimize_image_full should detect .svg and use optimize_svg_full."""
        mod = self._import_media_optimizer()

        with tempfile.TemporaryDirectory() as tmpdir:
            output_dir = Path(tmpdir)
            svg_content = '<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'
            src = output_dir / "logo.svg"
            src.write_text(svg_content, encoding="utf-8")

            results = mod.optimize_image_full(src, output_dir)

            self.assertEqual(results["optimized"], "logo-optimized.svg")
            self.assertEqual(results["thumbnail"], "logo-thumb.svg")
            self.assertNotIn(".webp", results.get("optimized", ""))
            self.assertNotIn(".webp", results.get("thumbnail", ""))

    # -- Content-hash reprocessing cache (tmp/media-optimizer-cache) --
    #
    # folio-prebuild.py deletes and rebuilds public/projects/ from scratch on
    # every run, so these tests simulate that by writing byte-identical (or
    # deliberately different) source content into a *second*, unrelated
    # output directory rather than reusing the first — proving the cache
    # survives across exactly the kind of directory replacement the real
    # pipeline performs.

    def _make_test_png(self, path: Path, color: Tuple[int, int, int] = (10, 20, 30)) -> None:
        from PIL import Image

        Image.new("RGB", (32, 32), color=color).save(path, format="PNG")

    def test_unchanged_image_is_served_from_cache_without_reprocessing(self) -> None:
        mod = self._import_media_optimizer()

        with tempfile.TemporaryDirectory() as first_dir_str, tempfile.TemporaryDirectory() as second_dir_str:
            first_dir = Path(first_dir_str)
            second_dir = Path(second_dir_str)

            src1 = first_dir / "hero.png"
            self._make_test_png(src1)
            first_results = mod.optimize_image_full(src1, first_dir)
            self.assertIn("optimized", first_results)
            self.assertIn("thumbnail", first_results)
            self.assertIn("placeholder", first_results)

            # Byte-identical content, written into a brand new directory
            # (simulating folio-prebuild.py's wipe-and-recreate).
            src2 = second_dir / "hero.png"
            self._make_test_png(src2)

            with patch.object(mod, "optimize_image") as spy_optimize, patch.object(
                mod, "generate_blur_placeholder"
            ) as spy_placeholder:
                second_results = mod.optimize_image_full(src2, second_dir)

            spy_optimize.assert_not_called()
            spy_placeholder.assert_not_called()
            self.assertEqual(second_results["optimized"], first_results["optimized"])
            self.assertEqual(second_results["thumbnail"], first_results["thumbnail"])
            self.assertEqual(second_results["placeholder"], first_results["placeholder"])

            # The reused variant files must actually exist, with the exact
            # bytes generated on the first (real) run — not just a filename match.
            for variant in ("optimized", "thumbnail", "placeholder"):
                self.assertEqual(
                    (second_dir / second_results[variant]).read_bytes(),
                    (first_dir / first_results[variant]).read_bytes(),
                )

    def test_changed_image_content_forces_full_reprocessing(self) -> None:
        mod = self._import_media_optimizer()

        with tempfile.TemporaryDirectory() as first_dir_str, tempfile.TemporaryDirectory() as second_dir_str:
            first_dir = Path(first_dir_str)
            second_dir = Path(second_dir_str)

            src1 = first_dir / "hero.png"
            self._make_test_png(src1, color=(10, 20, 30))
            mod.optimize_image_full(src1, first_dir)

            # Different pixel content -> different sha256 -> must not hit the
            # first run's cache entry.
            src2 = second_dir / "hero.png"
            self._make_test_png(src2, color=(200, 100, 50))

            with patch.object(mod, "optimize_image", wraps=mod.optimize_image) as spy_optimize:
                mod.optimize_image_full(src2, second_dir)

            # optimize_image() is called twice per full run (once for the
            # -optimized variant, once for -thumb) — a non-zero call count
            # here means the cache was correctly bypassed.
            self.assertEqual(spy_optimize.call_count, 2)

    def test_no_media_cache_flag_forces_reprocessing_even_when_unchanged(self) -> None:
        mod = self._import_media_optimizer()
        mod._OPTIMIZER_CACHE_DISABLED = True

        with tempfile.TemporaryDirectory() as first_dir_str, tempfile.TemporaryDirectory() as second_dir_str:
            first_dir = Path(first_dir_str)
            second_dir = Path(second_dir_str)

            src1 = first_dir / "hero.png"
            self._make_test_png(src1)
            mod.optimize_image_full(src1, first_dir)

            src2 = second_dir / "hero.png"
            self._make_test_png(src2)

            with patch.object(mod, "optimize_image", wraps=mod.optimize_image) as spy_optimize:
                mod.optimize_image_full(src2, second_dir)

            self.assertEqual(spy_optimize.call_count, 2)

    def test_failed_video_optimization_is_never_cached(self) -> None:
        """A partial/failed result (e.g. ffmpeg unavailable) must never be
        cached — caching it would permanently freeze that failure even after
        the underlying cause (a missing tool, say) is fixed."""
        mod = self._import_media_optimizer()

        with tempfile.TemporaryDirectory() as first_dir_str, tempfile.TemporaryDirectory() as second_dir_str:
            first_dir = Path(first_dir_str)
            second_dir = Path(second_dir_str)

            src1 = first_dir / "clip.mp4"
            src1.write_bytes(b"not a real video, but content-addressable")
            src2 = second_dir / "clip.mp4"
            src2.write_bytes(b"not a real video, but content-addressable")

            with patch.object(mod, "optimize_video", return_value=False), patch.object(
                mod, "generate_video_thumbnail", return_value=False
            ), patch.object(mod, "generate_video_preview_frames", return_value=([], "ffmpeg unavailable")):
                first_results = mod.optimize_video_full(src1, first_dir)
                self.assertIn("issues", first_results)

                with patch.object(mod, "optimize_video", return_value=False) as spy_optimize:
                    second_results = mod.optimize_video_full(src2, second_dir)

            spy_optimize.assert_called_once()
            self.assertIn("issues", second_results)

    def test_corrupted_cache_entry_falls_back_to_reprocessing_instead_of_crashing(self) -> None:
        mod = self._import_media_optimizer()

        with tempfile.TemporaryDirectory() as first_dir_str, tempfile.TemporaryDirectory() as second_dir_str:
            first_dir = Path(first_dir_str)
            second_dir = Path(second_dir_str)

            src1 = first_dir / "hero.png"
            self._make_test_png(src1)
            first_results = mod.optimize_image_full(src1, first_dir)

            # Corrupt the cache by deleting one of the cached variant files
            # without touching manifest.json, simulating a partially-written
            # or externally-tampered cache entry.
            content_hash = mod._sha256_file(src1)
            cache_dir = mod._optimizer_cache_dir(content_hash, "image")
            manifest = json.loads((cache_dir / "manifest.json").read_text())
            cached_optimized_name = manifest["files"]["optimized"]["cached_name"]
            (cache_dir / cached_optimized_name).unlink()

            src2 = second_dir / "hero.png"
            self._make_test_png(src2)

            # Must not raise, and must still produce a complete, correct result.
            second_results = mod.optimize_image_full(src2, second_dir)
            self.assertIn("optimized", second_results)
            self.assertTrue((second_dir / second_results["optimized"]).exists())
            self.assertEqual(second_results["optimized"], first_results["optimized"])


if __name__ == "__main__":
    unittest.main()
