"""Give published project and article media content-hashed file names.

Cloudflare caches media at its edge for hours and Firebase deploys do not purge
it, so a file changed under the same name stays stale for visitors. This step
renames every referenced media file (with its generated ``-optimized``,
``-thumb``, ``-placeholder`` and ``-preview-NN`` variants) to
``<stem>-v<hash><suffix>`` and rewrites the references in the manifests,
READMEs and article bodies. A changed file therefore always gets a new URL.

The hash covers the bytes of the whole variant group, so it is stable across
runs: re-running on unchanged media changes nothing, and replacing a file in
place (under its current versioned name) moves the group to a new version.
The frontend derives variant paths from the referenced name, so a reference to
``thumbnail-v1a2b3c4d.png`` resolves to ``thumbnail-v1a2b3c4d-optimized.webp``.

Not renamed: files whose names already carry a generator hash (the 3D
collection's ``name-1a2b3c4d`` scheme), and files that page source code
references by literal path (renaming would break that code).

Run: ``python3 lib/media_versions.py`` (``--check`` only reports).
``lib/local_projects.py`` runs it on every ``npm run build``.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
SITE_ORIGIN = "https://zacharysturman.com"

MEDIA_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif", ".bmp", ".tiff", ".heic",
    ".mp4", ".mov", ".webm", ".mkv", ".avi", ".ogv", ".wmv",
    ".mp3", ".wav", ".aac", ".ogg", ".m4a", ".flac",
    ".glb", ".gltf", ".obj", ".fbx", ".stl", ".pdf", ".zip", ".usdz",
}
# Display text that may look like a file name but is never a path.
TEXT_KEYS = {"label", "title", "name", "alt", "caption", "summary", "oneLiner", "subtitle",
             "displayUrl", "siteName", "provider", "hostname", "description", "story"}
VARIANT_SUFFIX = re.compile(r"^(?:\.[A-Za-z0-9]+|-(?:optimized|thumb|placeholder|preview-\d+)\.[A-Za-z0-9]+)$")
VARIANT_NAME = re.compile(r"^(?P<stem>.+?)(?P<suffix>-(?:optimized|thumb|placeholder|preview-\d+)\.[A-Za-z0-9]+)$")
OUR_VERSION = re.compile(r"^(?P<stem>.+)-v(?P<hash>[0-9a-f]{8})$")
GENERATOR_HASH = re.compile(r"-[0-9a-f]{8}(?:-|$)")
CODE_PATH = re.compile(r"""["'`](/(?:projects|articles)/[^"'`$]+?\.[A-Za-z0-9]{2,5})["'`]""")
CODE_ROOTS = ("app", "components", "lib")
VERSIONED_ROOTS = ("/projects/", "/articles/", "/transactions/")
MARKDOWN_TARGET = re.compile(r"""\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|\bsrc=["']([^"']+)["']""")


@dataclass
class Group:
    directory: Path              # absolute directory on disk
    base: str                    # stem without our version tag
    members: dict[str, Path]     # suffix (".png", "-optimized.webp") -> current file

    def files(self) -> list[Path]:
        return list(self.members.values())

    def digest(self) -> str:
        # Hash what visitors receive. When generated variants exist, the
        # original is usually git-ignored and absent from CI checkouts, so
        # including it would give a different name in CI than locally.
        derived = [suffix for suffix in self.members if suffix.startswith("-")]
        sha = hashlib.sha256()
        for suffix in sorted(derived or self.members):
            sha.update(suffix.encode())
            sha.update(b"\0")
            sha.update(self.members[suffix].read_bytes())
        return sha.hexdigest()[:8]


@dataclass
class Plan:
    renames: dict[Path, Path] = field(default_factory=dict)   # old file -> new file
    referenced: set[Path] = field(default_factory=set)        # files that stay referenced
    skipped_code: set[str] = field(default_factory=set)
    unresolved: set[str] = field(default_factory=set)
    stale: list[Path] = field(default_factory=list)
    final_stems: dict[tuple[Path, str], str] = field(default_factory=dict)
    aliases: dict[Path, Path] = field(default_factory=dict)   # any older name -> current file
    folded: int = 0   # plain copies (page overlays) identical to an existing version


class DirectoryIndex:
    def __init__(self) -> None:
        self._cache: dict[Path, list[str]] = {}

    def names(self, directory: Path) -> list[str]:
        if directory not in self._cache:
            self._cache[directory] = sorted(p.name for p in directory.iterdir()
                                            if p.is_file()) if directory.is_dir() else []
        return self._cache[directory]


def split_name(name: str) -> tuple[str, str]:
    """Return (stem, suffix) where suffix keeps a variant role (``-thumb.webp``)."""
    match = VARIANT_NAME.match(name)
    if match:
        return match["stem"], match["suffix"]
    dot = name.rfind(".")
    return (name[:dot], name[dot:]) if dot > 0 else (name, "")


def base_of(stem: str) -> tuple[str, str | None]:
    version = OUR_VERSION.match(stem)
    return (version["stem"], version["hash"]) if version else (stem, None)


def find_group(path: Path, index: DirectoryIndex) -> Group | None:
    """All files of one base name in a directory, whatever version they carry.

    Plain files win (fresh copies from page overlays or a Notion export), then
    the version the reference names, then the version with the most files.
    """
    base, wanted = base_of(split_name(path.name)[0])
    by_version: dict[str | None, dict[str, Path]] = {}
    for name in index.names(path.parent):
        if Path(name).suffix.lower() not in MEDIA_EXTENSIONS:
            continue
        stem, suffix = split_name(name)
        if not VARIANT_SUFFIX.match(suffix):
            continue
        name_base, version = base_of(stem)
        if name_base == base:
            by_version.setdefault(version, {})[suffix] = path.parent / name
    if not by_version:
        return None
    order = [None, wanted] + sorted((v for v in by_version if v not in (None, wanted)),
                                    key=lambda v: (-len(by_version[v]), v))
    members: dict[str, Path] = {}
    for version in order:
        for suffix, file in by_version.get(version, {}).items():
            members.setdefault(suffix, file)
    return Group(path.parent, base, members)


def is_media_ref(value: str) -> bool:
    if not value or len(value) > 400 or "\n" in value:
        return False
    if re.match(r"^(?:https?:|data:|mailto:|tel:|#)", value, re.I):
        return False
    return Path(value.split("?")[0].split("#")[0]).suffix.lower() in MEDIA_EXTENSIONS


def project_candidates(value: str, project: dict, public: Path,
                       dirs: tuple[str, ...] | None = None) -> list[Path]:
    """Files a reference may name, most specific first (as the site resolves them)."""
    clean = value.split("?")[0].split("#")[0]
    if clean.startswith("/"):
        # Shared site assets (icons, favicons) keep stable names.
        return [public / clean.lstrip("/")] if clean.startswith(VERSIONED_ROOTS) else []
    clean = re.sub(r"^\./+", "", clean)
    folder = public / "projects" / (project.get("folderName") or project.get("id") or "")
    if dirs is not None:
        return [folder / d / clean for d in dirs] + [folder / clean]
    candidates = [folder / clean]
    for name in collection_names(project):
        candidates.append(folder / name / clean)
        for item_id in collection_item_ids(project, name):
            candidates.append(folder / name / item_id / clean)
    return candidates


def project_strings(project: dict):
    """Yield (container, key, value, parent_key, dirs) with the folders the site
    resolves a relative path against: an item's own folder, then its
    collection's, then the project folder (lib/utils.ts resolveProjectAssetPath)."""
    def items_of(value) -> list:
        if isinstance(value, dict):
            return [v for v in value.get("items", []) + value.get("assets", []) if isinstance(v, dict)]
        return [v for v in value or [] if isinstance(v, dict)]

    handled: set[int] = set()
    sections: list[tuple[object, tuple[str, ...]]] = []
    for name, value in (project.get("collection") or {}).items():
        for item in items_of(value):
            sections.append((item, (f"{name}/{item.get('id')}", name)))
            handled.add(id(item))
        sections.append((value, (name,)))
    for collection in project.get("collections") or []:
        name = collection.get("name") or collection.get("id") or ""
        for item in items_of(collection):
            sections.append((item, (f"{name}/{item.get('id')}", name)))
            handled.add(id(item))
        sections.append((collection, (name,)))
    for item in project.get("assets") or []:
        if isinstance(item, dict):
            sections.append((item, (f"assets/{item.get('id')}",)))
            handled.add(id(item))
    seen: set[tuple[int, object]] = set()
    for value, dirs in sections:
        for container, key, text, parent_key in walk_strings(value):
            slot = (id(container), key)
            if slot not in seen:
                seen.add(slot)
                yield container, key, text, parent_key, dirs
    rest = {k: v for k, v in project.items() if k not in ("collection", "collections", "assets")}
    for container, key, text, parent_key in walk_strings(rest):
        if container is rest:
            container = project
        yield container, key, text, parent_key, ()


def collection_names(project: dict) -> list[str]:
    names = list((project.get("collection") or {}).keys()) + ["assets"]
    for collection in project.get("collections") or []:
        for key in ("id", "name"):
            if isinstance(collection.get(key), str):
                names.append(collection[key])
    return names


def collection_item_ids(project: dict, name: str) -> list[str]:
    value = project.get("assets") if name == "assets" else (project.get("collection") or {}).get(name)
    items = value.get("items", []) if isinstance(value, dict) else value or []
    return [item["id"] for item in items if isinstance(item, dict) and isinstance(item.get("id"), str)]


def walk_strings(value, key: str | None = None):
    """Yield (container, key_or_index, string, parent_key) for every string leaf."""
    if isinstance(value, dict):
        for child_key, child in value.items():
            if isinstance(child, str):
                yield value, child_key, child, child_key
            else:
                yield from walk_strings(child, child_key)
    elif isinstance(value, list):
        for position, child in enumerate(value):
            if isinstance(child, str):
                yield value, position, child, key
            else:
                yield from walk_strings(child, key)


def code_referenced_files(root: Path, public: Path) -> set[Path]:
    files: set[Path] = set()
    for folder in CODE_ROOTS:
        for source in (root / folder).rglob("*"):
            if source.suffix not in {".ts", ".tsx", ".js", ".mjs"} or "node_modules" in source.parts:
                continue
            for match in CODE_PATH.finditer(source.read_text(encoding="utf-8", errors="ignore")):
                files.add((public / match.group(1).lstrip("/")).resolve())
    return files


def plan_versions(projects: list[dict], articles: list[dict], public: Path,
                  code_files: set[Path]) -> tuple[Plan, dict[int, Path]]:
    """Decide renames. Returns the plan and a map of id(container-slot) -> resolved file."""
    plan = Plan()
    index = DirectoryIndex()
    groups: dict[tuple[Path, str], Group] = {}
    resolved: dict[tuple[int, object], Path] = {}

    def consider(candidates: list[Path], value: str, slot: tuple[int, object]) -> None:
        if not candidates:
            return  # Outside the versioned roots (shared icons and favicons).
        for candidate in candidates:
            group = find_group(candidate, index)
            if group is None:
                continue
            resolved[slot] = (candidate, (group.directory, group.base))
            groups.setdefault((group.directory, group.base), group)
            return
        plan.unresolved.add(value)

    for project in projects:
        for container, key, value, parent_key, dirs in project_strings(project):
            if parent_key in TEXT_KEYS or key in TEXT_KEYS or not is_media_ref(value):
                continue
            consider(project_candidates(value, project, public, dirs), value, (id(container), key))
    for article in articles:
        for container, key, value, parent_key in walk_strings(article):
            if parent_key in TEXT_KEYS or key in TEXT_KEYS:
                continue
            path = value[len(SITE_ORIGIN):] if value.startswith(SITE_ORIGIN + "/") else value
            if path.startswith("/articles/") and is_media_ref(path):
                consider([public / path.lstrip("/")], value, (id(container), key))
    # Images that only a README shows (markdown or <img>) are versioned too.
    for project in projects:
        readme = project.get("readme") if isinstance(project.get("readme"), dict) else {}
        for target in MARKDOWN_TARGET.findall(readme.get("content") or ""):
            target = next(t for t in target if t)
            if is_media_ref(target):
                for candidate in project_candidates(target, project, public):
                    group = find_group(candidate, index)
                    if group:
                        groups.setdefault((group.directory, group.base), group)
                        break
    # Article bodies reference their own images relatively; version them all.
    for body in sorted((public / "articles").glob("*/index.md")):
        for media in sorted(body.parent.rglob("*")):
            if media.is_file() and media.suffix.lower() in MEDIA_EXTENSIONS:
                group = find_group(media, index)
                if group:
                    groups.setdefault((group.directory, group.base), group)

    taken: set[Path] = set()
    for (directory, stem), group in sorted(groups.items(), key=lambda item: str(item[0])):
        files = group.files()
        if any(path in taken for path in files):
            continue  # Already handled through an overlapping reference.
        taken.update(files)
        versioned = any(OUR_VERSION.match(split_name(path.name)[0]) for path in files)
        if GENERATOR_HASH.search(group.base) and not versioned:
            plan.referenced.update(files)
            continue
        if any(path.resolve() in code_files for path in files):
            plan.skipped_code.add(str(directory.relative_to(public) / f"{stem}*"))
            plan.referenced.update(files)
            continue
        target = f"{group.base}-v{group.digest()}"
        plan.final_stems[(directory, stem)] = target
        for suffix, path in group.members.items():
            new_path = directory / f"{target}{suffix}"
            plan.referenced.add(new_path)
            if new_path != path:
                plan.renames[path] = new_path
            # Text (READMEs, article bodies, project-updates.json) may still use
            # the plain name or an earlier version.
            for old_name in (f"{group.base}{suffix}", path.name):
                if old_name != new_path.name:
                    plan.aliases[directory / old_name] = new_path

    # Old versions of a group that is now referenced under another version.
    # Only a file whose replacement (same base and suffix) is now referenced is
    # removed; anything else, such as a local-only original, is kept.
    replacements: set[tuple[Path, str, str]] = set()
    for path in plan.referenced:
        stem, suffix = split_name(path.name)
        version = OUR_VERSION.match(stem)
        if version:
            replacements.add((path.parent, version["stem"], suffix))
    for directory in sorted({path.parent for path in plan.referenced}):
        for name in index.names(directory):
            path = directory / name
            stem, suffix = split_name(name)
            version = OUR_VERSION.match(stem)
            if (version and path not in plan.referenced and path not in plan.renames
                    and (directory, version["stem"], suffix) in replacements):
                plan.stale.append(path)
    return plan, resolved


def public_url(path: Path, public: Path) -> str:
    return "/" + path.relative_to(public).as_posix()


def with_encoded(pairs: list[tuple[str, str]]) -> list[tuple[str, str]]:
    """Add the percent-encoded form (Markdown links write spaces as %20)."""
    encoded = [(quote(old, safe="/"), quote(new, safe="/")) for old, new in pairs]
    return pairs + [pair for pair in encoded if pair not in pairs]


def rewrite_text(text: str, replacements: list[tuple[str, str]]) -> str:
    for old, new in with_encoded(replacements):
        if old in text:
            # Not inside a longer path or another site's URL (a GitHub link
            # may end with the same relative path as a local file).
            before = r"(?:(?<=zacharysturman\.com)|(?<![\w./%-]))" if old.startswith("/") else r"(?<![\w./%-])"
            text = re.sub(before + re.escape(old) + r"(?![\w-])", new, text)
    return text


def apply(projects: list[dict], articles: list[dict], public: Path, plan: Plan,
          resolved: dict, dry_run: bool = False) -> int:
    """Rename files and rewrite references. Returns the number of rewritten references."""
    by_dir: dict[Path, list[tuple[str, str]]] = {}
    absolute: list[tuple[str, str]] = []
    for old, new in plan.aliases.items():
        by_dir.setdefault(old.parent, []).append((old.name, new.name))
        absolute.append((public_url(old, public), public_url(new, public)))
    absolute.sort(key=lambda pair: -len(pair[0]))
    changes = 0

    # A reference may name a file the optimizer deleted (``thumbnail.png``)
    # while its variants remain, so map by group rather than by file.
    def rewrite_slot(container, key, value, path: Path, group_key) -> None:
        nonlocal changes
        _, suffix = split_name(path.name)
        new_stem = plan.final_stems.get(group_key)
        clean = value.split("?")[0].split("#")[0]
        if new_stem is None or not clean.endswith(path.name) or path.name == new_stem + suffix:
            return
        container[key] = value.replace(clean, clean[: len(clean) - len(path.name)] + new_stem + suffix, 1)
        changes += 1

    for document in (*projects, *articles):
        for container, key, value, _ in list(walk_strings(document)):
            slot = resolved.get((id(container), key))
            if slot is not None:
                rewrite_slot(container, key, value, *slot)
            elif ("/projects/" in value or "/articles/" in value) and absolute:
                updated = rewrite_text(value, absolute)
                if updated != value:
                    container[key] = updated
                    changes += 1

    for project in projects:
        readme = project.get("readme")
        folder = public / "projects" / (project.get("folderName") or project.get("id") or "")
        relative = [(f"{d.relative_to(folder).as_posix()}/{o}".lstrip("./"), f"{d.relative_to(folder).as_posix()}/{n}".lstrip("./"))
                    for d, pairs in by_dir.items() if d == folder or folder in d.parents
                    for o, n in pairs]
        relative = [(o.removeprefix("./"), n.removeprefix("./")) for o, n in relative]
        if isinstance(readme, dict) and isinstance(readme.get("content"), str):
            updated = rewrite_text(rewrite_text(readme["content"], absolute), relative)
            if updated != readme["content"]:
                readme["content"] = updated
                changes += 1
        readme_file = folder / "README.md"
        if readme_file.is_file():
            text = readme_file.read_text(encoding="utf-8")
            updated = rewrite_text(rewrite_text(text, absolute), relative)
            if updated != text and not dry_run:
                readme_file.write_text(updated, encoding="utf-8")

    for body in sorted((public / "articles").glob("*/index.md")):
        pairs = [(f"{d.relative_to(body.parent).as_posix()}/{o}", f"{d.relative_to(body.parent).as_posix()}/{n}")
                 for d, items in by_dir.items() if body.parent in d.parents for o, n in items]
        text = body.read_text(encoding="utf-8")
        updated = rewrite_text(rewrite_text(text, absolute), pairs)
        if updated != text and not dry_run:
            body.write_text(updated, encoding="utf-8")

    if not dry_run:
        for old, new in plan.renames.items():
            if new.exists():
                if new.read_bytes() != old.read_bytes():
                    raise RuntimeError(f"Refusing to overwrite {new} with different content")
                old.unlink()
                plan.folded += 1
            else:
                old.rename(new)
        for path in plan.stale:
            path.unlink(missing_ok=True)
    return changes


def version_media(projects: list[dict], articles: list[dict], public: Path = PUBLIC,
                  root: Path = ROOT, dry_run: bool = False) -> Plan:
    plan, resolved = plan_versions(projects, articles, public, code_referenced_files(root, public))
    apply(projects, articles, public, plan, resolved, dry_run=dry_run)
    return plan


def load_articles(public: Path) -> tuple[object, list[dict]]:
    path = public / "articles" / "articles.json"
    if not path.exists():
        return None, []
    data = json.loads(path.read_text(encoding="utf-8"))
    return data, data.get("articles", []) if isinstance(data, dict) else data


def report(plan: Plan, public: Path) -> str:
    lines = [f"Media versions: {len(plan.renames) - plan.folded} file(s) renamed, "
             f"{plan.folded} plain copy(ies) matched an existing version, "
             f"{len(plan.stale)} old version(s) removed."]
    if plan.skipped_code:
        lines.append("  Not versioned (referenced by literal path in page code): "
                     + ", ".join(sorted(plan.skipped_code)))
    if plan.unresolved:
        lines.append(f"  {len(plan.unresolved)} reference(s) with no file on disk (left unchanged).")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="report pending renames and exit 1 if any")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    manifest = PUBLIC / "projects" / "projects.json"
    projects = json.loads(manifest.read_text(encoding="utf-8"))
    articles_data, articles = load_articles(PUBLIC)
    plan = version_media(projects, articles, dry_run=args.check)
    print(report(plan, PUBLIC))
    if args.verbose:
        for old, new in sorted(plan.renames.items()):
            print(f"  {old.relative_to(PUBLIC)} -> {new.name}")
        for value in sorted(plan.unresolved):
            print(f"  unresolved: {value}")
    if args.check:
        return 1 if plan.renames or plan.stale else 0
    manifest.write_text(json.dumps(projects, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if articles_data is not None:
        (PUBLIC / "articles" / "articles.json").write_text(
            json.dumps(articles_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
