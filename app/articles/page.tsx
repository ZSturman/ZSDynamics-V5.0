import Link from "next/link";
import { pageMetadata } from "@/lib/site-metadata";

import { ArticlesClient } from "@/components/articles/articles-client";
import { PageFrame } from "@/components/layout/page-frame";
import { BreadcrumbTrail } from "@/components/ui/breadcrumb-trail";
import type { ArticleListEntry } from "@/components/articles/article-list-types";
import { loadArticles } from "@/lib/load-articles";
import { loadPublicJsonRecursively } from "@/lib/load-public-json";
import { getProjectHref } from "@/lib/project-paths";
import type { Project } from "@/types";

export const metadata = pageMetadata("Writing", "Technical writing, research, experiments, and the projects behind them.", "/articles");

export const dynamic = "force-static";

export default async function ArticlesPage() {
  const [articles, projects] = await Promise.all([
    loadArticles(),
    loadPublicJsonRecursively<Project>("projects"),
  ]);

  const projectById = new Map(projects.map((project) => [project.id, project]));
  const articleEntries: ArticleListEntry[] = articles.map((article) => ({
    ...article,
    relatedProjects: (article.projectIds || [])
      .map((projectId) => projectById.get(projectId))
      .filter((project): project is Project => Boolean(project))
      .map((project) => ({
        id: project.id,
        title: project.title,
        href: getProjectHref(project),
      })),
  }));

  return (
    <div className="min-h-screen bg-background">
      <PageFrame as="main" data-testid="site-page-frame" className="py-8 md:py-12">
        <div className="space-y-2">
          <BreadcrumbTrail items={[{ label: "Home", href: "/" }, { label: "Writing" }]} />
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Writing</h1>
          <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
            Articles about engineering, research and the projects behind them.
          </p>
          <nav aria-label="Writing collections" className="flex flex-wrap gap-x-5 text-sm">
            <a href="#articles" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">Articles</a>
            <Link href="/work-logs" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">Development logs</Link>
          </nav>
        </div>

        {articles.length === 0 ? (
          <div className="mt-10 rounded-2xl border border-dashed border-border p-8 text-sm text-muted-foreground">
            No articles are published yet.
          </div>
        ) : (
          <section id="articles" aria-label="Articles"><ArticlesClient articles={articleEntries} /></section>
        )}
      </PageFrame>
    </div>
  );
}
