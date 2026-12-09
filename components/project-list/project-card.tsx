import Link from "next/link";

import { MediaDisplay } from "@/components/ui/media-display";
import { getProjectIdentityMedia } from "@/lib/project-identity";
import { getProjectHref, getProjectSlug } from "@/lib/project-paths";
import { getProjectBadge, getProjectCardSummary } from "@/lib/project-presentation";
import { cn, getOptimizedMediaPath } from "@/lib/utils";
import type { Project } from "@/types";

interface ProjectCardProps {
  project: Project;
  variant?: "list" | "grid" | "featured";
  heading?: "h2" | "h3" | "h4";
  priority?: boolean;
  articleContext?: boolean;
}

export function ProjectCard({ project, variant = "grid", heading: Heading = "h3", priority = false, articleContext = false }: ProjectCardProps) {
  const featured = variant === "featured";
  const list = variant === "list";
  const slug = getProjectSlug(project);
  const archiveMedia = featured
    ? project.images?.featured || project.images?.thumbnail || project.images?.hero || project.images?.banner
    : project.images?.thumbnail;
  const media = articleContext
    ? getProjectIdentityMedia(project).projectVisualSrc
    : archiveMedia && getOptimizedMediaPath(archiveMedia, '/projects/' + (project.folderName || project.id));
  const summary = getProjectCardSummary(project);
  const badge = getProjectBadge(project);
  const pill = badge ? (
    <span
      data-testid="project-status-badge"
      className={cn(
        "pointer-events-none rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-sm",
        badge.tone === "progress" ? "bg-amber-400/95 text-black" : "bg-muted text-muted-foreground",
      )}
    >
      {badge.label}
    </span>
  ) : null;
  const surface = articleContext ? "article_related_project" : featured ? "selected_work" : list ? "project_list" : "project_grid";

  return (
    <Link
      href={getProjectHref(project)}
      prefetch={false}
      data-testid={articleContext ? "article-connected-project-card" : featured ? undefined : list ? "project-list-item-root" : "project-card-root"}
      data-article-project={articleContext ? slug : undefined}
      data-project-id={project.id}
      data-analytics-item={articleContext ? "article_connected_project" : list ? "project_list_item" : "project_card"}
      data-analytics-item-id={slug}
      data-analytics-item-type="project"
      data-analytics-item-label={project.title}
      data-analytics-project-slug={slug}
      data-analytics-project-title={project.title}
      data-analytics-surface={surface}
      data-analytics-featured-project={featured ? slug : undefined}
      className={cn(
        "group min-w-0 rounded-sm text-left",
        list ? "grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-4 border-b border-border py-3 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-6" : "block h-full",
      )}
    >
      {media ? (
        <div
          data-testid={articleContext ? "compact-content-card-media" : list ? "project-list-item-media" : "project-card-media"}
          data-project-id={project.id}
          data-media-role={featured && project.images?.featured ? "featured" : "thumbnail"}
          className={cn("relative overflow-hidden rounded-md bg-muted", articleContext ? "aspect-square" : list ? "aspect-square sm:aspect-video" : "aspect-video")}
        >
          <MediaDisplay
            src={media}
            alt=""
            fill
            sizes={list ? "(min-width: 640px) 128px, 84px" : "(min-width: 640px) 50vw, 100vw"}
            priority={priority}
            autoPlay={false}
            objectFit={articleContext ? "contain" : "cover"}
          />
          {pill && !list ? <span className="absolute left-2 top-2">{pill}</span> : null}
        </div>
      ) : null}
      <div className={cn("min-w-0", !list && media && "pt-3", list && !media && "col-span-2 sm:pl-38", !list && !media && "border-t border-border pt-3")}>
        <Heading className={cn("font-semibold tracking-tight underline-offset-4 group-hover:text-link group-hover:underline", featured ? "text-xl sm:text-2xl" : "text-base sm:text-lg")}>
          {project.title}
        </Heading>
        {pill && (list || !media) ? <div className="mt-1">{pill}</div> : null}
        {summary ? <p className={cn("mt-1 max-w-prose text-pretty leading-relaxed line-clamp-3 text-muted-foreground", featured ? "text-base" : "text-sm")}>{summary}</p> : null}
      </div>
    </Link>
  );
}
