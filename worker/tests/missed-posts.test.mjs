import { test, before, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

// Missed social-post alerts: pure detection plus the scheduled check with Notion and Resend mocked.
let mod;
let calls;
let notionPages;
let db;
let notionStatus;
let loseReceipt;
let delivered;

const migration = readFileSync(new URL("../migrations/0003_missed_post_email.sql", import.meta.url), "utf8");
function d1() {
  return {
    prepare(sql) {
      return {
        bind(...params) {
          return {
            async first() { return db.prepare(sql).get(...params); },
            async run() { return { meta: db.prepare(sql).run(...params) }; },
          };
        },
      };
    },
  };
}

before(async () => {
  const out = await build({ entryPoints: ["src/missed-posts.ts"], bundle: true, write: false, format: "esm", target: "es2022" });
  mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
});

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(migration);
  calls = [];
  delivered = new Map();
  notionStatus = 200;
  loseReceipt = false;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: init?.body ? JSON.parse(init.body) : null });
    if (String(url).startsWith("https://api.notion.com/")) return new Response(JSON.stringify({ results: notionPages, has_more: false }), { status: notionStatus });
    if (String(url) === "https://api.resend.com/emails") {
      const key = init.headers["Idempotency-Key"];
      const previous = delivered.get(key);
      if (previous && previous !== init.body) return new Response(null, { status: 409 });
      delivered.set(key, init.body);
      if (loseReceipt) throw new Error("Connection lost after delivery");
      return new Response(JSON.stringify({ id: "email-" + delivered.size }), { status: 200 });
    }
    return new Response("unexpected", { status: 500 });
  };
});
afterEach(() => db.close());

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
const env = { INTAKE_DB: d1(), SOCIAL_NOTION_TOKEN: "read-only", SOCIAL_NOTION_DATA_SOURCE_ID: "ds", RESEND_API_KEY: "k", CONTACT_TO_EMAIL: "owner@example.com", CONTACT_FROM_EMAIL: "from@example.com" };

test("only approved, unpublished posts past the grace period are missed", () => {
  const pages = [
    page("late", "2026-12-09T10:00:00.000-08:00"),
    page("withinGrace", "2026-12-12T07:30:00.000-08:00"),
    page("future", "2026-12-14T09:00:00.000-08:00"),
    page("draft", "2026-12-09T10:00:00.000-08:00", { ready: { checkbox: false } }),
    page("partial", "2026-12-09T10:00:00.000-08:00", { "LinkedIn posted": { checkbox: true } }),
    page("errored", "2026-12-09T10:00:00.000-08:00", { "posting error": { rich_text: [{ plain_text: "HTTP 401" }] } }),
    page("declined", "2026-12-09T10:00:00.000-08:00", { "Review Decision": { select: { name: "Declined" } } }),
    page("posted", "2026-12-09T10:00:00.000-08:00", { posted: { checkbox: true } }),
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
  assert.match(email.body.html, /href="contentmanager:\/\/calendar"/);
  assert.match(email.body.html, /href="https:\/\/www\.notion\.so\/a"/);
  const key = email.init.headers["Idempotency-Key"];
  assert.match(key, /^missed-posts-2026-12-12-production-[0-9a-f]{32}$/);

  calls = [];
  assert.equal((await mod.checkMissedPosts({ ...env, INTAKE_DB: d1() }, new Date("2026-12-12T23:45:00Z"))).status, "deduplicated");
  assert.equal(calls.length, 1);
  calls = [];
  await mod.checkMissedPosts(env, new Date("2026-12-13T00:15:00Z"));
  assert.notEqual(calls[1].init.headers["Idempotency-Key"], key);
});

test("adding, renaming and resolving records does not re-email other misses that day", async () => {
  const a = page("a", "2026-12-09T10:00:00Z");
  const b = page("b", "2026-12-09T10:00:00Z");
  notionPages = [a, b];
  await mod.checkMissedPosts(env, now);
  const renamedA = { ...a, properties: { ...a.properties, Name: { title: [{ plain_text: "Renamed" }] } } };
  notionPages = [page("c", "2026-12-10T10:00:00Z"), renamedA];
  calls = [];
  assert.deepEqual(await mod.checkMissedPosts(env, now), { status: "emailed", missed: 1 });
  assert.match(calls[1].body.text, /Post c/);
  assert.doesNotMatch(calls[1].body.text, /Post b|Renamed/);
  assert.equal(delivered.size, 2);
});

test("Notion outage sends nothing, and receipt loss and restart keep the same pending email", async () => {
  const a = page("a", "2026-12-09T10:00:00Z");
  notionPages = [a];
  notionStatus = 503;
  await assert.rejects(mod.checkMissedPosts(env, now), /notion_503/);
  assert.equal(delivered.size, 0);
  notionStatus = 200;
  loseReceipt = true;
  assert.equal((await mod.checkMissedPosts(env, now)).status, "email_failed");
  assert.equal(delivered.size, 1);
  loseReceipt = false;
  const renamedA = { ...a, properties: { ...a.properties, Name: { title: [{ plain_text: "Renamed" }] } } };
  notionPages = [renamedA, page("b", "2026-12-10T10:00:00Z")];
  const restarted = { ...env, INTAKE_DB: d1() };
  assert.deepEqual(await mod.checkMissedPosts(restarted, now), { status: "emailed", missed: 1 });
  assert.equal(delivered.size, 1);
  assert.deepEqual(await mod.checkMissedPosts(restarted, now), { status: "emailed", missed: 1 });
  assert.equal(delivered.size, 2);
});

test("a resolved pending post is skipped after a failed send", async () => {
  notionPages = [page("a", "2026-12-09T10:00:00Z")];
  loseReceipt = true;
  await mod.checkMissedPosts(env, now);
  notionPages = [page("b", "2026-12-09T10:00:00Z")];
  loseReceipt = false;
  assert.equal((await mod.checkMissedPosts(env, now)).status, "stale_batch_closed");
  assert.equal(delivered.size, 1);
  await mod.checkMissedPosts(env, now);
  assert.equal(delivered.size, 2);
  assert.match([...delivered.values()][1], /Post b/);
});

test("overlapping checks and the isolated inbox test cannot duplicate the digest", async () => {
  notionPages = [page("a", "2026-12-09T10:00:00Z")];
  await Promise.all([mod.checkMissedPosts(env, now), mod.checkMissedPosts(env, now)]);
  assert.equal(delivered.size, 1);
  calls = [];
  assert.deepEqual(await mod.sendMissedPostsTest(env, now), { status: "not_requested" });
  db.prepare("INSERT INTO missed_post_email (day_stream, state) VALUES (?, ?)").run("2026-12-12:test", '{"sent":[]}');
  assert.deepEqual(await mod.sendMissedPostsTest(env, now), { status: "emailed", missed: 1, receipt: "email-2" });
  assert.deepEqual(await mod.sendMissedPostsTest(env, now), { status: "deduplicated", missed: 1, receipt: "email-2" });
  assert.equal(calls.length, 1);
  assert.match(calls[0].body.subject, /Content Manager test/);
  assert.doesNotMatch(calls[0].body.text, /Post a/);
  assert.equal(delivered.size, 2);
});

test("no missed posts sends no email", async () => {
  notionPages = [page("ok", "2026-12-13T10:00:00.000-08:00")];
  assert.deepEqual(await mod.checkMissedPosts(env, now), { status: "none", missed: 0 });
  assert.equal(calls.filter((c) => c.url.includes("resend")).length, 0);
});
