"""Keep explicitly authored portfolio entries through cached and Notion builds."""
from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def excluded_slugs(content_dir: Path = ROOT / "content") -> set[str]:
    """Slugs deliberately kept off the public portfolio (private, superseded or merged).

    Applied after every Notion export, so an excluded project cannot reappear."""
    path = content_dir / "project-exclusions.json"
    if not path.exists():
        return set()
    return set(json.loads(path.read_text(encoding="utf-8")).get("slugs", []))


def remove_excluded_outputs(public: Path, previous: list[dict], kept: list[dict]) -> list[str]:
    """Delete published media folders and API endpoints of projects no longer in the manifest."""
    kept_slugs = {p.get("slug") for p in kept}
    kept_folders = {p.get("folderName") for p in kept}
    removed = []
    for project in previous:
        slug, folder = project.get("slug"), project.get("folderName")
        if slug in kept_slugs:
            continue
        if folder and Path(folder).name == folder and folder not in kept_folders:
            target = public / "projects" / folder
            if target.is_dir():
                shutil.rmtree(target)
        endpoint = public / "api" / "projects" / f"{slug}.json"
        if slug and Path(slug).name == slug and endpoint.exists():
            endpoint.unlink()
        removed.append(slug)
    return removed


def scrub_local_paths(node):
    """Shorten this Mac's home folder in synced notes ("/Users/name/x" -> "~/x")."""
    if isinstance(node, str):
        return re.sub(r"/Users/[^/\s]+/", "~/", node)
    if isinstance(node, list):
        return [scrub_local_paths(item) for item in node]
    if isinstance(node, dict):
        return {key: scrub_local_paths(value) for key, value in node.items()}
    return node


def merge_local_projects(projects: list[dict], destination: Path,
                         content_root: Path = ROOT / "content" / "projects") -> list[dict]:
    excluded = excluded_slugs(content_root.parent)
    merged = [p for p in projects if p.get("slug") not in excluded]
    for source in sorted(content_root.glob("*/project.json")):
        project = json.loads(source.read_text(encoding="utf-8"))
        if project.get("slug") in excluded:
            continue
        folder = project["folderName"]
        if not folder or Path(folder).name != folder or folder in (".", ".."):
            raise ValueError(f"Invalid local project folder: {folder}")
        readme = source.parent / "README.md"
        project["readme"] = {
            "content": readme.read_text(encoding="utf-8"),
            "sourceUrl": f"/projects/{folder}/README.md",
        }
        target = destination / folder
        target.mkdir(parents=True, exist_ok=True)
        shutil.copy2(readme, target / "README.md")
        if (source.parent / "images").is_dir():
            shutil.copytree(source.parent / "images", target / "images", dirs_exist_ok=True)
        # Display GLBs accompany locally curated collections. Keep editable
        # Blender sources and printable release files outside public media.
        models = source.parent / "models"
        if models.is_dir():
            shutil.copytree(models, target / "models", dirs_exist_ok=True)
        # Same identity from a later Notion export must not create a second card.
        merged = [p for p in merged if p.get("id") != project["id"]
                  and p.get("slug") != project["slug"]]
        merged.append(project)
    # Small reviewed updates can augment Notion-owned projects without copying
    # their entire record (and freezing later imported media or work history).
    updates_path = content_root.parent / "project-updates.json"
    updates = json.loads(updates_path.read_text()) if updates_path.exists() else {}
    for index, project in enumerate(merged):
        update = updates.get(project.get("slug"))
        if not update:
            continue
        additions = update.get("workLogs", [])
        log_ids = {log["id"] for log in additions}
        merged[index] = {
            **project,
            **{key: value for key, value in update.items() if key not in ("workLogs", "privateRepository")},
            # Replace only the named image roles; keep the synced ones.
            **({"images": {**(project.get("images") or {}), **update["images"]}} if update.get("images") else {}),
            "workLogs": additions + [log for log in project.get("workLogs", [])
                                     if log.get("id") not in log_ids],
        }
        if update.get("privateRepository"):
            merged[index] = unlink_repository(merged[index], update["privateRepository"])
    for project in merged:
        if project.get("workLogs"):
            project["workLogs"] = scrub_local_paths(project["workLogs"])
    return merged


def unlink_repository(project: dict, url: str) -> dict:
    """Remove links to a repository that visitors cannot open, keeping the text.

    Set "privateRepository" in content/project-updates.json while a repository
    is private, and delete it when the repository is public again.
    """
    link = re.compile(re.escape(url) + r"(?:\.git)?(?![\w.-])[^\s)\"'<>`]*", re.IGNORECASE)
    markdown = re.compile(r"\[([^\]]+)\]\(" + link.pattern + r"\)", re.IGNORECASE)
    project = {**project, "resources": [r for r in project.get("resources") or []
                                        if not link.match(str(r.get("url") or ""))]}
    readme = project.get("readme")
    if isinstance(readme, dict):
        # Images served from a private repository would show as broken.
        raw = re.escape(url.replace("https://github.com/", "https://raw.githubusercontent.com/", 1))
        content = re.sub(r"!\[[^\]]*\]\((?:" + raw + "|" + re.escape(url) + r")/[^)]*\)\n*", "",
                         str(readme.get("content") or ""), flags=re.IGNORECASE)
        content = markdown.sub(r"\1", content)
        readme = {**readme, "content": link.sub("<repository-url>", content)}
        if link.match(str(readme.get("sourceUrl") or "")):
            readme.pop("sourceUrl")
        project["readme"] = readme
    return project


def publish_link_preview_images(node, public: Path) -> int:
    """Point references to captured link previews at their published -optimized.webp.

    Captures are saved under a project's previews/ folder as PNG originals, which
    are git-ignored and never deployed; only their optimized variants are
    published. Pages rendered the variant already, but the serialized data (a
    linkPreview.image, or an item thumbnail reusing the capture) still named the
    unpublished PNG. Returns the number of references changed.
    """
    if isinstance(node, list):
        return sum(publish_link_preview_images(item, public) for item in node)
    if not isinstance(node, dict):
        return 0
    changed = 0
    for key, value in node.items():
        if (isinstance(value, str) and value.startswith("/projects/") and "/previews/" in value
                and value.lower().endswith((".png", ".jpg", ".jpeg"))):
            optimized = value[: value.rfind(".")] + "-optimized.webp"
            if (public / optimized.lstrip("/")).is_file():
                node[key] = optimized
                changed += 1
        else:
            changed += publish_link_preview_images(value, public)
    return changed

def main() -> None:
    from build_postprocess import _envelope, _slim_project

    public = ROOT / "public"
    manifest = public / "projects" / "projects.json"
    previous = json.loads(manifest.read_text())
    projects = merge_local_projects(previous, manifest.parent)
    if removed := remove_excluded_outputs(public, previous, projects):
        print(f"Excluded from the portfolio: {', '.join(sorted(removed))}")
    # Content-hashed media names: a changed file always gets a new URL, so
    # Cloudflare's edge cache can never serve an old version (see media_versions.py).
    from media_versions import load_articles, report, version_media
    articles_data, articles = load_articles(public)
    plan = version_media(projects, articles, public)
    print(report(plan, public))
    if changed := publish_link_preview_images(projects, public):
        print(f"Link previews: {changed} reference(s) now point at the published optimized image.")
    if articles_data is not None and (plan.renames or plan.stale):
        (public / "articles" / "articles.json").write_text(
            json.dumps(articles_data, ensure_ascii=False, indent=2) + "\n")
    manifest.write_text(json.dumps(projects, ensure_ascii=False, indent=2) + "\n")
    # Refresh only project endpoints; preserve current articles and hosted media.
    api = public / "api"
    api.mkdir(exist_ok=True)
    hosted_path = public / "media-urls.json"
    hosted = json.loads(hosted_path.read_text()).get("urls", {}) if hosted_path.exists() else {}
    (api / "projects.json").write_text(json.dumps(
        _envelope([_slim_project(p, hosted) for p in projects], "projects.list", len(projects)),
        ensure_ascii=False, indent=2) + "\n")
    site_path = api / "site.json"
    if site_path.exists():
        site = json.loads(site_path.read_text())
        site["data"]["counts"]["projects"] = len(projects)
        site_path.write_text(json.dumps(site, ensure_ascii=False, indent=2) + "\n")
    for project in projects:
        slug = project["slug"]
        endpoint = api / "projects" / f"{slug}.json"
        endpoint.parent.mkdir(exist_ok=True)
        if endpoint.exists() and json.loads(endpoint.read_text()).get("data") == project:
            continue
        endpoint.write_text(json.dumps(_envelope(project, "projects.detail"),
                                       ensure_ascii=False, indent=2) + "\n")
    print(f"Local portfolio entries merged; {len(projects)} projects available.")


if __name__ == "__main__":
    main()
