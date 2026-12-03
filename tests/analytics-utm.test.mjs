import assert from "node:assert/strict";
import test from "node:test";

function installBrowser(href, referrer = "") {
  const store = new Map();
  const replaced = [];
  const url = new URL(href);
  globalThis.window = {
    location: { href, search: url.search, origin: url.origin, pathname: url.pathname, hash: url.hash },
    sessionStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
    },
    history: { replaceState: (...args) => replaced.push(args) },
  };
  globalThis.document = { referrer };
  return { store, replaced };
}

test("campaign parameters are captured for events and left in the URL for GA4's landing page view", async () => {
  const { replaced } = installBrowser(
    "https://zacharysturman.com/?utm_source=email&utm_medium=outreach&utm_campaign=spring-applications",
    "https://mail.example.com/",
  );
  const utm = await import(`../lib/analytics-utm.ts?case=${Date.now()}`);
  utm.captureUtmOnLoad();
  assert.deepEqual(utm.getStoredUtm(), {
    utm_source: "email",
    utm_medium: "outreach",
    utm_campaign: "spring-applications",
    utm_referrer: "mail.example.com",
  });
  assert.equal(replaced.length, 0, "the URL must not be rewritten before GA4 records the landing page view");
  assert.equal(utm.getQaRun(), undefined);
});

test("QA runs are marked with a sanitized identifier", async () => {
  installBrowser("https://zacharysturman.com/?utm_source=qa&zs_qa=Release-2026<script>");
  const utm = await import(`../lib/analytics-utm.ts?case=qa-${Date.now()}`);
  utm.captureUtmOnLoad();
  assert.equal(utm.getQaRun(), "release-2026script");
});

test("page views preserve allow-listed attribution and remove private query and referrer details", async () => {
  const { analyticsPageLocation, analyticsReferrer } = await import("../lib/analytics-page-location.mjs");
  const origin = "https://zacharysturman.com";
  assert.equal(
    analyticsPageLocation(origin, "/projects", "?q=person%40example.com&utm_source=newsletter&utm_term=person%40example.com&token=fixture&utm_campaign=spring&gclid=abc123"),
    origin + "/projects?utm_source=newsletter&utm_campaign=spring&gclid=abc123",
  );
  assert.equal(analyticsReferrer("https://external.example/private-path?q=private", origin), "https://external.example/");
  assert.equal(analyticsReferrer(origin + "/projects?q=private#foo", origin), origin + "/projects");
  assert.equal(analyticsPageLocation(origin, "/recallable/deck/synthetic-deck-id"), origin + "/recallable/deck");
  assert.equal(analyticsReferrer("mailto:person@example.com", origin), "");
});
