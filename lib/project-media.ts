import fs from "node:fs";
import path from "node:path";

const NAME = /^(.+?)((?:-(?:optimized|thumb|placeholder|preview-\d+))?\.[A-Za-z0-9]+)$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Current public path of a project or article media file named in page code.
 *
 * Media files carry a content hash (`hero.png` is published as
 * `hero-v1a2b3c4d.png`, see lib/media_versions.py), so code names the plain
 * file and this resolves it at build time. Server components only. Throws when
 * no file matches, so a missing image fails the build instead of the page.
 */
export function versionedMediaPath(publicPath: string): string {
  const file = path.join(process.cwd(), "public", publicPath);
  const directory = path.dirname(file);
  const match = NAME.exec(path.basename(file));
  if (match && fs.existsSync(directory)) {
    const [, stem, suffix] = match;
    const pattern = new RegExp(`^${escapeRegExp(stem)}-v[0-9a-f]{8}${escapeRegExp(suffix)}$`);
    const versions = fs.readdirSync(directory).filter((name) => pattern.test(name));
    if (versions.length === 1) {
      return path.posix.join(path.posix.dirname(publicPath), versions[0]);
    }
    if (versions.length > 1) {
      throw new Error(`Several versions of ${publicPath}: ${versions.join(", ")}. Run npm run version-media.`);
    }
  }
  if (fs.existsSync(file)) return publicPath;
  throw new Error(`No published file for ${publicPath}.`);
}
