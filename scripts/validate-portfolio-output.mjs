#!/usr/bin/env node
/** Validate generated portfolio manifests, assets, and static export routes. */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MEDIA_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif", ".bmp", ".tiff", ".heic", ".mp4", ".mov", ".webm", ".mkv", ".avi", ".ogv", ".wmv", ".mp3", ".wav", ".aac", ".ogg", ".m4a", ".flac", ".glb", ".gltf", ".obj", ".fbx", ".stl", ".pdf"]);
// Test and audit notes kept in a synced record are not public copy.
const INTERNAL_NOTE = /functional audit|\bUSER (?:deferred|choose)\b|unauthenticated clients|\/Users\//i;
const PUBLIC_COPY_FIELDS = ["title", "subtitle", "oneLiner", "cardSummary", "summary", "description", "story"];
const REQUIRED_PROJECT_FIELDS = ["id", "slug", "href", "title", "summary", "domain", "status"];
const REQUIRED_ARTICLE_FIELDS = ["slug", "title", "summary", "updatedAt", "href", "sourceUrl"];

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token?.startsWith("--")) continue;
    args[token.slice(2)] = argv[index + 1] && !argv[index + 1].startsWith("--") ? argv[++index] : "true";
  }
  return args;
}

function readJson(target, errors) {
  try {
    return JSON.parse(fs.readFileSync(target, "utf8"));
  } catch (error) {
    errors.push(`${path.relative(ROOT, target)} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

function allStrings(value, values = []) {
  if (typeof value === "string") values.push(value);
  else if (Array.isArray(value)) for (const item of value) allStrings(item, values);
  else if (value && typeof value === "object") for (const item of Object.values(value)) allStrings(item, values);
  return values;
}

function isExternal(value) {
  return /^(https?:|mailto:|tel:|data:|#)/i.test(value);
}

function mediaPath(value, project) {
  if (!value || isExternal(value) || !MEDIA_EXTENSIONS.has(path.extname(value.split(/[?#]/)[0]).toLowerCase())) return null;
  const clean = value.split(/[?#]/)[0].replace(/^\.\//, "");
  if (clean.startsWith("/")) return clean;
  return `/projects/${project.folderName || project.id}/${clean}`;
}

/**
 * Published article addresses that this output drops without a redirect. A new
 * address breaks old links, and the Worker emails subscribers about it again.
 */
export function droppedArticleAddresses(previous, current, redirects = []) {
  const kept = new Set([...current.map((article) => `/articles/${article.slug}`), ...redirects.map((rule) => rule.source)]);
  return previous.map((article) => `/articles/${article.slug}`).filter((address) => !kept.has(address));
}

function committedArticles() {
  try {
    return JSON.parse(execFileSync("git", ["show", "HEAD:public/articles/articles.json"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 20 * 1024 * 1024 }));
  } catch {
    return [];
  }
}

function exportedFileForRoute(outDir, route) {
  const pathname = decodeURIComponent(route.split(/[?#]/)[0]);
  if (pathname === "/") return path.join(outDir, "index.html");
  return path.join(outDir, `${pathname.replace(/^\//, "")}.html`);
}

function validateInternalLinks(outDir, errors) {
  const broken = new Set();
  const htmlFiles = fs.readdirSync(outDir, { recursive: true })
    .filter((entry) => typeof entry === "string" && entry.endsWith(".html"));
  for (const relativeFile of htmlFiles) {
    const source = path.join(outDir, relativeFile);
    const html = fs.readFileSync(source, "utf8");
    for (const match of html.matchAll(/<a\b[^>]*?\bhref=["']([^"']+)["']/gi)) {
      const href = match[1];
      if (!href.startsWith("/") || href.startsWith("//")) continue;
      const route = href.split(/[?#]/)[0] || "/";
      const target = path.extname(route)
        ? path.join(outDir, decodeURIComponent(route).replace(/^\//, ""))
        : exportedFileForRoute(outDir, route);
      if (!fs.existsSync(target)) {
        broken.add(`${relativeFile} → ${href}`);
      }
    }
  }
  for (const link of [...broken].slice(0, 100)) errors.push(`Broken internal link in static export: ${link}`);
  if (broken.size > 100) errors.push(`Static export has ${broken.size - 100} additional broken internal link(s).`);
}

function validateUnique(entries, key, label, errors) {
  const seen = new Set();
  for (const entry of entries) {
    const value = String(entry?.[key] || "");
    if (!value) continue;
    if (seen.has(value)) errors.push(`Duplicate ${label} ${key}: ${value}`);
    seen.add(value);
  }
}

function mediaExists(publicDir, localPath) {
  const target = path.join(publicDir, localPath.replace(/^\//, ""));
  if (fs.existsSync(target)) return true;
  const ext = path.extname(target).toLowerCase();
  const stem = target.slice(0, -ext.length);
  const variants = ext === ".svg"
    ? []
    : [
      `${stem}-optimized.webp`,
      `${stem}-thumb.webp`,
      `${stem}-placeholder.jpg`,
      `${stem}-optimized.mp4`,
      `${stem}-thumb.jpg`,
      `${stem}.glb`,
    ];
  return variants.some((variant) => fs.existsSync(variant));
}

/** Mirror of resolveProjectAssetPath (lib/utils.ts) for a collection item. */
export function resolveItemPath(value, folder, collectionName, itemId) {
  if (!value || isExternal(value)) return null;
  if (value.startsWith("/")) return value;
  const clean = value.replace(/^[.][/\\]+/, "").replace(/^\/+/, "");
  if (clean.startsWith(`${collectionName}/`)) return `/projects/${folder}/${clean}`;
  if (itemId && clean.startsWith(`${itemId}/`)) return `/projects/${folder}/${collectionName}/${clean}`;
  if (itemId && (clean.includes(`/${collectionName}/`) || clean.includes(`/${itemId}/`))) return `/projects/${folder}/${clean}`;
  if (itemId) return `/projects/${folder}/${collectionName}/${itemId}/${clean}`;
  return `/projects/${folder}/${collectionName}/${clean}`;
}

const ITEM_MEDIA_FIELDS = ["path", "filePath", "relativePath", "thumbnail", "poster", "previewFrames"];

function collectionItems(project) {
  const groups = [];
  for (const [name, value] of Object.entries(project?.collection || {})) {
    groups.push([name, Array.isArray(value) ? value : value?.items || []]);
  }
  for (const collection of project?.collections || []) {
    groups.push([collection?.name || collection?.id || "", [...(collection?.items || []), ...(collection?.assets || [])]]);
  }
  if (Array.isArray(project?.assets)) groups.push(["assets", project.assets]);
  return groups;
}

export function validatePortfolio({ publicDir, outDir }) {
  const errors = [];
  const warnings = [];
  const projects = readJson(path.join(publicDir, "projects", "projects.json"), errors);
  const articles = readJson(path.join(publicDir, "articles", "articles.json"), errors);
  if (!Array.isArray(projects)) errors.push("public/projects/projects.json must contain an array.");
  if (!Array.isArray(articles)) errors.push("public/articles/articles.json must contain an array.");

  if (Array.isArray(projects)) {
    validateUnique(projects, "id", "project", errors);
    validateUnique(projects, "slug", "project", errors);
    for (const project of projects) {
      const name = project?.title || project?.id || "unknown project";
      for (const field of REQUIRED_PROJECT_FIELDS) {
        if (project?.[field] === undefined || project?.[field] === null || project?.[field] === "") errors.push(`Project ${name} is missing required ${field}.`);
      }
      for (const field of PUBLIC_COPY_FIELDS) {
        if (INTERNAL_NOTE.test(String(project?.[field] || ""))) errors.push(`Project ${name} has internal notes in its public ${field}; rewrite it in content/project-updates.json.`);
      }
      if (project?.href && !/^\/projects\//.test(project.href)) errors.push(`Project ${name} has invalid href ${project.href}.`);
      if (project?.href && !fs.existsSync(exportedFileForRoute(outDir, project.href))) errors.push(`Project route missing from static export: ${project.href}`);
      // The runtime resolves nested collection media relative to each collection item.
      // Validate primary project imagery here; the existing media matrix validates every
      // rendered collection/asset path in the browser.
      for (const [imageRole, imageValue] of Object.entries(project?.images || {})) {
        for (const value of allStrings(imageValue)) {
          const local = mediaPath(value, project);
          if (!local || mediaExists(publicDir, local)) continue;
          const message = `Project ${name} references missing ${imageRole} asset ${local}.`;
          // An icon has a built-in presentation fallback; it is reported but does not make
          // an otherwise deployable static site invalid.
          if (imageRole === "icon") warnings.push(message);
          else errors.push(message);
        }
      }
    }
  }

  if (Array.isArray(projects)) {
    // Collection and asset media resolve relative to the item's own folder first.
    for (const project of projects) {
      const folder = project?.folderName || project?.id;
      for (const [collectionName, items] of collectionItems(project)) {
        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          // A link item's path is its destination; its thumbnail and poster still render.
          const linkLike = ["url-link", "local-link", "folio"].includes(item.type);
          for (const field of ITEM_MEDIA_FIELDS) {
            if (linkLike && ["path", "filePath", "relativePath"].includes(field)) continue;
            for (const value of allStrings(item[field])) {
              if (!MEDIA_EXTENSIONS.has(path.extname(value.split(/[?#]/)[0]).toLowerCase())) continue;
              const local = resolveItemPath(value, folder, collectionName, item.id);
              if (local && !mediaExists(publicDir, decodeURIComponent(local))) {
                errors.push(`Project ${project.title} ${collectionName} item ${item.id} references missing ${field} ${local}.`);
              }
            }
          }
        }
      }
    }
  }

  if (Array.isArray(projects)) {
    // Captured link previews are saved under previews/ as PNG originals, which .gitignore keeps
    // out of the repository and deploys; only their -optimized/-thumb variants are published.
    const unpublished = new Set();
    const visit = (node) => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      for (const value of Object.values(node)) {
        if (typeof value === "string") {
          if (value.startsWith("/projects/") && value.includes("/previews/") && /\.(png|jpe?g)$/i.test(value)
            && !/-(optimized|thumb|placeholder|preview-\d+)\.[a-z0-9]+$/i.test(value)) unpublished.add(value);
        } else visit(value);
      }
    };
    visit(projects);
    for (const image of unpublished) errors.push(`Project data names an unpublished link-preview original ${image}; use its -optimized.webp.`);
  }

  if (Array.isArray(articles)) {
    validateUnique(articles, "slug", "article", errors);
    for (const article of articles) {
      const name = article?.title || article?.slug || "unknown article";
      for (const field of REQUIRED_ARTICLE_FIELDS) {
        if (article?.[field] === undefined || article?.[field] === null || article?.[field] === "") errors.push(`Article ${name} is missing required ${field}.`);
      }
      if (article?.href && !fs.existsSync(exportedFileForRoute(outDir, article.href))) errors.push(`Article route missing from static export: ${article.href}`);
      if (article?.coverImage?.startsWith("/") && !mediaExists(publicDir, article.coverImage)) errors.push(`Article ${name} references missing cover image ${article.coverImage}.`);
      const articleDir = path.join(publicDir, "articles", String(article?.slug));
      const images = fs.existsSync(articleDir) ? fs.readdirSync(articleDir, { recursive: true }).filter((file) => /\.(?:png|jpe?g)$/i.test(file)) : [];
      for (const image of images) {
        if (!fs.existsSync(path.join(articleDir, image.replace(/\.[^.]+$/, "-optimized.webp")))) errors.push(`Article ${name} image ${image} has no -optimized.webp copy; re-sync the articles.`);
      }
      for (const preview of Array.isArray(article?.linkPreviews) ? article.linkPreviews : []) {
        const image = preview?.image || "";
        // Signed social-CDN links expire and then 403 (see lib/sync_articles.py EXPIRING_IMAGE_HOSTS).
        if (/^https?:\/\/[^/]*(cdninstagram\.com|fbcdn\.net)\//i.test(image)) errors.push(`Article ${name} link preview uses an expiring CDN image ${image.slice(0, 80)}…; re-sync the article.`);
        else if (image.startsWith("http://")) errors.push(`Article ${name} link preview image is not HTTPS: ${image}.`);
      }
    }
  }

  for (const [file, expected] of [["api/projects.json", projects], ["api/articles.json", articles], ["api/site.json", undefined]]) {
    const target = path.join(publicDir, file);
    const api = readJson(target, errors);
    if (!api || typeof api !== "object" || !Object.hasOwn(api, "data")) {
      errors.push(`Generated API envelope is invalid: public/${file}`);
      continue;
    }
    if (Array.isArray(expected) && api.count !== expected.length) errors.push(`Generated API count is inconsistent: public/${file}`);
  }

  if (!fs.existsSync(path.join(outDir, "index.html"))) errors.push("Static export did not produce out/index.html.");
  else validateInternalLinks(outDir, errors);
  return { ok: errors.length === 0, errors, warnings, projectCount: projects?.length || 0, articleCount: articles?.length || 0 };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = validatePortfolio({
    publicDir: path.resolve(ROOT, args["public-dir"] || "public"),
    outDir: path.resolve(ROOT, args["out-dir"] || "out"),
  });
  const current = readJson(path.join(ROOT, "public/articles/articles.json"), []) || [];
  const redirects = readJson(path.join(ROOT, "firebase.json"), [])?.hosting?.redirects;
  for (const address of droppedArticleAddresses(committedArticles(), current, redirects)) {
    result.errors.push(`Published article address ${address} disappeared. If the article was renamed, restore its address; a new one emails subscribers again. To retire it, add a redirect in firebase.json.`);
  }
  result.ok = result.errors.length === 0;
  const output = path.resolve(ROOT, args.output || "artifacts/validation.json");
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) {
    for (const error of result.errors) console.error(`Validation error: ${error}`);
    process.exit(1);
  }
  console.log(`Portfolio validation passed: ${result.projectCount} projects, ${result.articleCount} articles.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((error) => {
  console.error(`Portfolio validation failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
