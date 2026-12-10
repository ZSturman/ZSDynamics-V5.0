"""Link previews must name the published optimized image, not the ignored PNG."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "lib"))

from local_projects import publish_link_preview_images  # noqa: E402


def test_points_at_optimized_variant_and_leaves_others(tmp_path):
    previews = tmp_path / "projects" / "demo" / "previews"
    previews.mkdir(parents=True)
    (previews / "site-v1a2b3c4d-optimized.webp").write_bytes(b"webp")
    projects = [{
        "resources": [{"linkPreview": {"image": "/projects/demo/previews/site-v1a2b3c4d.png"}}],
        "assets": [{"thumbnail": "/projects/demo/previews/site-v1a2b3c4d.png"}],
        "collection": {"Sites": {"items": [
            {"linkPreview": {"image": "/projects/demo/previews/missing.png"}},
            {"linkPreview": {"image": "https://example.com/card.png"}},
        ]}},
    }]
    assert publish_link_preview_images(projects, tmp_path) == 2
    assert projects[0]["resources"][0]["linkPreview"]["image"] == "/projects/demo/previews/site-v1a2b3c4d-optimized.webp"
    assert projects[0]["assets"][0]["thumbnail"].endswith("-optimized.webp")
    items = projects[0]["collection"]["Sites"]["items"]
    assert items[0]["linkPreview"]["image"].endswith("missing.png")  # no variant: left for the validator
    assert items[1]["linkPreview"]["image"] == "https://example.com/card.png"
    assert publish_link_preview_images(projects, tmp_path) == 0
