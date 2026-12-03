# Portfolio measurement

The production Firebase configuration uses GA4 property 453629949 and web measurement ID G-DGWTLKCFD9. No standalone GTM container is installed in the web application. The same analytics bootstrap also starts the optional first-party collector, which writes anonymous, allow-listed session events to the Cloudflare API Worker and D1. GA4 remains the source for historical acquisition and geography. Use the first-party explorer for ordered paths and repeat interactions within a session. See the [event taxonomy](event-taxonomy.md) and [session stream runbook](session-analytics.md).

## Page views and privacy

The redesign sends standard GA4 page_view once when a rendered canonical pathname changes, including a direct landing, reload or browser history navigation. Project UUID aliases report the canonical slug, while legacy Home archive and mobile preview links report their final screen. Query-only filter and anchor changes stay on the current page. The browser address retains shareable filters and campaign parameters. GA4 receives a sanitized page location, bounded campaign values and an external referrer origin or the previous internal path. The application does not forward typed search text, arbitrary query parameters, URL fragments or form contents.

Initial automatic page-view generation is disabled in the Firebase Google-tag configuration. The intercepted production baseline showed page-load views with no history-triggered views. Keep **Page changes based on browser history events** disabled in GA4 Data Streams → Web → Enhanced measurement → Page views → Advanced. Enabling it adds another source of GA4 page views even when the code sets send_page_view to false. Confirm the stream's email and query-parameter redaction and review automatic outbound click, form interactions and file downloads as separate data sources. The site bootstrap honors existing environment, hostname, automation and Global Privacy Control checks. [Google page-view configuration](https://developers.google.com/analytics/devguides/collection/ga4/views) · [GA4 data redaction](https://support.google.com/analytics/answer/13544947)

## What changed in the data

| Event | Trigger and interpretation |
| --- | --- |
| page_view | Same GA4 standard event. Counts now include actual client-side content navigation that the baseline missed. Annotate release day before comparing page-view, engagement or pages/session trends. First-party page_view remains independently recorded. |
| portfolio_route_view | Existing route bookkeeping, useful for historical comparison. Archive legacy modal state continues to support project-open reporting, and navigation to the canonical project counts under its existing slug. |
| featured_project_select | Activation of a curated project link. Use project_slug, source_section, surface and page path to distinguish Home, Work and focus pages. |
| project_details_expand | A closed engineering, documentation or resource disclosure was opened deliberately. Use project_slug and source_section. Opening a deep link does not count as a click. |
| portfolio_filter_change | Existing filter event. Search uses filter_value=provided and result_count in GA4 instead of recording search words. The session stream records the result count without the query. |
| project_media_play and project_media_progress | Existing media events. Opening the main project lightbox now also emits project_media_play with media_kind and the same project slug. |
| project_resource_click | Existing action taxonomy for source, store, downloads, demos and project sites. Links moved from cards to project pages, so expect changes in surface. README source links now join this event with resource_type=documentation and source_section=project_readme. |
| resume_download, resume_view, contact_click, contact_submit | Existing names. Use the first for résumé intent, and contact_submit for successful API acceptance. A link click indicates intent. A download event establishes initiation. |
| project_open, article_open, work_log_open, product_demo_start, product_demo_complete | Existing names and stable identifiers. Use project_open after a selected link to distinguish selection from the project rendering. |

The two new engagement events also use the shared Worker event allow-list. Roll out the updated Worker bundle before the site if immediate first-party coverage of those new events matters. The current Worker skips unknown event names and keeps accepting existing events. There is no schema migration.

## GA4 views to use

- **Landing Page** with session source/medium, campaign and device category. Compare equivalent periods and retain a release annotation.
- **Path Exploration** starting at Home and Work. Compare project views, repeated project exploration and device splits. Pair with the first-party explorer for individual ordered sessions.
- **Funnel Exploration** on featured_project_select → project_open → project_details_expand, with project_slug and source_section. Use a second exploration for résumé and contact actions.
- **Free Form** with event count and sessions by project slug, source section and destination category. Use project_resource_click to compare repositories, docs, demos, app-store links and downloads. Track initiated contact separately from accepted submissions.
- **Key events** to consider in the GA4 admin console are resume_download and contact_submit. Use action-type filters in explorations for store/download or repository intent instead of treating every resource click as equivalent. Reuse existing event-scoped definitions where present and register only the missing low-cardinality dimensions listed in the [taxonomy](event-taxonomy.md#ga4-custom-dimensions).

## Verify a release

1. Build and preview using Firebase Hosting. Run the local browser journey and Worker tests described in the redesign report. The automated browser should send zero production requests.
2. Review the source and production network evidence using [the release report](../portfolio-redesign.md). Application event generation, outbound Google-tag requests, and GA4 account receipt are separate checks.
3. In a normal browser with Tag Assistant and GA4 DebugView access, use a tagged internal QA visit. Confirm one page_view per landing, route, Back/Forward and reload, accurate titles and previous paths, and none for typing filters or opening disclosures. Try a project UUID alias and a campaign URL. Confirm résumé, app/demo, source and contact intent events have the expected stable attributes. Verify accepted contact and email delivery only with a message clearly marked as a test.
4. Check the existing GA4 verification workflow after reporting latency. Review the first-party explorer for the two new event names after its Worker has been released. Leave dashboard, key-event and Enhanced Measurement changes to the property owner.
