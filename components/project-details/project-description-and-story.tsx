"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Project } from "@/types";
import { ArticleMarkdown } from "@/components/articles/article-markdown";
import { formatTextWithNewlines } from "@/lib/utils";

interface Props {
  project: Project;
}

/**
 * Renders Description / Summary for a project.
 * Behavior:
 * - If neither description nor story -> returns null
 * - If only one is present -> renders it directly (no tabs)
 * - If both are present -> render Tabs to switch between them
 */
export default function ProjectDescriptionAndStory({ project }: Props) {
  const description =
    (project.description && String(project.description).trim()) || "";
  const story = (project.story && String(project.story).trim()) || "";

  const hasDescription = description.length > 0;
  const hasStory = story.length > 0;

  if (!hasDescription && !hasStory) return null;

  // Single renderer used in both the tab and single-view cases
  function RenderContent({
    title,
    content,
  }: {
    title: string;
    content: string;
  }) {
    return (
      <Card>
        <CardContent
          className="p-3 md:p-6"
          data-analytics-section={`project_${title.toLowerCase().replace(/\s+/g, "_")}`}
          data-analytics-section-label={title}
        >
          {title && (
            <h2 className="text-base md:text-xl font-semibold mb-2">{title}</h2>
          )}
          <div className="prose max-w-none whitespace-pre-wrap text-sm md:text-base">
            {formatTextWithNewlines(content)}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (hasDescription && !hasStory) {
    return <RenderContent title="Description" content={description} />;
  }

  if (!hasDescription && hasStory) {
    return <RenderContent title="Summary" content={story} />;
  }

  // Both present -> show tabs
  return (
    <div className="w-full">
      <Tabs defaultValue="story" className="w-full">
        <TabsList className="text-xs md:text-sm">
          <TabsTrigger
            value="story"
            className="text-xs md:text-sm px-2 md:px-4"
          >
            Summary
          </TabsTrigger>
          <TabsTrigger
            value="description"
            className="text-xs md:text-sm px-2 md:px-4"
          >
            Description
          </TabsTrigger>
        </TabsList>

        <TabsContent value="story">
          <RenderContent title="Summary" content={story} />
        </TabsContent>

        <TabsContent value="description">
          <RenderContent title="Description" content={description} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface ProjectContentProps {
  project: Project;
  showReadme?: boolean;
  showNarrative?: boolean;
}

export function ProjectContent({ project, showReadme = true, showNarrative = true }: ProjectContentProps) {
  const description =
    (project.description && String(project.description).trim()) || "";
  const story = (project.story && String(project.story).trim()) || "";
  const readmeContent =
    showReadme && project.readme?.content
      ? String(project.readme.content).trim()
      : "";
  const readmeSourceUrl =
    showReadme && typeof project.readme?.sourceUrl === "string"
      ? project.readme.sourceUrl
      : undefined;

  const hasDescription = showNarrative && description.length > 0;
  const hasStory = showNarrative && story.length > 0;
  const hasReadme = readmeContent.length > 0;

  if (!hasDescription && !hasStory && !hasReadme) return null;

  return (
    <article className="min-w-0 max-w-full space-y-6">
      {hasDescription && (
        <section
          id="description"
          className="min-w-0 max-w-full scroll-mt-24"
          data-analytics-section="project_description"
          data-analytics-section-label="Project description"
        >
          <h2 className="mb-3 text-xl font-semibold tracking-tight text-foreground md:mb-4 md:text-2xl">What I built</h2>
          <div className="max-w-[72ch] whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
            {formatTextWithNewlines(description)}
          </div>
        </section>
      )}

      {hasStory && (
        <section
          id="story"
          className="min-w-0 max-w-full scroll-mt-24"
          data-analytics-section="project_story"
          data-analytics-section-label="Project story"
        >
          <h2 className="mb-3 text-xl font-semibold tracking-tight text-foreground md:mb-4 md:text-2xl">Story</h2>
          <div className="max-w-[72ch] whitespace-pre-wrap break-words leading-relaxed text-foreground/90">
            {formatTextWithNewlines(story)}
          </div>
        </section>
      )}

      {hasReadme && (
        <section
          id="readme"
          data-testid="project-readme"
          data-analytics-section="project_readme"
          data-analytics-section-label="Project readme"
          className="min-w-0 max-w-full scroll-mt-24 overflow-x-clip"
        >
          <div className="rounded-lg border border-border/30 bg-card/25 p-3 md:p-6">
            {readmeSourceUrl ? (
              <div className="mb-4 flex justify-end">
                <Button asChild variant="outline" size="sm">
                  <a
                    data-testid="project-readme-source"
                    data-analytics-project-documentation={project.slug || project.id}
                    href={readmeSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View Source
                    <ArrowUpRight className="size-3.5" />
                  </a>
                </Button>
              </div>
            ) : null}

            <div className="project-readme-markdown min-w-0 max-w-full overflow-x-auto">
              <ArticleMarkdown
                content={readmeContent}
                slug={`${project.slug || project.id}-readme`}
                relativeLinkBaseUrl={readmeSourceUrl}
                embedded
              />
            </div>
          </div>
        </section>
      )}
    </article>
  );
}
