import { ProjectCard } from "@/components/project-list/project-card";
import { cn } from "@/lib/utils";
import type { Project } from "@/types";

export function ProjectList({
  viewMode = "list",
  projects,
  grouped = false,
}: {
  viewMode?: "grid" | "list";
  projects: Project[];
  grouped?: boolean;
}) {
  return (
    <ul className={cn(viewMode === "grid" && "grid grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3")}>
      {projects.map((project) => (
        <li key={project.id} className="min-w-0">
          <ProjectCard project={project} variant={viewMode} heading={grouped ? "h4" : "h3"} />
        </li>
      ))}
    </ul>
  );
}
