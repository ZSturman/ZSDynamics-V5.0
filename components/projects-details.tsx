import Link from "next/link";

import { ProjectHeader } from "./project-details/project-banner";
import { ProjectContent } from "./project-details/project-description-and-story";
import { ProjectMetadata } from "./project-details/project-metadata";
import { Collection } from "./project-details/collection/collection";
import { ProjectStandaloneAssets } from "./project-details/project-standalone-assets";
import { ProjectWorkLogs } from "./project-details/project-work-logs";
import { ProjectArticles } from "./project-details/project-articles";
import { ProjectCaseStudy } from "./project-details/project-case-study";
import { ProjectDisclosure } from "./project-details/project-disclosure";
import ResourceButton from "./project-details/resource-button";
import ResourceButtons from "./project-details/resource-buttons";
import { hasProjectCollectionItems, hasStandaloneProjectAssets } from "@/lib/project-collections";
import { getProjectHref, getProjectSlug } from "@/lib/project-paths";
import { getPrimaryProjectResource } from "@/lib/project-resources";
import { PageFrame } from "@/components/layout/page-frame";
import { formatTextWithNewlines } from "@/lib/utils";
import type { Project } from "@/types";

/** The page already shows the title, so drop the README's own first heading. */
function withoutReadmeTitle(project: Project): Project {
  return { ...project, readme: { ...project.readme, content: String(project.readme?.content ?? "").replace(/^\s*# .*\n+/, "") } };
}

export default function ProjectDetails({ project, requestedCollectionItemId }: { project: Project; requestedCollectionItemId?: string }) {
  const slug = getProjectSlug(project);
  const overview = [project.subtitle, project.summary].map((text) => text?.trim()).filter((text): text is string =>
    Boolean(text) && text !== project.oneLiner?.trim() && text !== project.description?.trim()
  );
  const overviewParagraphs = [...new Set(overview)];
  const primary = getPrimaryProjectResource(project);
  const hasMoreResources = project.resources?.some((resource) => resource.url && resource !== primary);
  const hasCollection = hasProjectCollectionItems(project, { excludeAssets: true });
  const hasAssets = hasStandaloneProjectAssets(project);
  // `openReadme` shows an instructive README on the page itself, not behind "Documentation and setup".
  const openReadme = project.openReadme === true && Boolean(project.readme?.content?.trim());
  const hasReadme = !openReadme && Boolean(project.readme?.content?.trim());
  const hasArticles = Boolean(project.articles?.length);
  const hasWorkLogs = Boolean(project.workLogs?.length);

  return (
    <PageFrame
      as="main"
      data-project-route={getProjectHref(project)}
      data-project-alias={project.id}
      data-analytics-project-slug={slug}
      data-analytics-project-title={project.title}
      data-analytics-surface="project_page"
      className="max-w-6xl py-5 pb-14 md:py-9 md:pb-20"
    >
      <Link href="/projects" className="mb-4 inline-flex min-h-11 items-center text-sm text-link underline underline-offset-4">
        <span aria-hidden="true" className="mr-2">←</span> Projects
      </Link>
      <ProjectHeader
        project={project}
        showResourceRow={false}
        resourceRow={primary ? (
          <div data-testid="project-primary-actions" data-analytics-section="project_resources">
            <ResourceButton resource={primary} currentProject={project} prominent />
          </div>
        ) : null}
      />

      <div className="space-y-9 md:space-y-12">
        {overviewParagraphs.length > 0 && (
          <section className="max-w-[72ch] space-y-2" aria-labelledby="project-overview-heading">
            <h2 id="project-overview-heading" className="text-xl font-semibold tracking-tight md:text-2xl">Overview</h2>
            {overviewParagraphs.map((text) => (
              <p key={text} className="whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">{formatTextWithNewlines(text)}</p>
            ))}
          </section>
        )}
        <ProjectContent project={project} showReadme={false} />
        {openReadme && <ProjectContent project={withoutReadmeTitle(project)} showNarrative={false} />}
        <ProjectCaseStudy project={project} />
        {hasCollection && (
          <section id="collection" className="min-w-0 scroll-mt-6" data-analytics-section="project_collection">
            <Collection project={project} inModal={false} requestedCollectionItemId={requestedCollectionItemId} />
          </section>
        )}
        {hasAssets && <ProjectStandaloneAssets project={project} />}

        {(hasReadme || hasMoreResources || hasArticles || hasWorkLogs) && (
          <section aria-labelledby="project-further-heading" className="border-t border-border pt-5">
            <h2 id="project-further-heading" className="text-2xl font-semibold tracking-tight">Explore further</h2>
            {hasMoreResources && (
              <ProjectDisclosure id="project-resources" label="Links, downloads and resources" slug={slug}>
                <div data-analytics-section="project_resources">
                  <ResourceButtons project={project} omit={primary} showMessage={false} />
                </div>
              </ProjectDisclosure>
            )}
            {hasReadme && (
              <ProjectDisclosure id="project-documentation" label="Documentation and setup" slug={slug}>
                <ProjectContent project={project} showNarrative={false} />
              </ProjectDisclosure>
            )}
            {hasArticles && <section id="articles" className="mt-6 scroll-mt-6"><ProjectArticles project={project} /></section>}
            {hasWorkLogs && <section id="work-logs" className="mt-6 scroll-mt-6"><ProjectWorkLogs project={project} limit={4} /></section>}
          </section>
        )}

        <section id="project-details" className="max-w-3xl scroll-mt-6">
          <h2 className="mb-3 text-xl font-semibold tracking-tight">Project details</h2>
          <ProjectMetadata project={project} />
        </section>
      </div>
    </PageFrame>
  );
}
