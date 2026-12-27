#!/usr/bin/env python3
"""JSON-driven projects pipeline.

This module reads the n8n-exported `new_projects.json`, validates required fields,
normalizes data to the UI contract, copies referenced assets into a pre-build
`public/projects` directory, and returns JSON-serializable project objects.
"""

from __future__ import annotations

import base64
import json
import hashlib
import os
import posixpath
import re
import shutil
import subprocess
import tempfile
import unicodedata
from datetime import datetime
from html import unescape
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple
from urllib.error import URLError
from urllib.parse import quote, unquote, urljoin, urlparse
from urllib.request import Request, urlopen

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".tiff"}
IMAGE_EXTS_FULL = IMAGE_EXTS | {".svg", ".heic", ".avif"}
VIDEO_EXTS = {".mov", ".mp4", ".webm", ".mkv", ".avi", ".flv", ".ogv", ".wmv", ".mpg", ".mpeg"}
AUDIO_EXTS = {".mp3", ".wav", ".aac", ".ogg", ".m4a", ".flac", ".opus"}
MODEL_EXTS = {".glb", ".gltf", ".obj", ".fbx", ".stl", ".dae", ".3ds", ".ply"}
GAME_EXTS = {".html", ".htm", ".unityweb", ".wasm"}
TEXT_EXTS = {".md", ".markdown", ".txt", ".tex", ".csv", ".json", ".pdf"}

INTERNAL_LINK_TYPES = {"folio", "local-link"}
INTERNAL_LINK_PREFIX = "local-link:"
DOWNLOAD_RESOURCE_TYPES = {"local-download"}
DOWNLOAD_RESOURCE_CATEGORIES = {"download"}
PREVIEW_IMAGE_ROLES = {"thumbnail", "banner", "hero", "poster", "posterPortrait", "posterLandscape", "icon"}
EMBEDDABLE_RESOURCE_TYPES = {"website", "web", "blog", "folio"}
LINK_PREVIEW_ITEM_TYPES = {"url-link", "folio"}
HTML_TAG_ATTR_RE = re.compile(r"(?P<name>[\w:-]+)\s*=\s*(?P<quote>[\"'])(?P<value>.*?)(?P=quote)", re.DOTALL)
HTML_META_TAG_RE = re.compile(r"<meta\b(?P<attrs>[^>]+)>", re.IGNORECASE)
HTML_LINK_TAG_RE = re.compile(r"<link\b(?P<attrs>[^>]+)>", re.IGNORECASE)
HTML_TITLE_RE = re.compile(r"<title[^>]*>(?P<title>.*?)</title>", re.IGNORECASE | re.DOTALL)
README_MARKDOWN_LINK_RE = re.compile(r"(?P<prefix>!?\[[^\]]*\]\()(?P<target>[^)\n]+)(?P<suffix>\))")
README_HTML_ATTR_RE = re.compile(r'(?P<attr>\b(?:src|href)=)(?P<quote>["\'])(?P<target>[^"\']+)(?P=quote)')
FAVICON_EXT_BY_CONTENT_TYPE = {
    "image/x-icon": ".ico",
    "image/vnd.microsoft.icon": ".ico",
    "image/png": ".png",
    "image/svg+xml": ".svg",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
}
GITHUB_HOSTS = {"github.com", "www.github.com"}
MARKDOWN_FILE_EXTS = {".md", ".markdown", ".mdx"}
VIDEO_PREVIEW_FRAME_COUNT = 6
VIDEO_PREVIEW_INTERVAL_MS = 650

UUID_RE = re.compile(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")
SCHEME_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*://")
BARE_DOMAIN_RE = re.compile(
    r"^(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,63}(?::\d+)?(?:/[^\s]*)?$"
)
ARTICLE_REPO_PATH_RE = re.compile(
    r"^/(?P<owner>[^/]+)/(?P<repo>[^/]+)/blob/(?P<ref>[^/]+)/articles/(?P<slug>[^/]+)/index\.(?:md|markdown)$",
    re.IGNORECASE,
)
ARTICLE_RAW_PATH_RE = re.compile(
    r"^/(?P<owner>[^/]+)/(?P<repo>[^/]+)/(?P<ref>[^/]+)/articles/(?P<slug>[^/]+)/index\.(?:md|markdown)$",
    re.IGNORECASE,
)
ARTICLE_REPO_PATH_FILE_RE = re.compile(
    r"^/(?P<owner>[^/]+)/(?P<repo>[^/]+)/blob/(?P<ref>[^/]+)(?:/articles)?/(?P<filename>[^/]+)\.(?:md|markdown)$",
    re.IGNORECASE,
)
ARTICLE_RAW_PATH_FILE_RE = re.compile(
    r"^/(?P<owner>[^/]+)/(?P<repo>[^/]+)/(?P<ref>[^/]+)(?:/articles)?/(?P<filename>[^/]+)\.(?:md|markdown)$",
    re.IGNORECASE,
)
LINK_PREVIEW_CAPTURE_SCRIPT = Path(__file__).parent.parent / "scripts" / "capture-url-preview.mjs"
LINK_PREVIEW_CAPTURE_TIMEOUT_MS = 12000
NOTION_API_URL = "https://api.notion.com/v1"
# Keep this in step with the API version used by notion_projects_export.py.
NOTION_API_VERSION = "2022-06-28"

_FILENAME_SEARCH_CACHE: Dict[Tuple[str, str], Optional[Path]] = {}
_NOTION_ASSET_PAGE_CACHE: Dict[str, Optional[Dict[str, Any]]] = {}

# Per-run map of {Notion project page id: local directory root}, built once by
# configure_storage_project_roots() at the start of build_projects_from_json().
# Assets tagged storage="Project" resolve their relativePath against the root
# named here (their storageProjectId) instead of the shared root_path/workspace
# root. A module-level map (rather than threading a new parameter through the
# ~10 normalize_* functions that call resolve_source_path) mirrors the existing
# per-run caches below and keeps this an additive, low-risk change.
_STORAGE_PROJECT_ROOTS: Dict[str, Path] = {}


def determine_collection_item_type(raw_type: Optional[str], path_val: Optional[str]) -> str:
    """Return a canonical collection item type."""
    if raw_type and isinstance(raw_type, str):
        t = raw_type.strip().lower()

        if t == "url":
            return "url-link"
        if t in ("link", "local-link"):
            return "url-link"
        if t == "folio":
            return "folio"

        if t in {"image", "video", "3d-model", "3d", "game", "text", "audio", "url-link"}:
            return "3d-model" if t == "3d" else t

        if t != "file":
            if t.startswith("."):
                t = t[1:]

            if t in {ext.lstrip(".") for ext in IMAGE_EXTS_FULL}:
                return "image"
            if t in {ext.lstrip(".") for ext in VIDEO_EXTS}:
                return "video"
            if t in {ext.lstrip(".") for ext in AUDIO_EXTS}:
                return "audio"
            if t in {ext.lstrip(".") for ext in MODEL_EXTS}:
                return "3d-model"
            if t in {ext.lstrip(".") for ext in GAME_EXTS}:
                return "game"
            if t in {ext.lstrip(".") for ext in TEXT_EXTS}:
                return "text"

    if path_val and isinstance(path_val, str):
        if path_val.strip().startswith(("http://", "https://", "ftp://")):
            return "url-link"
        try:
            p = Path(unquote(path_val))
            ext = p.suffix.lower()
            if ext in IMAGE_EXTS_FULL:
                return "image"
            if ext in VIDEO_EXTS:
                return "video"
            if ext in AUDIO_EXTS:
                return "audio"
            if ext in MODEL_EXTS:
                return "3d-model"
            if ext in GAME_EXTS:
                return "game"
            if ext in TEXT_EXTS:
                return "text"
        except Exception:
            pass

    if path_val and isinstance(path_val, str):
        lower = path_val.lower()
        for extset, canonical in (
            (IMAGE_EXTS_FULL, "image"),
            (VIDEO_EXTS, "video"),
            (AUDIO_EXTS, "audio"),
            (MODEL_EXTS, "3d-model"),
            (GAME_EXTS, "game"),
            (TEXT_EXTS, "text"),
        ):
            for ext in extset:
                if ext in lower or ext.lstrip(".") in lower:
                    return canonical

    return "image"


def slugify(name: str) -> str:
    s = (name or "").strip().lower()
    s = re.sub(r"[^\w\s-]", "", s)
    s = re.sub(r"[\s-]+", "_", s).strip("_")
    return s or "untitled"


def normalize_article_slug(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value or "")
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    lowered = ascii_only.strip().lower().replace("_", "-")
    lowered = re.sub(r"[^a-z0-9\s/-]", "", lowered)
    lowered = re.sub(r"[\s/]+", "-", lowered)
    lowered = re.sub(r"-+", "-", lowered).strip("-")
    return lowered or "article"


def normalize_project_slug(value: str) -> str:
    normalized = unicodedata.normalize("NFKD", value or "")
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    lowered = ascii_only.strip().lower().replace("&", " and ")
    lowered = re.sub(r"[^a-z0-9\s-]", "", lowered)
    lowered = re.sub(r"[\s-]+", "-", lowered).strip("-")
    return lowered or "project"


def _register_project_alias(
    alias_to_project_id: Dict[str, str],
    alias: Any,
    project_id: str,
    *,
    normalize_slug_alias: bool = False,
) -> None:
    raw_alias = _as_str(alias)
    if not raw_alias:
        return

    candidates = {raw_alias, raw_alias.lower()}
    if normalize_slug_alias:
        candidates.add(normalize_project_slug(raw_alias))

    if raw_alias.startswith("/projects/"):
        project_slug = raw_alias[len("/projects/") :].split("/", 1)[0].split("?", 1)[0].split("#", 1)[0]
        if project_slug:
            candidates.add(project_slug)
            candidates.add(project_slug.lower())

    extracted_uuid = _extract_uuid(raw_alias)
    if extracted_uuid:
        candidates.add(extracted_uuid)
        candidates.add(extracted_uuid.replace("-", ""))

    for candidate in candidates:
        alias_to_project_id[candidate] = project_id


def make_project_folder_name(title: str, project_id: str) -> str:
    return f"{slugify(title)}_{project_id}"


def _build_project_slug_map(projects: Iterable[Dict[str, Any]]) -> Dict[str, str]:
    seen_counts: Dict[str, int] = {}
    project_slug_map: Dict[str, str] = {}

    for project in projects:
        project_id = _as_str(project.get("id"))
        if not project_id:
            continue

        title = _first_non_empty(project.get("title"), project.get("name"), project_id) or project_id
        base_slug = normalize_project_slug(title)
        seen_counts[base_slug] = seen_counts.get(base_slug, 0) + 1
        count = seen_counts[base_slug]
        project_slug_map[project_id] = base_slug if count == 1 else f"{base_slug}-{count}"

    return project_slug_map


def _build_project_href_map(project_slug_map: Dict[str, str]) -> Dict[str, str]:
    return {
        project_id: f"/projects/{project_slug}"
        for project_id, project_slug in project_slug_map.items()
    }


def extract_external_image_hostnames(projects: List[Dict[str, Any]]) -> Set[str]:
    hostnames: Set[str] = set()

    def maybe_add(url_val: Any) -> None:
        if not isinstance(url_val, str):
            return
        value = url_val.strip()
        if not value or value.startswith("/") or "://" not in value:
            return
        try:
            parsed = urlparse(value)
        except Exception:
            return
        if parsed.hostname:
            hostnames.add(parsed.hostname)

    def walk(value: Any) -> None:
        if isinstance(value, dict):
            for v in value.values():
                walk(v)
            return
        if isinstance(value, list):
            for v in value:
                walk(v)
            return
        maybe_add(value)

    for project in projects:
        walk(project)

    return hostnames


def _as_str(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, str):
        s = value.strip()
        return s or None
    return str(value)


def _first_non_empty(*vals: Any) -> Optional[str]:
    for val in vals:
        s = _as_str(val)
        if s:
            return s
    return None


def _normalize_text_list(value: Any) -> List[str]:
    if not value:
        return []
    if isinstance(value, list):
        out: List[str] = []
        for entry in value:
            s = _as_str(entry)
            if s:
                out.append(s)
        return out
    s = _as_str(value)
    return [s] if s else []


def _normalize_category(value: Any) -> Optional[str]:
    if isinstance(value, list):
        return _first_non_empty(*value)
    return _as_str(value)


def _normalize_url(raw_url: Any) -> Optional[str]:
    s = _as_str(raw_url)
    if not s:
        return None
    if s.startswith("/"):
        return s
    if SCHEME_RE.match(s):
        return s
    if BARE_DOMAIN_RE.match(s):
        return f"https://{s}"
    return s


def _load_articles_manifest(articles_manifest_path: Optional[Path]) -> Dict[str, Dict[str, Any]]:
    if not articles_manifest_path:
        default_path = Path(__file__).parent.parent / "public" / "articles" / "articles.json"
        articles_manifest_path = default_path

    if not articles_manifest_path.exists() or not articles_manifest_path.is_file():
        return {}

    try:
        payload = json.loads(articles_manifest_path.read_text(encoding="utf-8"))
    except Exception:
        return {}

    if not isinstance(payload, list):
        return {}

    manifest: Dict[str, Dict[str, Any]] = {}
    for item in payload:
        if not isinstance(item, dict):
            continue
        slug = _as_str(item.get("slug"))
        title = _as_str(item.get("title"))
        href = _as_str(item.get("href"))
        source_url = _as_str(item.get("sourceUrl"))
        if not slug or not title or not href or not source_url:
            continue
        article = {
            "slug": slug,
            "title": title,
            "href": href,
            "sourceUrl": source_url,
            "projectIds": _normalize_relation_ids(item.get("projectIds")),
        }
        cover_image = _as_str(item.get("coverImage"))
        if cover_image:
            article["coverImage"] = cover_image
        manifest[slug] = article
    return manifest


def _article_lookup_aliases(article: Dict[str, Any]) -> Set[str]:
    aliases: Set[str] = set()

    slug = _as_str(article.get("slug"))
    href = _as_str(article.get("href"))
    source_url = _as_str(article.get("sourceUrl"))

    for candidate in (slug, href, source_url):
        alias = _extract_article_slug(candidate)
        if alias:
            aliases.add(alias)

    if slug:
        aliases.add(normalize_article_slug(slug))
    if href:
        trimmed = href.strip()
        aliases.add(trimmed)
        aliases.add(trimmed.lstrip("/"))
    if source_url:
        aliases.add(source_url.strip())

    return aliases


def _extract_article_slug(raw_value: Any) -> Optional[str]:
    normalized = _normalize_url(raw_value) or _as_str(raw_value)
    if not normalized:
        return None

    normalized = normalized.strip()

    try:
        parsed = urlparse(normalized)
    except Exception:
        parsed = None

    if parsed and parsed.scheme:
        hostname = (parsed.hostname or "").lower()
        path = parsed.path or ""

        if hostname == "github.com":
            match = ARTICLE_REPO_PATH_RE.match(path)
            if match:
                return normalize_article_slug(match.group("slug"))
            match = ARTICLE_REPO_PATH_FILE_RE.match(path)
            if match:
                return normalize_article_slug(match.group("filename"))

        if hostname == "raw.githubusercontent.com":
            match = ARTICLE_RAW_PATH_RE.match(path)
            if match:
                return normalize_article_slug(match.group("slug"))
            match = ARTICLE_RAW_PATH_FILE_RE.match(path)
            if match:
                return normalize_article_slug(match.group("filename"))

        path_only = path
    else:
        path_only = normalized

    stripped = path_only.split("#", 1)[0].split("?", 1)[0].strip()
    if not stripped:
        return None

    parts = [part for part in stripped.strip("/").split("/") if part and part != "."]
    if not parts:
        return None

    if parts[0].lower() == "articles":
        parts = parts[1:]
        if not parts:
            return None

    last_part = parts[-1]
    lower_last_part = last_part.lower()
    if lower_last_part in {"index.md", "index.markdown"}:
        if len(parts) >= 2:
            return normalize_article_slug(parts[-2])
        return None

    if lower_last_part.endswith((".md", ".markdown")):
        return normalize_article_slug(Path(last_part).stem)

    return normalize_article_slug(last_part)

def _normalize_project_articles(
    source_articles: Any,
    *,
    articles_by_slug: Dict[str, Dict[str, Any]],
    warnings: List[str],
    project_id: str,
) -> List[Dict[str, Any]]:
    if not isinstance(source_articles, list):
        return []

    normalized_articles: List[Dict[str, Any]] = []
    seen_slugs: Set[str] = set()

    for idx, raw_article in enumerate(source_articles):
        if isinstance(raw_article, str):
            source_url = _normalize_url(raw_article) or _as_str(raw_article)
        elif isinstance(raw_article, dict):
            source_url = _normalize_url(raw_article.get("url") or raw_article.get("sourceUrl") or raw_article.get("href")) or _as_str(raw_article.get("slug"))
        else:
            source_url = None

        slug = _extract_article_slug(source_url)
        if not slug:
            warnings.append(f"Dropped unresolved project article in project {project_id} at index {idx}: {source_url}")
            continue

        article = articles_by_slug.get(slug)
        if not article:
            warnings.append(f"Dropped project article missing from manifest in project {project_id}: {source_url}")
            continue

        if slug in seen_slugs:
            continue
        seen_slugs.add(slug)

        normalized_articles.append(
            {
                "title": article["title"],
                "slug": article["slug"],
                "href": article["href"],
                "sourceUrl": source_url or article["sourceUrl"],
                **({"coverImage": article["coverImage"]} if _as_str(article.get("coverImage")) else {}),
            }
        )

    return normalized_articles


def _merge_project_articles(*article_groups: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    merged_articles: List[Dict[str, Any]] = []
    seen_slugs: Set[str] = set()

    for group in article_groups:
        for article in group:
            if not isinstance(article, dict):
                continue
            slug = _as_str(article.get("slug"))
            if not slug or slug in seen_slugs:
                continue
            seen_slugs.add(slug)
            merged_articles.append(article)

    return merged_articles


def _build_reverse_project_articles(
    articles_by_slug: Dict[str, Dict[str, Any]],
    *,
    alias_to_project_id: Dict[str, str],
) -> Dict[str, List[Dict[str, Any]]]:
    reverse_articles: Dict[str, List[Dict[str, Any]]] = {}

    for article in articles_by_slug.values():
        project_ids = _normalize_relation_ids(article.get("projectIds"))
        if not project_ids:
            continue

        for raw_project_id in project_ids:
            resolved_project_id = _resolve_internal_target(raw_project_id, alias_to_project_id)
            if not resolved_project_id:
                continue

            reverse_articles.setdefault(resolved_project_id, []).append(
                {
                    "title": article["title"],
                    "slug": article["slug"],
                    "href": article["href"],
                    "sourceUrl": article["sourceUrl"],
                    **({"coverImage": article["coverImage"]} if _as_str(article.get("coverImage")) else {}),
                }
            )

    return reverse_articles


def _get_nested(raw_obj: Dict[str, Any], key: str) -> Any:
    vals = raw_obj.get(key)
    if isinstance(vals, list):
        if not vals:
            return None
        first = vals[0]
        if isinstance(first, dict) and "start" in first:
            return first.get("start")
        return first
    return vals


def _extract_uuid(value: str) -> Optional[str]:
    if not value:
        return None
    match = UUID_RE.search(value)
    if not match:
        return None
    return match.group(0)


def _decode_file_uri(uri: str) -> Optional[Path]:
    try:
        parsed = urlparse(uri)
        return Path(unquote(parsed.path))
    except Exception:
        return None


def _extract_path_candidate(value: Any) -> Optional[str]:
    if isinstance(value, str):
        return value
    if not isinstance(value, dict):
        return None

    for key in ("relativePath", "path", "filePath", "filename", "url"):
        candidate = _as_str(value.get(key))
        if candidate:
            return candidate
    return None


def _extract_filename_candidate(value: Any) -> Optional[str]:
    if isinstance(value, str):
        p = Path(unquote(value))
        return p.name if p.name else None

    if not isinstance(value, dict):
        return None

    for key in ("filename", "fileName", "name"):
        candidate = _as_str(value.get(key))
        if candidate:
            p = Path(unquote(candidate))
            return p.name if p.name else None

    path_candidate = _extract_path_candidate(value)
    if path_candidate:
        p = Path(unquote(path_candidate))
        return p.name if p.name else None
    return None


def _asset_storage_extra_roots(path_value: Any) -> List[Path]:
    """Resolve extra candidate roots to try before ``root_path``.

    An Assets-DB record tagged ``storage: "Project"`` stores relativePath
    relative to its own storage project's local directory, not the shared
    workspace root_path. _STORAGE_PROJECT_ROOTS is populated once per run by
    configure_storage_project_roots(). Anything else (Workspace, Local
    (legacy), unset, or an unrecognized storage value) yields no extra roots
    and falls through to the existing root_path-only behavior unchanged.
    """
    if not isinstance(path_value, dict) or not _STORAGE_PROJECT_ROOTS:
        return []

    storage = _as_str(path_value.get("storage"))
    if not storage or storage.strip().casefold() != "project":
        return []

    storage_project_id = _as_str(path_value.get("storageProjectId"))
    if not storage_project_id:
        return []

    project_root = _STORAGE_PROJECT_ROOTS.get(storage_project_id)
    return [project_root] if project_root else []


def _build_source_candidates(path_value: Any, root_path: Path, extra_roots: Optional[List[Path]] = None) -> List[Path]:
    candidate = _extract_path_candidate(path_value)
    if not candidate:
        return []

    if isinstance(candidate, str) and candidate.startswith("file://"):
        decoded = _decode_file_uri(candidate)
        return [decoded] if decoded else []

    decoded_value = unquote(str(candidate))
    if decoded_value.startswith(("http://", "https://", "ftp://")):
        return []

    filename = _extract_filename_candidate(path_value)
    candidates: List[Path] = []
    candidate_values = [decoded_value]
    if " // " in decoded_value:
        candidate_values.append(decoded_value.replace(" // ", " :: "))

    # Notion's rich-text editor auto-converts straight quotes/apostrophes to
    # their curly Unicode equivalents. A path typed once in Notion and a
    # filesystem name typed separately (e.g. in a shell or a different app)
    # commonly disagree on this even when they mean the same file. Try both
    # directions so a single curly/straight mismatch doesn't read as a
    # genuinely missing source file.
    _SMART_QUOTE_PAIRS = (("’", "'"), ("‘", "'"), ("“", '"'), ("”", '"'))
    for smart, plain in _SMART_QUOTE_PAIRS:
        for value in list(candidate_values):
            if smart in value:
                candidate_values.append(value.replace(smart, plain))
            if plain in value:
                candidate_values.append(value.replace(plain, smart))
    candidate_values = list(dict.fromkeys(candidate_values))

    # Project-storage roots are tried first (most specific/authoritative),
    # then the shared root_path (workspace root / legacy shared root).
    roots_to_try = [*(extra_roots or []), root_path]

    def add_path(p: Path) -> None:
        if p not in candidates:
            candidates.append(p)

    for candidate_value in candidate_values:
        base_path = Path(candidate_value)
        if base_path.is_absolute():
            add_path(base_path)
            if filename and base_path.name != filename:
                add_path(base_path / filename)
            continue

        for root in roots_to_try:
            add_path(root / base_path)
        add_path(base_path)

        if filename and base_path.name != filename:
            for root in roots_to_try:
                add_path(root / base_path / filename)
            add_path(base_path / filename)

    return candidates


def _find_unique_file_by_name(root_path: Path, filename: str) -> Optional[Path]:
    if not filename:
        return None

    try:
        root_key = root_path.expanduser().resolve(strict=False).as_posix()
    except Exception:
        root_key = root_path.as_posix()

    cache_key = (root_key, filename)
    if cache_key in _FILENAME_SEARCH_CACHE:
        return _FILENAME_SEARCH_CACHE[cache_key]

    matches: List[Path] = []
    try:
        for match in root_path.rglob(filename):
            if not match.is_file():
                continue
            matches.append(match)
            if len(matches) > 1:
                break
    except Exception:
        _FILENAME_SEARCH_CACHE[cache_key] = None
        return None

    resolved = matches[0] if len(matches) == 1 else None
    _FILENAME_SEARCH_CACHE[cache_key] = resolved
    return resolved


def _resolve_source_path_fallback(path_value: Any, root_path: Path, extra_roots: Optional[List[Path]] = None) -> Optional[Path]:
    raw_candidate = _extract_path_candidate(path_value)
    if not raw_candidate:
        return None

    decoded_value = unquote(str(raw_candidate))
    if decoded_value.startswith(("http://", "https://", "ftp://", "file://")):
        return None

    parsed_path = Path(decoded_value)
    filename = _extract_filename_candidate(path_value)
    if not filename:
        return None

    # If we only got a bare filename (no folder), recover by unique filename
    # lookup, trying the most specific root (e.g. a Project-storage asset's
    # own project root) before the shared root_path.
    if len(parsed_path.parts) <= 1:
        for root in [*(extra_roots or []), root_path]:
            found = _find_unique_file_by_name(root, filename)
            if found:
                return found
        return None

    return None


def _notion_file_entries(value: Any) -> List[Dict[str, str]]:
    """Extract downloadable file entries from a Notion files property value."""
    if not isinstance(value, list):
        return []

    entries: List[Dict[str, str]] = []
    for item in value:
        if not isinstance(item, dict):
            continue

        name = _as_str(item.get("name")) or ""
        url = _as_str(item.get("url"))
        if not url:
            item_type = _as_str(item.get("type"))
            if item_type in {"file", "external"}:
                url = _as_str((item.get(item_type) or {}).get("url"))

        if url and url.startswith(("http://", "https://")):
            entries.append({"name": name, "url": url})

    return entries


def _notion_file_entries_from_page(page: Dict[str, Any]) -> List[Dict[str, str]]:
    """Return every file attached to a fetched Notion asset page."""
    properties = page.get("properties")
    if not isinstance(properties, dict):
        return []

    entries: List[Dict[str, str]] = []
    for property_value in properties.values():
        if not isinstance(property_value, dict) or property_value.get("type") != "files":
            continue
        entries.extend(_notion_file_entries(property_value.get("files")))
    return entries


def _notion_file_entries_from_exported_asset(asset_like: Any) -> List[Dict[str, str]]:
    """Read file URLs that were included in the previous Notion export.

    These URLs are deliberately a fallback: Notion-hosted file URLs expire, so
    callers should prefer re-fetching the page with the integration token.
    """
    if not isinstance(asset_like, dict):
        return []

    raw = asset_like.get("raw")
    if not isinstance(raw, dict):
        return []

    entries: List[Dict[str, str]] = []
    for key, value in raw.items():
        if key.startswith("property_"):
            entries.extend(_notion_file_entries(value))
    return entries


def _choose_notion_file_url(entries: List[Dict[str, str]], expected_filename: Optional[str]) -> Optional[str]:
    """Prefer the file whose Notion name matches the missing local filename."""
    if not entries:
        return None

    if expected_filename:
        expected = expected_filename.casefold()
        for entry in entries:
            if entry["name"].casefold() == expected:
                return entry["url"]

    return entries[0]["url"]


def _fetch_notion_asset_page(asset_id: str, api_key: str) -> Optional[Dict[str, Any]]:
    """Fetch an asset page so its short-lived Notion file URLs are refreshed."""
    if asset_id in _NOTION_ASSET_PAGE_CACHE:
        return _NOTION_ASSET_PAGE_CACHE[asset_id]

    request = Request(
        f"{NOTION_API_URL}/pages/{quote(asset_id, safe='')}",
        headers={
            "Authorization": f"Bearer {api_key}",
            "Notion-Version": NOTION_API_VERSION,
            "Accept": "application/json",
        },
    )
    try:
        with urlopen(request, timeout=20) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except Exception:
        _NOTION_ASSET_PAGE_CACHE[asset_id] = None
        return None

    result = payload if isinstance(payload, dict) else None
    _NOTION_ASSET_PAGE_CACHE[asset_id] = result
    return result


def _download_notion_file(url: str, destination: Path) -> bool:
    """Download a Notion file atomically without forwarding the API token."""
    if not url.startswith(("http://", "https://")):
        return False

    destination.parent.mkdir(parents=True, exist_ok=True)
    temp_name: Optional[str] = None
    try:
        # The returned Notion URL is a signed storage URL. Do not attach the
        # integration token to this second request, where it could be exposed.
        request = Request(url, headers={"Accept": "image/*,*/*;q=0.8"})
        with urlopen(request, timeout=60) as response:
            contents = response.read()

        if not contents:
            return False

        with tempfile.NamedTemporaryFile(dir=destination.parent, prefix=f".{destination.name}.", delete=False) as temp_file:
            temp_file.write(contents)
            temp_name = temp_file.name

        Path(temp_name).replace(destination)
        return True
    except Exception:
        return False
    finally:
        if temp_name:
            try:
                Path(temp_name).unlink(missing_ok=True)
            except Exception:
                pass


def _restore_missing_notion_asset(path_value: Any, candidates: List[Path]) -> Optional[Path]:
    """Restore a missing local asset from the corresponding Notion asset page."""
    if not candidates or not isinstance(path_value, dict):
        return None

    destination = candidates[0]
    if destination.exists() and destination.is_file():
        return destination

    expected_filename = _extract_filename_candidate(path_value)
    asset_id = _as_str(path_value.get("id"))
    api_key = os.environ.get("NOTION_API_KEY", "").strip()

    # Fetching the asset page with the integration token refreshes Notion's
    # expiring file URL. The previously exported URL is used only if the page
    # cannot be refreshed (for example, while working offline).
    entries: List[Dict[str, str]] = []
    if asset_id and api_key:
        page = _fetch_notion_asset_page(asset_id, api_key)
        if page:
            entries = _notion_file_entries_from_page(page)

    if not entries:
        entries = _notion_file_entries_from_exported_asset(path_value)

    source_url = _choose_notion_file_url(entries, expected_filename)
    if source_url and _download_notion_file(source_url, destination):
        print(f"Downloaded missing Notion asset to: {destination}")
        return destination

    return None


# Aggregate, per-run counters for how workspace-relative ("Workspace"/unset
# storage) assets actually resolved. A high redownload/missing rate with
# near-zero local hits is the clearest observable symptom of a misconfigured
# config.root_path — see _print_root_path_health_summary().
_ROOT_PATH_RESOLUTION_STATS = {"local": 0, "redownloaded": 0, "missing": 0}


def reset_root_path_resolution_stats() -> None:
    _ROOT_PATH_RESOLUTION_STATS["local"] = 0
    _ROOT_PATH_RESOLUTION_STATS["redownloaded"] = 0
    _ROOT_PATH_RESOLUTION_STATS["missing"] = 0


def resolve_source_path(path_value: Any, root_path: Path) -> Optional[Path]:
    extra_roots = _asset_storage_extra_roots(path_value)
    candidates = _build_source_candidates(path_value, root_path, extra_roots)
    if not candidates:
        return None

    # Only count assets that are actually root_path-relative (no per-project
    # storage root) toward root-path health — Project-storage assets resolve
    # against their own project's local directory and say nothing about
    # whether the shared root_path is correctly configured.
    track_root_path_health = not extra_roots

    for candidate in candidates:
        if candidate.exists() and candidate.is_file():
            if extra_roots and candidate.is_relative_to(extra_roots[0]):
                print(f"[asset] {candidate.name} -> storage=Project -> project-relative -> {candidate}")
            elif track_root_path_health:
                _ROOT_PATH_RESOLUTION_STATS["local"] += 1
            return candidate

    fallback = _resolve_source_path_fallback(path_value, root_path, extra_roots)
    if fallback and fallback.exists() and fallback.is_file():
        if track_root_path_health:
            _ROOT_PATH_RESOLUTION_STATS["local"] += 1
        return fallback

    restored = _restore_missing_notion_asset(path_value, candidates)
    if restored:
        if track_root_path_health:
            _ROOT_PATH_RESOLUTION_STATS["redownloaded"] += 1
        return restored

    if track_root_path_health:
        _ROOT_PATH_RESOLUTION_STATS["missing"] += 1
    if extra_roots:
        print(
            f"⚠️ Missing source file for Project-storage asset (storage project root: {extra_roots[0]}). "
            f"Tried: {', '.join(str(c) for c in candidates)}"
        )
    else:
        print(f"⚠️ Missing source file. Tried: {', '.join(str(c) for c in candidates)}")
    return candidates[0]


def _copy_file_if_exists(src: Optional[Path], dest_dir: Path, copied: List[str], warnings: List[str], context: str) -> Optional[str]:
    if src is None:
        return None
    if not src.exists() or not src.is_file():
        warnings.append(f"Missing file for {context}: {src}")
        return None

    dest_dir.mkdir(parents=True, exist_ok=True)
    # The site trims stored paths, so a name with edge whitespace (common in
    # Notion uploads) would never resolve. Publish it without that whitespace.
    dest = dest_dir / (src.name.strip() or src.name)
    shutil.copy2(src, dest)
    copied.append(str(dest))
    return dest.name


def _normalize_path_fingerprint(path: Path) -> str:
    try:
        normalized = path.expanduser().resolve(strict=False)
    except Exception:
        normalized = path
    return f"path:{normalized.as_posix()}"


def _asset_reference_fingerprint(value: Any, root_path: Path) -> Optional[str]:
    candidate = _extract_path_candidate(value)
    if not candidate:
        return None

    raw_candidate = str(candidate).strip()
    if not raw_candidate:
        return None

    if raw_candidate.startswith("file://"):
        decoded = _decode_file_uri(raw_candidate)
        if decoded:
            return _normalize_path_fingerprint(decoded)
        return None

    normalized_url = _normalize_url(raw_candidate)
    if normalized_url and normalized_url.startswith(("http://", "https://", "ftp://")):
        return f"url:{normalized_url}"

    candidates = _build_source_candidates(value, root_path, _asset_storage_extra_roots(value))
    if not candidates:
        return None

    return _normalize_path_fingerprint(candidates[0])


def _add_asset_reference_fingerprint(fingerprints: Set[str], value: Any, root_path: Path) -> None:
    fingerprint = _asset_reference_fingerprint(value, root_path)
    if fingerprint:
        fingerprints.add(fingerprint)


def _resolve_internal_target(value: Any, alias_to_project_id: Dict[str, str]) -> Optional[str]:
    raw = _as_str(value)
    if not raw:
        return None

    candidate = raw
    if candidate.startswith("/projects/"):
        remainder = candidate[len("/projects/") :]
        project_candidate = remainder.split("/", 1)[0]
        project_candidate = project_candidate.split("?", 1)[0].split("#", 1)[0]
        resolved = alias_to_project_id.get(project_candidate)
        if resolved:
            return resolved

    direct = alias_to_project_id.get(candidate) or alias_to_project_id.get(candidate.lower())
    if direct:
        return direct

    from_uuid = _extract_uuid(candidate)
    if from_uuid:
        resolved = alias_to_project_id.get(from_uuid)
        if resolved:
            return resolved

    normalized_slug = normalize_project_slug(candidate)
    resolved_by_slug = alias_to_project_id.get(normalized_slug)
    if resolved_by_slug:
        return resolved_by_slug

    return None


def _resource_looks_like_download(resource: Dict[str, Any]) -> bool:
    category = (_as_str(resource.get("category")) or "").lower()
    resource_type = (_as_str(resource.get("type")) or "").lower()
    if category in DOWNLOAD_RESOURCE_CATEGORIES:
        return True
    if resource_type in DOWNLOAD_RESOURCE_TYPES:
        return True
    return False


def _clean_html_text(value: Optional[str]) -> Optional[str]:
    if not isinstance(value, str):
        return None

    collapsed = re.sub(r"\s+", " ", unescape(value)).strip()
    return collapsed or None


def _parse_html_tag_attributes(attr_block: str) -> Dict[str, str]:
    attrs: Dict[str, str] = {}
    for match in HTML_TAG_ATTR_RE.finditer(attr_block):
        value = _clean_html_text(match.group("value"))
        if value is None:
            continue
        attrs[match.group("name").lower()] = value
    return attrs


def _sanitize_hostname_for_filename(hostname: str) -> str:
    return re.sub(r"[^a-z0-9.-]+", "-", hostname.lower()).strip("-") or "site"


def _normalize_preview_display_url(url: str) -> str:
    parsed = urlparse(url)
    hostname = (parsed.hostname or parsed.netloc or url).lower()
    if hostname.startswith("www."):
        hostname = hostname[4:]
    path = parsed.path.rstrip("/")
    if not path:
        return hostname
    return f"{hostname}{path}"


def _extract_fragment(target: str) -> Tuple[str, str]:
    if "#" not in target:
        return target, ""
    path_part, fragment = target.split("#", 1)
    return path_part, f"#{fragment}"


def _is_relative_target(target: str) -> bool:
    stripped = target.strip()
    if not stripped:
        return False
    if stripped.startswith(("#", "mailto:", "tel:", "data:")):
        return False
    if stripped.startswith("//"):
        return False
    return not SCHEME_RE.match(stripped)


def _strip_url_path_suffix(url: Optional[str], suffix: str) -> Optional[str]:
    normalized_url = _as_str(url)
    if not normalized_url:
        return None

    normalized_suffix = suffix.strip().lstrip("/")
    if not normalized_suffix:
        return normalized_url.rstrip("/")

    suffix_fragment = f"/{normalized_suffix}"
    if normalized_url.endswith(suffix_fragment):
        return normalized_url[: -len(suffix_fragment)].rstrip("/")

    if normalized_url.endswith(normalized_suffix):
        return normalized_url[: -len(normalized_suffix)].rstrip("/")

    return normalized_url.rstrip("/")


def _resolve_repo_relative_target(
    raw_target: str,
    *,
    html_url: str,
    raw_url: Optional[str],
    readme_path: str,
    use_raw_base: bool,
) -> Optional[str]:
    stripped = raw_target.strip()
    if not stripped:
        return None

    target, fragment = _extract_fragment(stripped)
    if not _is_relative_target(target):
        return None

    base_url = raw_url if use_raw_base and raw_url else html_url
    repo_root = _strip_url_path_suffix(raw_url if use_raw_base else html_url, readme_path)
    if not base_url:
        return None

    if target.startswith("/"):
        normalized_target = "/".join(
            quote(part, safe=":@~!$&'()*+,;=-._") for part in target.lstrip("/").split("/")
        )
        if repo_root:
            return f"{repo_root}/{normalized_target}{fragment}"
        return None

    resolved = urljoin(base_url, target)
    return f"{resolved}{fragment}"


def rewrite_github_readme_markdown(
    markdown: str,
    *,
    html_url: str,
    raw_url: Optional[str],
    readme_path: str,
) -> str:
    def replace_markdown_link(match: re.Match[str]) -> str:
        target = match.group("target").strip()
        # CommonMark allows a destination in angle brackets: [text](<docs/a file.md>).
        bracketed = re.fullmatch(r"<([^<>]*)>", target)
        if bracketed:
            target = bracketed.group(1).replace(" ", "%20")
        path = target.split("#", 1)[0].split("?", 1)[0]
        in_repo = posixpath.normpath(posixpath.join(posixpath.dirname(readme_path), path))
        if _is_relative_target(target) and not target.startswith("/") and in_repo.split("/")[0] == "..":
            # The target is outside the repository, so no public URL exists; keep the words.
            return match.group("prefix").lstrip("![").removesuffix("](")
        replacement = _resolve_repo_relative_target(
            target,
            html_url=html_url,
            raw_url=raw_url,
            readme_path=readme_path,
            use_raw_base=match.group("prefix").startswith("!["),
        )
        if not replacement:
            return match.group(0)
        return f"{match.group('prefix')}{replacement}{match.group('suffix')}"

    def replace_html_attr(match: re.Match[str]) -> str:
        replacement = _resolve_repo_relative_target(
            match.group("target"),
            html_url=html_url,
            raw_url=raw_url,
            readme_path=readme_path,
            use_raw_base=match.group("attr").lower().startswith("src"),
        )
        if not replacement:
            return match.group(0)
        return f"{match.group('attr')}{match.group('quote')}{replacement}{match.group('quote')}"

    rewritten = README_MARKDOWN_LINK_RE.sub(replace_markdown_link, markdown)
    rewritten = README_HTML_ATTR_RE.sub(replace_html_attr, rewritten)
    return rewritten


def _normalize_repo_relative_path(raw_path: str) -> str:
    normalized = posixpath.normpath(raw_path.strip().lstrip("/"))
    return "" if normalized == "." else normalized


def _is_likely_repo_directory_target(target: str) -> bool:
    path_part = target.split("?", 1)[0].split("#", 1)[0].rstrip("/")
    if not path_part:
        return False

    ext = Path(path_part).suffix.lower()
    if ext in MARKDOWN_FILE_EXTS:
        return False

    return ext == ""


def _extract_github_repo_ref(url: str, path_within_repo: str) -> Optional[str]:
    repo_root = _strip_url_path_suffix(url, path_within_repo)
    if not repo_root:
        return None
    marker = "/blob/"
    if marker not in repo_root:
        return None
    return repo_root.rsplit(marker, 1)[-1].lstrip("/")


def _to_github_path_url(base_url: str, path: str) -> str:
    ref = _extract_github_repo_ref(base_url, path)
    normalized_path = _normalize_repo_relative_path(path)
    if not ref or not normalized_path:
        return base_url

    suffix = "tree" if _is_likely_repo_directory_target(path) else "blob"
    path_fragment = "/".join(quote(part, safe=":@~!$&'()*+,;=-._") for part in normalized_path.split("/"))
    return base_url.replace(f"/blob/{ref}", f"/{suffix}/{ref}") + f"/{path_fragment}"


def _parse_github_repo_url(raw_url: Any) -> Optional[Tuple[str, str, str]]:
    normalized_url = _normalize_url(raw_url)
    if not normalized_url:
        return None

    try:
        parsed = urlparse(normalized_url)
    except Exception:
        return None

    hostname = (parsed.hostname or "").lower()
    if hostname not in GITHUB_HOSTS:
        return None

    parts = [part for part in parsed.path.split("/") if part]
    if len(parts) < 2:
        return None

    owner, repo = parts[0], parts[1].removesuffix(".git")
    if not owner or not repo:
        return None

    return owner, repo, f"https://github.com/{owner}/{repo}"


def _extract_project_repo_url(source: Dict[str, Any]) -> Optional[str]:
    preferred: List[str] = []
    fallback: List[str] = []

    for resource in source.get("resources") or []:
        if not isinstance(resource, dict):
            continue

        parsed = _parse_github_repo_url(resource.get("url"))
        if not parsed:
            continue

        _owner, _repo, repo_url = parsed
        label = (_as_str(resource.get("label")) or "").lower()
        resource_type = (_as_str(resource.get("type")) or "").lower()
        category = (_as_str(resource.get("category")) or "").lower()

        if resource_type == "github" or "repo" in label or "source" in label or category == "code":
            preferred.append(repo_url)
        else:
            fallback.append(repo_url)

    candidates = preferred or fallback
    return candidates[0] if candidates else None


def _decode_readme_content(payload: Dict[str, Any], repo_url: str) -> Optional[str]:
    content = payload.get("content")
    encoding = (_as_str(payload.get("encoding")) or "").lower()
    if isinstance(content, str) and encoding == "base64":
        try:
            return base64.b64decode(content, validate=False).decode("utf-8", errors="replace")
        except Exception:
            return None

    download_url = _as_str(payload.get("download_url"))
    if not download_url:
        return None

    try:
        body, _final_url, _content_type = _fetch_url_bytes(download_url, accept="text/plain,*/*;q=0.8")
    except Exception:
        return None

    try:
        return body.decode("utf-8", errors="replace")
    except Exception:
        return None


def _fetch_project_readme(
    repo_url: str,
    *,
    project_id: str,
    warnings: List[str],
) -> Tuple[Optional[Dict[str, str]], Optional[str]]:
    import os

    parsed_repo = _parse_github_repo_url(repo_url)
    if not parsed_repo:
        return None, None

    owner, repo, normalized_repo_url = parsed_repo
    api_url = f"https://api.github.com/repos/{owner}/{repo}/readme"

    github_token = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN")
    extra_headers: Dict[str, str] = {}
    if github_token:
        extra_headers["Authorization"] = f"Bearer {github_token}"

    try:
        body, _final_url, _content_type = _fetch_url_bytes(
            api_url, accept="application/vnd.github+json", extra_headers=extra_headers
        )
        payload = json.loads(body.decode("utf-8"))
    except Exception as exc:
        message = f"Unable to fetch README for project {project_id} ({normalized_repo_url}): {exc}"
        warnings.append(message)
        return None, message

    if not isinstance(payload, dict):
        message = f"Unable to fetch README for project {project_id} ({normalized_repo_url}): unexpected API response"
        warnings.append(message)
        return None, message

    html_url = _as_str(payload.get("html_url")) or normalized_repo_url
    raw_url = _as_str(payload.get("download_url"))
    readme_path = _as_str(payload.get("path")) or _as_str(payload.get("name")) or "README.md"
    markdown = _decode_readme_content(payload, normalized_repo_url)

    if not markdown or not markdown.strip():
        message = f"Unable to fetch README for project {project_id} ({normalized_repo_url}): README content was empty"
        warnings.append(message)
        return None, message

    rewritten = rewrite_github_readme_markdown(
        markdown,
        html_url=html_url,
        raw_url=raw_url,
        readme_path=readme_path,
    ).strip()
    if not rewritten:
        message = f"Unable to fetch README for project {project_id} ({normalized_repo_url}): README content was empty after normalization"
        warnings.append(message)
        return None, message

    return {
        "content": rewritten,
        "sourceUrl": html_url,
    }, None


def _predict_video_preview_frames(filename: str, count: int = VIDEO_PREVIEW_FRAME_COUNT) -> List[str]:
    stem = Path(filename).stem
    return [f"{stem}-preview-{index:02d}.jpg" for index in range(1, count + 1)]


def _cached_favicon_public_url(cache_root: Path, hostname: str) -> Optional[str]:
    safe_hostname = _sanitize_hostname_for_filename(hostname)
    existing = sorted(cache_root.glob(f"{safe_hostname}.*"))
    if not existing:
        return None
    return f"/icons/favicons/{existing[0].name}"


def _guess_favicon_extension(icon_url: str, content_type: str) -> str:
    normalized_content_type = (content_type or "").split(";", 1)[0].strip().lower()
    if normalized_content_type in FAVICON_EXT_BY_CONTENT_TYPE:
        return FAVICON_EXT_BY_CONTENT_TYPE[normalized_content_type]

    parsed = urlparse(icon_url)
    suffix = Path(unquote(parsed.path)).suffix.lower()
    if suffix in {".ico", ".png", ".svg", ".jpg", ".jpeg", ".gif", ".webp"}:
        return ".jpg" if suffix == ".jpeg" else suffix

    return ".ico"


def _fetch_url_bytes(
    url: str, *, accept: str, extra_headers: Optional[Dict[str, str]] = None
) -> Tuple[bytes, str, str]:
    headers: Dict[str, str] = {
        "User-Agent": "Mozilla/5.0 (compatible; portfolio-prebuild/1.0)",
        "Accept": accept,
    }
    if extra_headers:
        headers.update(extra_headers)
    request = Request(url, headers=headers)

    with urlopen(request, timeout=15) as response:
        body = response.read()
        final_url = getattr(response, "url", url) or url
        content_type = ""
        headers = getattr(response, "headers", None)
        if headers is not None:
            try:
                content_type = headers.get("Content-Type", "")
            except Exception:
                content_type = ""

    return body, final_url, content_type


def _extract_remote_html_metadata(url: str, warnings: List[str]) -> Dict[str, str]:
    try:
        html_body, final_url, content_type = _fetch_url_bytes(
            url,
            accept="text/html,application/xhtml+xml,*/*;q=0.8",
        )
    except Exception as exc:
        warnings.append(f"Unable to fetch project preview metadata for {url}: {exc}")
        return {}

    if not html_body:
        return {}

    charset_match = re.search(r"charset=([^\s;]+)", content_type, re.IGNORECASE)
    encoding = charset_match.group(1).strip('"\'') if charset_match else "utf-8"
    try:
        html = html_body.decode(encoding, errors="replace")
    except LookupError:
        html = html_body.decode("utf-8", errors="replace")

    meta_values: Dict[str, str] = {}
    for match in HTML_META_TAG_RE.finditer(html):
        attrs = _parse_html_tag_attributes(match.group("attrs"))
        key = (attrs.get("property") or attrs.get("name") or "").lower()
        content = attrs.get("content")
        if key and content and key not in meta_values:
            meta_values[key] = content

    title_match = HTML_TITLE_RE.search(html)
    image = meta_values.get("og:image") or meta_values.get("twitter:image")
    if image:
        image = urljoin(final_url, image)

    metadata: Dict[str, str] = {}
    title = meta_values.get("og:title") or meta_values.get("twitter:title") or _clean_html_text(title_match.group("title") if title_match else None)
    description = meta_values.get("og:description") or meta_values.get("twitter:description") or meta_values.get("description")
    site_name = meta_values.get("og:site_name") or meta_values.get("application-name")

    if title:
        metadata["title"] = title
    if description:
        metadata["description"] = description
    if site_name:
        metadata["siteName"] = site_name
    if image:
        metadata["image"] = image

    return metadata


def _build_generic_link_preview(url: str, warnings: List[str]) -> Dict[str, Any]:
    parsed = urlparse(url)
    hostname = (parsed.hostname or "").lower()
    metadata = _extract_remote_html_metadata(url, warnings)
    display_url = _normalize_preview_display_url(url)

    provider = hostname or "link"
    if provider.startswith("www."):
        provider = provider[4:]

    preview: Dict[str, Any] = {
        "provider": provider,
        "title": metadata.get("title") or metadata.get("siteName") or display_url,
        "siteName": metadata.get("siteName") or provider.replace(".", " ").title(),
        "hostname": hostname,
        "displayUrl": display_url,
    }
    if metadata.get("description"):
        preview["description"] = metadata["description"]
    if metadata.get("image"):
        preview["image"] = metadata["image"]
        preview["imageSource"] = "metadata"

    return preview


def _capture_link_preview_screenshot(url: str, output_path: Path, warnings: List[str]) -> Optional[Path]:
    if not LINK_PREVIEW_CAPTURE_SCRIPT.exists():
        warnings.append(f"Preview capture script is missing: {LINK_PREVIEW_CAPTURE_SCRIPT}")
        return None

    try:
        result = subprocess.run(
            [
                "node",
                str(LINK_PREVIEW_CAPTURE_SCRIPT),
                "--url",
                url,
                "--output",
                str(output_path),
                "--timeout-ms",
                str(LINK_PREVIEW_CAPTURE_TIMEOUT_MS),
            ],
            check=False,
            capture_output=True,
            text=True,
        )
    except FileNotFoundError as exc:
        warnings.append(f"Unable to run Node for preview capture on {url}: {exc}")
        return None
    except Exception as exc:
        warnings.append(f"Preview capture crashed for {url}: {exc}")
        return None

    if result.returncode != 0:
        message = (result.stderr or result.stdout or "preview capture failed").strip()
        warnings.append(f"Unable to capture preview screenshot for {url}: {message}")
        try:
            if output_path.exists():
                output_path.unlink()
        except Exception:
            pass
        return None

    if not output_path.exists() or not output_path.is_file():
        warnings.append(f"Preview capture produced no screenshot for {url}")
        return None

    return output_path


class ProjectLinkPreviewResolver:
    def __init__(
        self,
        *,
        project_folder_name: str,
        project_dest_dir: Path,
        warnings: List[str],
    ) -> None:
        self.project_folder_name = project_folder_name
        self.project_dest_dir = project_dest_dir
        self.warnings = warnings
        self._preview_by_url: Dict[str, Dict[str, Any]] = {}
        self._capture_attempted: Set[str] = set()

    def resolve(self, url: str, *, allow_capture: bool = True) -> Optional[Dict[str, Any]]:
        normalized_url = _normalize_url(url)
        if not normalized_url:
            return None

        parsed = urlparse(normalized_url)
        hostname = (parsed.hostname or "").lower()
        if parsed.scheme not in {"http", "https"} or not hostname:
            return None

        preview = self._preview_by_url.get(normalized_url)
        if preview is None:
            preview = _build_generic_link_preview(normalized_url, self.warnings)
            self._preview_by_url[normalized_url] = preview

        if allow_capture and normalized_url not in self._capture_attempted:
            self._capture_attempted.add(normalized_url)
            safe_hostname = _sanitize_hostname_for_filename(hostname)
            url_hash = hashlib.sha1(normalized_url.encode("utf-8")).hexdigest()[:12]
            preview_dir = self.project_dest_dir / "previews"
            preview_dir.mkdir(parents=True, exist_ok=True)
            output_path = preview_dir / f"{safe_hostname}-{url_hash}.png"

            if output_path.exists() and output_path.is_file():
                preview["image"] = f"/projects/{self.project_folder_name}/previews/{output_path.name}"
                preview["imageSource"] = "capture"
            else:
                captured_path = _capture_link_preview_screenshot(normalized_url, output_path, self.warnings)
                if captured_path:
                    preview["image"] = f"/projects/{self.project_folder_name}/previews/{captured_path.name}"
                    preview["imageSource"] = "capture"

        if preview.get("image") and preview.get("imageSource") != "capture":
            preview["imageSource"] = "metadata"

        return dict(preview)


def _extract_icon_urls_from_html(html: str, base_url: str) -> List[str]:
    icon_urls: List[str] = []
    seen: Set[str] = set()

    for match in HTML_LINK_TAG_RE.finditer(html):
        attrs = _parse_html_tag_attributes(match.group("attrs"))
        rel = (attrs.get("rel") or "").lower()
        href = attrs.get("href")
        if not href or "icon" not in rel:
            continue

        resolved_url = urljoin(base_url, href)
        if resolved_url in seen:
            continue
        seen.add(resolved_url)
        icon_urls.append(resolved_url)

    return icon_urls


def _resolve_favicon_public_url(url: str, cache_root: Path, warnings: List[str]) -> Optional[str]:
    parsed = urlparse(url)
    hostname = (parsed.hostname or "").lower()
    if not hostname or hostname in GITHUB_HOSTS:
        return None

    cached_public_url = _cached_favicon_public_url(cache_root, hostname)
    if cached_public_url:
        return cached_public_url

    icon_candidates: List[str] = []
    seen_candidates: Set[str] = set()

    def add_candidate(candidate: Optional[str]) -> None:
        if not candidate or candidate in seen_candidates:
            return
        seen_candidates.add(candidate)
        icon_candidates.append(candidate)

    try:
        html_body, final_url, _content_type = _fetch_url_bytes(
            url,
            accept="text/html,application/xhtml+xml,*/*;q=0.8",
        )
        decoded_html = html_body.decode("utf-8", errors="replace")
        for candidate in _extract_icon_urls_from_html(decoded_html, final_url):
            add_candidate(candidate)
        scheme = urlparse(final_url).scheme or parsed.scheme or "https"
    except Exception as exc:
        warnings.append(f"Unable to inspect favicon metadata for {url}: {exc}")
        scheme = parsed.scheme or "https"

    add_candidate(f"{scheme}://{hostname}/favicon.ico")
    if scheme != "https":
        add_candidate(f"https://{hostname}/favicon.ico")

    for icon_url in icon_candidates:
        try:
            icon_bytes, resolved_icon_url, content_type = _fetch_url_bytes(icon_url, accept="image/*,*/*;q=0.8")
        except Exception:
            continue

        if not icon_bytes:
            continue

        ext = _guess_favicon_extension(resolved_icon_url, content_type)
        safe_hostname = _sanitize_hostname_for_filename(hostname)
        cache_root.mkdir(parents=True, exist_ok=True)

        for existing_file in cache_root.glob(f"{safe_hostname}.*"):
            try:
                existing_file.unlink()
            except Exception:
                pass

        destination = cache_root / f"{safe_hostname}{ext}"
        destination.write_bytes(icon_bytes)
        return f"/icons/favicons/{destination.name}"

    warnings.append(f"Unable to fetch favicon for {hostname}")
    return None


def _iter_project_resource_dicts(project: Dict[str, Any]) -> Iterable[Dict[str, Any]]:
    for resource in project.get("resources") or []:
        if isinstance(resource, dict):
            yield resource

    for item in project.get("assets") or []:
        if not isinstance(item, dict):
            continue
        singular_resource = item.get("resource")
        if isinstance(singular_resource, dict):
            yield singular_resource
        for resource in item.get("resources") or []:
            if isinstance(resource, dict):
                yield resource

    collections = project.get("collection")
    if isinstance(collections, dict):
        for collection in collections.values():
            if isinstance(collection, dict):
                items = collection.get("items")
            elif isinstance(collection, list):
                items = collection
            else:
                items = None

            if not isinstance(items, list):
                continue

            for item in items:
                if not isinstance(item, dict):
                    continue
                singular_resource = item.get("resource")
                if isinstance(singular_resource, dict):
                    yield singular_resource
                for resource in item.get("resources") or []:
                    if isinstance(resource, dict):
                        yield resource

    for work_log in project.get("workLogs") or []:
        if not isinstance(work_log, dict):
            continue
        singular_resource = work_log.get("resource")
        if isinstance(singular_resource, dict):
            yield singular_resource
        for resource in work_log.get("resources") or []:
            if isinstance(resource, dict):
                yield resource


def _enrich_project_resource_icons(
    projects: List[Dict[str, Any]],
    *,
    cache_root: Path,
    warnings: List[str],
) -> None:
    resolved_icon_by_host: Dict[str, Optional[str]] = {}

    for project in projects:
        if not isinstance(project, dict):
            continue

        for resource in _iter_project_resource_dicts(project):
            normalized_url = _normalize_url(resource.get("url"))
            if not normalized_url:
                continue

            parsed = urlparse(normalized_url)
            hostname = (parsed.hostname or "").lower()
            if parsed.scheme not in {"http", "https"} or not hostname or hostname in GITHUB_HOSTS:
                continue

            if hostname not in resolved_icon_by_host:
                resolved_icon_by_host[hostname] = _resolve_favicon_public_url(normalized_url, cache_root, warnings)

            icon_url = resolved_icon_by_host.get(hostname)
            if icon_url:
                resource["iconUrl"] = icon_url


def _normalize_resource(
    resource: Dict[str, Any],
    *,
    root_path: Path,
    project_folder_name: str,
    project_dest_dir: Path,
    alias_to_project_id: Dict[str, str],
    project_href_map: Dict[str, str],
    link_preview_resolver: Optional[ProjectLinkPreviewResolver],
    copied: List[str],
    warnings: List[str],
    context: str,
) -> Optional[Dict[str, Any]]:
    raw_type = _as_str(resource.get("type"))
    raw_icon = _as_str(resource.get("icon"))
    raw_category = _as_str(resource.get("category"))
    label = _first_non_empty(resource.get("label"), resource.get("name"), "Resource") or "Resource"

    normalized_type = (raw_icon or raw_type or "website").strip()
    normalized_category = raw_category

    lowered_type = (raw_type or "").lower()
    lowered_category = (raw_category or "").lower()

    internal_link = lowered_type in INTERNAL_LINK_TYPES or lowered_category in INTERNAL_LINK_TYPES or lowered_type.startswith(INTERNAL_LINK_PREFIX)
    if internal_link:
        internal_raw = _as_str(resource.get("url"))
        if lowered_type.startswith(INTERNAL_LINK_PREFIX):
            internal_raw = raw_type.split(":", 1)[1] if raw_type and ":" in raw_type else internal_raw

        target_id = _resolve_internal_target(internal_raw, alias_to_project_id)
        if not target_id:
            warnings.append(f"Dropped unresolved internal resource in {context}: {internal_raw}")
            return None

        return {
            "type": "local-link",
            "label": label,
            "url": project_href_map.get(target_id, f"/projects/{target_id}"),
            **({"category": normalized_category} if normalized_category else {}),
        }

    if _resource_looks_like_download(resource):
        source_path = resolve_source_path(resource, root_path)
        filename = _copy_file_if_exists(
            source_path,
            project_dest_dir,
            copied,
            warnings,
            f"download resource ({context})",
        )
        if not filename:
            return None

        return {
            "type": normalized_type,
            "label": label,
            "url": f"/projects/{project_folder_name}/{filename}",
            "category": normalized_category or "download",
        }

    normalized_url = _normalize_url(resource.get("url"))
    if not normalized_url:
        warnings.append(f"Dropped resource missing URL in {context}: {label}")
        return None

    out = {
        "type": normalized_type,
        "label": label,
        "url": normalized_url,
    }
    if normalized_category:
        out["category"] = normalized_category

    if link_preview_resolver and normalized_type.lower() in EMBEDDABLE_RESOURCE_TYPES:
        preview = link_preview_resolver.resolve(normalized_url, allow_capture=True)
        if preview:
            out["linkPreview"] = preview

    return out


def _infer_project_image_roles(asset_like: Dict[str, Any]) -> List[str]:
    candidates = " ".join(
        filter(
            None,
            [
                _as_str(asset_like.get("type")),
                _as_str(asset_like.get("label")),
                _as_str(asset_like.get("name")),
                _as_str(asset_like.get("filename")),
                _as_str(asset_like.get("relativePath")),
                _as_str(asset_like.get("filePath")),
                _as_str(asset_like.get("path")),
                _as_str(asset_like.get("url")),
            ],
        )
    ).lower()

    if not candidates:
        return []

    roles: List[str] = []
    if "thumbnail" in candidates or "thumb" in candidates:
        roles.append("thumbnail")
    if "banner" in candidates:
        roles.append("banner")
    if "hero" in candidates:
        roles.append("hero")
    if "poster" in candidates:
        if "portrait" in candidates or "vertical" in candidates:
            roles.append("posterPortrait")
        elif "landscape" in candidates or "horizontal" in candidates:
            roles.append("posterLandscape")
        else:
            roles.append("poster")
    if "icon" in candidates or "logo" in candidates:
        roles.append("icon")

    return roles


def _normalize_item_type(item: Dict[str, Any]) -> str:
    raw_type = _as_str(item.get("type"))
    raw_obj = item.get("raw") if isinstance(item.get("raw"), dict) else {}
    path_val = _first_non_empty(
        item.get("relativePath"),
        item.get("filePath"),
        item.get("path"),
        item.get("filename"),
        item.get("url"),
        raw_obj.get("property_url"),
    )
    return determine_collection_item_type(raw_type, path_val)


def _normalize_relation_ids(value: Any) -> List[str]:
    if isinstance(value, list):
        out: List[str] = []
        for entry in value:
            s = _as_str(entry)
            if s:
                out.append(s)
        return out
    s = _as_str(value)
    return [s] if s else []


def _extract_work_log_timestamp(value: Any) -> Optional[str]:
    if isinstance(value, dict):
        return _first_non_empty(value.get("start"), value.get("date"), value.get("value"))
    return _as_str(value)


def _extract_started_last_update_dates(value: Any) -> Tuple[Optional[str], Optional[str]]:
    if isinstance(value, list):
        first = value[0] if value else None
        return _extract_started_last_update_dates(first)

    if isinstance(value, dict):
        return (
            _first_non_empty(value.get("start"), value.get("date"), value.get("value")),
            _first_non_empty(value.get("end")),
        )

    if isinstance(value, str):
        normalized = _as_str(value)
        return normalized, None

    return None, None


def _to_timestamp(value: Optional[str]) -> float:
    s = _as_str(value)
    if not s:
        return 0.0

    normalized = s
    if normalized.endswith("Z"):
        normalized = normalized[:-1] + "+00:00"

    try:
        return datetime.fromisoformat(normalized).timestamp()
    except Exception:
        pass

    try:
        return datetime.fromisoformat(normalized.split("T", 1)[0]).timestamp()
    except Exception:
        return 0.0


def _normalize_work_log(work_log: Dict[str, Any], fallback_timestamp: Optional[str], order_index: int) -> Dict[str, Any]:
    work_log_id = _first_non_empty(work_log.get("id"), work_log.get("name"), f"work-log-{order_index}") or f"work-log-{order_index}"
    title = _first_non_empty(work_log.get("entry"), work_log.get("name"), work_log_id) or work_log_id

    date_raw = work_log.get("dateRaw")
    start_time = _first_non_empty(
        _extract_work_log_timestamp(work_log.get("sessionStart")),
        _extract_work_log_timestamp(work_log.get("date")),
        _extract_work_log_timestamp(date_raw),
        fallback_timestamp,
    )
    end_time = _first_non_empty(
        _extract_work_log_timestamp(work_log.get("sessionEnd")),
        _extract_work_log_timestamp(date_raw.get("end")) if isinstance(date_raw, dict) else None,
        start_time,
    )

    out: Dict[str, Any] = {
        "id": work_log_id,
        "title": title,
        "entry": _as_str(work_log.get("entry")) or title,
        "url": _normalize_url(work_log.get("url")),
        "startTime": start_time,
        "endTime": end_time,
        "date": _as_str(work_log.get("date")) or start_time,
        "sessionType": _normalize_text_list(work_log.get("sessionType")),
        "whatHappened": _as_str(work_log.get("whatHappened")),
        "problems": _as_str(work_log.get("problems")),
        "nextStep": _as_str(work_log.get("nextStep")),
    }

    feel = work_log.get("feelGoodAboutWork")
    accomplished = work_log.get("accomplishedWhatYouWanted")
    if isinstance(feel, (int, float)):
        out["feelGoodAboutWork"] = float(feel)
    if isinstance(accomplished, (int, float)):
        out["accomplishedWhatYouWanted"] = float(accomplished)

    start_ts = _to_timestamp(start_time)
    end_ts = _to_timestamp(end_time)
    if start_ts and end_ts and end_ts >= start_ts:
        out["durationMinutes"] = int(round((end_ts - start_ts) / 60.0))

    return out


def _dedupe_resources(resources: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen: Set[Tuple[str, str, str, str]] = set()
    out: List[Dict[str, Any]] = []
    for resource in resources:
        if not isinstance(resource, dict):
            continue
        key = (
            (_as_str(resource.get("type")) or "").lower(),
            _as_str(resource.get("label")) or "",
            _as_str(resource.get("url")) or "",
            (_as_str(resource.get("category")) or "").lower(),
        )
        if key in seen:
            continue
        seen.add(key)
        out.append(resource)
    return out


def _pick_source_project_thumbnail_asset(source_project: Dict[str, Any]) -> Any:
    explicit_thumbnail = source_project.get("thumbnail")
    if explicit_thumbnail:
        return explicit_thumbnail

    assets = source_project.get("assets")
    if not isinstance(assets, list):
        return None

    for asset in assets:
        if not isinstance(asset, dict):
            continue
        if "thumbnail" in _infer_project_image_roles(asset):
            return asset

    return None


def _resolve_collection_item_target_project_id(
    item: Dict[str, Any],
    *,
    item_url: Optional[str],
    alias_to_project_id: Dict[str, str],
    current_project_id: Optional[str],
) -> Optional[str]:
    raw_item = item.get("raw") if isinstance(item.get("raw"), dict) else {}

    explicit_candidates: List[Any] = [
        item_url,
        item.get("url"),
        item.get("projectReferenceId"),
        item.get("projectId"),
        item.get("projectSlug"),
        raw_item.get("property_url"),
        raw_item.get("property_project_page"),
        raw_item.get("property_project_page_id"),
    ]

    for candidate in explicit_candidates:
        resolved = _resolve_internal_target(candidate, alias_to_project_id)
        if resolved and resolved != current_project_id:
            return resolved

    has_explicit_reference = any(_as_str(candidate) for candidate in explicit_candidates)
    if has_explicit_reference:
        return None

    relation_candidates: List[str] = []
    relation_candidates.extend(_normalize_relation_ids(item.get("projectIds")))
    relation_candidates.extend(_normalize_relation_ids(raw_item.get("property_projects")))
    relation_candidates.extend(_normalize_relation_ids(raw_item.get("property_project")))
    relation_candidates.extend(_normalize_relation_ids(raw_item.get("property_project_id")))

    for candidate in relation_candidates:
        resolved = _resolve_internal_target(candidate, alias_to_project_id)
        if resolved and resolved != current_project_id:
            return resolved

    return None


def _normalize_source_project_resources(
    source_project: Dict[str, Any],
    *,
    root_path: Path,
    public_projects_root: Path,
    alias_to_project_id: Dict[str, str],
    project_href_map: Dict[str, str],
    copied: List[str],
    warnings: List[str],
    context: str,
) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    source_resources = source_project.get("resources")
    if not isinstance(source_resources, list):
        return out

    source_project_id = _as_str(source_project.get("id")) or "unknown-project"
    source_project_title = _first_non_empty(source_project.get("title"), source_project.get("name"), source_project_id) or source_project_id
    source_project_folder_name = make_project_folder_name(source_project_title, source_project_id)
    source_project_dest_dir = public_projects_root / source_project_folder_name
    link_preview_resolver = ProjectLinkPreviewResolver(
        project_folder_name=source_project_folder_name,
        project_dest_dir=source_project_dest_dir,
        warnings=warnings,
    )

    for resource in source_resources:
        if not isinstance(resource, dict):
            continue
        normalized = _normalize_resource(
            resource,
            root_path=root_path,
            project_folder_name=source_project_folder_name,
            project_dest_dir=source_project_dest_dir,
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            link_preview_resolver=link_preview_resolver,
            copied=copied,
            warnings=warnings,
            context=context,
        )
        if normalized:
            out.append(normalized)

    return _dedupe_resources(out)


def _extract_source_collection_ids(source: Dict[str, Any]) -> List[str]:
    explicit = _normalize_relation_ids(source.get("collectionIds"))
    if explicit:
        return explicit

    raw_obj = source.get("raw") if isinstance(source.get("raw"), dict) else {}
    return _normalize_relation_ids(raw_obj.get("property_collections"))


def _collection_fallback_label(source: Dict[str, Any], collection_id: str, index: int) -> str:
    if (collection_name := _first_non_empty(source.get("title"), source.get("name"))):
        return collection_name if index == 0 else f"{collection_name} {index + 1}"
    return f"Collection {index + 1} ({collection_id})"


def _normalize_collection_item(
    item: Dict[str, Any],
    *,
    root_path: Path,
    current_project_id: str,
    project_folder_name: str,
    project_dest_dir: Path,
    collection_name: str,
    alias_to_project_id: Dict[str, str],
    project_href_map: Dict[str, str],
    source_projects_by_id: Dict[str, Dict[str, Any]],
    link_preview_resolver: ProjectLinkPreviewResolver,
    copied: List[str],
    warnings: List[str],
    order_index: int,
) -> Dict[str, Any]:
    item_id = _first_non_empty(item.get("id"), item.get("name"), item.get("label"))
    if item_id:
        normalized_item_id = item_id
    else:
        normalized_item_id = slugify(f"item-{order_index}")

    label = _first_non_empty(item.get("label"), item.get("name"), normalized_item_id) or normalized_item_id
    raw_item = item.get("raw") if isinstance(item.get("raw"), dict) else {}
    order_value = item.get("order")
    if not isinstance(order_value, (int, float)):
        order_value = raw_item.get("property_project_order")
    if isinstance(order_value, (int, float)):
        order = int(order_value)
    else:
        order = order_index

    item_type = _normalize_item_type(item)

    item_dir = project_dest_dir / collection_name / normalized_item_id

    file_source = resolve_source_path(item, root_path)
    copied_file_name = _copy_file_if_exists(
        file_source,
        item_dir,
        copied,
        warnings,
        f"collection item file ({collection_name}/{normalized_item_id})",
    )

    thumbnail_source = resolve_source_path(item.get("thumbnail"), root_path)
    copied_thumbnail = _copy_file_if_exists(
        thumbnail_source,
        item_dir,
        copied,
        warnings,
        f"collection item thumbnail ({collection_name}/{normalized_item_id})",
    )

    normalized_resources: List[Dict[str, Any]] = []
    for r in item.get("resources") or []:
        if not isinstance(r, dict):
            continue
        normalized = _normalize_resource(
            r,
            root_path=root_path,
            project_folder_name=project_folder_name,
            project_dest_dir=project_dest_dir,
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            link_preview_resolver=link_preview_resolver,
            copied=copied,
            warnings=warnings,
            context=f"collection item {collection_name}/{normalized_item_id}",
        )
        if normalized:
            normalized_resources.append(normalized)

    singular_resource = None
    if isinstance(item.get("resource"), dict):
        singular_resource = _normalize_resource(
            item["resource"],
            root_path=root_path,
            project_folder_name=project_folder_name,
            project_dest_dir=project_dest_dir,
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            link_preview_resolver=link_preview_resolver,
            copied=copied,
            warnings=warnings,
            context=f"collection item {collection_name}/{normalized_item_id}",
        )
    if singular_resource:
        normalized_resources.insert(0, singular_resource)

    out: Dict[str, Any] = {
        "id": normalized_item_id,
        "label": label,
        "order": order,
        "type": item_type,
    }

    summary = _as_str(item.get("summary")) or _as_str(raw_item.get("property_summary"))
    if summary:
        out["summary"] = summary

    one_liner = _as_str(item.get("oneLiner")) or _as_str(raw_item.get("property_one_liner"))
    if one_liner:
        out["oneLiner"] = one_liner

    if copied_file_name:
        out["filePath"] = copied_file_name
        if item_type == "video":
            out["previewFrames"] = _predict_video_preview_frames(copied_file_name)
            out["previewIntervalMs"] = VIDEO_PREVIEW_INTERVAL_MS

    if copied_thumbnail:
        out["thumbnail"] = copied_thumbnail
    elif item_type == "video" and not copied_file_name:
        warnings.append(f"\u26a0\ufe0f Video item '{label}' in collection '{collection_name}' is missing a thumbnail")

    item_url = _normalize_url(_first_non_empty(item.get("url"), raw_item.get("property_url")))
    target_id = None
    if item_type in {"url-link", "folio"}:
        target_id = _resolve_collection_item_target_project_id(
            item,
            item_url=item_url,
            alias_to_project_id=alias_to_project_id,
            current_project_id=current_project_id,
        )
        if target_id:
            out["url"] = project_href_map.get(target_id, f"/projects/{target_id}")
            out["type"] = "url-link"
        elif item_url:
            out["url"] = item_url

    source_target_project = source_projects_by_id.get(target_id) if target_id else None

    if source_target_project and not copied_thumbnail:
        source_thumbnail = _pick_source_project_thumbnail_asset(source_target_project)
        fallback_thumbnail = _copy_file_if_exists(
            resolve_source_path(source_thumbnail, root_path),
            item_dir,
            copied,
            warnings,
            f"collection item thumbnail ({collection_name}/{normalized_item_id}) from project {target_id}",
        )
        if fallback_thumbnail:
            out["thumbnail"] = fallback_thumbnail

    if item_type in LINK_PREVIEW_ITEM_TYPES and item_url and not target_id:
        preview = link_preview_resolver.resolve(item_url, allow_capture=not bool(copied_thumbnail))
        if preview:
            out["linkPreview"] = preview
            if not copied_thumbnail and preview.get("image") and preview.get("imageSource") == "capture":
                out["thumbnail"] = preview["image"]

    if source_target_project:
        inherited_resources = _normalize_source_project_resources(
            source_target_project,
            root_path=root_path,
            public_projects_root=project_dest_dir.parent,
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            copied=copied,
            warnings=warnings,
            context=f"collection item {collection_name}/{normalized_item_id} via project {target_id}",
        )
        if inherited_resources:
            normalized_resources = _dedupe_resources(inherited_resources + normalized_resources)

        if "summary" not in out:
            inherited_summary = _as_str(source_target_project.get("summary"))
            if inherited_summary:
                out["summary"] = inherited_summary

    if normalized_resources:
        deduped_resources = _dedupe_resources(normalized_resources)
        out["resources"] = deduped_resources
        out["resource"] = deduped_resources[0]

    return out


def _normalize_collection(
    collection: Dict[str, Any],
    *,
    root_path: Path,
    current_project_id: str,
    project_folder_name: str,
    project_dest_dir: Path,
    alias_to_project_id: Dict[str, str],
    project_href_map: Dict[str, str],
    source_projects_by_id: Dict[str, Dict[str, Any]],
    link_preview_resolver: ProjectLinkPreviewResolver,
    copied: List[str],
    warnings: List[str],
) -> Tuple[str, Dict[str, Any]]:
    collection_name = _first_non_empty(collection.get("name"), collection.get("label"), "Collection") or "Collection"
    label = _first_non_empty(collection.get("label"), collection_name) or collection_name
    collection_dest_dir = project_dest_dir / collection_name

    out: Dict[str, Any] = {
        "label": label,
        "summary": _first_non_empty(collection.get("summary"), collection.get("oneLiner")) or "",
        "images": {},
        "items": [],
    }

    description = _as_str(collection.get("description"))
    if description:
        out["description"] = description

    collection_thumbnail_source = resolve_source_path(collection.get("thumbnail"), root_path)
    collection_thumbnail = _copy_file_if_exists(
        collection_thumbnail_source,
        collection_dest_dir,
        copied,
        warnings,
        f"collection thumbnail ({collection_name})",
    )
    if collection_thumbnail:
        out["images"]["thumbnail"] = collection_thumbnail
    else:
        warnings.append(f"\u26a0\ufe0f Collection '{collection_name}' is missing a thumbnail")

    collection_hero_source = resolve_source_path(collection.get("hero"), root_path)
    collection_hero = _copy_file_if_exists(
        collection_hero_source,
        collection_dest_dir,
        copied,
        warnings,
        f"collection hero ({collection_name})",
    )
    if collection_hero:
        out["images"]["hero"] = collection_hero

    items_raw = collection.get("items")
    assets_raw = collection.get("assets")

    if isinstance(items_raw, list) and items_raw:
        collection_items = items_raw
    elif isinstance(assets_raw, list):
        collection_items = assets_raw
    else:
        collection_items = []

    if isinstance(collection_items, list):
        for idx, item in enumerate(collection_items):
            if not isinstance(item, dict):
                continue
            normalized_item = _normalize_collection_item(
                item,
                root_path=root_path,
                current_project_id=current_project_id,
                project_folder_name=project_folder_name,
                project_dest_dir=project_dest_dir,
                collection_name=collection_name,
                alias_to_project_id=alias_to_project_id,
                project_href_map=project_href_map,
                source_projects_by_id=source_projects_by_id,
                link_preview_resolver=link_preview_resolver,
                copied=copied,
                warnings=warnings,
                order_index=idx,
            )
            out["items"].append(normalized_item)

    return collection_name, out


def _collect_used_asset_fingerprints(
    source: Dict[str, Any],
    *,
    root_path: Path,
    image_candidates: Dict[str, Any],
) -> Set[str]:
    used_asset_fingerprints: Set[str] = set()

    for role in PREVIEW_IMAGE_ROLES:
        _add_asset_reference_fingerprint(used_asset_fingerprints, source.get(role), root_path)

    for role, asset_like in image_candidates.items():
        if role in PREVIEW_IMAGE_ROLES:
            _add_asset_reference_fingerprint(used_asset_fingerprints, asset_like, root_path)

    for resource in source.get("resources") or []:
        if isinstance(resource, dict) and _resource_looks_like_download(resource):
            _add_asset_reference_fingerprint(used_asset_fingerprints, resource, root_path)

    collections = source.get("collections") if isinstance(source.get("collections"), list) else []
    for collection in collections:
        if not isinstance(collection, dict):
            continue

        _add_asset_reference_fingerprint(used_asset_fingerprints, collection.get("thumbnail"), root_path)

        collection_items = collection.get("items")
        if not isinstance(collection_items, list) or not collection_items:
            collection_items = collection.get("assets")

        if not isinstance(collection_items, list):
            continue

        for item in collection_items:
            if not isinstance(item, dict):
                continue

            # Item main media path is carried directly on the item object.
            _add_asset_reference_fingerprint(used_asset_fingerprints, item, root_path)
            _add_asset_reference_fingerprint(used_asset_fingerprints, item.get("thumbnail"), root_path)

            for resource in item.get("resources") or []:
                if isinstance(resource, dict) and _resource_looks_like_download(resource):
                    _add_asset_reference_fingerprint(used_asset_fingerprints, resource, root_path)

            singular_resource = item.get("resource")
            if isinstance(singular_resource, dict) and _resource_looks_like_download(singular_resource):
                _add_asset_reference_fingerprint(used_asset_fingerprints, singular_resource, root_path)

    return used_asset_fingerprints


def _normalize_project(
    source: Dict[str, Any],
    *,
    root_path: Path,
    public_projects_root: Path,
    articles_by_slug: Dict[str, Dict[str, Any]],
    reverse_project_articles_by_id: Dict[str, List[Dict[str, Any]]],
    alias_to_project_id: Dict[str, str],
    project_slug_map: Dict[str, str],
    project_href_map: Dict[str, str],
    source_projects_by_id: Dict[str, Dict[str, Any]],
    collection_member_projects_by_id: Dict[str, List[Dict[str, Any]]],
    source_work_logs: List[Dict[str, Any]],
    copied: List[str],
    warnings: List[str],
    missing_thumbnail_projects: List[str],
    missing_summary_projects: List[str],
    readme_fetched_projects: List[str],
    readme_failed_projects: List[str],
) -> Dict[str, Any]:
    project_id = _as_str(source.get("id")) or ""
    title = _first_non_empty(source.get("title"), source.get("name"), project_id) or project_id
    project_slug = project_slug_map.get(project_id, normalize_project_slug(title))
    project_href = project_href_map.get(project_id, f"/projects/{project_slug}")

    folder_name = make_project_folder_name(title, project_id)
    project_dest_dir = public_projects_root / folder_name
    project_dest_dir.mkdir(parents=True, exist_ok=True)
    link_preview_resolver = ProjectLinkPreviewResolver(
        project_folder_name=folder_name,
        project_dest_dir=project_dest_dir,
        warnings=warnings,
    )

    raw_obj = source.get("raw") if isinstance(source.get("raw"), dict) else {}
    project_date_range_raw = source.get("projectDateRangeRaw")
    raw_started_last_updated = raw_obj.get("property_started_at_last_update_at")
    raw_started_at, _ = _extract_started_last_update_dates(raw_obj.get("property_started_at"))
    raw_last_update_at, _ = _extract_started_last_update_dates(raw_obj.get("property_last_update_at"))

    created_at = _first_non_empty(source.get("startedAt"), raw_started_at)
    updated_at = _first_non_empty(source.get("lastUpdateAt"), raw_last_update_at)

    range_start, range_end = _extract_started_last_update_dates(source.get("startedAtLastUpdateAt"))
    if not range_start and not range_end:
        range_start, range_end = _extract_started_last_update_dates(project_date_range_raw)
    if not range_start and not range_end:
        range_start, range_end = _extract_started_last_update_dates(raw_started_last_updated)

    if not created_at:
        created_at = range_start
    if not updated_at:
        updated_at = range_end

    project_out: Dict[str, Any] = {
        "id": project_id,
        "slug": project_slug,
        "href": project_href,
        "title": title,
        "name": title,
        "subtitle": _as_str(source.get("subtitle")) or "",
        "summary": _as_str(source.get("summary")) or "",
        "oneLiner": _as_str(source.get("oneLiner")) or "",
        "domain": _as_str(source.get("domain")) or "Unknown Domain",
        "category": _normalize_category(source.get("category")) or "Other",
        "status": _as_str(source.get("status")) or "unknown",
        "phase": _as_str(source.get("phase")) or "",
        "featured": bool(source.get("featured")),
        "featuredOrder": source.get("featuredOrder"),
        "createdAt": created_at,
        "updatedAt": updated_at,
        "isPublic": bool(source.get("isPublic", True)),
        "tags": _normalize_text_list(source.get("tags")),
        "mediums": _normalize_text_list(source.get("mediums")),
        "genres": _normalize_text_list(source.get("genres")),
        "topics": _normalize_text_list(source.get("topics")),
        "subjects": _normalize_text_list(source.get("subjects")),
        "description": _as_str(source.get("description")) or "",
        "story": _as_str(source.get("story")) or "",
        "images": {},
        "resources": [],
        "assets": [],
        "collection": {},
        "workLogs": [],
        "articles": [],
        "folderName": folder_name,
    }

    if not project_out["summary"]:
        missing_summary_projects.append(project_id)

    repo_url = _extract_project_repo_url(source)
    if repo_url:
        project_readme, readme_failure = _fetch_project_readme(
            repo_url,
            project_id=project_id,
            warnings=warnings,
        )
        if project_readme:
            project_out["readme"] = project_readme
            readme_fetched_projects.append(project_id)
        elif readme_failure:
            readme_failed_projects.append(readme_failure)

    image_candidates: Dict[str, Any] = {}

    # Always honor explicit project-level preview fields when present.
    for role in PREVIEW_IMAGE_ROLES:
        if source.get(role):
            image_candidates[role] = source.get(role)

    assets = source.get("assets") if isinstance(source.get("assets"), list) else []
    for asset in assets:
        if not isinstance(asset, dict):
            continue
        roles = _infer_project_image_roles(asset)
        for role in roles:
            if role not in image_candidates:
                image_candidates[role] = asset

    for role, asset_like in image_candidates.items():
        src = resolve_source_path(asset_like, root_path)
        copied_name = _copy_file_if_exists(
            src,
            project_dest_dir,
            copied,
            warnings,
            f"project image ({project_id}:{role})",
        )
        if copied_name:
            project_out["images"][role] = copied_name

    if not project_out["images"].get("thumbnail"):
        missing_thumbnail_projects.append(project_id)

    if project_out["featured"] and not project_out["images"].get("hero"):
        warnings.append(f"\u26a0\ufe0f Featured project '{title}' ({project_id}) is missing a hero image")

    used_asset_fingerprints = _collect_used_asset_fingerprints(
        source,
        root_path=root_path,
        image_candidates=image_candidates,
    )

    for r in source.get("resources") or []:
        if not isinstance(r, dict):
            continue
        normalized = _normalize_resource(
            r,
            root_path=root_path,
            project_folder_name=folder_name,
            project_dest_dir=project_dest_dir,
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            link_preview_resolver=link_preview_resolver,
            copied=copied,
            warnings=warnings,
            context=f"project {project_id}",
        )
        if normalized:
            project_out["resources"].append(normalized)

    collected_item_ids: Set[str] = set()
    collections = source.get("collections") if isinstance(source.get("collections"), list) else []
    for collection in collections:
        if not isinstance(collection, dict):
            continue
        collection_name, normalized_collection = _normalize_collection(
            collection,
            root_path=root_path,
            current_project_id=project_id,
            project_folder_name=folder_name,
            project_dest_dir=project_dest_dir,
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            source_projects_by_id=source_projects_by_id,
            link_preview_resolver=link_preview_resolver,
            copied=copied,
            warnings=warnings,
        )
        project_out["collection"][collection_name] = normalized_collection
        for collection_item in normalized_collection.get("items", []):
            if isinstance(collection_item, dict):
                collection_item_id = _as_str(collection_item.get("id"))
                if collection_item_id:
                    collected_item_ids.add(collection_item_id)

    source_collection_ids = _extract_source_collection_ids(source)
    for idx, collection_id in enumerate(source_collection_ids):
        related_sources = collection_member_projects_by_id.get(collection_id, [])
        if not related_sources:
            continue

        fallback_collection_key = _collection_fallback_label(source, collection_id, idx)
        if fallback_collection_key in project_out["collection"]:
            continue

        fallback_items: List[Dict[str, Any]] = []
        for member_source in related_sources:
            member_project_id = _as_str(member_source.get("id"))
            if not member_project_id or member_project_id == project_id:
                continue

            target_reference = _first_non_empty(member_source.get("projectPageId"), member_project_id)
            item_source = {
                "id": member_project_id,
                "label": _first_non_empty(member_source.get("title"), member_source.get("name"), member_project_id),
                "summary": _as_str(member_source.get("summary")),
                "type": "URL",
                "projectId": target_reference,
            }
            normalized_fallback_item = _normalize_collection_item(
                item_source,
                root_path=root_path,
                current_project_id=project_id,
                project_folder_name=folder_name,
                project_dest_dir=project_dest_dir,
                collection_name=fallback_collection_key,
                alias_to_project_id=alias_to_project_id,
                project_href_map=project_href_map,
                source_projects_by_id=source_projects_by_id,
                link_preview_resolver=link_preview_resolver,
                copied=copied,
                warnings=warnings,
                order_index=len(fallback_items),
            )

            has_visible_content = bool(
                normalized_fallback_item.get("filePath")
                or normalized_fallback_item.get("url")
                or normalized_fallback_item.get("thumbnail")
                or normalized_fallback_item.get("resource")
                or normalized_fallback_item.get("resources")
            )
            if has_visible_content:
                fallback_items.append(normalized_fallback_item)

        if fallback_items:
            project_out["collection"][fallback_collection_key] = {
                "label": fallback_collection_key,
                "summary": _as_str(source.get("oneLiner")) or "",
                "images": {},
                "items": fallback_items,
            }

    assets_collection_items: List[Dict[str, Any]] = []
    for idx, asset in enumerate(assets):
        if not isinstance(asset, dict):
            continue

        inferred_roles = set(_infer_project_image_roles(asset))
        if inferred_roles & PREVIEW_IMAGE_ROLES:
            continue

        asset_id = _as_str(asset.get("id"))
        if asset_id and asset_id in collected_item_ids:
            continue

        asset_fingerprint = _asset_reference_fingerprint(asset, root_path)
        if asset_fingerprint and asset_fingerprint in used_asset_fingerprints:
            continue

        normalized_asset_item = _normalize_collection_item(
            asset,
            root_path=root_path,
            current_project_id=project_id,
            project_folder_name=folder_name,
            project_dest_dir=project_dest_dir,
            collection_name="assets",
            alias_to_project_id=alias_to_project_id,
            project_href_map=project_href_map,
            source_projects_by_id=source_projects_by_id,
            link_preview_resolver=link_preview_resolver,
            copied=copied,
            warnings=warnings,
            order_index=idx,
        )

        has_visible_content = bool(
            normalized_asset_item.get("filePath")
            or normalized_asset_item.get("url")
            or normalized_asset_item.get("thumbnail")
            or normalized_asset_item.get("resource")
            or normalized_asset_item.get("resources")
        )
        if has_visible_content:
            assets_collection_items.append(normalized_asset_item)

    if assets_collection_items:
        project_out["assets"] = assets_collection_items

    fallback_work_log_time = created_at or updated_at
    normalized_work_logs: List[Dict[str, Any]] = []
    for idx, work_log in enumerate(source_work_logs):
        if not isinstance(work_log, dict):
            continue
        normalized_work_logs.append(
            _normalize_work_log(work_log, fallback_timestamp=fallback_work_log_time, order_index=idx)
        )

    deduped_work_logs: List[Dict[str, Any]] = []
    seen_work_log_keys: Set[str] = set()
    for work_log in sorted(normalized_work_logs, key=lambda wl: _to_timestamp(_as_str(wl.get("startTime"))), reverse=True):
        key = _first_non_empty(
            work_log.get("id"),
            f"{_as_str(work_log.get('title'))}:{_as_str(work_log.get('startTime'))}",
            f"work-log-{len(deduped_work_logs)}",
        ) or f"work-log-{len(deduped_work_logs)}"
        if key in seen_work_log_keys:
            continue
        seen_work_log_keys.add(key)
        deduped_work_logs.append(work_log)

    project_out["workLogs"] = deduped_work_logs
    explicit_articles = _normalize_project_articles(
        source.get("articles"),
        articles_by_slug=articles_by_slug,
        warnings=warnings,
        project_id=project_id,
    )
    reverse_articles = reverse_project_articles_by_id.get(project_id, [])
    project_out["articles"] = _merge_project_articles(explicit_articles, reverse_articles)

    return _prune_project_output(project_out)


def _prune_project_output(project: Dict[str, Any]) -> Dict[str, Any]:
    whitelist = {
        "id",
        "slug",
        "href",
        "title",
        "name",
        "subtitle",
        "summary",
        "oneLiner",
        "domain",
        "category",
        "status",
        "phase",
        "featured",
        "featuredOrder",
        "createdAt",
        "updatedAt",
        "isPublic",
        "tags",
        "mediums",
        "genres",
        "topics",
        "subjects",
        "description",
        "story",
        "images",
        "resources",
        "assets",
        "collection",
        "workLogs",
        "articles",
        "readme",
        "folderName",
    }

    out = {k: v for k, v in project.items() if k in whitelist}
    if out.get("featuredOrder") in (None, ""):
        out.pop("featuredOrder", None)
    return out


def _load_and_validate_input(
    input_json_path: Path, root_path_override: Optional[Path]
) -> Tuple[Path, List[Dict[str, Any]], List[Dict[str, Any]]]:
    try:
        payload = json.loads(input_json_path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise ValueError(f"Failed to parse input JSON at {input_json_path}: {exc}") from exc

    if not isinstance(payload, dict):
        raise ValueError("Input JSON must be an object with 'config' and 'projects'.")

    config = payload.get("config")
    if not isinstance(config, dict):
        raise ValueError("Input JSON missing required object: config")

    projects = payload.get("projects")
    if not isinstance(projects, list):
        raise ValueError("Input JSON missing required array: projects")
    if not projects:
        # A silently empty projects.json is worse than a loud failure: it
        # would overwrite a previously-populated live manifest with nothing.
        # This can only mean the Notion query/filter returned zero eligible
        # rows (credentials, database id, or eligibility-flag misconfiguration
        # upstream in notion_projects_export.py) — never a normal outcome.
        raise ValueError("Input JSON contains zero projects; refusing to build an empty portfolio.")

    work_logs = payload.get("workLogs")
    if not isinstance(work_logs, list):
        work_logs = []

    if root_path_override:
        root_path = root_path_override
    else:
        raw_root = _as_str(config.get("root_path"))
        if not raw_root:
            raise ValueError("Missing required config.root_path")
        root_path = Path(raw_root)

    if not root_path.exists() or not root_path.is_dir():
        raise ValueError(f"Resolved root path is not a readable directory: {root_path}")

    seen_ids: Set[str] = set()
    for idx, project in enumerate(projects):
        if not isinstance(project, dict):
            raise ValueError(f"projects[{idx}] must be an object")
        project_id = _as_str(project.get("id"))
        if not project_id:
            raise ValueError(f"projects[{idx}] missing required field: id")
        if project_id in seen_ids:
            raise ValueError(f"Duplicate project id found: {project_id}")
        seen_ids.add(project_id)

        if not _first_non_empty(project.get("title"), project.get("name")):
            raise ValueError(f"projects[{idx}] missing required field: title/name")

    normalized_work_logs: List[Dict[str, Any]] = []
    for work_log in work_logs:
        if isinstance(work_log, dict):
            normalized_work_logs.append(work_log)

    return root_path, projects, normalized_work_logs


def configure_storage_project_roots(source_projects: Iterable[Dict[str, Any]]) -> Dict[str, Path]:
    """Build and install the per-run {project id: local root} map.

    Mirrors Better Projects' ProjectStorageResolution.resolveRoot:
      - storage == "Remote": never usable as a root, even if a stray
        localDirectory value is present (never silently guessed).
      - storage == "Local", or storage is unset/empty but localDirectory is
        present (legacy-implied Local): usable if the directory actually
        exists on this machine.
      - anything else (missing localDirectory, nonexistent directory,
        unrecognized storage value): not included; callers fall back to the
        shared root_path, exactly like the pre-existing behavior.

    Populates the module-level _STORAGE_PROJECT_ROOTS used by
    resolve_source_path() for storage="Project" assets, keyed by both a
    project's Notion page id and its projectPageId (an Assets record's
    "storage project" relation can point at either, mirroring _find_project
    elsewhere in this module). Returns the same map for callers that want to
    report it (e.g. dry-run diagnostics).
    """
    roots: Dict[str, Path] = {}
    for project in source_projects:
        if not isinstance(project, dict):
            continue
        storage = _as_str(project.get("storage"))
        local_directory = _as_str(project.get("localDirectory"))
        if not local_directory:
            continue
        if storage and storage.strip().casefold() == "remote":
            continue  # Remote is authoritative: never fall back to a stray directory value.

        candidate_root = Path(local_directory).expanduser()
        if not candidate_root.is_dir():
            continue

        for key in (project.get("id"), project.get("projectPageId")):
            key_str = _as_str(key)
            if key_str:
                roots[key_str] = candidate_root

    _STORAGE_PROJECT_ROOTS.clear()
    _STORAGE_PROJECT_ROOTS.update(roots)
    return roots


def _build_alias_map(
    projects: Iterable[Dict[str, Any]],
    project_slug_map: Dict[str, str],
    project_href_map: Dict[str, str],
) -> Dict[str, str]:
    alias_to_project_id: Dict[str, str] = {}
    for project in projects:
        project_id = _as_str(project.get("id"))
        if not project_id:
            continue

        _register_project_alias(alias_to_project_id, project_id, project_id)
        project_slug = project_slug_map.get(project_id)
        project_href = project_href_map.get(project_id)
        if project_slug:
            _register_project_alias(alias_to_project_id, project_slug, project_id)
        if project_href:
            _register_project_alias(alias_to_project_id, project_href, project_id)

        for alias_key in ("projectPageId", "filePath"):
            _register_project_alias(alias_to_project_id, project.get(alias_key), project_id)

        for alias_key in ("title", "name"):
            _register_project_alias(alias_to_project_id, project.get(alias_key), project_id, normalize_slug_alias=True)

    return alias_to_project_id


def build_projects_from_json(
    *,
    input_json_path: Path,
    temp_public_projects_root: Path,
    root_path_override: Optional[Path] = None,
    articles_manifest_path: Optional[Path] = None,
) -> Dict[str, Any]:
    """Build normalized project data and copy assets into temp_public_projects_root."""
    reset_root_path_resolution_stats()
    root_path, source_projects, global_work_logs = _load_and_validate_input(input_json_path, root_path_override)
    storage_project_roots = configure_storage_project_roots(source_projects)
    if storage_project_roots:
        print(f"[storage] {len(storage_project_roots)} project(s) have a resolvable local directory root")
    articles_by_slug = _load_articles_manifest(articles_manifest_path)

    project_slug_map = _build_project_slug_map(source_projects)
    project_href_map = _build_project_href_map(project_slug_map)
    alias_to_project_id = _build_alias_map(source_projects, project_slug_map, project_href_map)
    reverse_project_articles_by_id = _build_reverse_project_articles(
        articles_by_slug,
        alias_to_project_id=alias_to_project_id,
    )
    source_projects_by_id: Dict[str, Dict[str, Any]] = {}
    collection_member_projects_by_id: Dict[str, List[Dict[str, Any]]] = {}
    for source_project in source_projects:
        if not isinstance(source_project, dict):
            continue
        source_project_id = _as_str(source_project.get("id"))
        if source_project_id:
            source_projects_by_id[source_project_id] = source_project

        raw_obj = source_project.get("raw") if isinstance(source_project.get("raw"), dict) else {}
        in_collection_ids = _normalize_relation_ids(raw_obj.get("property_as_an_item_in_collection"))
        for collection_id in in_collection_ids:
            members = collection_member_projects_by_id.setdefault(collection_id, [])
            members.append(source_project)

    global_work_logs_by_project: Dict[str, List[Dict[str, Any]]] = {}
    for work_log in global_work_logs:
        project_ids = _normalize_relation_ids(work_log.get("projectIds")) or _normalize_relation_ids(work_log.get("projectId"))
        for raw_project_id in project_ids:
            resolved_project_id = alias_to_project_id.get(raw_project_id, raw_project_id)
            global_work_logs_by_project.setdefault(resolved_project_id, []).append(work_log)

    copied: List[str] = []
    warnings: List[str] = []
    missing_thumbnail_projects: List[str] = []
    missing_summary_projects: List[str] = []
    readme_fetched_projects: List[str] = []
    readme_failed_projects: List[str] = []

    normalized_projects: List[Dict[str, Any]] = []
    for source in source_projects:
        if not isinstance(source, dict):
            continue
        source_project_id = _as_str(source.get("id")) or ""
        source_specific_work_logs = source.get("workLogs") if isinstance(source.get("workLogs"), list) else []
        project_work_logs = [wl for wl in source_specific_work_logs if isinstance(wl, dict)]
        project_work_logs.extend(global_work_logs_by_project.get(source_project_id, []))
        project_out = _normalize_project(
            source,
            root_path=root_path,
            public_projects_root=temp_public_projects_root,
            articles_by_slug=articles_by_slug,
            reverse_project_articles_by_id=reverse_project_articles_by_id,
            alias_to_project_id=alias_to_project_id,
            project_slug_map=project_slug_map,
            project_href_map=project_href_map,
            source_projects_by_id=source_projects_by_id,
            collection_member_projects_by_id=collection_member_projects_by_id,
            source_work_logs=project_work_logs,
            copied=copied,
            warnings=warnings,
            missing_thumbnail_projects=missing_thumbnail_projects,
            missing_summary_projects=missing_summary_projects,
            readme_fetched_projects=readme_fetched_projects,
            readme_failed_projects=readme_failed_projects,
        )
        normalized_projects.append(project_out)

    _enrich_project_resource_icons(
        normalized_projects,
        cache_root=temp_public_projects_root.parent / "icons" / "favicons",
        warnings=warnings,
    )

    external_hostnames = extract_external_image_hostnames(normalized_projects)

    return {
        "projects": normalized_projects,
        "copied": copied,
        "warnings": warnings,
        "missing_thumbnail_projects": sorted(set(missing_thumbnail_projects)),
        "missing_summary_projects": sorted(set(missing_summary_projects)),
        "readme_fetched_projects": sorted(set(readme_fetched_projects)),
        "readme_failed_projects": sorted(set(readme_failed_projects)),
        "external_hostnames": sorted(external_hostnames),
        "root_path": str(root_path),
        "root_path_resolution_stats": dict(_ROOT_PATH_RESOLUTION_STATS),
    }


def root_path_health_warning(root_path: Path, stats: Dict[str, int]) -> Optional[str]:
    """Return a human-readable warning if the resolution stats suggest
    config.root_path is pointed at the wrong location, or None if they look
    healthy. Only fires when there is real signal: some workspace-relative
    assets were referenced, essentially none resolved locally, and a
    meaningful share needed a live Notion redownload or are still missing.
    A few scattered redownloads are normal (first-time local caching of an
    asset); this only flags the "almost nothing resolves locally" pattern.
    """
    local = stats.get("local", 0)
    redownloaded = stats.get("redownloaded", 0)
    missing = stats.get("missing", 0)
    total = local + redownloaded + missing
    if total < 5:
        return None
    unresolved_locally = redownloaded + missing
    if local == 0 and unresolved_locally >= 5:
        return (
            f"config.root_path ({root_path}) resolved 0 of {total} workspace-relative asset(s) locally "
            f"({redownloaded} redownloaded from Notion, {missing} still missing). This usually means "
            "root_path is pointed at the wrong directory level or an unrelated directory — verify it "
            "against a few real relativePath values from the Assets database."
        )
    if unresolved_locally / total > 0.7:
        return (
            f"config.root_path ({root_path}) resolved only {local} of {total} workspace-relative asset(s) "
            f"locally ({redownloaded} redownloaded, {missing} missing). If this doesn't improve on the next "
            "run (assets are cached locally once redownloaded), root_path may be misconfigured."
        )
    return None
