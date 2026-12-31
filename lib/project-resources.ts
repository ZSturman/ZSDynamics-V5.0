import type { Project, Resource } from "@/types";
import { resourceAction } from "./product-presentation";
import { isSecondaryResource } from "./project-presentation";

function resourcePriority(resource: Resource): number {
  const label = (resource.label || "").toLowerCase();
  if (/support|setup|project story/.test(label)) return 4;
  if (/app store|install|download/.test(label) || resource.type === "download" || resource.type === "apple") return 0;
  if (/demo|visit|open|play|watch|read/.test(label) || ["web", "website", "visit"].includes(resource.type)) return 1;
  if (/github|repo|source/.test(label) || resource.type === "github") return 2;
  return 3;
}

/** Use the same order in cards and detail pages, before card truncation. */
export function getProjectResources(resources: Resource[] = []): Resource[] {
  return resources.filter(resource => Boolean(resource.url)).slice().sort((a, b) => resourcePriority(a) - resourcePriority(b));
}


/** A project may have one prominent action and still expose every resource below. */
export function getPrimaryProjectResource(project: Project): Resource | undefined {
  const resources = getProjectResources(project.resources).filter((resource) => !isSecondaryResource(resource));
  const chosen = resources.find((resource) => resource.primary);
  if (chosen) return chosen;
  // Something a visitor can install, launch or use comes first; source code is the fallback.
  const order = project.application
    ? ["store", "download", "demo"]
    : ["store", "download", "demo", "external", "internal", "source"];
  for (const action of order) {
    const match = resources.find((resource) => resourceAction(resource) === action);
    if (match) return match;
  }
  return resources[0];
}
