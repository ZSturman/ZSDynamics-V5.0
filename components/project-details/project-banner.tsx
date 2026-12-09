"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2 } from "lucide-react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { MediaDisplay } from "@/components/ui/media-display";
import { getProjectSlug } from "@/lib/project-paths";
import { getProjectBadge, getProjectStage } from "@/lib/project-presentation";
import { trackProjectMediaPlay } from "@/lib/firebase-analytics";
import { cn, formatTextWithNewlines, getOptimizedMediaPath, isVideoFile } from "@/lib/utils";
import type { Project } from "@/types";
import ResourceButtons from "./resource-buttons";

interface ProjectHeaderProps {
  project: Project;
  hideBanner?: boolean;
  showResourceRow?: boolean;
  resourceRow?: ReactNode;
  headerActions?: ReactNode;
}

interface HeaderMedia {
  role: string;
  src: string;
  label: string;
  loop: boolean;
}

export function ProjectHeader({
  project,
  hideBanner = false,
  showResourceRow = true,
  resourceRow,
  headerActions,
}: ProjectHeaderProps) {
  const [activeMedia, setActiveMedia] = useState<HeaderMedia | null>(null);
  const mediaTrigger = useRef<HTMLButtonElement | null>(null);
  const folderPath = `/projects/${project.folderName || project.id}`;
  const bannerRole = project.images?.banner ? "banner" : project.images?.posterLandscape ? "posterLandscape" : project.images?.poster ? "poster" : "thumbnail";
  const posterRole = project.images?.posterPortrait ? "posterPortrait" : "poster";
  const icon = project.images?.icon;
  const heroMedia = project.images?.hero;
  const shortSummary = project.oneLiner?.trim() || project.subtitle?.trim() || project.summary?.split(/\n|(?<=[.!?])\s/)[0]?.trim();
  const stage = getProjectStage(project);
  const badge = getProjectBadge(project);
  const row = resourceRow ?? (showResourceRow && project.resources?.length ? <ResourceButtons project={project} /> : null);

  useEffect(() => {
    const requestedRole = new URLSearchParams(window.location.search).get("headerMedia");
    if (requestedRole !== "hero" && requestedRole !== posterRole) return;
    const src = project.images?.[requestedRole];
    if (!src) return;
    setActiveMedia({
      role: requestedRole,
      src: getOptimizedMediaPath(src, folderPath),
      label: requestedRole === "hero" ? "Hero media" : "Poster preview",
      loop: project.imageSettings?.[requestedRole]?.loop ?? true,
    });
  }, [folderPath, posterRole, project.images, project.imageSettings]);

  function renderMedia(role: "hero" | "banner" | "posterLandscape" | "posterPortrait" | "poster" | "thumbnail", label: string, testId: string, small = false) {
    const src = project.images?.[role];
    if (!src) return null;
    const media = { role, src: getOptimizedMediaPath(src, folderPath), label, loop: project.imageSettings?.[role]?.loop ?? true };
    return (
      <button
        type="button"
        aria-label={`Open ${label.toLowerCase()} for ${project.title}`}
        data-testid="project-header-media-trigger"
        data-project-id={project.id}
        data-media-role={role}
        className={cn("group block w-full rounded-md text-left", small && "max-w-56")}
        onClick={(event) => {
          mediaTrigger.current = event.currentTarget;
          setActiveMedia(media);
          trackProjectMediaPlay({
            projectSlug: getProjectSlug(project),
            projectTitle: project.title,
            mediaKind: isVideoFile(media.src) ? "video" : "image",
            surface: hideBanner ? "project_modal" : "project_page",
          });
        }}
      >
        <span
          data-testid={testId}
          data-project-id={project.id}
          data-media-role={role}
          className={cn("relative block overflow-hidden rounded-md border border-border bg-muted", small ? "aspect-[3/4]" : "aspect-video max-h-[35rem]")}
        >
          <MediaDisplay src={media.src} alt="" fill objectFit="contain" autoPlay={false} loop={media.loop} />
          <span aria-hidden="true" className="absolute bottom-3 right-3 grid size-8 place-items-center rounded-md bg-background/95 text-foreground">
            <Maximize2 className="size-4" />
          </span>
        </span>
      </button>
    );
  }

  return (
    <>
      <header data-testid="project-header" data-project-id={project.id} data-analytics-section="project_header" className="min-w-0 max-w-full space-y-5 pb-6 md:space-y-6">
        <div data-testid="project-header-title-row" className="flex items-start gap-3 sm:gap-4">
          {icon && (
            <div data-testid="project-header-icon" data-project-id={project.id} data-media-role="icon" className="relative mt-1 size-10 shrink-0 overflow-hidden rounded-lg sm:size-12">
              <MediaDisplay src={getOptimizedMediaPath(icon, folderPath)} alt="" fill autoPlay={false} />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-balance break-words text-3xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">{project.title}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {badge ? (
                <span
                  data-testid="project-status-badge"
                  className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", badge.tone === "progress" ? "bg-amber-400/95 text-black" : "bg-muted text-muted-foreground")}
                >
                  {badge.label}
                </span>
              ) : null}
              <span>{stage.label}</span>
            </p>
          </div>
        </div>
        {shortSummary ? <p className="max-w-[65ch] text-pretty text-lg leading-relaxed sm:text-xl">{shortSummary}</p> : null}
        {hideBanner && project.summary?.trim() && project.summary.trim() !== shortSummary ? (
          <p className="max-w-[72ch] whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">
            {formatTextWithNewlines(project.summary)}
          </p>
        ) : null}
        {headerActions}
        {row ? (
          <div data-testid="project-header-resource-row" data-project-id={project.id}>{row}</div>
        ) : null}
        {heroMedia
          ? renderMedia("hero", "Hero media", "project-header-hero")
          : !hideBanner && renderMedia(bannerRole, "Project image", "project-header-banner")}
        {(!hideBanner && heroMedia && project.images?.[bannerRole] && project.images[bannerRole] !== heroMedia) ||
        (project.images?.[posterRole] && (heroMedia || posterRole !== bannerRole || hideBanner)) ? (
          <details className="border-b border-border pb-3 text-sm">
            <summary className="w-fit py-2 font-medium">More project media</summary>
            <div className="grid items-start gap-4 py-2 md:grid-cols-2">
              {!hideBanner && heroMedia && project.images?.[bannerRole] !== heroMedia ? renderMedia(bannerRole, "Project image", "project-header-banner") : null}
              {heroMedia || posterRole !== bannerRole || hideBanner ? renderMedia(posterRole, "Poster preview", "project-header-poster-accent", true) : null}
            </div>
          </details>
        ) : null}
      </header>

      <Dialog open={Boolean(activeMedia)} onOpenChange={(open) => { if (!open) setActiveMedia(null); }}>
        <DialogContent
          data-testid="project-header-media-lightbox"
          className="max-h-[92vh] max-w-[min(96vw,1200px)] overflow-hidden border-border bg-background p-0"
          onCloseAutoFocus={(event) => { if (mediaTrigger.current) { event.preventDefault(); mediaTrigger.current.focus(); } }}
        >
          <div className="border-b border-border px-5 py-3 pr-12">
            <DialogTitle>{project.title}</DialogTitle>
            <DialogDescription>{activeMedia?.label || "Project media"}</DialogDescription>
          </div>
          {activeMedia ? (
            <div className="relative flex h-[min(72vh,850px)] items-center justify-center bg-muted p-3">
              {isVideoFile(activeMedia.src) ? (
                <video src={activeMedia.src} controls loop={activeMedia.loop} playsInline className="max-h-full w-full object-contain" aria-label={`${project.title} ${activeMedia.label}`} />
              ) : (
                <div className="relative h-full w-full">
                  <MediaDisplay src={activeMedia.src} alt={`${project.title} ${activeMedia.label}`} fill objectFit="contain" />
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
