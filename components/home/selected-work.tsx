import Link from "next/link";

import { ProjectCard } from "@/components/project-list/project-card";
import { getProjectSlug } from "@/lib/project-paths";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";

export function SelectedWork({
  projects,
  onWorkPage = false,
  title = "Selected work",
}: {
  projects: Project[];
  onWorkPage?: boolean;
  title?: string;
}) {
  if (!projects.length) return null;
  // Fills every row for 4, 5 or 6 projects: 2+2, 2+3 or 3+3.
  const halfWidthCount = (6 - projects.length) * 2;

  return (
    <section
      id="selected-work"
      aria-labelledby="selected-work-heading"
      data-testid="selected-work"
      data-analytics-section="selected_work"
      data-analytics-section-label="Selected work"
      className="scroll-mt-6 border-t border-border pt-5"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2 id="selected-work-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>
        {!onWorkPage && (
          <Link href="/projects" className="inline-flex min-h-11 items-center text-sm font-medium text-link underline underline-offset-4">
            All work <span aria-hidden="true" className="ml-1.5">→</span>
          </Link>
        )}
      </div>
      <ul className={cn("grid gap-x-6 gap-y-8 sm:grid-cols-6 lg:gap-x-8", onWorkPage && "grid-cols-2 gap-x-4")}>
        {projects.map((project, index) => (
          <li key={project.id} data-testid="selected-work-item" data-project-slug={getProjectSlug(project)} className={cn("min-w-0", onWorkPage ? "sm:col-span-2" : index < halfWidthCount ? "sm:col-span-3" : "sm:col-span-2")}>
            <ProjectCard project={project} variant="featured" priority={index === 0} />
          </li>
        ))}
      </ul>
    </section>
  );
}
