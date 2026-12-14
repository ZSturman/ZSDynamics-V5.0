import Link from "next/link";

import { ExploreByFocus, RecentWriting } from "@/components/home/home-sections";
import { HomeLegacyNavigation } from "@/components/home/home-legacy-navigation";
import { SelectedWork } from "@/components/home/selected-work";
import { PageFrame } from "@/components/layout/page-frame";
import { PortfolioHeader } from "@/components/portfolio-header";
import { PersonJsonLd } from "@/components/seo/person-json-ld";
import { loadArticles } from "@/lib/load-articles";
import { loadProjectsManifest } from "@/lib/load-projects";
import { loadSelectedWorkSlugs } from "@/lib/load-selected-work";
import { getSelectedWork } from "@/lib/project-presentation";
import { profile } from "@/lib/site-content";
import softwareCatalog from "@/content/software-catalog.json";

const SOFTWARE_NOUNS: Record<string, string> = {
  ios: "iPhone and iPad apps",
  mac: "Mac apps",
  cli: "command-line tools",
  web: "browser apps",
  firmware: "firmware installer",
};

const textLink = "inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4";

export default async function PortfolioPage() {
  const [projects, articles, selectedSlugs] = await Promise.all([
    loadProjectsManifest(),
    loadArticles(),
    loadSelectedWorkSlugs(),
  ]);

  return (
    <PageFrame as="main" data-testid="site-page-frame" className="pb-14 md:pb-20">
      <PersonJsonLd />
      <HomeLegacyNavigation />
      <PortfolioHeader />
      <div className="space-y-12 sm:space-y-16">
        <SelectedWork projects={getSelectedWork(projects, undefined, selectedSlugs)} />
        <section aria-labelledby="software-heading" data-analytics-section="home_software" className="border-t border-border pt-5 sm:grid sm:grid-cols-[1fr_2fr] sm:gap-8">
          <h2 id="software-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">Get my software</h2>
          <div>
            <p className="mt-3 max-w-[62ch] text-pretty leading-relaxed text-muted-foreground sm:mt-0">
              Free apps and tools you can use today:{" "}
              {softwareCatalog.groups.map((group) => `${group.items.length} ${SOFTWARE_NOUNS[group.key] ?? group.title.toLowerCase()}`).join(", ")}.
            </p>
            <div className="flex flex-wrap gap-x-5">
              <Link href="/software" className={textLink}>Browse by platform</Link>
              <Link href="/lab" className={textLink}>Research and experiments</Link>
            </div>
          </div>
        </section>
        <section id="projects" aria-labelledby="areas-heading" className="scroll-mt-6 border-t border-border pt-5">
          <div className="sm:grid sm:grid-cols-[1fr_2fr] sm:gap-8">
            <div>
              <h2 id="areas-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">Areas of work</h2>
              <Link href="/projects#projects" className={textLink}>Browse the project archive</Link>
            </div>
            <ExploreByFocus />
          </div>
        </section>
        <section aria-labelledby="background-heading" className="border-t border-border pt-5 sm:grid sm:grid-cols-[1fr_2fr] sm:gap-8">
          <h2 id="background-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">Background</h2>
          <div>
            <p className="mt-3 max-w-[62ch] text-pretty leading-relaxed text-muted-foreground sm:mt-0">{profile.background}</p>
            <Link href="/about" className={textLink}>About me and how I work</Link>
          </div>
        </section>
        <RecentWriting articles={articles} />
        <section aria-labelledby="home-contact-heading" data-analytics-section="home_contact" className="border-t border-border pt-5 sm:grid sm:grid-cols-[1fr_2fr] sm:gap-8">
          <h2 id="home-contact-heading" className="text-2xl font-semibold tracking-tight md:text-3xl">Contact</h2>
          <div>
            <p className="mt-3 max-w-[62ch] text-pretty leading-relaxed text-muted-foreground sm:mt-0">{profile.opportunities}</p>
            <Link href="/contact" className={textLink}>Send me a message</Link>
          </div>
        </section>
      </div>
    </PageFrame>
  );
}
