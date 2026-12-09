# Portfolio redesign review

December 3, 2026 · Local branch `codex/portfolio-redesign` · Firebase Hosting emulator at [127.0.0.1:5033](http://127.0.0.1:5033/). Production was left on its existing release.

## Information architecture and design

The [baseline audit](portfolio-redesign-audit.md) found eight primary destinations, a second navigation in the footer, four competing introductory actions, a homepage archive and project headers that put several resource links ahead of the actual overview. The navigation now exposes **Work**, **About**, **Writing** and **Contact** across viewport sizes. The site name leads home, and Appearance offers System, Light and Dark. Apps and demos live under Work, Experience and Résumé under About, and development logs under Writing. The footer retains professional profiles, résumé downloads and privacy information.

The homepage leads with an introduction and five selected projects. Better Workspace and Grounded Memory lead the selection, followed by Hue Light Control, Recallable and the Blender collection. The selection uses existing project images, then gives visitors paths into areas of work, background, writing and contact. The ranked selection is maintained in [content/selected-work.json](../content/selected-work.json). Work leads to all 64 projects and keeps search, focus and evidence filters, tags, status, domain, sorting, grouping and list/grid views.

One project card pattern connects Home, Work, focus pages and article-related projects to the full project. Project detail pages lead with the title, stage, short description, a relevant action and media. Project narrative and case-study results remain visible. Technical decisions, setup documentation and secondary resources use disclosures. Projects with sparse source material render only the sections supported by their content. The existing galleries, fullscreen media, videos, 3D viewers and development logs remain accessible. Neutral surfaces, typography, whitespace, link color and dedicated keyboard focus treatments carry the hierarchy. [Component and content conventions](setup/portfolio-presentation.md)

## Before and after

| Screen | Before | After |
| --- | --- | --- |
| Homepage, desktop 1440 × 960, light | [Before](images/redesign/before-home-desktop.png) | [After](images/redesign/after-home-desktop.png) |
| Homepage, tablet 820 × 1050, dark | [Before](images/redesign/before-home-tablet.png) | [After](images/redesign/after-home-tablet.png) |
| Homepage, phone 390 × 844, light | [Before](images/redesign/before-home-mobile.png) | [After](images/redesign/after-home-mobile.png) |
| Work, desktop 1440 × 960, light | [Before](images/redesign/before-work-desktop.png) | [After](images/redesign/after-work-desktop.png) |
| Better Workspace, phone 390 × 844, dark | [Before](images/redesign/before-project-mobile.png) | [After](images/redesign/after-project-mobile.png) |

## Preservation and verification

| Check | Result |
| --- | --- |
| Content and media | Project and article manifests, media URL map, résumé PDF and Apple association file match the branch baseline byte for byte. This covers 64 projects, 9 articles, 87 project resource entries, 190 project image references, 66 project work-log references and 70 standalone asset references. [Inventory and hashes](evidence/portfolio-redesign-preservation.json) |
| Public routes | All 180 audited routes returned HTTP 200 in both live baseline and the Firebase emulator, with matching canonical URLs and indexing directives. The sitemap gained the existing iPhone Microscope support and privacy pages. The emulator exercised the Firebase clean-URL and Apple association rules, plus the Recallable deck rewrite. [Before](evidence/portfolio-redesign-before.json) · [After](evidence/portfolio-redesign-after.json) |
| Legacy links | UUID URLs canonicalize to the project slug. Old homepage archive links, including `/#projects`, take visitors to Work and carry filters and campaign parameters. Old preview links still open the desktop preview or take mobile visitors to the full project. Project fragments, including README and engineering anchors, work with the new disclosures. |
| External links and downloads | All 69 distinct external project resource destinations returned 200 to the read-only link audit. Browser checks covered real PDF download, store and Mac download links, app demos, help and privacy, project media and documentation, writing and work logs. Installed app behavior requires a physical device. [External resource inventory](evidence/portfolio-redesign-external-links.json) |
| Contact | Browser tests verified readable mobile forms, validation, retry, success, newsletter acceptance and analytics for accepted contact requests using mocked API and Turnstile responses. Live delivery and challenge completion require a post-release test. |
| Responsive and accessibility | Chromium and WebKit coverage includes phone, tablet and desktop layouts, visible focus, skip navigation, persisted appearance, returning to system appearance, and media dialog focus. An additional axe pass found zero violations across eight screen/theme samples with the WCAG 2.0, 2.1 and 2.2 A/AA tags supported by axe. Assistive technology on physical devices remains untested. [Accessibility evidence](evidence/portfolio-redesign-accessibility.json) |
| Build and integrations | Normal production static export verified 64 projects, nine articles and 112 canonical metadata routes. Passed 103 site unit tests, 32 Worker/D1 tests, 82 Chromium checks, 24 WebKit checks and 11 contact/analytics browser tests. The skipped automatic test for an unpublished route was checked directly against Firebase Hosting and returned 404. No backend data or schema migration is needed. |

### Performance

The table compares the browser's observed document bytes and the number of DOM images in the same viewport shape. Production Firebase and the local Firebase emulator have different transport latency, caches and compression settings. The recorded first-paint samples are directional and are not field Core Web Vitals.

| View | Document bytes, before → after | Image elements, before → after | First contentful paint sample, before → after |
| --- | ---: | ---: | ---: |
| Home desktop | 138,693 → 11,906 | 144 → 5 | 356 → 36 ms |
| Home tablet | 138,688 → 11,906 | 144 → 5 | 148 → 52 ms |
| Home phone | 138,692 → 11,906 | 144 → 5 | 96 → 28 ms |
| Work desktop | 133,168 → 127,600 | 138 → 60 | 116 → 56 ms |
| Project phone | 17,834 → 15,458 | 26 → 13 | 124 → 36 ms |

The homepage sends the curated overview without the archive payload. Project cards lazy-load their existing media and omit large-scale page prefetching. Media loading no longer polls every offscreen image on each frame. Video previews wait for playback, and project media respects reduced-motion preferences.

## Analytics

GA4 still targets property **453629949**, measurement ID **G-DGWTLKCFD9**, via the Firebase Google tag. The baseline Google tag emitted initial-load views while missing the observed client-side route changes. It also included a synthetic arbitrary query parameter. The redesign sends one standard page view per real route view, with the canonical path, accurate title, safe previous-page referrer and allow-listed landing attribution. Archive search and filter changes do not create virtual page views. The first-party stream keeps its existing independent page instances.

The intercepted Google tag emitted one page view at each tested landing, project open, Back, Forward, Work navigation, direct visit, reload, Contact navigation, UUID alias, mobile legacy query redirect and Recallable deck visit. It emitted zero page views for search, media, disclosures, source or PDF actions. It omitted the synthetic private query, typed email and deck identifier. It also generated the expected featured selection, media, documentation, source, résumé and contact requests. Interception happened before any data reached Google. Normal automated render checks attempted zero analytics requests. The browser session observer and the Worker/D1 tests verify first-party event creation, ordering and persistence locally. [Baseline tag capture](evidence/portfolio-redesign-ga-before.json) · [Candidate tag capture](evidence/portfolio-redesign-ga-after.json)

Historical custom event names and stable project slugs remain. Added **featured_project_select** and **project_details_expand** for selection and deliberate technical exploration. Existing media coverage now includes the primary project lightbox, and README source links use **project_resource_click** with the documentation category. Search uses a presence marker and result count in place of search words. Page-view and action-surface trends can shift at release because the site measures additional route views and places actions on project pages. The [measurement plan](analytics/portfolio-measurement.md) covers event semantics, report and exploration recommendations, GA4 key events, account settings and release verification.

## Review, release and rollback

1. Run `npm run build && npm run validate:portfolio` from this repository. The static build should succeed and validation should report 64 projects, nine articles and 112 canonical routes.
2. Open the [local emulator](http://127.0.0.1:5033/). To restart it, run `firebase emulators:start --only hosting --project demo-portfolio-redesign` from the repository. This serves `out/` with the Firebase rewrites and clean URLs.
3. Before approving a release, confirm in GA4 that automatic browser-history page changes remain disabled. The production baseline is consistent with this setting. GA4 DebugView and account receipt require the owner account. Capture the live Hosting release and Worker version immediately before rollout. The audit observed Hosting commit `b369856fb7c41185c85fcdb6ac4f93c55af51078`.
4. After approval, use the established feature-branch pull-request preview and main-branch Hosting deployment workflow. Publish the existing Worker with the new taxonomy before Hosting if the two new events should appear in first-party timelines on day one. An older Worker accepts the existing event names and skips the unfamiliar ones. [Repository deployment workflow](development-and-deployment.md)
5. Check the deployed marker, canonical and legacy routes, one full analytics journey in DebugView, first-party collection and a real tagged contact submission. The HTTPS apex is the canonical production address; `www.zacharysturman.com` permanently redirects to it (Cloudflare Worker, December 9, 2026).
6. If a regression requires rollback, open Firebase Hosting → Release history and roll back to the captured known-good release. Confirm the deployed marker and repeat smoke checks. If a Worker regression requires a separate rollback, run `npx wrangler rollback <previous-worker-version-id>` from `worker/`. Prevent automatic redeployment of the faulty commit by reverting it in the normal publishing workflow. [Firebase Hosting rollback guide](https://firebase.google.com/docs/hosting/manage-hosting-resources#roll-back_to_a_previous_version_of_your_site)
