import Link from "next/link";

import { HomeLegacyNavigation } from "@/components/home/home-legacy-navigation";
import { SelectedWork } from "@/components/home/selected-work";
import { PageFrame } from "@/components/layout/page-frame";
import { PortfolioHeader } from "@/components/portfolio-header";
import { PersonJsonLd } from "@/components/seo/person-json-ld";
import { loadProjectsManifest } from "@/lib/load-projects";
import { loadSelectedWorkSlugs } from "@/lib/load-selected-work";
import { getSelectedWork } from "@/lib/project-presentation";

export default async function PortfolioPage() {
  const [projects, selectedSlugs] = await Promise.all([loadProjectsManifest(), loadSelectedWorkSlugs()]);

  return (
    <PageFrame as="main" data-testid="site-page-frame" className="pb-14 md:pb-20">
      <PersonJsonLd />
      <HomeLegacyNavigation />
      <PortfolioHeader />
      <SelectedWork projects={getSelectedWork(projects, undefined, selectedSlugs)} />
      <p className="mt-10">
        <Link href="/projects" data-testid="home-all-projects" className="inline-flex min-h-11 items-center font-medium text-link underline underline-offset-4">
          See all projects
        </Link>
      </p>
    </PageFrame>
  );
}
