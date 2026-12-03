# Portfolio redesign baseline

Captured from the deployed portfolio on December 3, 2026 before changing application code. The [live route and rendering inventory](evidence/portfolio-redesign-before.json) contains the HTTP status, canonical URL, title, Open Graph image presence, indexing directive and structured-data presence for 180 URLs. All 180 returned 200, including 64 canonical projects, 64 UUID project aliases, nine articles, five focus pages and the intentionally unindexed Recallable deck routes. The sitemap listed 109 URLs. The inventory also probes routes omitted from the sitemap and hosting files including robots, the app manifest and Apple universal-link association.

## Findings

| Area | Before redesign |
| --- | --- |
| Site navigation | Eight primary destinations, a mobile menu and a second navigation list in the footer. Apps overlapped with Projects, Work Logs with Writing and Experience with About. Résumé, contact routes and all profile links were independently available. |
| Homepage | Introduction, selected work, five focus cards, four approach sections, recent writing and a 64-project archive shared one page. The introduction contained four buttons and the selected cards repeated resource links. Desktop rendered 144 image elements and linked projects sat below a long introduction. |
| Project archive | Search and saved/URL-backed state supported domain, status, tags, focus, evidence, sorting, grouping and list/grid views. The initial technology domain showed 52 of 64 projects. Cards and list rows used onClick containers and dedicated resource icons. |
| Project details | Title, banner, icon, action row, hero/poster, summary, table of contents, narrative, engineering notes, collections, assets, articles, logs and metadata. On the sample with text and media, the overview started below the banner and five equally styled actions. A top-level README heading could create a second H1. Project IDs, collection item parameters and header-media parameters supported existing deep links. |
| Applications | Apps directory, product pages, public store and download links, Markdown setup documentation, support/privacy routes and in-browser demos. Recallable decks and Bench Lens pairing had separate universal-link handling. |
| About and writing | Education, work history, skill tags, approach, articles with filters and an email signup, and a filterable development timeline. Author background and approach appeared on several routes. |
| Responsive and appearance | No page-level horizontal overflow on five samples. The mobile header required disclosure for four of the future primary routes. Appearance initialized from system settings, then stored that initial value as if the visitor had selected it. There was no return-to-system setting or skip link. |
| Media and delivery | Static Next.js exports served by Firebase Hosting with clean URLs. Existing media resolved from the repository or hosted media map/R2. Build imports public project/artifact information, Notion-derived manifests and a separate article source. Galleries included image, video, 3D and document viewers. Existing metadata helpers set canonical and social metadata. |
| Backend | Cloudflare API Worker handles contact and newsletter intake (Turnstile, D1, Resend), first-party collection and analytics reporting. The daily GA4 email and Site Analytics app use the existing downstream reporting APIs. Source and host settings are documented in [Worker setup](setup/worker.md) and [content architecture](notion-and-storage-architecture.md). |

## Browser captures

Captured using Chromium with normal responsive CSS and reduced motion. Local storage was reset for each theme sample. An automation flag plus interception prevented delivery of any analytics collection request.

| Screen | Evidence |
| --- | --- |
| Homepage, 1440 × 960, light | [Desktop](images/redesign/before-home-desktop.png) |
| Homepage, 820 × 1050, dark | [Tablet](images/redesign/before-home-tablet.png) |
| Homepage, 390 × 844, light | [Phone](images/redesign/before-home-mobile.png) |
| Project archive, 1440 × 960, light | [Work](images/redesign/before-work-desktop.png) |
| Better Workspace, 390 × 844, dark | [Project](images/redesign/before-project-mobile.png) |

The JSON stores document transfer size, first contentful paint, DOMContentLoaded, transferred bytes, resource counts and image counts. The before sample was served from live Firebase Hosting, so absolute timing and transfer comparisons against a local server are directional. There is no field Core Web Vitals measurement in this sample.

## Analytics baseline

- GA4 property **453629949**, measurement ID **G-DGWTLKCFD9**. Firebase Analytics imports and initializes the Google tag on permitted production hosts. No standalone Google Tag Manager container was found. GA4 automatic page views are separate from the custom `portfolio_route_view` event. GA4 Enhanced Measurement settings and account-level redaction are controlled on the web data stream.
- The [canonical event taxonomy](analytics/event-taxonomy.md) lists the existing events and parameters, including project/article opens, resource, contact, outbound and social clicks, résumé views and downloads, media interactions, filter changes and accepted contact submissions. The first-party collector records separate page instances and allow-listed interaction fields in D1, with automatic cleanup after 30 days.
- Dev and non-production hosts, known automation and Global Privacy Control are excluded from normal collection. The automated live audit attempted zero collection requests with the safeguards in place.
- The custom project search event included typed keywords, and automatically collected URLs may include filter queries. Existing automatic GA4 file downloads/outbound clicks and custom equivalents represent overlapping actions. They need separate interpretation in reports. No consent-management interface or independently configurable tag manager was found in the instrumented web code. Account receipt and settings require separate verification.
