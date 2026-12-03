const ATTRIBUTION_KEYS = [
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
  "gclid", "dclid", "gbraid", "wbraid",
];

// Campaign labels are public slugs or keywords. Reject email-like and URL
// values instead of transforming them into strings that still identify people.
export function safeCampaignValue(value) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return /^[a-z0-9][a-z0-9 ._~+\-]{0,119}$/i.test(trimmed) ? trimmed : undefined;
}

export function analyticsPageLocation(origin, pathname, search = "") {
  const url = new URL(origin);
  url.pathname = canonicalAnalyticsPath(pathname);
  const incoming = new URLSearchParams(search);
  for (const key of ATTRIBUTION_KEYS) {
    const value = safeCampaignValue(incoming.get(key));
    if (value) url.searchParams.set(key, value);
  }
  return url.href;
}

export function canonicalAnalyticsPath(pathname) {
  return pathname.startsWith("/recallable/deck/") ? "/recallable/deck" : pathname;
}

export function analyticsReferrer(value, origin) {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol)) return "";
    return url.origin === origin ? analyticsPageLocation(origin, url.pathname) : url.origin + "/";
  } catch {
    return "";
  }
}
