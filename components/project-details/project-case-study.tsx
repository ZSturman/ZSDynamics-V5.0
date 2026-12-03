import type { Project, ProjectCaseStudy as CaseStudy } from "@/types";
import { MediaDisplay } from "@/components/ui/media-display";
import { getOptimizedMediaPath } from "@/lib/utils";
import { getProjectSlug } from "@/lib/project-paths";
import { ProjectDisclosure } from "./project-disclosure";

// Rendered in this order; any missing section is skipped.
const SECTIONS: Array<{ key: keyof Omit<CaseStudy, "media">; title: string; technical?: boolean }> = [
  { key: "problem", title: "Problem" },
  { key: "role", title: "My role" },
  { key: "architecture", technical: true, title: "Architecture" },
  { key: "decisions", technical: true, title: "Technical decisions" },
  { key: "challenges", technical: true, title: "Challenges" },
  { key: "validation", technical: true, title: "Validation" },
  { key: "results", title: "Results" },
  { key: "limitations", title: "Limitations and next steps" },
];

function toItems(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  return typeof value === "string" && value.trim() ? [value.trim()] : [];
}

export function hasCaseStudy(project: Project): boolean {
  const caseStudy = project.caseStudy;
  return Boolean(caseStudy && SECTIONS.some((section) => toItems(caseStudy[section.key]).length > 0));
}

/** Optional engineering case study from `caseStudy` metadata; never synthesized. */
export function ProjectCaseStudy({ project }: { project: Project }) {
  const caseStudy = project.caseStudy;
  if (!caseStudy || !hasCaseStudy(project)) return null;

  const sections = SECTIONS.map((section) => ({ ...section, items: toItems(caseStudy[section.key]) })).filter(
    (section) => section.items.length > 0
  );
  const folderPath = `/projects/${project.folderName || project.id}`;
  const media = (caseStudy.media || []).filter((item) => item?.path && item?.alt);

  const renderSection = (section: typeof sections[number]) => (
    <div key={section.key} id={`case-study-${section.key}`} className="max-w-[72ch] scroll-mt-6">
      <h3 className="mb-1.5 font-semibold">{section.title}</h3>
      {section.items.length === 1 ? (
        <p className="whitespace-pre-wrap leading-relaxed text-muted-foreground">{section.items[0]}</p>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5 leading-relaxed text-muted-foreground">
          {section.items.map((item, index) => <li key={index}>{item}</li>)}
        </ul>
      )}
    </div>
  );

  return (
    <section id="case-study" data-testid="project-case-study" aria-labelledby="case-study-heading" className="min-w-0 scroll-mt-6 space-y-4">
      <h2 id="case-study-heading" className="text-2xl font-semibold tracking-tight">Engineering notes</h2>
      {sections.filter((section) => !section.technical).map(renderSection)}
      {sections.some((section) => section.technical) && (
        <ProjectDisclosure id="engineering-details" label="Technical details" slug={getProjectSlug(project)}>
          <div className="space-y-4">{sections.filter((section) => section.technical).map(renderSection)}</div>
        </ProjectDisclosure>
      )}

      {media.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {media.map((item) => (
            <figure key={item.path} className="space-y-1">
              <div className="relative aspect-video overflow-hidden rounded-md border border-border/40 bg-muted">
                <MediaDisplay
                  src={/^https?:\/\//.test(item.path) ? item.path : getOptimizedMediaPath(item.path, folderPath)}
                  alt={item.alt}
                  fill
                  className="object-contain"
                  sizes="(min-width: 640px) 50vw, 100vw"
                />
              </div>
              {item.caption ? <figcaption className="text-xs text-muted-foreground">{item.caption}</figcaption> : null}
            </figure>
          ))}
        </div>
      ) : null}
    </section>
  );
}
