/**
 * Read-only JSON API for the owner's iOS analytics app.
 *
 *   GET /analytics/app/overview?start=YYYY-MM-DD&end=YYYY-MM-DD   GA4 aggregates + previous-period comparison
 *   GET /analytics/app/page?path=/projects/x&start=…&end=…        GA4 daily series and totals for one page
 *   GET /analytics/app/live                                        GA4 realtime (30 min) + first-party sessions seen in 30 min
 *   GET /analytics/app/releases                                    production deploys (public GitHub Actions runs)
 *
 * Every route requires the same administrator Basic credential as the explorer.
 * GA4 is read with the reporting service account (GA_SERVICE_ACCOUNT_JSON);
 * when it is missing or a report fails, the response carries a warning and the
 * remaining sections, rather than failing as a whole. Nothing here writes data.
 */

import { hasAnalyticsAccess } from "./analytics-access";
import { loadSessionWindow, titleLookup, type SessionEnv } from "./sessions";
import { analyzeSessions, serializeSession } from "../../lib/session-journeys.mjs";

export interface AppApiEnv extends SessionEnv {
  GA_PROPERTY_ID?: string;
  GA_SERVICE_ACCOUNT_JSON?: string;
  GITHUB_REPOSITORY?: string;
}

const GA_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 864e5;
const MAX_RANGE_DAYS = 800;
const LIVE_WINDOW_MS = 30 * 60 * 1000;
const RELEASE_WORKFLOW = "firebase-hosting-merge.yml";

type GaRow = { dimensionValues?: Array<{ value?: string }>; metricValues?: Array<{ value?: string }> };
type GaResponse = { dimensionHeaders?: Array<{ name: string }>; metricHeaders?: Array<{ name: string }>; rows?: GaRow[] };
type GaRequest = Record<string, unknown>;
type Fetcher = typeof fetch;

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex", ...headers },
  });
}

// ---------------------------------------------------------------------------
// Google service-account access token (RS256 JWT bearer grant)
// ---------------------------------------------------------------------------

let tokenCache: { token: string; expires: number; email: string } | null = null;
let tokenInFlight: Promise<string> | null = null;

function base64Url(bytes: ArrayBuffer | Uint8Array | string): string {
  const raw = typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of raw) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function accessToken(env: AppApiEnv, fetcher: Fetcher, now: number): Promise<string> {
  if (tokenCache && tokenCache.expires - 60_000 > now) return tokenCache.token;
  // Parallel report batches share one token exchange.
  tokenInFlight ??= exchangeToken(env, fetcher, now).finally(() => { tokenInFlight = null; });
  return tokenInFlight;
}

async function exchangeToken(env: AppApiEnv, fetcher: Fetcher, now: number): Promise<string> {
  const credentials = JSON.parse(env.GA_SERVICE_ACCOUNT_JSON || "{}") as { client_email?: string; private_key?: string; token_uri?: string };
  if (!credentials.client_email || !credentials.private_key) throw new Error("service account JSON lacks client_email/private_key");
  if (tokenCache && tokenCache.email === credentials.client_email && tokenCache.expires - 60_000 > now) return tokenCache.token;
  const pem = credentials.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const tokenUri = credentials.token_uri || "https://oauth2.googleapis.com/token";
  const iat = Math.floor(now / 1000);
  const unsigned = `${base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64Url(JSON.stringify({ iss: credentials.client_email, scope: GA_SCOPE, aud: tokenUri, iat, exp: iat + 3600 }))}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const response = await fetcher(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${base64Url(signature)}` }),
  });
  if (!response.ok) throw new Error(`token exchange failed (${response.status})`);
  const body = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error("token exchange returned no access token");
  tokenCache = { token: body.access_token, expires: now + (body.expires_in || 3600) * 1000, email: credentials.client_email };
  return body.access_token;
}

async function gaCall<T>(env: AppApiEnv, fetcher: Fetcher, method: string, body: unknown, now: number): Promise<T> {
  const token = await accessToken(env, fetcher, now);
  const response = await fetcher(`https://analyticsdata.googleapis.com/v1beta/properties/${env.GA_PROPERTY_ID}:${method}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    let detail = "";
    try { detail = ((await response.json()) as { error?: { message?: string } }).error?.message || ""; } catch { /* non-JSON error */ }
    throw new Error(`GA4 ${method} returned ${response.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return (await response.json()) as T;
}

/** Turns a GA4 report into plain objects keyed by dimension/metric name; metrics become numbers. */
export function gaRows(report: GaResponse | undefined): Array<Record<string, string | number>> {
  const dims = (report?.dimensionHeaders || []).map((h) => h.name);
  const mets = (report?.metricHeaders || []).map((h) => h.name);
  return (report?.rows || []).map((row) => {
    const out: Record<string, string | number> = {};
    dims.forEach((name, i) => { out[name] = row.dimensionValues?.[i]?.value ?? ""; });
    mets.forEach((name, i) => { const n = Number(row.metricValues?.[i]?.value); out[name] = Number.isFinite(n) ? n : 0; });
    return out;
  });
}

const dims = (...names: string[]) => names.map((name) => ({ name }));
const mets = (...names: string[]) => names.map((name) => ({ name }));
const desc = (metricName: string) => [{ metric: { metricName }, desc: true }];

function gaConfigured(env: AppApiEnv): boolean {
  return Boolean(env.GA_PROPERTY_ID && env.GA_SERVICE_ACCOUNT_JSON);
}

/** Runs up to five reports per batchRunReports call; failed batches become warnings and empty reports. */
/** Per-batch GA4 latency, returned with each response so slow reports can be identified in production. */
type Timings = Record<string, number>;

async function runReports(env: AppApiEnv, fetcher: Fetcher, labelled: Array<[string, GaRequest]>, warnings: string[], now: number, timings?: Timings): Promise<Map<string, GaResponse>> {
  const out = new Map<string, GaResponse>();
  const chunks: Array<Array<[string, GaRequest]>> = [];
  for (let i = 0; i < labelled.length; i += 5) chunks.push(labelled.slice(i, i + 5));
  await Promise.all(chunks.map(async (chunk) => {
    const started = Date.now();
    try {
      const result = await gaCall<{ reports?: GaResponse[] }>(env, fetcher, "batchRunReports", { requests: chunk.map(([, r]) => r) }, now);
      chunk.forEach(([label], i) => out.set(label, result.reports?.[i] || {}));
    } catch (error) {
      warnings.push(`${chunk.map(([l]) => l).join(", ")}: ${(error as Error).message}`);
    } finally {
      if (timings) timings[chunk.map(([l]) => l).join("+")] = Date.now() - started;
    }
  }));
  return out;
}

// ---------------------------------------------------------------------------
// Date helpers (GA4 interprets dates in the property's reporting time zone)
// ---------------------------------------------------------------------------

function dayNumber(date: string): number {
  return Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / DAY_MS;
}
function dateFromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Validates an inclusive range and returns it with the immediately preceding range of equal length. */
export function parseRange(url: URL): { start: string; end: string; prevStart: string; prevEnd: string; days: number } | null {
  const start = url.searchParams.get("start") || "";
  const end = url.searchParams.get("end") || "";
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) return null;
  const a = dayNumber(start);
  const b = dayNumber(end);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || b - a + 1 > MAX_RANGE_DAYS || dateFromDay(a) !== start || dateFromDay(b) !== end) return null;
  const days = b - a + 1;
  return { start, end, prevStart: dateFromDay(a - days), prevEnd: dateFromDay(a - 1), days };
}

/** One point per day of the range; GA4 omits days without data even with keepEmptyRows. */
export function fillDays<T extends Record<string, unknown>>(rows: Array<Record<string, string | number>>, start: string, end: string, map: (r: Record<string, string | number>) => T, empty: T): Array<T & { date: string }> {
  const byDate = new Map(rows.map((r) => [`${String(r.date).slice(0, 4)}-${String(r.date).slice(4, 6)}-${String(r.date).slice(6, 8)}`, r]));
  const out: Array<T & { date: string }> = [];
  for (let day = dayNumber(start); day <= dayNumber(end); day++) {
    const date = dateFromDay(day);
    const row = byDate.get(date);
    out.push({ date, ...(row ? map(row) : empty) });
  }
  return out;
}

const TOTAL_METRICS = ["activeUsers", "newUsers", "sessions", "engagedSessions", "screenPageViews", "userEngagementDuration", "averageSessionDuration", "eventCount"];

function totalsFrom(report: GaResponse | undefined): { current: Record<string, number> | null; previous: Record<string, number> | null } {
  const rows = gaRows(report);
  const pick = (range: string) => {
    const row = rows.find((r) => r.dateRange === range) || (range === "date_range_0" && rows.length === 1 && !("dateRange" in rows[0]) ? rows[0] : undefined);
    if (!report) return null;
    const totals: Record<string, number> = {};
    for (const name of TOTAL_METRICS) totals[name] = Number(row?.[name] ?? 0);
    totals.engagementRate = totals.sessions > 0 ? totals.engagedSessions / totals.sessions : 0;
    return totals;
  };
  return { current: pick("date_range_0"), previous: pick("date_range_1") };
}

async function cached(request: Request, ttlSeconds: number, build: () => Promise<{ body: unknown; cacheable: boolean }>): Promise<Response> {
  // Keyed by the full URL; the route is checked for authorization before this runs.
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const key = new Request(`https://app-api-cache.internal${new URL(request.url).pathname}${new URL(request.url).search}`);
  if (cache && ttlSeconds > 0) {
    const hit = await cache.match(key).catch(() => undefined);
    if (hit) return json(await hit.json(), 200, { "X-App-Cache": "hit" });
  }
  const { body, cacheable } = await build();
  if (cache && ttlSeconds > 0 && cacheable) {
    await cache.put(key, new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${ttlSeconds}` } })).catch(() => undefined);
  }
  return json(body);
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

async function overview(env: AppApiEnv, url: URL, fetcher: Fetcher, now: number) {
  const range = parseRange(url);
  if (!range) return { error: "invalid_range" as const };
  const warnings: string[] = [];
  if (!gaConfigured(env)) return { body: { ok: true, gaConfigured: false, range, warnings: ["GA4 is not configured on the API (GA_PROPERTY_ID / GA_SERVICE_ACCOUNT_JSON)."] }, cacheable: false };
  const current = [{ startDate: range.start, endDate: range.end }];
  const timings: Timings = {};
  const reports = await runReports(env, fetcher, [
    ["totals", { dateRanges: [...current, { startDate: range.prevStart, endDate: range.prevEnd }], metrics: mets(...TOTAL_METRICS) }],
    ["series", { dateRanges: current, dimensions: dims("date"), metrics: mets("activeUsers", "sessions", "screenPageViews"), orderBys: [{ dimension: { dimensionName: "date" } }], keepEmptyRows: true, limit: 1000 }],
    ["pages", { dateRanges: current, dimensions: dims("pagePath"), metrics: mets("screenPageViews", "activeUsers", "userEngagementDuration"), orderBys: desc("screenPageViews"), limit: 500 }],
    ["countries", { dateRanges: current, dimensions: dims("country"), metrics: mets("activeUsers", "sessions"), orderBys: desc("activeUsers"), limit: 30 }],
    ["regions", { dateRanges: current, dimensions: dims("country", "region"), metrics: mets("activeUsers"), orderBys: desc("activeUsers"), limit: 30 }],
    ["sources", { dateRanges: current, dimensions: dims("sessionSource", "sessionMedium"), metrics: mets("sessions", "activeUsers", "engagedSessions"), orderBys: desc("sessions"), limit: 25 }],
    ["devices", { dateRanges: current, dimensions: dims("deviceCategory"), metrics: mets("activeUsers", "sessions"), orderBys: desc("activeUsers") }],
    ["events", { dateRanges: current, dimensions: dims("eventName"), metrics: mets("eventCount", "totalUsers"), orderBys: desc("eventCount"), limit: 40 }],
    ["landings", { dateRanges: current, dimensions: dims("landingPage"), metrics: mets("sessions", "engagedSessions"), orderBys: desc("sessions"), limit: 25 }],
    ["audience", { dateRanges: current, dimensions: dims("newVsReturning"), metrics: mets("activeUsers") }],
  ], warnings, now, timings);
  const series = reports.has("series")
    ? fillDays(gaRows(reports.get("series")), range.start, range.end, (r) => ({ users: Number(r.activeUsers), sessions: Number(r.sessions), views: Number(r.screenPageViews) }), { users: 0, sessions: 0, views: 0 })
    : [];
  return {
    body: {
      ok: true,
      gaConfigured: true,
      range,
      generatedAt: new Date(now).toISOString(),
      totals: totalsFrom(reports.get("totals")),
      series,
      pages: gaRows(reports.get("pages")).map((r) => ({ path: r.pagePath, views: r.screenPageViews, users: r.activeUsers, engagementSeconds: r.userEngagementDuration })),
      countries: gaRows(reports.get("countries")).map((r) => ({ name: r.country, users: r.activeUsers, sessions: r.sessions })),
      regions: gaRows(reports.get("regions")).map((r) => ({ country: r.country, name: r.region, users: r.activeUsers })),
      sources: gaRows(reports.get("sources")).map((r) => ({ source: r.sessionSource, medium: r.sessionMedium, sessions: r.sessions, users: r.activeUsers, engagedSessions: r.engagedSessions })),
      devices: gaRows(reports.get("devices")).map((r) => ({ name: r.deviceCategory, users: r.activeUsers, sessions: r.sessions })),
      events: gaRows(reports.get("events")).map((r) => ({ name: r.eventName, count: r.eventCount, users: r.totalUsers })),
      landings: gaRows(reports.get("landings")).map((r) => ({ path: r.landingPage, sessions: r.sessions, engagedSessions: r.engagedSessions })),
      audience: gaRows(reports.get("audience")).map((r) => ({ name: r.newVsReturning || "(not set)", users: r.activeUsers })),
      warnings,
      timingsMs: timings,
    },
    cacheable: warnings.length === 0,
  };
}

async function page(env: AppApiEnv, url: URL, fetcher: Fetcher, now: number) {
  const range = parseRange(url);
  const path = url.searchParams.get("path") || "";
  if (!range || !/^\/[A-Za-z0-9/_.~%-]{0,300}$/.test(path)) return { error: "invalid_request" as const };
  const warnings: string[] = [];
  if (!gaConfigured(env)) return { body: { ok: true, gaConfigured: false, path, range, warnings: ["GA4 is not configured on the API."] }, cacheable: false };
  // GA4 records some paths with and without a trailing slash; count both.
  const variants = path === "/" ? ["/"] : [path.replace(/\/$/, ""), `${path.replace(/\/$/, "")}/`];
  const dimensionFilter = { filter: { fieldName: "pagePath", inListFilter: { values: variants } } };
  const current = [{ startDate: range.start, endDate: range.end }];
  const reports = await runReports(env, fetcher, [
    ["totals", { dateRanges: [...current, { startDate: range.prevStart, endDate: range.prevEnd }], dimensionFilter, metrics: mets("screenPageViews", "activeUsers", "userEngagementDuration") }],
    ["series", { dateRanges: current, dimensionFilter, dimensions: dims("date"), metrics: mets("screenPageViews", "activeUsers"), orderBys: [{ dimension: { dimensionName: "date" } }], keepEmptyRows: true, limit: 1000 }],
    ["countries", { dateRanges: current, dimensionFilter, dimensions: dims("country"), metrics: mets("activeUsers"), orderBys: desc("activeUsers"), limit: 10 }],
    ["sources", { dateRanges: current, dimensionFilter, dimensions: dims("sessionSource"), metrics: mets("screenPageViews"), orderBys: desc("screenPageViews"), limit: 10 }],
  ], warnings, now);
  const totalRows = gaRows(reports.get("totals"));
  const pick = (r: string) => {
    const row = totalRows.find((x) => x.dateRange === r);
    return { views: Number(row?.screenPageViews ?? 0), users: Number(row?.activeUsers ?? 0), engagementSeconds: Number(row?.userEngagementDuration ?? 0) };
  };
  return {
    body: {
      ok: true, gaConfigured: true, path, range, generatedAt: new Date(now).toISOString(),
      totals: reports.has("totals") ? { current: pick("date_range_0"), previous: pick("date_range_1") } : null,
      series: reports.has("series")
        ? fillDays(gaRows(reports.get("series")), range.start, range.end, (r) => ({ views: Number(r.screenPageViews), users: Number(r.activeUsers) }), { views: 0, users: 0 })
        : [],
      countries: gaRows(reports.get("countries")).map((r) => ({ name: r.country, users: r.activeUsers })),
      sources: gaRows(reports.get("sources")).map((r) => ({ name: r.sessionSource, views: r.screenPageViews })),
      warnings,
    },
    cacheable: warnings.length === 0,
  };
}

async function live(env: AppApiEnv, fetcher: Fetcher, now: number) {
  const warnings: string[] = [];
  let ga: Record<string, unknown> | null = null;
  if (gaConfigured(env)) {
    const realtime = (label: string, body: GaRequest) =>
      gaCall<GaResponse>(env, fetcher, "runRealtimeReport", body, now).catch((error: Error) => { warnings.push(`GA4 realtime ${label}: ${error.message}`); return undefined; });
    const [total, minutes, pages, countries, devices] = await Promise.all([
      realtime("total", { metrics: mets("activeUsers") }),
      realtime("minutes", { dimensions: dims("minutesAgo"), metrics: mets("activeUsers"), limit: 60 }),
      realtime("pages", { dimensions: dims("unifiedScreenName"), metrics: mets("activeUsers", "screenPageViews"), orderBys: desc("activeUsers"), limit: 15 }),
      realtime("countries", { dimensions: dims("country"), metrics: mets("activeUsers"), orderBys: desc("activeUsers"), limit: 10 }),
      realtime("devices", { dimensions: dims("deviceCategory"), metrics: mets("activeUsers") }),
    ]);
    const byMinute = new Map(gaRows(minutes).map((r) => [Number(r.minutesAgo), Number(r.activeUsers)]));
    ga = {
      activeUsers: total ? Number(gaRows(total)[0]?.activeUsers ?? 0) : null,
      minutes: Array.from({ length: 30 }, (_, i) => ({ minutesAgo: i, users: byMinute.get(i) ?? 0 })),
      pages: gaRows(pages).map((r) => ({ title: r.unifiedScreenName, users: r.activeUsers, views: r.screenPageViews })),
      countries: gaRows(countries).map((r) => ({ name: r.country, users: r.activeUsers })),
      devices: gaRows(devices).map((r) => ({ name: r.deviceCategory, users: r.activeUsers })),
    };
  } else {
    warnings.push("GA4 is not configured on the API (GA_PROPERTY_ID / GA_SERVICE_ACCOUNT_JSON).");
  }

  let sessions: unknown[] = [];
  if (env.INTAKE_DB) {
    try {
      // Sessions are keyed by start time; anything still active started within the last few hours.
      const window = await loadSessionWindow(env.INTAKE_DB, now - 6 * 60 * 60 * 1000, now + 60_000, 500);
      const recentIds = new Set(window.sessions.filter((s) => Number(s.last_seen_at) >= now - LIVE_WINDOW_MS && !s.qa_run).map((s) => s.session_id));
      const titleForPath = await titleLookup(env, now);
      const analysed = analyzeSessions(window.sessions.filter((s) => recentIds.has(s.session_id)), window.events.filter((e) => recentIds.has(String(e.session_id))), { titleForPath });
      sessions = analysed
        .map((s: Parameters<typeof serializeSession>[0]) => serializeSession(s, { titleForPath }))
        .sort((a: { lastAt: number }, b: { lastAt: number }) => b.lastAt - a.lastAt);
    } catch (error) {
      warnings.push(`First-party sessions: ${(error as Error).message}`);
    }
  } else {
    warnings.push("First-party session storage is unavailable.");
  }
  return { ok: true, generatedAt: new Date(now).toISOString(), windowMinutes: 30, ga, sessions, warnings };
}

async function releases(env: AppApiEnv, fetcher: Fetcher) {
  const repo = env.GITHUB_REPOSITORY || "ZSturman/ZSDynamics-V5.0";
  const warnings: string[] = [];
  let runs: Array<Record<string, unknown>> = [];
  try {
    const response = await fetcher(`https://api.github.com/repos/${repo}/actions/workflows/${RELEASE_WORKFLOW}/runs?per_page=100&branch=main`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "portfolio-analytics-app" },
    });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    const body = (await response.json()) as { workflow_runs?: Array<Record<string, unknown>> };
    runs = (body.workflow_runs || []).map((r) => ({
      id: r.id,
      title: String(r.display_title || "").slice(0, 200),
      sha: String(r.head_sha || "").slice(0, 40),
      status: r.status,
      conclusion: r.conclusion,
      startedAt: r.run_started_at || r.created_at,
      updatedAt: r.updated_at,
      url: r.html_url,
    }));
  } catch (error) {
    warnings.push(`Release history: ${(error as Error).message}`);
  }
  let deployed: unknown = null;
  try {
    const base = (env.PUBLIC_SITE_URL || "https://zacharysturman.com").replace(/\/$/, "");
    const response = await fetcher(`${base}/deployment.json`, { headers: { "Cache-Control": "no-cache" } });
    if (response.ok) deployed = await response.json();
  } catch { /* the marker is optional */ }
  return { body: { ok: true, repository: repo, deployed, runs, warnings }, cacheable: warnings.length === 0 };
}

/** Returns a response for /analytics/app/* routes, or null for anything else. */
export async function handleAppApi(request: Request, env: AppApiEnv, fetcher: Fetcher = fetch, now = Date.now()): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/analytics/app/")) return null;
  if (request.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!(await hasAnalyticsAccess(request, env.ANALYTICS_ADMIN_PASSWORD))) return json({ ok: false, error: "analytics_sign_in_required" }, 401);
  try {
    switch (url.pathname) {
      case "/analytics/app/overview": {
        const range = parseRange(url);
        if (!range) return json({ ok: false, error: "invalid_range" }, 400);
        // Ranges that include the last two days are still filling in, so cache them briefly.
        const recent = dayNumber(range.end) >= Math.floor(now / DAY_MS) - 2;
        return cached(request, recent ? 120 : 1800, async () => {
          const result = await overview(env, url, fetcher, now);
          return "error" in result ? { body: { ok: false, error: result.error }, cacheable: false } : result;
        });
      }
      case "/analytics/app/page": {
        const result = await page(env, url, fetcher, now);
        if ("error" in result) return json({ ok: false, error: result.error }, 400);
        return json(result.body);
      }
      case "/analytics/app/live":
        return json(await live(env, fetcher, now));
      case "/analytics/app/releases":
        return cached(request, 300, async () => {
          // GitHub rate-limits unauthenticated calls from shared Cloudflare egress; keep the last good copy for a week.
          const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
          const staleKey = new Request("https://app-api-cache.internal/releases-last-good");
          const result = await releases(env, fetcher);
          const body = result.body as { runs: unknown[]; warnings: string[]; staleSince?: string };
          if (result.cacheable && body.runs.length) {
            await cache?.put(staleKey, new Response(JSON.stringify({ ...body, savedAt: new Date(now).toISOString() }), { headers: { "Cache-Control": "max-age=604800" } })).catch(() => undefined);
          } else if (cache) {
            const stale = await cache.match(staleKey).catch(() => undefined);
            if (stale) {
              const previous = (await stale.json()) as { runs: unknown[]; savedAt?: string };
              body.runs = previous.runs;
              body.staleSince = previous.savedAt;
              body.warnings = [`GitHub is temporarily unavailable; showing release history saved ${previous.savedAt ?? "earlier"}.`];
            }
          }
          return result;
        });
      default:
        return json({ ok: false, error: "not_found" }, 404);
    }
  } catch (error) {
    return json({ ok: false, error: "app_api_failed", detail: (error as Error).message.slice(0, 300) }, 500);
  }
}
