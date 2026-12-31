import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  getProjectEvidence,
  getProjectFocusAreas,
  getProjectStage,
  getUnfinishedStageLabel,
  getSelectedWork,
  isSecondaryResource,
  getProjectCategory,
  groupProjectsByCategory,
  PROJECT_CATEGORIES,
} from "../lib/project-presentation.ts";

const manifest = JSON.parse(readFileSync(new URL("../public/projects/projects.json", import.meta.url), "utf8"));
const selectedSlugs = JSON.parse(readFileSync(new URL("../content/selected-work.json", import.meta.url), "utf8")).projects;

test("projects without any new metadata still derive presentation values", () => {
  const bare = { id: "x", slug: "x", href: "/projects/x", title: "Bare", summary: "", domain: "", status: "", createdAt: null, updatedAt: null };
  assert.deepEqual(getProjectFocusAreas(bare), []);
  assert.equal(getProjectStage(bare).label, "Active development");
  assert.deepEqual(getProjectEvidence(bare), { demo: false, download: false, source: false, liveSite: false, workLogs: 0, articles: 0 });
  // Malformed optional metadata is ignored rather than throwing.
  assert.deepEqual(getProjectFocusAreas({ ...bare, tags: "ESP32", disciplines: "nope", category: 5 }), ["hardware"]);
});

test("explicit disciplines override derived focus areas", () => {
  const project = { title: "P", tags: ["React"], domain: "Technology", disciplines: ["Hardware & Electronics", "research"] };
  assert.deepEqual(getProjectFocusAreas(project), ["hardware", "research"]);
});

test("narrative projects are creative, not software", () => {
  assert.deepEqual(getProjectFocusAreas({ domain: "Narrative", tags: ["Film", "Story"], category: ["Screenplay"] }), ["creative"]);
});

test("stage labels distinguish released, prototype, research, paused, and archived work", () => {
  assert.equal(getProjectStage({ status: "Active", phase: "Released on iOS" }).key, "released");
  assert.equal(getProjectStage({ status: "Active", phase: "Prototype" }).key, "prototype");
  assert.equal(getProjectStage({ status: "Active", phase: "Research" }).key, "research");
  assert.equal(getProjectStage({ status: "Paused", phase: "Production" }).key, "paused");
  assert.equal(getProjectStage({ status: "Deprecated", phase: "" }).key, "archived");
  assert.equal(getProjectStage({ status: "Maintained", phase: "Maintenance" }).key, "maintained");
  // Approved by App Review but not yet released by the developer is not "Released".
  assert.deepEqual(getProjectStage({ status: "Active", phase: "Approved, awaiting release" }), { key: "testing", label: "Approved · awaiting release" });
});

test("unfinished work is labelled with its specific stage; finished work is not", () => {
  assert.equal(getUnfinishedStageLabel({ status: "Active", phase: "In development" }), "Active development");
  assert.equal(getUnfinishedStageLabel({ status: "Active", phase: "Prototype" }), "Working prototype");
  assert.equal(getUnfinishedStageLabel({ status: "Active", phase: "Testing" }), "In testing");
  assert.equal(getUnfinishedStageLabel({ status: "Paused", phase: "Production" }), "Paused");
  for (const p of [{ status: "Active", phase: "Released on iOS" }, { status: "Maintained", phase: "Maintenance" }, { status: "Complete", phase: "Release" }, { status: "Archived", phase: "" }]) {
    assert.equal(getUnfinishedStageLabel(p), null, JSON.stringify(p));
  }
  // Every unfinished phase in use must still be labelled, with wording that isn't "released".
  const unfinished = { Research: "Research experiment", Testing: "In testing", Beta: "In testing", "Waiting for App Review": "Working · still in development", "Approved, awaiting release": "Approved · awaiting release", "Private pilot": "Working · still in development", "Pre-release": "Pre-release" };
  for (const [phase, label] of Object.entries(unfinished)) assert.equal(getUnfinishedStageLabel({ status: "Active", phase }), label);
  assert.equal(getUnfinishedStageLabel(manifest.find((p) => p.slug === "grounded-memory")), "Active development");
  for (const slug of ["camera-monitor", "files-backups", "home-services"]) assert.equal(getUnfinishedStageLabel(manifest.find((p) => p.slug === slug)), null, slug);
});

test("without a ranked list, selected work uses featuredOrder, then unranked featured, capped at six", () => {
  const projects = [
    { id: "a", featured: true, updatedAt: "2026-01-01" },
    { id: "b", featured: true, featuredOrder: 2 },
    { id: "c", featured: false, featuredOrder: 1 },
    { id: "d", featured: true, featuredOrder: 1 },
    { id: "e", featured: true, updatedAt: "2026-05-01" },
  ];
  assert.deepEqual(getSelectedWork(projects).map((p) => p.id), ["d", "b", "e", "a"]);
  assert.equal(getSelectedWork(Array.from({ length: 9 }, (_, i) => ({ id: `${i}`, featured: true }))).length, 6);
});

test("the ranked list is the only ranking control and ignores featured flags", () => {
  const projects = [
    { id: "1", slug: "one", featured: true, featuredOrder: 1 },
    { id: "2", slug: "two", featured: false },
    { id: "3", slug: "hidden", visibility: "private" },
  ];
  assert.deepEqual(getSelectedWork(projects, 6, ["two", "missing", "hidden", "one", "two"]).map((p) => p.slug), ["two", "one"]);
  // Nothing valid in the list: fall back to Notion Featured.
  assert.deepEqual(getSelectedWork(projects, 6, ["missing"]).map((p) => p.slug), ["one"]);
});

test("current selected-work list resolves to 4-6 projects covering software, AI/data, and hardware", () => {
  const selected = getSelectedWork(manifest, 6, selectedSlugs);
  assert.equal(selected.length, selectedSlugs.length, "every listed slug exists in the manifest");
  assert.ok(selected.length >= 4 && selected.length <= 6, `selected ${selected.length}`);
  const focus = new Set(selected.flatMap(getProjectFocusAreas));
  for (const key of ["software", "ai-data", "hardware"]) assert.ok(focus.has(key), `missing ${key}`);
});

test("support and privacy links are secondary actions", () => {
  assert.equal(isSecondaryResource({ type: "website", label: "Support", url: "/x/support" }), true);
  assert.equal(isSecondaryResource({ type: "apple", label: "Install from App Store", url: "https://apps.apple.com" }), false);
});

test("archive categories: explicit override, installable apps, writing, lab fallback", () => {
  const base = { id: "c", slug: "c", href: "/projects/c", title: "C", summary: "", domain: "Technology", createdAt: null, updatedAt: null };
  assert.equal(getProjectCategory({ ...base, portfolioCategory: "hardware" }).key, "hardware");
  assert.equal(getProjectCategory({ ...base, status: "Active", phase: "Released",
    resources: [{ type: "apple", label: "App Store", url: "https://apps.apple.com/app/id1" }] }).key, "released");
  assert.equal(getProjectCategory({ ...base, domain: "Narrative", status: "Complete" }).key, "writing");
  assert.equal(getProjectCategory({ ...base, status: "Active", phase: "Prototype",
    resources: [{ type: "github", label: "Repo", url: "https://github.com/x/y" }] }).key, "lab");
  assert.equal(getProjectCategory({ ...base, status: "Deprecated" }).key, "archive");
});

test("every public project lands in exactly one known category, in display order", () => {
  const groups = groupProjectsByCategory(manifest);
  const order = PROJECT_CATEGORIES.map((category) => category.key);
  assert.deepEqual(groups.map((group) => group.key), order.filter((key) => groups.some((group) => group.key === key)));
  assert.equal(groups.reduce((sum, group) => sum + group.projects.length, 0), manifest.length);
});

test("software catalog entries point at known projects and use free distribution", () => {
  const catalog = JSON.parse(readFileSync(new URL("../content/software-catalog.json", import.meta.url), "utf8"));
  const slugs = new Set(manifest.map((project) => project.slug));
  for (const group of catalog.groups) for (const item of group.items) {
    assert.ok(slugs.has(item.slug), `${item.name}: unknown slug ${item.slug}`);
    assert.ok(item.url && item.action, `${item.name}: missing primary action`);
    assert.ok(!/testflight|appstoreconnect/i.test(item.url), `${item.name}: catalog must link public destinations`);
  }
});

test("projects excluded from the portfolio never reach the published manifest", () => {
  const { slugs } = JSON.parse(readFileSync(new URL("../content/project-exclusions.json", import.meta.url), "utf8"));
  assert.ok(slugs.includes("casino-exit") && slugs.includes("opportunity-discovery"));
  const published = new Set(manifest.map((project) => project.slug));
  assert.deepEqual(slugs.filter((slug) => published.has(slug)), []);
});
