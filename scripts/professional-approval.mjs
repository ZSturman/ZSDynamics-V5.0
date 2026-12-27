#!/usr/bin/env node
/**
 * Hold résumé and professional-content changes until the owner approves them.
 *
 *   node scripts/professional-approval.mjs check
 *   node scripts/professional-approval.mjs approve --note "Owner approved …"
 *   node scripts/professional-approval.mjs approve --request artifacts/approval-request.json --note "…"
 *
 * content/professional-approval.json lists the approved version of each item.
 * The daily publisher, the pre-push hook and the production deploy all check
 * it. Only run `approve` for a change the owner has seen and accepted.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RECORD = "content/professional-approval.json";
const FILES = ["public/Zachary Sturman Resume.pdf", "lib/site-content.ts", "content/selected-work.json"];
const STATUS_FIELDS = ["status", "phase"];
const PROFESSIONAL_FIELDS = [...STATUS_FIELDS, "title", "subtitle", "oneLiner", "cardSummary", "summary", "description", "story", "caseStudy"];

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value ?? null;
}

const hash = (value) => crypto.createHash("sha256").update(value).digest("hex").slice(0, 32);

/** Current fingerprint of everything that needs approval. */
export function professionalState(root = ROOT) {
  const read = (file) => fs.readFileSync(path.join(root, file));
  const state = Object.fromEntries(FILES.map((file) => [file, hash(read(file))]));
  // Featured projects and those named in the work history: their wording counts.
  // Every other project: being listed at all, and its status and phase.
  const professional = new Set([
    ...JSON.parse(read("content/selected-work.json")).projects,
    ...[...read("lib/site-content.ts").toString().matchAll(/projectSlug: "([^"]+)"/g)].map((match) => match[1]),
  ]);
  for (const project of JSON.parse(read("public/projects/projects.json"))) {
    const fields = professional.has(project.slug) ? PROFESSIONAL_FIELDS : STATUS_FIELDS;
    state[`project:${project.slug}`] = hash(JSON.stringify(fields.map((field) => stable(project[field]))));
  }
  return state;
}

/** Items whose current version was never approved, in words. */
export function unapprovedChanges(state, approved) {
  const changes = [];
  for (const [item, version] of Object.entries(state)) {
    if (!approved[item]) changes.push(`${item} is new`);
    else if (!approved[item].includes(version)) changes.push(`${item} changed`);
  }
  for (const item of Object.keys(approved)) if (!(item in state)) changes.push(`${item} was removed`);
  return changes;
}

export function checkProfessionalApproval(root = ROOT) {
  const state = professionalState(root);
  const record = JSON.parse(fs.readFileSync(path.join(root, RECORD), "utf8"));
  return { state, changes: unapprovedChanges(state, record.approved || {}) };
}

/** Approve the current version, plus a held request the next sync will produce. */
export function approvedVersions(state, request = {}) {
  const items = [...new Set([...Object.keys(state), ...Object.keys(request)])].sort();
  return Object.fromEntries(items.map((item) => [item, [...new Set([state[item], request[item]].filter(Boolean))]]));
}

function main() {
  const [action, ...rest] = process.argv.slice(2);
  const option = (name) => { const index = rest.indexOf(`--${name}`); return index < 0 ? undefined : rest[index + 1]; };
  if (action === "check") {
    const { changes } = checkProfessionalApproval();
    if (!changes.length) return console.log("Professional content matches the approved version.");
    console.error(`Owner approval required before publishing:\n${changes.map((change) => `  - ${change}`).join("\n")}\nSee docs/setup/professional-approval.md.`);
    process.exit(1);
  }
  const note = option("note")?.trim();
  if (action !== "approve" || !note) throw new Error('Use: check | approve --note "what the owner approved" [--request file]');
  const requestFile = option("request");
  const request = requestFile ? JSON.parse(fs.readFileSync(path.resolve(ROOT, requestFile), "utf8")).state : {};
  const record = { approvedAt: new Date().toISOString(), note, approved: approvedVersions(professionalState(), request) };
  fs.writeFileSync(path.join(ROOT, RECORD), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`Recorded approval of ${Object.keys(record.approved).length} items.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) { console.error(error instanceof Error ? error.message : String(error)); process.exit(1); }
}
