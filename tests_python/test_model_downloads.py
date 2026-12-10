"""3D collection downloads follow the catalog's holds, and offered STLs are printable millimetre files."""
from __future__ import annotations

import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG = {m["id"]: m for m in json.loads((ROOT / "tools/model-collection/models.json").read_text())["models"]}
PROJECT = json.loads((ROOT / "content/projects/3d-models-collection/project.json").read_text())
MODELS = ROOT / "content/projects/3d-models-collection/models"
ITEMS = {item["id"]: item for group in PROJECT["collection"].values() for item in group.get("items", [])}


def offered(page: dict) -> set[str]:
    held = set((page.get("download_hold") or {}).get("formats", []))
    return {f for f in page.get("downloads", []) if f not in held}


def download_formats(item: dict) -> dict[str, str]:
    out = {}
    for r in item.get("resources", []):
        if r.get("type") == "download":
            out["stl" if "STL" in r["label"] else "glb"] = r["url"].rsplit("/", 1)[-1]
    return out


def test_page_offers_exactly_the_unheld_downloads():
    for mid, model in CATALOG.items():
        if not model.get("page") or mid not in ITEMS:
            continue
        assert set(download_formats(ITEMS[mid])) == offered(model["page"]), mid


def test_pending_review_models_offer_no_downloads():
    for mid, model in CATALOG.items():
        if model.get("publication") == "preview-only-pending-review" and model.get("page"):
            assert not offered(model["page"]), f"{mid} is pending ownership review but offers downloads"


def test_held_models_say_so():
    for mid, model in CATALOG.items():
        page = model.get("page") or {}
        held = set((page.get("download_hold") or {}).get("formats", [])) & set(page.get("downloads", []))
        if held and mid in ITEMS:
            assert "withheld" in ITEMS[mid]["summary"] or "Not offered as a download" in ITEMS[mid]["summary"], mid


def stl_stats(path: Path) -> tuple[list[float], int]:
    data = path.read_bytes()
    count = struct.unpack("<I", data[80:84])[0]
    assert len(data) == 84 + 50 * count, f"{path.name} is not a binary STL"
    lo, hi = [float("inf")] * 3, [float("-inf")] * 3
    edges: dict[tuple, int] = {}
    for i in range(count):
        v = struct.unpack_from("<9f", data, 84 + 50 * i + 12)
        pts = [tuple(round(c, 4) for c in v[j:j + 3]) for j in (0, 3, 6)]
        for p in pts:
            lo = [min(a, b) for a, b in zip(lo, p)]
            hi = [max(a, b) for a, b in zip(hi, p)]
        for a, b in ((0, 1), (1, 2), (2, 0)):
            key = tuple(sorted((pts[a], pts[b])))
            edges[key] = edges.get(key, 0) + 1
    open_edges = sum(1 for n in edges.values() if n == 1)
    return [h - l for h, l in zip(hi, lo)], open_edges


def test_offered_stls_are_millimetre_scale_and_closed():
    for mid, item in ITEMS.items():
        name = download_formats(item).get("stl")
        if not name or not name.endswith(".stl"):
            continue
        extent, open_edges = stl_stats(MODELS / name)
        assert min(extent) > 0.1, f"{mid}: flat STL {extent}"
        assert max(extent) >= 10, f"{mid}: {extent} would print below 1 cm; scene units are probably metres"
        assert open_edges == 0, f"{mid}: {open_edges} open edges"


def test_every_offered_file_exists():
    for mid, item in ITEMS.items():
        for name in download_formats(item).values():
            assert (MODELS / name).is_file(), f"{mid}: missing {name}"
