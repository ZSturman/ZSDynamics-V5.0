import { Resource } from "@/types";
import { Button } from "../ui/button";
import { getProjectHref } from "@/lib/project-paths";
import { bestIconPath } from "@/lib/resource-map";
import Image from "next/image";
import Link from "next/link";
import { useBreadcrumb } from "@/lib/breadcrumb-context";
import { trackProjectResourceClick } from "@/lib/firebase-analytics";
import { cn } from "@/lib/utils";
import { Download } from "lucide-react";

export default function ResourceButton({
  resource,
  className,
  iconOnly = false,
  showLabelOnMd = false,
  iconSize = 16,
  prominent = false,
  currentProject
}: {
  resource: Resource;
  className?: string;
  iconOnly?: boolean;
  showLabelOnMd?: boolean;
  iconSize?: number;
  prominent?: boolean;
  currentProject?: { id: string; title?: string; name?: string; slug?: string; href?: string };
}) {

  const { setPreviousPath } = useBreadcrumb();

  // Check if this is a folio resource (local project link)
  const isDownload = resource.category === "download" || resource.type === "download";
  const isFolio = !isDownload && (resource.type === "folio" || resource.type === "Folio" || (typeof resource.url === "string" && resource.url.startsWith("/projects/") && resource.category !== "download"));

  const icon = bestIconPath(isFolio ? "folio" : resource.type, undefined, resource);
  const shouldInvertIcon = icon.startsWith("/icons/") && !icon.startsWith("/icons/favicons/");
  
  
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    trackProjectResourceClick({
      projectSlug: currentProject?.slug || currentProject?.id,
      projectTitle: currentProject?.title || currentProject?.name,
      resourceType: resource.type,
      resourceLabel: resource.label,
      resourceUrl: resource.url,
      isInternal: resource.url.startsWith("/") && !resource.url.startsWith("//"),
      element: e.currentTarget as Element,
    });

    if (isFolio && currentProject) {
      setPreviousPath(getProjectHref(currentProject), currentProject.title || currentProject.name || "Project");
    }
  };

  // The legacy icon controls still open their original destinations.
  const handleLegacyClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    handleClick(event);
    if (isDownload) {
      const link = document.createElement("a");
      link.href = resource.url;
      link.download = "";
      link.click();
      return;
    }
    if (isFolio) window.location.assign(resource.url);
    else window.open(resource.url, "_blank", "noopener,noreferrer");
  };

  if (iconOnly) {
    return (
      <Button
        variant="outline"
        size="icon"
        data-analytics-item="project_resource"
        data-analytics-item-id={resource.id || resource.url}
        data-analytics-item-type={resource.type}
        data-analytics-item-label={resource.label}
        data-analytics-project-slug={currentProject?.slug || currentProject?.id}
        data-analytics-project-title={currentProject?.title || currentProject?.name}
        className={cn(
          "h-9 w-9 shrink-0 rounded-full border-border/70 bg-background/85 text-foreground shadow-sm transition-colors hover:border-primary/40 hover:bg-accent/50",
          className
        )}
        onClick={handleLegacyClick}
        title={resource.label}
        aria-label={resource.label}
      >
        {isDownload ? (
          <Download aria-hidden="true" style={{ width: iconSize, height: iconSize }} />
        ) : (
          <Image
            className={shouldInvertIcon ? "dark:invert" : undefined}
            src={icon}
            alt={resource.type}
            width={iconSize}
            height={iconSize}
          />
        )}
      </Button>
    );
  }
  
  // Show icon only on mobile, with label on md+ screens
  if (showLabelOnMd) {
    return (
      <Button
        variant="ghost"
        data-analytics-item="project_resource"
        data-analytics-item-id={resource.id || resource.url}
        data-analytics-item-type={resource.type}
        data-analytics-item-label={resource.label}
        data-analytics-project-slug={currentProject?.slug || currentProject?.id}
        data-analytics-project-title={currentProject?.title || currentProject?.name}
        className={className || "h-8 w-8 md:h-auto md:w-auto md:px-3 md:py-1.5 shrink-0 "}
        onClick={handleLegacyClick}
        title={resource.label}
      >
        <Image
          className={cn(shouldInvertIcon && "dark:invert", "shrink-0")}
          src={icon}
          alt={resource.type}
          width={iconSize}
          height={iconSize}
        />
        <span className="hidden md:inline ml-1.5 text-xs font-medium truncate max-w-[120px]">
          {resource.label} {isFolio && " - project page"}
        </span>
      </Button>
    );
  }
  
  const internal = resource.url.startsWith("/") && !resource.url.startsWith("//");
  if (isDownload) {
    return (
      <Button
        asChild
        variant={prominent ? "default" : "outline"}
        className={cn("min-h-11 max-w-full justify-start gap-2 whitespace-normal text-left", className)}
      >
        <a
          href={resource.url}
          download
          data-analytics-item="project_resource"
          data-analytics-item-id={resource.id || resource.url}
          data-analytics-item-type={resource.type}
          data-analytics-item-label={resource.label}
          data-analytics-project-slug={currentProject?.slug || currentProject?.id}
          data-analytics-project-title={currentProject?.title || currentProject?.name}
          data-analytics-skip="true"
          onClick={handleClick}
        >
          <Download aria-hidden="true" className="shrink-0" style={{ width: iconSize, height: iconSize }} />
          {resource.label}
        </a>
      </Button>
    );
  }
  return (
    <Button
      asChild
      variant={prominent ? "default" : "ghost"}
      className={cn(
        "min-h-11 max-w-full justify-start whitespace-normal text-left shadow-none",
        !prominent && "px-1 text-link underline underline-offset-4",
        className,
      )}
    >
      <Link
        href={resource.url}
        target={internal ? undefined : "_blank"}
        rel={internal ? undefined : "noopener noreferrer"}
        prefetch={false}
        data-analytics-item="project_resource"
        data-analytics-item-id={resource.id || resource.url}
        data-analytics-item-type={resource.type}
        data-analytics-item-label={resource.label}
        data-analytics-project-slug={currentProject?.slug || currentProject?.id}
        data-analytics-project-title={currentProject?.title || currentProject?.name}
        data-analytics-skip="true"
        onClick={handleClick}
      >
        {resource.label}
      </Link>
    </Button>
  );
}
