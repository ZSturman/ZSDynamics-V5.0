import Link from "next/link";

import { PortfolioPageClient } from "@/components/portfolio-page-client";
import { loadProjectsManifest } from "@/lib/load-projects";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata = pageMetadata(
  "Projects",
  "Every project, including software, AI and data, hardware, research, and creative projects.",
  "/projects",
);

export default async function ProjectsPage() {
  const projects = await loadProjectsManifest();

  return (
    <PortfolioPageClient projects={projects}>
      <header className="mb-6">
        <h1 className="text-4xl font-semibold tracking-tight md:text-6xl">Projects</h1>
        <p className="mt-3 max-w-2xl text-pretty text-lg text-muted-foreground">
          Software, hardware, research, and creative projects. To install something, see{" "}
          <Link href="/software" className="text-link underline underline-offset-4">free apps and tools</Link>.
        </p>
      </header>
    </PortfolioPageClient>
  );
}
