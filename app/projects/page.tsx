import Link from "next/link";

import { SelectedWork } from "@/components/home/selected-work";
import { PortfolioPageClient } from "@/components/portfolio-page-client";
import { loadProjectsManifest } from "@/lib/load-projects";
import { loadSelectedWorkSlugs } from "@/lib/load-selected-work";
import { getSelectedWork } from "@/lib/project-presentation";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata = pageMetadata(
  "Work",
  "Selected work and the complete project archive, including software, AI and data, hardware, research, and creative projects.",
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
          <a href="#projects" className="inline-flex min-h-11 items-center font-medium">Browse the complete archive</a>
          <Link href="/software" className="inline-flex min-h-11 items-center">Get my software</Link>
          <Link href="/lab" className="inline-flex min-h-11 items-center">Lab</Link>
          <Link href="/apps" className="inline-flex min-h-11 items-center">Apps and demos</Link>
        </div>
      </header>
      <SelectedWork projects={getSelectedWork(projects, 3, selectedSlugs)} onWorkPage />
    </PortfolioPageClient>
  );
}
