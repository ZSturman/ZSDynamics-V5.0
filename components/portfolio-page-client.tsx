"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { PortfolioClient } from "@/components/portfolio-client";
import { PageFrame } from "@/components/layout/page-frame";
import { findProjectByAlias, getProjectHref } from "@/lib/project-paths";
import type { Project } from "@/types";

const ProjectModal = dynamic(() => import("@/components/project-modal").then((module) => module.ProjectModal));

export function PortfolioPageClient({ projects, children }: { projects: Project[]; children: ReactNode }) {
  const [legacyPreview, setLegacyPreview] = useState<Project | null>(null);
  const router = useRouter();

  useEffect(() => {
    // Existing ?project= URLs still open the desktop preview or the mobile detail page.
    const syncPreview = () => {
      const url = new URL(window.location.href);
      const alias = url.searchParams.get("project");
      const project = alias ? findProjectByAlias(projects, alias) ?? null : null;
      if (alias && !project) {
        url.searchParams.delete("project");
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
      if (project && window.matchMedia("(max-width: 767px)").matches) {
        url.searchParams.delete("project");
        router.replace(`${getProjectHref(project)}${url.search}${url.hash}`);
        return;
      }
      setLegacyPreview(project);
    };

    syncPreview();
    window.addEventListener("popstate", syncPreview);
    window.addEventListener("resize", syncPreview);
    return () => {
      window.removeEventListener("popstate", syncPreview);
      window.removeEventListener("resize", syncPreview);
    };
  }, [projects, router]);

  const closePreview = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("project");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    setLegacyPreview(null);
  };

  return (
    <PageFrame as="main" data-testid="site-page-frame" className="py-8 md:py-12">
      {children}
      <section className="mt-12 border-t border-border pt-6" aria-label="Project archive">
        <PortfolioClient projects={projects} />
      </section>
      {legacyPreview && <ProjectModal project={legacyPreview} isOpen onClose={closePreview} />}
    </PageFrame>
  );
}
