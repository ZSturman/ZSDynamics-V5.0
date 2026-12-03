"use client";

import { analyticsEventIssue, productForPath, resourceAction, type ProductContext } from "./product-presentation";
import type { Analytics } from "firebase/analytics";
import type { FirebaseApp } from "firebase/app";

import { getQaRun, getStoredUtm } from "./analytics-utm";
import { analyticsPageLocation, analyticsReferrer, canonicalAnalyticsPath } from "./analytics-page-location.mjs";
import { getAnalyticsSuppressionReason as evaluateAnalyticsSuppression } from "./analytics-suppression.mjs";
import { destinationCategory } from "./analytics-taxonomy.mjs";
import { isLegacyHomeArchive } from "./project-discovery";
import { sessionEvent, sessionPageView, startSessionStream } from "./session-collector";

type AnalyticsValue = string | number | undefined;
type AnalyticsParams = Record<string, AnalyticsValue>;

type RouteViewInput = {
  pathname: string;
  search: string;
};

type ProjectOpenInput = {
  projectSlug: string;
  projectTitle: string;
  openSurface: string;
};

type ProjectResourceClickInput = {
  projectSlug?: string;
  projectTitle?: string;
  resourceType?: string;
  resourceLabel: string;
  resourceUrl: string;
  isInternal: boolean;
  surface?: string;
  /** The clicked element; used to record where on the page the click happened. */
  element?: Element | null;
};

type ArticleOpenInput = {
  articleSlug: string;
  articleTitle: string;
};

type ArticleSourceClickInput = {
  articleSlug: string;
  articleTitle: string;
  destinationUrl: string;
};

type SocialClickInput = {
  socialNetwork: string;
  destinationUrl: string;
};

type ContentContextInput = {
  projectSlug?: string;
  projectTitle?: string;
  articleSlug?: string;
  articleTitle?: string;
};

type SectionAnalyticsInput = ContentContextInput & {
  sectionKey: string;
  sectionLabel?: string;
  itemId?: string;
  itemType?: string;
  collectionKey?: string;
  mediaRole?: string;
  surface?: string;
};

type SectionEngagementInput = SectionAnalyticsInput & {
  engagementBucket: string;
  visibleTimeSec: number;
};

type ScrollDepthInput = {
  scrollPercent: number;
};

type ProjectItemOpenInput = ContentContextInput & {
  itemId: string;
  itemType?: string;
  itemLabel?: string;
  collectionKey?: string;
  surface?: string;
  interactionType?: string;
};

type ProjectMediaProgressInput = ContentContextInput & {
  mediaKind: "image" | "video" | "3d_model" | "audio" | "game" | "text" | "other";
  mediaRole?: string;
  mediaUrl?: string;
  progressPercent?: number;
  itemId?: string;
  itemType?: string;
  collectionKey?: string;
  surface?: string;
  interactionType: string;
};

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

const requiredConfigEntries = Object.entries(firebaseConfig);
const analyticsEnabled = process.env.NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED === "true";

let appInstance: FirebaseApp | null = null;
let analyticsPromise: Promise<Analytics | null> | null = null;
let lastRouteViewKey = "";
let routeStep = 0;
let activePageContext: AnalyticsParams = {};
let activeGaPage: AnalyticsParams = {};
let previousGaPath = "";
let missingConfigWarned = false;

function canUseBrowser(): boolean {
  return typeof window !== "undefined";
}

/**
 * A fail-closed production guard.  It runs before Firebase Analytics is
 * imported, which prevents automatic GA4 page_view/session events as well as
 * the portfolio's custom events from automated and preview browsing.
 */
export function getAnalyticsSuppressionReason(): string | null {
  if (!canUseBrowser()) return "not_a_browser";
  return evaluateAnalyticsSuppression({
    enabled: analyticsEnabled,
    disabled: process.env.NEXT_PUBLIC_ANALYTICS_DISABLED,
    automationFlag: (window as Window & { __ZS_DISABLE_ANALYTICS__?: boolean }).__ZS_DISABLE_ANALYTICS__,
    hostname: window.location.hostname,
    userAgent: navigator.userAgent,
    webdriver: navigator.webdriver,
    allowedHosts: process.env.NEXT_PUBLIC_ANALYTICS_ALLOWED_HOSTS,
  });
}

function hasCompleteConfig(): boolean {
  return requiredConfigEntries.every(([, value]) => Boolean(value));
}

function warnMissingConfigOnce(): void {
  if (missingConfigWarned || !canUseBrowser() || process.env.NODE_ENV === "production") {
    return;
  }

  missingConfigWarned = true;
  const missingKeys = requiredConfigEntries
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missingKeys.length === 0) {
    console.warn("Firebase analytics is disabled. Set NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED=true to enable it.");
    return;
  }

  console.warn("Firebase analytics is disabled because config is incomplete.", missingKeys);
}

function toStringFlag(value: boolean): string {
  return value ? "true" : "false";
}

function sanitizeAnalyticsText(value: string | undefined, maxLength = 100): string | undefined {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return text ? text.slice(0, maxLength) : undefined;
}

function getViewportCategory(): string {
  if (!canUseBrowser()) {
    return "unknown";
  }

  const width = window.innerWidth;
  if (width < 768) return "mobile";
  if (width < 1024) return "tablet";
  return "desktop";
}

function normalizeDomain(url: string): string {
  if (!canUseBrowser()) {
    return "unknown";
  }

  if (url.startsWith("mailto:")) {
    return "email";
  }

  if (url.startsWith("tel:")) {
    return "phone";
  }

  try {
    const parsedUrl = new URL(url, window.location.origin);
    return parsedUrl.hostname.replace(/^www\./, "") || "local";
  } catch {
    return "unknown";
  }
}

function sanitizeParams(params: AnalyticsParams): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined)
  ) as Record<string, string | number>;
}

function getRouteDetails({ pathname, search }: RouteViewInput): AnalyticsParams {
  const normalizedPath = pathname || "/";
  const searchParams = new URLSearchParams(search);
  const segments = normalizedPath.split("/").filter(Boolean);
  const hasQuery = toStringFlag(searchParams.size > 0);
  const projectQuery = searchParams.get("project") || "";
  const projectAlias = /^[a-z0-9-]{1,80}$/i.test(projectQuery) ? projectQuery : undefined;
  const modalProjectSlug = normalizedPath === "/" || normalizedPath === "/projects" ? projectAlias : undefined;
  const baseDetails = {
    has_query: hasQuery,
    page_path: normalizedPath,
    viewport_category: getViewportCategory(),
    route_surface: modalProjectSlug ? "home_project_modal" : "page",
    modal_context: modalProjectSlug ? "project_modal" : "none",
  };

  if (normalizedPath === "/") {
    return {
      ...baseDetails,
      page_group: "home",
      page_slug: modalProjectSlug || "home",
      project_slug: modalProjectSlug,
    };
  }

  if (segments[0] === "articles") {
    return {
      ...baseDetails,
      page_group: segments[1] ? "article" : "articles",
      page_slug: segments[1] || "articles",
      article_slug: segments[1],
    };
  }

  if (segments[0] === "projects") {
    return {
      ...baseDetails,
      page_group: "project",
      page_slug: segments[1] || "projects",
      project_slug: segments[1],
    };
  }

  if (segments[0] === "work-logs") {
    return {
      ...baseDetails,
      page_group: "work_logs",
      page_slug: projectAlias || "work-logs",
      project_slug: projectAlias,
    };
  }

  return {
    ...baseDetails,
    page_group: "other",
    page_slug: segments.join("/") || "other",
  };
}

async function getAnalyticsInstance(): Promise<Analytics | null> {
  if (!canUseBrowser()) {
    return null;
  }

  if (getAnalyticsSuppressionReason() || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl || !hasCompleteConfig()) {
    warnMissingConfigOnce();
    return null;
  }

  if (!analyticsPromise) {
    analyticsPromise = (async () => {
      const [{ getApps, initializeApp }, analyticsModule] = await Promise.all([
        import("firebase/app"),
        import("firebase/analytics"),
      ]);

      const supported = await analyticsModule.isSupported().catch(() => false);
      if (!supported) {
        return null;
      }

      appInstance = getApps()[0] ?? initializeApp(firebaseConfig);
      const analytics = analyticsModule.initializeAnalytics(appInstance, {
        config: {
          send_page_view: false,
          page_location: analyticsPageLocation(window.location.origin, window.location.pathname, window.location.search),
          page_referrer: analyticsReferrer(document.referrer, window.location.origin),
        },
      });
      analyticsModule.setAnalyticsCollectionEnabled(analytics, true);
      // Controlled QA sessions carry GA4's internal-traffic marker on every
      // hit so reports can exclude them.
      const qaRun = getQaRun();
      if (qaRun) {
        analyticsModule.setDefaultEventParameters({ traffic_type: "internal", qa_run: qaRun });
      }

      return analytics;
    })().catch((error) => {
      if (process.env.NODE_ENV !== "production") {
        console.error("Failed to initialize Firebase analytics.", error);
      }
      return null;
    });
  }

  return analyticsPromise;
}

async function logAnalyticsEvent(name: string, params: AnalyticsParams = {}): Promise<void> {
  const utm = getStoredUtm();
  const qaRun = getQaRun();
  const merged: AnalyticsParams = {
    ...utm,
    ...(qaRun ? { traffic_type: "internal", qa_run: qaRun } : {}),
    ...activePageContext,
    ...activeGaPage,
    ...params,
  };

  const issue = analyticsEventIssue(name, merged, products);
  if (issue) {
    if (process.env.NODE_ENV !== "production") console.warn(`Analytics event rejected: ${issue}`);
    return;
  }

  // Test-only observer: browser tests define this array to verify which
  // events fire (analytics stays suppressed for them). Absent in production.
  const observer = canUseBrowser()
    ? (window as Window & { __ZS_ANALYTICS_LOG__?: Array<{ name: string; params: AnalyticsParams }> }).__ZS_ANALYTICS_LOG__
    : undefined;
  if (Array.isArray(observer)) {
    observer.push({ name, params: sanitizeParams(merged) });
  }

  // First-party session stream (allow-listed params only; own gate).
  if (name !== "page_view") {
    try { sessionEvent(name, merged); } catch { /* never break the page */ }
  }

  const analytics = await getAnalyticsInstance();
  if (!analytics) {
    return;
  }

  const analyticsModule = await import("firebase/analytics");
  try {
    if (name === "page_view") {
      // Keep Google-tag engagement events on the same sanitized page context.
      const tag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
      tag?.("config", firebaseConfig.measurementId, {
        update: true,
        send_page_view: false,
        page_location: merged.page_location,
        page_referrer: merged.page_referrer,
        page_title: merged.page_title,
      });
    }
    analyticsModule.logEvent(analytics, name, sanitizeParams(merged));
  } catch { /* analytics must not interfere with navigation or actions */ }
}

export function initializeAnalytics(): void {
  startSessionStream({ gate: getAnalyticsSuppressionReason, qaRun: getQaRun });
  void getAnalyticsInstance();
}

/**
 * Where a click happened: the nearest explicit analytics surface (card grid,
 * list, modal, selected work, footer...) or the page type, plus the nearest
 * tagged section. Derived from the clicked element, never from whatever
 * section was last visible.
 */
export function clickContext(element?: Element | null): { surface: string; source_section?: string } {
  const surfaceHost = element?.closest<HTMLElement>("[data-analytics-surface]");
  const sectionHost = element?.closest<HTMLElement>("[data-analytics-section]");
  const section = sectionHost?.dataset.analyticsSection;
  if (surfaceHost?.dataset.analyticsSurface) return { surface: surfaceHost.dataset.analyticsSurface, source_section: section };
  const group = typeof activePageContext.page_group === "string" ? activePageContext.page_group : "other";
  const surface = activePageContext.modal_context === "project_modal" ? "project_modal"
    : group === "project" ? (activePageContext.project_slug ? "project_page" : "project_index")
      : group === "product" ? "product_page" : group === "home" ? "home" : group;
  return { surface, source_section: section };
}

export function trackRouteView(input: RouteViewInput, restored = false): void {
  const params = new URLSearchParams(input.search);
  if (input.pathname === "/" && (isLegacyHomeArchive(params) || window.location.hash === "#projects")) return;
  const preview = params.get("project") || "";
  const modal = input.pathname === "/projects" && /^[a-z0-9-]{1,80}$/i.test(preview) ? preview : "";
  if (modal && window.matchMedia("(max-width: 767px)").matches) return;

  const rendered = document.querySelector<HTMLElement>("main[data-project-route]");
  const canonical = rendered?.dataset.projectRoute;
  const pathname = canonical && input.pathname === `/projects/${rendered.dataset.projectAlias}`
    ? canonical
    : canonicalAnalyticsPath(input.pathname);
  const routeKey = `${pathname}:${modal}`;
  if (routeKey === lastRouteViewKey && !restored) {
    return;
  }

  const previousPageGroup = activePageContext.page_group;
  const previousPageSlug = activePageContext.page_slug;
  const product = productForPath(products, input.pathname);
  const routeDetails = { ...getRouteDetails({ ...input, pathname }), ...(product ? {
    page_group: "product", page_slug: product.slug, product_id: product.id, product_slug: product.slug,
  } : {}) };
  routeStep += 1;
  lastRouteViewKey = routeKey;
  activePageContext = routeDetails;
  viewedProjects.clear();
  viewedArticles.clear();

  try {
    sessionPageView({ path: pathname || "/", group: String(routeDetails.page_group || "other"), slug: String(routeDetails.page_slug || ""), modal: modal || undefined }, restored);
  } catch { /* never break navigation */ }
  if (pathname !== previousGaPath || restored) {
    const origin = window.location.origin;
    activeGaPage = {
      page_location: analyticsPageLocation(origin, pathname, previousGaPath && !restored ? "" : input.search),
      page_referrer: previousGaPath && !restored
        ? analyticsPageLocation(origin, previousGaPath)
        : analyticsReferrer(document.referrer, origin),
      page_title: document.title,
    };
    previousGaPath = pathname;
    void logAnalyticsEvent("page_view");
  }
  if (product) void logAnalyticsEvent("product_view", { product_id: product.id, product_slug: product.slug, surface: input.pathname.endsWith("/demo") ? "demo_page" : "product_page" });
  void logAnalyticsEvent("portfolio_route_view", {
    ...routeDetails,
    previous_page_group: typeof previousPageGroup === "string" ? previousPageGroup : "entry",
    previous_page_slug: typeof previousPageSlug === "string" ? previousPageSlug : "entry",
    route_step: routeStep,
  });
}

// Only successful page/modal mounts emit opens; link clicks are not views.
const viewedProjects = new Set<string>();
const viewedArticles = new Set<string>();
export function trackProjectOpen(input: ProjectOpenInput): void {
  if (!["project_page", "home_project_modal"].includes(input.openSurface)) return;
  if (canUseBrowser()) trackRouteView({ pathname: window.location.pathname, search: window.location.search });
  if (viewedProjects.has(input.projectSlug)) return;
  viewedProjects.add(input.projectSlug);
  void logAnalyticsEvent("project_open", { project_slug: input.projectSlug, project_title: input.projectTitle, open_surface: input.openSurface });
}

export function trackProjectResourceClick(input: ProjectResourceClickInput): void {
  const product = products.find((p) => p.slug === input.projectSlug || p.id === input.projectSlug);
  const action = resourceAction({ url: input.resourceUrl, label: input.resourceLabel, type: input.resourceType || "" });
  const where = clickContext(input.element);
  void logAnalyticsEvent("project_resource_click", {
    project_slug: input.projectSlug,
    project_title: input.projectTitle,
    product_id: product?.id,
    product_slug: product?.slug,
    surface: input.surface || where.surface,
    source_section: where.source_section,
    // Kept for the existing GA4 section_key dimension: the section that contains the clicked link.
    section_key: where.source_section,
    destination_category: canUseBrowser() ? destinationCategory(input.resourceUrl, { label: input.resourceLabel, type: input.resourceType, origin: window.location.origin }) : undefined,
    action_type: action,
    resource_type: input.resourceType?.toLowerCase(),
    resource_label: input.resourceLabel,
    destination_domain: normalizeDomain(input.resourceUrl),
    is_internal: toStringFlag(input.isInternal),
  });
}

export function trackFeaturedProjectSelect(projectSlug: string, element: Element): void {
  void logAnalyticsEvent("featured_project_select", {
    project_slug: projectSlug,
    ...clickContext(element),
  });
}

export function trackProjectDetailsExpand(projectSlug: string, section: string, element: Element): void {
  void logAnalyticsEvent("project_details_expand", {
    project_slug: projectSlug,
    ...clickContext(element),
    source_section: section,
    interaction_type: "expand",
  });
}

export function trackArticleOpen(input: ArticleOpenInput): void {
  if (canUseBrowser()) trackRouteView({ pathname: window.location.pathname, search: window.location.search });
  if (viewedArticles.has(input.articleSlug)) return;
  viewedArticles.add(input.articleSlug);
  void logAnalyticsEvent("article_open", {
    article_slug: input.articleSlug,
    article_title: input.articleTitle,
  });
}

export function trackArticleSourceClick(input: ArticleSourceClickInput): void {
  void logAnalyticsEvent("article_source_click", {
    article_slug: input.articleSlug,
    article_title: input.articleTitle,
    destination_domain: normalizeDomain(input.destinationUrl),
  });
}

export function trackSocialClick(input: SocialClickInput): void {
  void logAnalyticsEvent("social_click", {
    social_network: input.socialNetwork.toLowerCase(),
    destination_domain: normalizeDomain(input.destinationUrl),
  });
}

/** A download link was activated; browsers do not report whether the file finished saving. */
export function trackResumeDownload(resumeUrl: string, surface?: string): void {
  void logAnalyticsEvent("resume_download", {
    destination_domain: normalizeDomain(resumeUrl),
    resume_url: resumeUrl,
    surface,
  });
}

/** The PDF was opened for viewing (new tab), not saved. */
export function trackResumeView(resumeUrl: string, surface?: string): void {
  void logAnalyticsEvent("resume_view", {
    destination_domain: normalizeDomain(resumeUrl),
    resume_url: resumeUrl,
    surface,
  });
}

export function trackAutomationSignal(signalReason: string): void {
  // Kept as a no-op compatibility export. Automated browsers are now
  // suppressed before Firebase initializes, so recording a diagnostic event
  // can no longer contaminate the production property.
  void signalReason;
}

// ---------------------------------------------------------------------------
// Additional events (contact, newsletter, outbound, demo/github clicks)
// ---------------------------------------------------------------------------

type OutboundLinkInput = {
  destinationUrl: string;
  surface: string;
  label?: string;
  sourceSection?: string;
};

export function trackOutboundLink(input: OutboundLinkInput): void {
  // Query strings and fragments can carry tokens; only origin + path is kept.
  const safeUrl = (() => {
    try {
      const url = new URL(input.destinationUrl);
      return ["https:", "http:"].includes(url.protocol) ? `${url.origin}${url.pathname}` : undefined;
    } catch { return undefined; }
  })();
  void logAnalyticsEvent("outbound_click", {
    destination_domain: normalizeDomain(input.destinationUrl),
    destination_url: safeUrl?.slice(0, 300),
    destination_category: canUseBrowser() ? destinationCategory(input.destinationUrl, { label: input.label, origin: window.location.origin }) : undefined,
    surface: input.surface,
    source_section: input.sourceSection,
    link_label: input.label?.slice(0, 100),
  });
}

export function trackContactClick(surface: string, sourceSection?: string): void {
  void logAnalyticsEvent("contact_click", { surface, source_section: sourceSection });
}

type ContactSubmitStatus = "success" | "error" | "rate_limited" | "invalid";

/**
 * `contact_submit` is recorded only after the API accepted the message, so it
 * can be counted as a conversion. Failures use a separate diagnostic event.
 */
export function trackContactSubmit(status: ContactSubmitStatus, errorCode?: string): void {
  void logAnalyticsEvent(status === "success" ? "contact_submit" : "contact_submit_failed", {
    status,
    error_code: errorCode,
  });
}

type NewsletterStatus = "success" | "error" | "duplicate" | "invalid" | "rate_limited";

export function trackNewsletterInterest(status: NewsletterStatus): void {
  void logAnalyticsEvent(status === "success" ? "newsletter_interest" : "newsletter_interest_failed", { status });
}

type ProjectFilterInput = {
  filterType: "search" | "focus" | "evidence" | "domain" | "status" | "tag" | "sort" | "view" | "group";
  filterValue: string;
  resultCount?: number;
};

/** Archive search records usage and result count without collecting the query. */
export function trackProjectFilter(input: ProjectFilterInput): void {
  const value = input.filterType === "search" ? "provided" : sanitizeAnalyticsText(input.filterValue, 60);
  if (!value) return;
  void logAnalyticsEvent("portfolio_filter_change", {
    filter_type: input.filterType,
    filter_value: value,
    result_count: input.resultCount,
  });
}

type ProjectMediaInput = {
  projectSlug?: string;
  projectTitle?: string;
  mediaKind: "image" | "video" | "3d_model" | "audio" | "other";
  mediaUrl?: string;
  surface?: string;
};

export function trackProjectMediaPlay(input: ProjectMediaInput): void {
  void logAnalyticsEvent("project_media_play", {
    project_slug: input.projectSlug,
    project_title: input.projectTitle,
    media_kind: input.mediaKind,
    destination_domain: input.mediaUrl ? normalizeDomain(input.mediaUrl) : undefined,
    surface: input.surface,
  });
}

export function trackProjectDemoClick(input: { projectSlug?: string; destinationUrl: string }): void {
  void logAnalyticsEvent("project_demo_click", {
    project_slug: input.projectSlug,
    destination_domain: normalizeDomain(input.destinationUrl),
  });
}

export function trackGitHubClick(input: { destinationUrl: string; surface: string }): void {
  void logAnalyticsEvent("github_click", {
    destination_domain: normalizeDomain(input.destinationUrl),
    surface: input.surface,
  });
}


export function trackScrollDepth(input: ScrollDepthInput): void {
  void logAnalyticsEvent("portfolio_scroll_depth", {
    scroll_percent: input.scrollPercent,
  });
}

export function trackSectionView(input: SectionAnalyticsInput): void {
  void logAnalyticsEvent("portfolio_section_view", {
    section_key: sanitizeAnalyticsText(input.sectionKey),
    section_label: sanitizeAnalyticsText(input.sectionLabel, 120),
    project_slug: sanitizeAnalyticsText(input.projectSlug),
    project_title: sanitizeAnalyticsText(input.projectTitle, 120),
    article_slug: sanitizeAnalyticsText(input.articleSlug),
    article_title: sanitizeAnalyticsText(input.articleTitle, 120),
    item_id: sanitizeAnalyticsText(input.itemId),
    item_type: sanitizeAnalyticsText(input.itemType),
    collection_key: sanitizeAnalyticsText(input.collectionKey),
    media_role: sanitizeAnalyticsText(input.mediaRole),
    surface: sanitizeAnalyticsText(input.surface),
  });
}

export function trackSectionEngaged(input: SectionEngagementInput): void {
  void logAnalyticsEvent("portfolio_section_engaged", {
    section_key: sanitizeAnalyticsText(input.sectionKey),
    section_label: sanitizeAnalyticsText(input.sectionLabel, 120),
    project_slug: sanitizeAnalyticsText(input.projectSlug),
    project_title: sanitizeAnalyticsText(input.projectTitle, 120),
    article_slug: sanitizeAnalyticsText(input.articleSlug),
    article_title: sanitizeAnalyticsText(input.articleTitle, 120),
    item_id: sanitizeAnalyticsText(input.itemId),
    item_type: sanitizeAnalyticsText(input.itemType),
    collection_key: sanitizeAnalyticsText(input.collectionKey),
    media_role: sanitizeAnalyticsText(input.mediaRole),
    surface: sanitizeAnalyticsText(input.surface),
    engagement_bucket: sanitizeAnalyticsText(input.engagementBucket),
    visible_time_sec: input.visibleTimeSec,
  });
}

export function trackProjectItemOpen(input: ProjectItemOpenInput): void {
  void logAnalyticsEvent("project_item_open", {
    project_slug: sanitizeAnalyticsText(input.projectSlug),
    project_title: sanitizeAnalyticsText(input.projectTitle, 120),
    article_slug: sanitizeAnalyticsText(input.articleSlug),
    article_title: sanitizeAnalyticsText(input.articleTitle, 120),
    item_id: sanitizeAnalyticsText(input.itemId),
    item_type: sanitizeAnalyticsText(input.itemType),
    item_label: sanitizeAnalyticsText(input.itemLabel, 120),
    collection_key: sanitizeAnalyticsText(input.collectionKey),
    surface: sanitizeAnalyticsText(input.surface),
    interaction_type: sanitizeAnalyticsText(input.interactionType || "open"),
  });
}

export function trackProjectMediaProgress(input: ProjectMediaProgressInput): void {
  void logAnalyticsEvent("project_media_progress", {
    project_slug: sanitizeAnalyticsText(input.projectSlug),
    project_title: sanitizeAnalyticsText(input.projectTitle, 120),
    article_slug: sanitizeAnalyticsText(input.articleSlug),
    article_title: sanitizeAnalyticsText(input.articleTitle, 120),
    media_kind: input.mediaKind,
    media_role: sanitizeAnalyticsText(input.mediaRole),
    destination_domain: input.mediaUrl ? normalizeDomain(input.mediaUrl) : undefined,
    progress_percent: input.progressPercent,
    item_id: sanitizeAnalyticsText(input.itemId),
    item_type: sanitizeAnalyticsText(input.itemType),
    collection_key: sanitizeAnalyticsText(input.collectionKey),
    surface: sanitizeAnalyticsText(input.surface),
    interaction_type: sanitizeAnalyticsText(input.interactionType),
  });
}

export function trackWorkLogOpen(logId: string, projectSlug?: string, projectId?: string): void {
  void logAnalyticsEvent("work_log_open", { log_id: logId, project_slug: projectSlug, project_id: projectId, surface: "work_logs" });
}

let products: ProductContext[] = [];
export function configureProducts(contexts: ProductContext[]): void { products = contexts; }
export function trackProductDemo(slug: string, phase: "start" | "complete"): void {
  const product = products.find((p) => p.slug === slug);
  if (!product) {
    if (process.env.NODE_ENV !== "production") console.warn(`Analytics: unknown product ${slug}; check generated application metadata.`);
    return;
  }
  void logAnalyticsEvent(`product_demo_${phase}`, { product_id: product.id, product_slug: product.slug, surface: "browser_demo" });
}
export function trackArticleProjectClick(articleSlug: string, projectSlug: string, projectId?: string): void {
  void logAnalyticsEvent("article_project_click", { article_slug: articleSlug, project_slug: projectSlug, project_id: projectId, surface: "article_related_project" });
}

export function trackContentFilter(pathname: string, filter: string, value: string): void {
  void logAnalyticsEvent("portfolio_filter_change", { surface: pathname === "/articles" ? "articles" : "work_logs", filter_type: filter, filter_value: sanitizeAnalyticsText(value, 60) });
}
