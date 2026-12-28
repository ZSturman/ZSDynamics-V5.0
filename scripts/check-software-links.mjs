#!/usr/bin/env node
// Verifies every external link in content/software-catalog.json, the primary
// resources of curated projects, and the GitHub and App Store links in articles. Exits non-zero on any failure. No dependencies.
import { readFileSync, readdirSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const catalog = JSON.parse(readFileSync(new URL("content/software-catalog.json", root), "utf8"));
const urls = new Set();
for (const group of catalog.groups) for (const item of group.items) {
  for (const url of [item.url, item.source, item.secondary?.url]) if (url?.startsWith("http")) urls.add(url);
}
const updates = JSON.parse(readFileSync(new URL("content/project-updates.json", root), "utf8"));
const curated = readdirSync(new URL("content/projects/", root)).map((slug) => new URL(`content/projects/${slug}/project.json`, root)).filter(existsSync)
  .map((file) => JSON.parse(readFileSync(file, "utf8")));
for (const project of [...curated, ...Object.values(updates)]) {
  for (const resource of project.resources || []) if (resource.url?.startsWith("http")) urls.add(resource.url);
}

const articles = new URL("public/articles/", root);
for (const slug of readdirSync(articles)) {
  const file = new URL(`${slug}/index.md`, articles);
  if (!existsSync(file)) continue;
  for (const [, url] of readFileSync(file, "utf8").matchAll(/\]\((https:\/\/(?:github\.com|apps\.apple\.com)\/[^)\s]+)\)/g)) urls.add(url);
}

async function check(url) {
  for (const method of ["HEAD", "GET"]) {
    try {
      const response = await fetch(url, { method, redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "user-agent": "portfolio-link-check" } });
      if (response.ok) return null;
      if (method === "GET") return response.status;
    } catch (error) {
      if (method === "GET") return error.message;
    }
  }
  return "unreachable";
}

const failures = [];
const unconfirmed = [];
const list = [...urls].sort();
for (let i = 0; i < list.length; i += 8) {
  const batch = list.slice(i, i + 8);
  const results = await Promise.all(batch.map(async (url) => [url, await check(url)]));
  for (const [url, problem] of results) if (problem) {
    // 429 means the host rate-limited this runner (Apple does this to GitHub's), not that the link is dead.
    (problem === 429 ? unconfirmed : failures).push(`${problem}  ${url}`);
  }
}
console.log(`Checked ${list.length} links; ${failures.length} failed, ${unconfirmed.length} rate-limited.`);
for (const line of [...failures, ...unconfirmed]) console.log(`  ${line}`);
process.exit(failures.length ? 1 : 0);
