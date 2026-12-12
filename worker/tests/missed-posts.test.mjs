import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

// Missed social-post alerts: pure detection plus the scheduled check with Notion and Resend mocked.
let mod;
let calls;
let notionPages;

before(async () => {
  const out = await build({ entryPoints: ["src/missed-posts.ts"], bundle: true, write: false, format: "esm", target: "es2022" });
  mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
});

beforeEach(() => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: init?.body ? JSON.parse(init.body) : null });
    if (String(url).startsWith("https://api.notion.com/")) return new Response(JSON.stringify({ results: notionPages, has_more: false }), { status: 200 });
    if (String(url) === "https://api.resend.com/emails") return new Response(JSON.stringify({ id: "email-1" }), { status: 200 });
    return new Response("unexpected", { status: 500 });
  };
});

const now = new Date("2026-12-12T16:00:00Z");
function page(id, due, extra = {}) {
  return {
    id, url: `https://www.notion.so/${id}`,
    properties: {
      Name: { title: [{ plain_text: `Post ${id}` }] }, "post date": { date: due ? { start: due } : null },
      ready: { checkbox: true }, posted: { checkbox: false }, "LinkedIn posted": { checkbox: false }, "Bluesky posted": { checkbox: false },
      "LinkedIn URL": { url: null }, "Bluesky URL": { url: null }, "posting error": { rich_text: [] },
      "Review Decision": { select: null }, "Workflow Status": { select: null }, ...extra,
    },
  };
}
const env = { SOCIAL_NOTION_TOKEN: "read-only", SOCIAL_POSTS_DATA_SOURCE_ID: "ds", RESEND_API_KEY: "k", CONTACT_TO_EMAIL: "owner@example.com", CONTACT_FROM_EMAIL: "from@example.com" };

test("only approved, unpublished posts past the grace period are missed", () => {
  const pages = [
    page("late", "2026-12-09T10:00:00.000-08:00"),
    page("withinGrace", "2026-12-12T07:30:00.000-08:00"),
    page("future", "2026-12-14T09:00:00.000-08:00"),
    page("draft", "2026-12-09T10:00:00.000-08:00", { ready: { checkbox: false } }),
    page("partial", "2026-12-09T10:00:00.000-08:00", { "LinkedIn posted": { checkbox: true } }),
    page("errored", "2026-12-09T10:00:00.000-08:00", { "posting error": { rich_text: [{ plain_text: "HTTP 401" }] } }),
    page("declined", "2026-12-09T10:00:00.000-08:00", { "Review Decision": { select: { name: "Declined" } } }),
    page("dateOnlyToday", "2026-12-12"),
    page("held", "2026-12-12T07:45:00.000-08:00", { "Workflow Status": { select: { name: mod.HELD_STATUS } } }),
  ];
  assert.deepEqual(mod.missedPosts(pages, now).map((m) => m.id), ["late", "held"]);
});

test("unconfigured deployments do nothing", async () => {
  assert.deepEqual(await mod.checkMissedPosts({ ...env, SOCIAL_NOTION_TOKEN: "" }, now), { status: "unconfigured" });
  assert.equal(calls.length, 0);
});

test("reads Notion read-only and sends one idempotent email for the missed set", async () => {
  notionPages = [page("a", "2026-12-09T10:00:00.000-08:00"), page("b", "2026-12-10T10:00:00.000-08:00"), page("ok", "2026-12-13T10:00:00.000-08:00")];
  assert.deepEqual(await mod.checkMissedPosts(env, now), { status: "emailed", missed: 2 });
  const [query, email] = calls;
  assert.equal(query.init.method, "POST");
  assert.match(query.url, /\/data_sources\/ds\/query$/);
  assert.equal(query.init.headers.Authorization, "Bearer read-only");
  assert.ok(calls.every((c) => !/\/pages\//.test(c.url)), "never writes pages");
  assert.equal(email.body.subject, "2 scheduled social posts were missed");
  assert.match(email.body.text, /Post a — was due 2026-12-09/);
  const key = email.init.headers["Idempotency-Key"];
  assert.match(key, /^missed-posts-2026-12-12-[0-9a-f]{32}$/);

  // Same set later that day: same key, so Resend sends it at most once; the next day reminds again.
  calls = [];
  await mod.checkMissedPosts(env, new Date("2026-12-12T23:45:00Z"));
  assert.equal(calls[1].init.headers["Idempotency-Key"], key);
  calls = [];
  await mod.checkMissedPosts(env, new Date("2026-12-13T00:15:00Z"));
  assert.notEqual(calls[1].init.headers["Idempotency-Key"], key);
});

test("no missed posts sends no email", async () => {
  notionPages = [page("ok", "2026-12-13T10:00:00.000-08:00")];
  assert.deepEqual(await mod.checkMissedPosts(env, now), { status: "none", missed: 0 });
  assert.equal(calls.filter((c) => c.url.includes("resend")).length, 0);
});
