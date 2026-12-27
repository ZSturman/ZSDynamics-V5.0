import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

import { loadCanonicalProjects } from "./media/helpers/project-media-fixtures";
import { gotoHomeReady } from "./helpers/route-readiness";
import type { Project } from "../types";
import { COLLAPSED_CATEGORIES, getProjectCategory } from "../lib/project-presentation";

const projects = loadCanonicalProjects();
const selectedSlugs: string[] = JSON.parse(readFileSync("content/selected-work.json", "utf8")).projects;
const firstFeatured = projects.find(({ slug }) => slug === selectedSlugs[0])!;
const archiveRows = '[data-testid="project-list-item-root"], [data-testid="project-card-root"]';

test("the homepage presents a complete, curated overview", async ({ page }) => {
  await gotoHomeReady(page);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Zachary Sturman");
  await expect(main.getByRole("heading", { level: 2 })).toHaveText(["Selected work", "Get my software", "Areas of work", "Background", "Selected writing", "Contact"]);
  await expect(page.getByTestId("profile-headline")).toContainText("Python automation");
  await expect(page.getByTestId("profile-availability")).toContainText("Seattle");
  await expect(page.getByTestId("profile-availability")).toContainText("Open to on-site, hybrid, remote, and contract opportunities.");
  await expect(page.getByTestId("profile-capabilities").getByRole("term")).toHaveCount(4);
  // Featured cards mix released apps with prototypes, so each one states its stage.
  await expect(page.getByTestId("selected-work").getByTestId("project-stage-label")).toHaveCount(selectedSlugs.length);
  await expect(page.getByTestId("hero-resume-download")).toHaveAttribute("href", "/Zachary Sturman Resume.pdf");
  await expect(page.getByTestId("hero-contact")).toHaveAttribute("href", "/contact");
  await expect(page.locator(archiveRows)).toHaveCount(0);
  const items = page.getByTestId("selected-work-item");
  expect(await items.evaluateAll((entries) => entries.map((item) => item.getAttribute("data-project-slug")))).toEqual(selectedSlugs);
  for (const item of await items.all()) await expect(item.getByRole("link")).toHaveCount(1);
});

test("the complete archive starts with all domains and supports search, list, grid, sorting and grouping", async ({ page }) => {
  await page.goto("/projects#projects");
  await expect(page.getByTestId("project-archive-scope")).toContainText(`${projects.length} of ${projects.length} projects`);
  // Lab and earlier work start closed but stay one click away.
  const openCount = projects.filter((project) => !COLLAPSED_CATEGORIES.has(getProjectCategory(project as unknown as Project).key)).length;
  await expect(page.locator(archiveRows)).toHaveCount(openCount);
  for (const name of [/^Lab/, /^Earlier work/]) {
    const toggle = page.getByTestId("project-group-list").getByRole("button", { name });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  }
  await expect(page.locator(archiveRows)).toHaveCount(projects.length);
  await page.reload();
  await expect(page.locator(archiveRows)).toHaveCount(projects.length);
  // The archive opens grouped by category (Released, Lab, Archive, ...).
  await expect(page.getByTestId("project-group-list")).toHaveCount(1);

  await page.getByRole("searchbox", { name: "Search projects" }).or(page.getByRole("textbox", { name: "Search projects" })).fill(firstFeatured.title);
  // Other projects may mention the title (Idea Review's summary names Better
  // Workspace), so check that the list narrows and still includes the project.
  await expect(page.locator(`${archiveRows.split(", ").map((row) => `${row}[data-analytics-project-slug="${firstFeatured.slug}"]`).join(", ")}`)).toHaveCount(1);
  expect(await page.locator(archiveRows).count()).toBeLessThan(projects.length);
  await expect(page.getByTestId("project-archive-scope")).not.toContainText(`${projects.length} of`);
  await page.getByRole("button", { name: "Clear search", exact: true }).click();
  await page.getByTestId("project-view-mode-trigger").click();
  await expect(page.getByTestId("project-card-root")).toHaveCount(projects.length);

  await openViewSection(page, "Sort by");
  await page.getByRole("menuitemradio", { name: "Title A-Z" }).click();
  await expect(page).toHaveURL(/sort=title-asc/);
  await openViewSection(page, "Group by");
  await page.getByRole("menuitemradio", { name: "Status" }).click();
  await expect(page).toHaveURL(/group=status/);
  await expect(page.getByTestId("project-list-group-heading").first()).toBeVisible();
});

test("search opens matching results inside groups that start closed", async ({ page }) => {
  await page.goto("/projects?q=lost%20%26%20hound");
  await expect(page.locator('[data-analytics-project-slug="lost-and-hound"]').first()).toBeVisible();
});

for (const width of [390, 1280]) {
  test(`archive and curated cards go to the full project at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await gotoHomeReady(page);
    await page.getByTestId("selected-work-item").first().getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/projects/${firstFeatured.slug}$`));

    await page.goto("/projects#projects");
    const row = page.locator(`[data-testid="project-list-item-root"][data-project-id="${firstFeatured.id}"]`);
    await expect(row).toHaveAttribute("href", `/projects/${firstFeatured.slug}`);
    await row.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/projects/${firstFeatured.slug}$`));
    await expect(page.getByRole("heading", { level: 1, name: firstFeatured.title })).toBeVisible();
  });
}

test("legacy homepage query links preserve previews, campaigns and archive filters", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/?project=${firstFeatured.id}&utm_source=legacy`);
  await expect(page.getByTestId("project-modal-content")).toBeVisible();
  await expect(page).toHaveURL(/\/projects\?.*utm_source=legacy/);
  await page.getByTestId("project-modal-open-project-button").click();
  await expect(page).toHaveURL(new RegExp(`/projects/${firstFeatured.slug}\\?utm_source=legacy$`));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/?project=${firstFeatured.id}&utm_source=legacy#project-details`);
  await expect(page).toHaveURL(new RegExp(`/projects/${firstFeatured.slug}\\?utm_source=legacy#project-details$`));
  await page.goto("/?focus=hardware&utm_source=legacy");
  await expect(page).toHaveURL(/\/projects\?focus=hardware&utm_source=legacy#projects$/);
  await expect(page.getByTestId("project-focus-hardware")).toHaveAttribute("aria-pressed", "true");
  await page.goto("/#projects");
  await expect(page).toHaveURL(/\/projects#projects$/);
});

test("status and domain filters can stack", async ({ page }) => {
  await page.goto("/projects#projects");
  await openViewSection(page, "Filters");
  await page.getByRole("menuitemcheckbox", { name: "Complete", exact: true }).click();
  await openViewSection(page, "Filters");
  await page.getByRole("menuitemcheckbox", { name: "Artistic", exact: true }).click();
  const active = page.getByTestId("project-active-filters");
  await expect(active).toContainText("Status: Complete");
  await expect(active).toContainText("Domain: Artistic");
});

async function openViewSection(page: Page, name: string) {
  await page.getByTestId("project-view-options-trigger").click();
  const section = page.getByRole("button", { name, exact: true });
  if (await section.getAttribute("aria-expanded") !== "true") await section.click();
}
