import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateKeyPairSync, createVerify } from "node:crypto";
import { build } from "esbuild";
import { Miniflare } from "miniflare";

// Read-only iOS app API: authorization, GA4 shaping with partial failures,
// live first-party sessions and release history. Google and GitHub are mocked.

let mf, db;
const PASSWORD = "test-portfolio-admin";
const BASIC = "Basic " + Buffer.from(`portfolio-admin:${PASSWORD}`).toString("base64");
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const SERVICE_ACCOUNT = JSON.stringify({
  client_email: "reporter@example.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }),
  token_uri: "https://oauth2.googleapis.com/token",
});
let gaCalls = [];
let failBatchContaining = null;
let tokenRequests = 0;
let githubDown = false;


function loadSql(file) {
  return readFileSync(file, "utf8")
    .split("\n").map((line) => line.replace(/--.*$/, "")).join("\n")
    .split(";").map((s) => s.trim().replace(/\s*\n\s*/g, " ")).filter(Boolean).join(";\n") + ";";
}

function gaReport(request) {
  const dimNames = (request.dimensions || []).map((d) => d.name);
  const metNames = (request.metrics || []).map((m) => m.name);
  const multi = (request.dateRanges || []).length > 1;
  const headers = { dimensionHeaders: (multi ? [...dimNames, "dateRange"] : dimNames).map((name) => ({ name })), metricHeaders: metNames.map((name) => ({ name })) };
  const metricValues = (scale) => metNames.map((_, i) => ({ value: String((i + 1) * scale) }));
  if (!dimNames.length && multi) return { ...headers, rows: [{ dimensionValues: [{ value: "date_range_0" }], metricValues: metricValues(10) }, { dimensionValues: [{ value: "date_range_1" }], metricValues: metricValues(5) }] };
  if (dimNames[0] === "date") return { ...headers, rows: [{ dimensionValues: [{ value: "20261003" }], metricValues: metricValues(2) }, { dimensionValues: [{ value: "20261201" }], metricValues: metricValues(3) }] };
  if (dimNames[0] === "minutesAgo") return { ...headers, rows: [{ dimensionValues: [{ value: "00" }], metricValues: [{ value: "2" }] }, { dimensionValues: [{ value: "04" }], metricValues: [{ value: "1" }] }] };
  if (!dimNames.length) return { ...headers, rows: [{ metricValues: metricValues(3) }] };
  return { ...headers, rows: [{ dimensionValues: dimNames.map((n) => ({ value: n === "pagePath" ? "/projects/better-workspace" : `${n}-a` })), metricValues: metricValues(7) }] };
}

before(async () => {
  const bundle = await build({
    stdin: { contents: "export { default } from './src/index.ts';", resolveDir: process.cwd() },
    bundle: true, write: false, format: "esm", target: "es2022",
  });
  mf = new Miniflare({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: "2024-11-01",
    d1Databases: ["INTAKE_DB"],
    bindings: {
      ANALYTICS_ADMIN_PASSWORD: PASSWORD, ALLOWED_ORIGINS: "https://zacharysturman.com", INTERNAL_TOKEN: "t",
      CONTACT_FROM_EMAIL: "c@example.com", CONTACT_TO_EMAIL: "o@example.com", RESEND_API_KEY: "k",
      PUBLIC_SITE_URL: "https://site.example", GA_PROPERTY_ID: "123", GA_SERVICE_ACCOUNT_JSON: SERVICE_ACCOUNT,
    },
    outboundService: async (request) => {
      const url = new URL(request.url);
      if (url.hostname === "oauth2.googleapis.com") {
        tokenRequests += 1;
        const assertion = new URLSearchParams(await request.text()).get("assertion");
        const [h, p, s] = assertion.split(".");
        const ok = createVerify("RSA-SHA256").update(`${h}.${p}`).verify(publicKey, Buffer.from(s, "base64url"));
        const claims = JSON.parse(Buffer.from(p, "base64url").toString());
        if (!ok || claims.scope !== "https://www.googleapis.com/auth/analytics.readonly") return new Response("bad", { status: 400 });
        return Response.json({ access_token: "ga-token", expires_in: 3600 });
      }
      if (url.hostname === "analyticsdata.googleapis.com") {
        assert.equal(request.headers.get("Authorization"), "Bearer ga-token");
        const body = await request.json();
        gaCalls.push({ path: url.pathname, body });
        if (url.pathname.endsWith(":batchRunReports")) {
          if (failBatchContaining && body.requests.some((r) => (r.dimensions || []).some((d) => d.name === failBatchContaining))) return Response.json({ error: { message: "quota" } }, { status: 429 });
          return Response.json({ reports: body.requests.map(gaReport) });
        }
        return Response.json(gaReport(body));
      }
      if (url.hostname === "api.github.com") {
        if (githubDown) return new Response("rate limited", { status: 403 });
        return Response.json({ workflow_runs: [{ id: 1, display_title: "Ship it", head_sha: "abc", status: "completed", conclusion: "success", run_started_at: "2026-11-24T00:03:54Z", updated_at: "2026-11-24T00:08:00Z", html_url: "https://github.com/x/y/actions/runs/1" }] });
      }
      if (url.pathname === "/deployment.json") return Response.json({ commitSha: "abc", builtAt: "2026-11-24T00:04:21Z" });
      if (url.pathname === "/projects/projects.json") return Response.json([{ slug: "better-workspace", title: "Better Workspace" }]);
      if (url.pathname === "/articles/articles.json") return Response.json([]);
      return new Response("not found", { status: 404 });
    },
  });
  db = await mf.getD1Database("INTAKE_DB");
  await db.exec(loadSql("migrations/0001_intake.sql"));
  await db.exec(loadSql("migrations/0002_sessions.sql"));
});
after(async () => { await mf?.dispose(); });
beforeEach(async () => {
  gaCalls = []; failBatchContaining = null;
  for (const table of ["analytics_events", "analytics_sessions"]) await db.prepare(`DELETE FROM ${table}`).run();
});

const get = (path, auth = BASIC) => mf.dispatchFetch(`https://api.example.com${path}`, { headers: auth ? { Authorization: auth } : {} });

test("every app route requires the administrator credential", async () => {
  for (const path of ["/analytics/app/overview?start=2026-11-01&end=2026-11-30", "/analytics/app/live", "/analytics/app/releases", "/analytics/app/page?path=/&start=2026-11-01&end=2026-11-30"]) {
    assert.equal((await get(path, null)).status, 401, path);
    assert.equal((await get(path, "Bearer t")).status, 401, `${path} rejects the automation bearer`);
    assert.equal((await get(path, "Basic " + Buffer.from("portfolio-admin:wrong").toString("base64"))).status, 401);
  }
  assert.equal(gaCalls.length, 0, "no GA4 request before authorization");
});

test("overview validates ranges and compares with the preceding period of equal length", async () => {
  assert.equal((await get("/analytics/app/overview?start=2026-11-30&end=2026-11-01")).status, 400);
  assert.equal((await get("/analytics/app/overview?start=2026-02-30&end=2026-03-01")).status, 400, "impossible dates are rejected");
  const res = await get("/analytics/app/overview?start=2026-11-01&end=2026-11-07");
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual([body.range.prevStart, body.range.prevEnd, body.range.days], ["2026-10-25", "2026-10-31", 7]);
  const totals = gaCalls.flatMap((c) => c.body.requests || []).find((r) => !r.dimensions);
  assert.deepEqual(totals.dateRanges, [{ startDate: "2026-11-01", endDate: "2026-11-07" }, { startDate: "2026-10-25", endDate: "2026-10-31" }]);
  assert.equal(body.totals.current.activeUsers, 10, "users come from a range total, not a sum of daily rows");
  assert.equal(body.totals.previous.activeUsers, 5);
  assert.equal(body.totals.current.engagementRate, body.totals.current.engagedSessions / body.totals.current.sessions);
  assert.equal(body.series.length, 7, "one point per day of the range");
  assert.deepEqual([body.series[0].date, body.series[6].date], ["2026-11-01", "2026-11-07"]);
  assert.ok(body.series.every((p) => p.users === 0), "days GA4 omitted are zero-filled");
  assert.equal(body.pages[0].path, "/projects/better-workspace");
  assert.deepEqual(body.warnings, []);
  assert.ok(gaCalls.every((c) => (c.body.requests || []).length <= 5), "GA4 batches stay within five reports");
});

test("a failed GA4 batch becomes a warning while other sections still return", async () => {
  failBatchContaining = "eventName";
  const body = await (await get("/analytics/app/overview?start=2026-10-01&end=2026-10-07")).json();
  assert.equal(body.ok, true);
  assert.equal(body.warnings.length, 1);
  assert.match(body.warnings[0], /events.*429/);
  assert.deepEqual(body.events, []);
  assert.equal(body.totals.current.activeUsers, 10);
  assert.ok(body.pages.length > 0 && body.countries.length > 0, "reports in the other batch still return");
  assert.equal(Object.keys(body.timingsMs).length, 2, "per-batch timings are reported");
});

test("page detail filters both trailing-slash variants of one path", async () => {
  const body = await (await get("/analytics/app/page?path=/projects/better-workspace&start=2026-11-01&end=2026-11-30")).json();
  assert.equal(body.totals.current.views, 10);
  assert.deepEqual(gaCalls[0].body.requests[0].dimensionFilter.filter.inListFilter.values, ["/projects/better-workspace", "/projects/better-workspace/"]);
  assert.equal((await get("/analytics/app/page?path=javascript:x&start=2026-11-01&end=2026-11-30")).status, 400);
});

test("live combines GA4 realtime with first-party sessions seen in 30 minutes, excluding QA", async () => {
  const now = Date.now();
  const insertSession = (id, started, last, qa = null) => db.prepare(
    "INSERT INTO analytics_sessions (session_id, started_at, last_seen_at, received_events, batches, device_category, browser_family, os_family, network_class, country, qa_run, created_at) VALUES (?, ?, ?, 1, 1, 'mobile', 'Safari', 'iOS', 'consumer_or_unknown', 'US', ?, ?)",
  ).bind(id, started, last, qa, started).run();
  const insertView = (id, ts) => db.prepare("INSERT INTO analytics_events (session_id, event_id, tab_id, seq, ts, client_ts, received_at, name, props) VALUES (?, 't-1', 't', 1, ?, ?, ?, 'page_view', ?)")
    .bind(id, ts, ts, ts, JSON.stringify({ path: "/projects/better-workspace", group: "project", slug: "better-workspace", nav: "landing", pv: "pv1" })).run();
  const fresh = "a".repeat(32), stale = "b".repeat(32), qa = "c".repeat(32);
  await insertSession(fresh, now - 120_000, now - 60_000); await insertView(fresh, now - 120_000);
  await insertSession(stale, now - 3 * 3600_000, now - 2 * 3600_000); await insertView(stale, now - 3 * 3600_000);
  await insertSession(qa, now - 60_000, now - 30_000, "session-qa-x"); await insertView(qa, now - 60_000);
  const body = await (await get("/analytics/app/live")).json();
  assert.equal(body.ga.activeUsers, 3);
  assert.equal(body.ga.minutes.length, 30);
  assert.equal(body.ga.minutes[0].users, 2);
  assert.equal(body.ga.minutes[4].users, 1);
  assert.equal(body.ga.minutes[1].users, 0, "missing minutes are zero-filled");
  assert.deepEqual(body.sessions.map((s) => s.id), [fresh]);
  assert.equal(body.sessions[0].landing, "Better Workspace");
});

test("releases reports production deploy runs and the live deployment marker", async () => {
  const body = await (await get("/analytics/app/releases")).json();
  assert.equal(body.runs[0].title, "Ship it");
  assert.equal(body.staleSince, undefined);
  assert.equal(body.deployed.commitSha, "abc");
  assert.ok(tokenRequests <= 1, "the Google access token is reused");
});

test("page series covers the whole range and keeps GA4's values on days with data", async () => {
  const body = await (await get("/analytics/app/page?path=/&start=2026-10-01&end=2026-10-05")).json();
  assert.deepEqual(body.series.map((p) => p.views), [0, 0, 2, 0, 0]);
});

test("when GitHub refuses, releases fall back to the last good history with a warning", async () => {
  await get("/analytics/app/releases?warm=1"); // stores a last-good copy
  githubDown = true;
  try {
    const body = await (await get("/analytics/app/releases?fresh=1")).json();
    assert.equal(body.runs[0].title, "Ship it");
    assert.ok(body.staleSince);
    assert.match(body.warnings[0], /temporarily unavailable/);
  } finally { githubDown = false; }
});
