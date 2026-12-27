import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { approvedVersions, checkProfessionalApproval, professionalState, unapprovedChanges } from "../scripts/professional-approval.mjs";
import { buildReport, severityFor } from "../scripts/send-portfolio-report.mjs";

const RESUME = "public/Zachary Sturman Resume.pdf";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-approval-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), typeof value === "string" ? value : JSON.stringify(value));
  };
  const projects = [
    { slug: "featured", title: "Featured", summary: "Before", status: "Active", phase: "Prototype", workLogs: [] },
    { slug: "history", title: "History", summary: "Before", status: "Complete" },
    { slug: "other", title: "Other", summary: "Before", status: "Active", phase: "Prototype" },
  ];
  const save = () => write("public/projects/projects.json", projects);
  write(RESUME, "resume v1");
  write("lib/site-content.ts", 'projectSlug: "history"');
  write("content/selected-work.json", { projects: ["featured"] });
  save();
  const approve = (request) => write("content/professional-approval.json", { approved: approvedVersions(professionalState(root), request) });
  approve();
  return { root, write, projects, save, approve, changes: () => checkProfessionalApproval(root).changes };
}

test("a replaced résumé or edited work history is held", (t) => {
  const f = fixture(t);
  assert.deepEqual(f.changes(), []);
  f.write(RESUME, "resume v2");
  f.write("lib/site-content.ts", 'projectSlug: "history" // edited');
  assert.deepEqual(f.changes(), [`${RESUME} changed`, "lib/site-content.ts changed"]);
});

test("featured and work-history wording is held; routine updates are not", (t) => {
  const f = fixture(t);
  f.projects[0].workLogs = [{ id: "log" }];
  f.projects[0].updatedAt = "2026-12-28";
  f.projects[2].summary = "After";
  f.save();
  assert.deepEqual(f.changes(), []);
  f.projects[0].summary = "After";
  f.projects[1].summary = "After";
  f.save();
  assert.deepEqual(f.changes(), ["project:featured changed", "project:history changed"]);
});

test("a status change, new project or removed project is held for every project", (t) => {
  const f = fixture(t);
  f.projects[2].phase = "Released";
  f.projects.splice(1, 1, { slug: "added", title: "Added", status: "Active" });
  f.save();
  assert.deepEqual(f.changes().sort(), ["project:added is new", "project:history was removed", "project:other changed"]);
});

test("approving a held sync clears both the current site and that exact sync, nothing else", (t) => {
  const f = fixture(t);
  const live = f.projects[0].summary;
  f.projects[0].summary = "Proposed";
  f.save();
  const request = professionalState(f.root);
  f.projects[0].summary = live;
  f.save();
  f.approve(request);
  assert.deepEqual(f.changes(), [], "the approval commit itself must deploy");
  f.projects[0].summary = "Proposed";
  f.save();
  assert.deepEqual(f.changes(), [], "the next sync may publish the approved text");
  f.projects[0].summary = "Different";
  f.save();
  assert.deepEqual(f.changes(), ["project:featured changed"]);
});

test("a missing approval record fails closed", (t) => {
  const f = fixture(t);
  fs.rmSync(path.join(f.root, "content/professional-approval.json"));
  assert.throws(() => f.changes());
  assert.equal(unapprovedChanges({ a: "1" }, {}).length, 1);
});

test("a hold is reported as an approval request, not a failure", () => {
  assert.equal(severityFor("approval-required", "approval_required", true), "ATTENTION");
  const report = buildReport({ status: "approval-required", stage: "approval_required", "production-healthy": "true", error: "Approval needed: project:recallable changed" });
  assert.equal(report.subject, "Portfolio Daily Update — Held for your approval");
  assert.match(report.text, /project:recallable changed/);
  assert.match(report.text, /Nothing from this sync was committed or deployed/);
});

test("every publishing route checks approval", () => {
  for (const file of [".githooks/pre-push", ".github/workflows/portfolio-production-deploy.yml"]) {
    assert.match(fs.readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8"), /professional-approval\.mjs check/, file);
  }
  const publisher = fs.readFileSync(path.resolve(import.meta.dirname, "../scripts/run-hammerspoon-portfolio-publish.mjs"), "utf8");
  assert.ok(publisher.indexOf("checkProfessionalApproval(ROOT)") < publisher.indexOf("commitAndPush(baseSha, ("));
});
