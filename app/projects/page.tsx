import Link from "next/link";

import { SelectedWork } from "@/components/home/selected-work";
import { PortfolioPageClient } from "@/components/portfolio-page-client";
import { loadProjectsManifest } from "@/lib/load-projects";
import { loadSelectedWorkSlugs } from "@/lib/load-selected-work";
import { getSelectedWork } from "@/lib/project-presentation";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata = pageMetadata(
  "Work",
  "Featured work and every project, including software, AI and data, hardware, research, and creative projects.",
  "/projects",
);

export default async function ProjectsPage() {
  const [projects, selectedSlugs] = await Promise.all([loadProjectsManifest(), loadSelectedWorkSlugs()]);

  return (
    <PortfolioPageClient projects={projects}>
      <header className="mb-9">
        <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">Work</h1>
        <p className="mt-3 max-w-2xl text-pretty text-lg text-muted-foreground">
          Software, hardware, research, and creative projects.
        </p>
        <div className="mt-3 flex flex-wrap gap-x-5 text-sm text-link underline underline-offset-4">
          <a href="#projects" className="inline-flex min-h-11 items-center font-medium">All projects</a>
          <Link href="/software" className="inline-flex min-h-11 items-center">Get my software</Link>
        </div>
      </header>
      <SelectedWork projects={getSelectedWork(projects, undefined, selectedSlugs)} title="Featured work" onWorkPage />
    </PortfolioPageClient>
  );
}
