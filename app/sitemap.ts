import type { MetadataRoute } from "next";

import { loadArticles } from "@/lib/load-articles";
import { loadProjectsManifest } from "@/lib/load-projects";
import { getProjectHref } from "@/lib/project-paths";
import { FOCUS_AREAS } from "@/lib/project-presentation";
import { SITE_URL } from "@/lib/site-metadata";

export const dynamic = "force-static";

function toDate(value: unknown): Date | undefined {
  const parsed = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isNaN(parsed) ? undefined : new Date(parsed);
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [projects, articles] = await Promise.all([loadProjectsManifest(), loadArticles()]);
  const pages = ["", "/projects", "/software", "/lab", "/experience", "/about", "/resume", "/articles", "/work-logs", "/contact", "/privacy"];

  for (const project of projects) {
    const landing = project.application?.landingPath;
    if (landing && !pages.includes(landing)) pages.push(landing);
  }
  pages.push(...["recallable", "better-workspace", "better-signals", "content-manager", "home-page", "screenshot-to-calendar", "iphone-microscope"].flatMap((slug) => [`/${slug}/privacy`, `/${slug}/support`]));
  pages.push("/camera-monitor/privacy", "/files-backups/privacy");
  pages.push("/recallable/demo", "/better-workspace/demo", "/content-manager/demo", "/transactions/demo");
  return [
    ...pages.map((path) => ({ url: `${SITE_URL}${path}` })),
    ...FOCUS_AREAS.map((area) => ({ url: `${SITE_URL}/explore/${area.key}` })),
    ...projects.map((project) => ({ url: `${SITE_URL}${getProjectHref(project)}`, lastModified: toDate(project.updatedAt) })),
    ...articles.map((article) => ({
      url: `${SITE_URL}${article.href}`,
      lastModified: toDate([article.updatedAt, article.publishedAt].filter(Boolean).sort().at(-1)),
    })),
  ];
}
