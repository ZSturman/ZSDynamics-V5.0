"use client"

import { useEffect, useState, Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { ProjectAnalyticsTracker } from "@/components/analytics/project-analytics-tracker"
import { getProjectHref, getProjectSlug } from "@/lib/project-paths"
import ProjectDetails from "@/components/projects-details"
import type { Project } from "@/types"

interface ProjectDetailsClientWrapperProps {
  project: Project
  requestedProject?: string
}

/**
 * Reads the query string. It sits in its own Suspense boundary and renders
 * nothing, so the static HTML of the page hydrates in place. (Wrapping the
 * whole page in the boundary made React replace every server-rendered node
 * after hydration, detaching elements a visitor or test was already using.)
 */
function ProjectSearchParams({
  project,
  requestedProject,
  onCollectionItem,
}: ProjectDetailsClientWrapperProps & { onCollectionItem: (id: string | undefined) => void }) {
  const searchParams = useSearchParams()

  useEffect(() => {
    onCollectionItem(searchParams.get("collectionItem") ?? undefined)

    const params = new URLSearchParams(searchParams.toString())
    const hadLegacyQuery = params.has("project")
    if (hadLegacyQuery) {
      params.delete("project")
    }

    const needsCanonicalPath = Boolean(requestedProject) && requestedProject !== getProjectSlug(project)
    if (hadLegacyQuery || needsCanonicalPath) {
      const newUrl = `${getProjectHref(project)}${params.toString() ? `?${params.toString()}` : ""}`
      // Only the address changes; the same project is already on screen.
      // router.replace would re-render the route and replace the whole page
      // (and any element a visitor is touching); Next.js keeps its router in
      // sync with history.replaceState without re-rendering.
      window.history.replaceState(window.history.state, "", `${newUrl}${window.location.hash}`)
    }
  }, [onCollectionItem, project, requestedProject, searchParams])

  return null
}

export default function ProjectDetailsClientWrapper({ project, requestedProject }: ProjectDetailsClientWrapperProps) {
  const [requestedCollectionItemId, setRequestedCollectionItemId] = useState<string | undefined>()

  return (
    <>
      <Suspense fallback={null}>
        <ProjectSearchParams
          project={project}
          requestedProject={requestedProject}
          onCollectionItem={setRequestedCollectionItemId}
        />
      </Suspense>
      <ProjectAnalyticsTracker
        projectSlug={getProjectSlug(project)}
        projectTitle={project.title}
      />
      <ProjectDetails project={project} requestedCollectionItemId={requestedCollectionItemId} />
    </>
  )
}
