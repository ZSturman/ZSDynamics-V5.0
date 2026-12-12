# Setup: Analytics

Google Analytics 4 (via Firebase Analytics SDK), first-party UTM capture, and an anonymous first-party session stream for individual journeys and traffic quality.

- Canonical event definitions: [docs/analytics/event-taxonomy.md](../analytics/event-taxonomy.md)
- Session journeys, bot/automation classification, explorer and deployment: [docs/analytics/session-analytics.md](../analytics/session-analytics.md)
- November 22, 2026 anomaly investigation: [docs/analytics/anomalies.md](../analytics/anomalies.md)

## What gets captured

- Standard GA4 page views from the canonical route tracker and Google-tag engagement. See the [measurement plan and release checks](../analytics/portfolio-measurement.md).
- UTM parameters (`utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`) on first visit, persisted in `sessionStorage` under `zs_utm_v1`. They are left in the URL so GA4's own landing page view records the campaign (see [UTM conventions](../utm-conventions.md)).
- Referrer hostname (`utm_referrer`) when no UTM is present.
- Custom events:

  | Event | Trigger |
  | --- | --- |
  | `outbound_click` | Any anchor to an external host (delegated capture-phase listener). |
  | `social_click` | Footer and homepage profile links (LinkedIn, GitHub, etc.). |
  | `resume_view` | Résumé PDF opened in a new tab ("View PDF"). |
  | `resume_download` | Résumé download link activated (homepage, footer, résumé/experience/about pages); `surface` says where. |
  | `contact_click` | Any link to `/contact` or `mailto:` (navigation, homepage, résumé actions, footer). Intent only. |
  | `contact_submit` | **Only** after the contact API accepted the message. |
  | `contact_submit_failed` | Contact attempt rejected (`status` = `error` / `rate_limited`, `error_code`). Diagnostic. |
  | `newsletter_interest` / `newsletter_interest_failed` | Writing-update signup accepted / rejected. |
  | `portfolio_filter_change` | Archive focus, evidence, domain, status, tag filters and settled searches (`filter_type`, `filter_value`, `result_count`). Search terms are reduced to short keywords. |
  | `project_open`, `project_demo_click`, `project_github_click` | Project surface interactions. |
  | `project_media_play` | Image/video/3D model interaction. |
  | `article_open` | Article surface interactions. |
  | `portfolio_scroll_depth` | First time a route reaches 25%, 50%, 75%, 90%, and 100% vertical depth. |
  | `portfolio_section_view` | First meaningful exposure of tagged sections and items. |
  | `portfolio_section_engaged` | Tagged sections/items visible for 5s, 15s, 30s, or 60s. |
  | `project_item_open` | Collection/fullscreen project artifacts opened or navigated. |
  | `project_media_progress` | Video/audio progress and fullscreen media/model/game/link/text interactions. |

Every event automatically merges the captured UTM dimensions, so attribution is preserved across the session.

GA4 events stay aggregate and privacy-conscious. The site sends no screenshots, typed content, form messages, email addresses, raw IPs or session replay. GA4 sets its own browser identifier, which the reports never use; the site adds no long-lived visitor id of its own. The session stream uses a random **session** id that rotates after 30 minutes of inactivity and is deleted after 30 days (see [session-analytics.md](../analytics/session-analytics.md)). Action events carry the clicked element's own `surface`, `source_section` and `destination_category`; before November 23, 2026 they inherited the last *visible* section instead.

## Conversions

| Conversion | Event | Notes |
| --- | --- | --- |
| Downloads the résumé | `resume_download` | A started download; browsers do not report completion. `resume_view` is counted separately. |
| Opens a project demo, install, or repository | `project_resource_click` (`resource_type`, `project_slug`) | From project pages, cards and the modal. |
| Clicks through to GitHub or LinkedIn | `social_click`, `github_click` | |
| Initiates contact | `contact_click` | Intent, not a conversion on its own. |
| Sends a contact message | `contact_submit` | Recorded after the API stored the message; delivery to the inbox follows within minutes. |
| Arrives from a job application or campaign | session source / campaign | See [UTM conventions](../utm-conventions.md#job-applications-and-email-outreach). |

To see these as **Key events** in GA4's own reports, mark `resume_download`, `contact_submit`, `social_click`, and `project_resource_click` as key events in GA4 Admin → Events (requires an Editor on the property). The daily email counts them either way.

## Configuration

Required public env vars (build-time, baked into the static export). `NEXT_PUBLIC_SESSION_ANALYTICS_ENABLED=true` additionally enables the session stream (production deploys read the repository variable of the same name):

```
NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED=true
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=...
```

When `NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED` is `false` (default in `.env.example`) the SDK never initializes — useful for local development.

## Synthetic traffic exclusion

Production analytics is deliberately fail-closed. The site only initializes Firebase Analytics when all of the following are true:

- `NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED=true` was present at build time.
- `NEXT_PUBLIC_ANALYTICS_DISABLED` is not true.
- The browser hostname is in `NEXT_PUBLIC_ANALYTICS_ALLOWED_HOSTS` (normally `zacharysturman.com,www.zacharysturman.com`). This excludes localhost, Firebase preview URLs, and any other deployment hostname.
- The browser is not automated (`navigator.webdriver`, a Playwright/Puppeteer/headless/Lighthouse user agent, or the explicit `window.__ZS_DISABLE_ANALYTICS__` flag).

The checks run **before** Firebase is imported, so neither GA4's automatic page/session measurement nor custom portfolio events are sent for excluded browsing. This is more reliable than tagging an `automation_signal` after a page view has already been recorded.

The repository adds a second, caller-side safeguard:

- Local Playwright and media tests normally use a local hostname, which is rejected by the hostname allow-list.
- The production Playwright suite is headless/webdriver and is therefore rejected even though it uses the live URL.
- `scripts/capture-production-previews.mjs` and `scripts/capture-url-preview.mjs` inject `window.__ZS_DISABLE_ANALYTICS__ = true` before every document runs.
- Firebase pull-request previews build with analytics explicitly disabled.

This preserves QA, screenshots, deployment verification, and automated publishing; it only keeps their page loads out of the normal production GA4 property. The older `automation_signal` event may still appear in historical data, but new automated runs no longer send it because they send no analytics at all.

### Verify the exclusion

1. Run `npm run test:unit`. The `analytics-suppression` tests cover local, preview, explicit-flag, webdriver, headless-user-agent, and production-browser cases.
2. In a production Playwright run, inspect the browser network log: there should be no requests to Firebase/Google Analytics collection endpoints from the tested page.
3. In GA4 Realtime/DebugView, open the live site in a normal browser and confirm a visit appears; run the production QA or preview capture and confirm no corresponding analytics event appears. Allow for GA4 reporting delay.
4. In GA4 Admin, optionally create an **Internal traffic** rule/data filter for your own fixed office/VPN IP range. This is an independent last line of defense for manual internal browsing. Do not use it as the only automation safeguard, and do not add IP collection to this site.

## Controlled QA visits

Automated browsers never send analytics. For a deliberate end-to-end check in a normal browser, open the site with
`?utm_source=qa&utm_medium=test&utm_campaign=release-verify&zs_qa=<run-id>`. That session's hits carry
`traffic_type=internal` (GA4's internal-traffic marker) and `qa_run=<run-id>`, the daily report excludes
`sessionSource=qa` from every number, and an active GA4 *Internal traffic* data filter drops them from GA4's own reports.

The **Analytics verification** GitHub workflow (`.github/workflows/analytics-verify.yml`, manual) prints read-only aggregates — Realtime events, events, source/medium/campaign, query-string page views, and QA-session events — to the job log without sending anything:

```bash
gh workflow run analytics-verify.yml -f days=7 -f qa_run=<run-id>
gh run watch && gh run view --log | grep -A40 "## Realtime"
```

## Accuracy limits

- **Unique and returning visitors** are GA4 browser-cookie estimates. Cleared cookies, private windows, multiple devices, and Safari's storage limits make one person count as several new users; treat "returning" as a lower bound.
- **Blocked analytics.** Ad blockers and tracking protection stop GA4 entirely for some visitors; those visits are invisible, not misattributed. The site works normally for them.
- **Downloads** are started downloads, not confirmed saves.
- **Email opens** are not measured; link scanners and privacy proxies distort email clicks.
- **Geography** is GA4's country/region/city, derived by Google; no IP is stored by this site, and small counts are directional.
- **Before October 27, 2026**, campaign visits were often recorded as Direct/referral in GA4's session dimensions (campaign values still appeared on custom events), and `contact_submit` included failed attempts.

## iOS app

The private **Site Analytics** app (`apps/PortfolioAnalytics/`) shows live, any-period GA4 traffic, first-party sessions and publishing history on iPhone and iPad. It reads the API Worker's `/analytics/app/*` routes, which need the Worker secrets `GA_PROPERTY_ID` and `GA_SERVICE_ACCOUNT_JSON`. See [the app guide](../analytics/ios-app.md).

## Daily report: what it means

The email starts with a daily summary, then **Where visits came from** lists the top countries and states or regions with GA4 session counts. GA4 estimates geographic origin, and these totals can include automated traffic. The email includes leading traffic sources and the most useful project and action details. GA4 page and action totals remain visible when first-party coverage is empty or partial. The optional footer links to the private full report and session explorer. Samples are available in [docs/analytics/samples](../analytics/samples/).

The full report keeps the earlier sections — Daily Analytics Summary, What Actually Happened, Traffic Quality, Session Stream, acquisition, geography, content, high-intent actions, aggregate route transitions, attention, click and device diagnostics, and technical detail.

Raw GA4 totals remain available when their query succeeds. The report distinguishes observations from derived event ratios:

- Engaged sessions and sessions without observed engagement use GA4's definition; neither identifies humans or bots.
- Historical `automation_signal` data identifies known marker sessions only.
- Extra route events are events beyond the first per reporting session, not a count of multi-route sessions.
- A `user_engagement` event has no inferred ten-second threshold. Failed queries remain unavailable, rather than zero.

“Direct” means GA4 did not receive a referrer or campaign. It does **not** establish that someone typed the URL. Percentage changes from baselines below five sessions are rendered as counts instead of exaggerated percentages.

Events are intentionally separated:

- **Diagnostic:** route views, automation markers, and instrumentation.
- **Engagement:** visible time, scroll, article/project opens, and media interaction.
- **High-intent actions:** GitHub/live-project/resource visits, contact, resume, newsletter, and meaningful outbound actions. Only this last group is counted as a report key action.

Geography uses only GA4's country, region, and city dimensions. No IP lookup or raw IP storage is implemented. City/region values and all small counts are directional, not a precise location claim.

## Daily analytics email

See [worker.md](./worker.md) and the cron in `.github/workflows/daily-analytics.yml`. The script `scripts/daily-analytics-summary.mjs` queries GA4 via the Data API, enriches page rows with the local project/article manifests, renders a dashboard-style HTML + text email, and POSTs the rendered content to the Worker, which mails it via Resend.

The Worker contract is intentionally unchanged:

```json
{
  "subject": "zacharysturman.com analytics - Jun 28, 2026 - 42 sessions / 11 key actions",
  "html": "...",
  "text": "..."
}
```

The report includes:

- KPI cards for sessions without observed engagement, raw sessions, engaged sessions, high-intent action events, views, and engagement.
- A deterministic human-readable analyst explanation, with tiny-baseline-safe comparisons and explicit anomaly caveats.
- Traffic quality, acquisition by source/medium/campaign/landing page, and GA4 geography by country/region/city with engagement and high-intent actions.
- Top pages enriched with local content type, title, domain/category/status/series, and tags from `public/projects/projects.json` and `public/articles/articles.json`.
- Top content tags aggregated from page views, so tag insight still works even before GA4 custom dimensions are registered.
- Separate diagnostic, engagement, and high-intent event groups; route/scroll/automation instrumentation is not called a key action.
- Visitor journey transitions, route surfaces, modal/full-page context, viewport category, scroll depth, visible section engagement, project detail/item attention, media/fullscreen activity, and content-to-action flow when the relevant GA4 custom dimensions are registered.
- Device context, data-quality notes, and clear partial-data fallbacks when optional dimensions or individual API calls are unavailable.

GitHub Actions secrets:

| Secret | Description |
| --- | --- |
| `GA_PROPERTY_ID` | Numeric GA4 property id. |
| `GA_SERVICE_ACCOUNT_JSON` | Full JSON for a service account with `Viewer` access to the GA4 property. |
| `API_BASE_URL` | Worker base URL (e.g. `https://api.zacharysturman.com`). |
| `INTERNAL_TOKEN` | Bearer token shared with the Worker. |

Production repository variables for the scheduled report:

| Variable | Purpose |
| --- | --- |
| `ANALYTICS_SESSION_STARTED_AT` | ISO timestamp of the first verified Firebase release with first-party tracking. Older days show unavailable. |
| `ANALYTICS_ACCESS_ENABLED` | Set to `true` after validating the private administrator sign-in. Enables detailed report storage and links. |

Optional env vars:

| Variable | Default | Description |
| --- | --- | --- |
| `SITE_NAME` | `zacharysturman.com` | Display name used in the subject/header. |
| `ANALYTICS_TIME_ZONE` | `America/Los_Angeles` | Time zone used to select "yesterday" for the report. |
| `ANALYTICS_DRY_RUN` | `false` | Set to `true` to render without posting. The public GitHub workflow logs result status only. Local runs can write the rendered files. |
| `ANALYTICS_OUTPUT_DIR` | unset | Also write `brief-<date>.html/.txt` and `detailed-<date>.html` to this folder (e.g. `build/analytics-report`). |
| `ANALYTICS_STORE_ONLY` | `false` | Store a detailed report for the selected date without emailing. Requires private report access. |
| `ANALYTICS_REPORT_DATE` | yesterday | Re-run a specific reporting day (`YYYY-MM-DD`). Regular sends use `daily-analytics-<date>` for Resend’s 24-hour deduplication window. Set `test_email=true` for a labeled acceptance email with a separate idempotency key. |
| `LM_STUDIO_BASE_URL` | unset | Optional loopback LM Studio server, e.g. `http://127.0.0.1:1234`. The script only accepts localhost/loopback endpoints. |
| `LM_STUDIO_MODEL` | `local-model` | Optional loaded LM Studio model identifier. |

Local dry run:

```bash
ANALYTICS_DRY_RUN=true npm run daily-analytics
```

### Local AI narrative (optional)

All calculations, traffic-quality classification, anomaly detection, and the fallback explanation are deterministic local JavaScript. If `LM_STUDIO_BASE_URL` points to a running LM Studio OpenAI-compatible local server, the report sends only a compact JSON summary (key metrics, comparison, quality signals, top acquisition/content/actions) to `http://127.0.0.1` or `localhost` for a more natural 1–4 paragraph interpretation. It never sends the full GA4 response, and non-local endpoints are rejected. If LM Studio is offline or omitted, the deterministic explanation is used and the email says so in Data Quality.

### GA4 API reliability

The report serializes GA4 Data API calls, memoizes identical requests for one run, removes the previous per-custom-dimension query fan-out, retries temporary quota/network failures with exponential backoff, and treats each optional breakdown as independently recoverable. A failed dimension produces a warning and partial email rather than cancelling the daily report.

## Recommended GA4 custom dimensions

The site forwards event parameters with every custom analytics event, but GA4 Data API can only break them out if they are registered as event-scoped custom dimensions. Manage these parameters in GA4 Admin → Custom definitions for the daily email. The six rollout dimensions were registered and verified on December 11, 2026. [Registration evidence](../analytics/anomalies.md#six-ga4-event-scoped-custom-dimensions).

| Parameter | Why it helps |
| --- | --- |
| `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `utm_referrer` | Campaign and referrer attribution on custom events. |
| `page_group`, `page_slug` | Route-view grouping for home, project, article, work-log, and other surfaces. |
| `project_slug`, `article_slug` | Project/article action detail. |
| `resource_type`, `destination_domain`, `surface`, `open_surface` | Resource clicks, outbound clicks, and UI surface analysis. |
| `social_network`, `status`, `media_kind` | Social, form-result, and media-interaction breakdowns. |
| `previous_page_group`, `previous_page_slug`, `route_step`, `viewport_category`, `route_surface`, `modal_context` | Aggregate visitor journey paths and modal/full-page browsing context. |
| `section_key`, `section_label`, `item_id`, `item_type`, `item_label`, `collection_key`, `media_role` | Section, collection item, asset, work-log, related article, and media exposure. |
| `scroll_percent`, `engagement_bucket`, `visible_time_sec`, `progress_percent`, `interaction_type` | Scroll depth, dwell-time buckets, media progress, and action-flow detail. |
| `product_slug`, `action_type` | Product views and store, demo, download and repository actions. |
| `filter_type`, `filter_value` | Which archive filters and search keywords visitors use. |
| `destination_category`, `source_section` | What an action opened (repository, App Store, download, demo…) and which section contained the clicked link. New November 23, 2026. |
| `qa_run` | Isolating a controlled QA visit in the verification workflow. |

If these dimensions are missing, the daily email still sends. It will show built-in acquisition, local content tags, and a data-quality note listing the unavailable custom dimensions.


## Product and content reliability cycle

The product-activity table uses the registered Event-scoped `product_slug`, `action_type`, and `surface`. The implementation also sends existing project IDs and work-log IDs where applicable. The email still includes other available data if a custom breakdown is temporarily unavailable.

- `product_view`: product landing/demo route visit, with stable ID/slug and surface.
- `project_resource_click`: one canonical action event, enhanced with `action_type` (`store`, `download`, `demo`, `source`, `external`, `internal`), product context when applicable, and surface. Generic outbound tracking does not emit a second event for the same product action.
- `product_demo_start` / `product_demo_complete`: once per attempt. Completion means three Recallable reviews; approval and settlement of the pending Transactions sample; completing the Better Workspace practice task; or explicitly confirming a Content Manager draft. Reset starts a new attempt. No entered text is sent.
- `article_project_click`: explicit related-project transition; `work_log_open`: opening a session by its existing ID.
- `project_open` and `article_open`: successful visits, not pre-navigation clicks. Filter/search URL changes do not increment route steps.

Event validation rejects missing required context or unknown product identities before emission. In development it gives a concise diagnostic. Automated tests inspect `__ZS_ANALYTICS_LOG__` while production analytics remains suppressed.

Attention uses visible area relative to the smaller of the viewport and element, so long sections can qualify. It counts foreground time only, pauses on document visibility/page exit, removes detached targets, and resets on page or project-modal navigation. Buckets begin at five seconds and emit once per target per visit. This measures eligible exposure, not proof of reading, understanding, or a human visitor.

Reports separate portfolio, product, and content activity. Events and sessions containing an event are distinct; session rows overlap and cannot be summed. Download/store actions measure intent; actual installations remain unknown without authoritative store data. Human, automated and uncertain totals come only from the first-party session stream, with per-session evidence; GA4 aggregates never infer them. Extra route events are events beyond the first per reporting session, never an estimate of multi-page sessions. The explicit aggregate caution rule requires at least 20 sessions, engagement below 15%, and average session duration below 3 seconds. It classifies no individual session. A `user_engagement` event does not establish a ten-second threshold.

Failed overview/quality queries retain null/unavailable values and warnings. Successfully queried empty sets remain observed zeroes. Historical event names remain readable. GA4 administrative changes and live inbox/Turnstile acceptance require the owner and are separate from local regression results.
