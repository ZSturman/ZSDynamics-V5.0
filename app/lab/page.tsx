import Link from "next/link";

import { ContentPage } from "@/components/layout/content-page";
import { ProjectList } from "@/components/project-list/project-list";
import { loadProjectsManifest } from "@/lib/load-projects";
import { getProjectCategory } from "@/lib/project-presentation";
import { pageMetadata } from "@/lib/site-metadata";

export const metadata = pageMetadata(
  "Lab",
  "Research, experiments and work in progress: prototypes that are not yet released software.",
  "/lab",
);

export default async function LabPage() {
  const projects = (await loadProjectsManifest())
    .filter((project) => project.isPublic !== false && getProjectCategory(project).key === "lab")
    .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  return (
    <ContentPage
      title="Lab"
      wide
      testId="lab-page"
      intro={<>Research experiments, prototypes and projects still in development. Some have public source code; none are presented as finished products. For things you can install or use today, see <Link href="/software" className="text-link underline underline-offset-4">Get my software</Link>.</>}
    >
      <p className="mb-4 text-sm text-muted-foreground">{projects.length} projects, most recently updated first.</p>
      <ProjectList projects={projects} />
    </ContentPage>
  );
}
