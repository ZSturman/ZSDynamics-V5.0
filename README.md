# Zachary Sturman — Portfolio

**A personal portfolio of software, hardware, research, and creative work.**

[Live site](https://zacharysturman.com) · [Run, build & publish guide](docs/development-and-deployment.md) · [Architecture](#architecture) · [Service setup](#service-setup)

This repository is the source for [zacharysturman.com](https://zacharysturman.com): a statically exported Next.js site with project collections, articles, accessible media, and a small public JSON API. Content can be maintained locally or synchronized from Notion through the optional publishing pipeline.

> **Looking for the complete workflow?** Start with **[Run, build & publish the portfolio](docs/development-and-deployment.md)**. It covers local setup, builds, tests, GitHub pushes, the automatic production deployment, post-deploy verification, and the supporting email services.

Contact messages are saved before delivery and organized in private Notion trackers. Writing subscriptions require email confirmation and receive new-article notifications with unsubscribe links. [Contact setup and daily use](docs/setup/contact-intake.md).

![Portfolio redesign preview, showing the introduction and selected projects](docs/images/redesign/after-home-desktop.png)

Home introduces the portfolio and highlights selected projects. Work includes the full archive and the app directory. About connects background, experience and résumé access. Writing brings articles and development logs together. See the [presentation guide](docs/setup/portfolio-presentation.md), [measurement plan](docs/analytics/portfolio-measurement.md) and [redesign verification](docs/portfolio-redesign.md).


## At a glance

| Area | Choice | What it does |
| --- | --- | --- |
| Site | Next.js 15 + React 19 | Static portfolio application exported to `out/`. |
| Hosting | Firebase Hosting | Serves the production site at `zacharysturman.com`. |
| Content | Notion + local files | Optional build-time synchronization for projects, articles, and media. |
| Forms & mail | Cloudflare Worker + Resend | Saves contact messages, syncs private Notion trackers, confirms writing subscribers, and delivers updates/reports. |
| Analytics | Firebase Analytics / GA4 + Cloudflare Worker and D1 | GA4 aggregates, short-lived anonymous session journeys, and a private daily engagement brief. |
| Media | Repository files, optional Cloudflare R2 | Content-hashed file names (`lib/media_versions.py`) give every changed file a new URL, so Cloudflare never serves an old version; R2 is optional. |
| Edge rules | Cloudflare Workers | `worker/www-redirect` sends `www` to the apex (301); `worker/retired-media` returns 410 for media withdrawn for privacy, ahead of Cloudflare's cache. See [deployment](docs/development-and-deployment.md). |
| Quality gates | Firebase deploy + local Playwright | Confirms the exact live release from this Mac, tests it, and stores evidence. |

## Apps, writing, and development history

`/apps` reads application membership, platforms, and actions from the same Workspace-generated project manifest used by the archive. Authored entries and reviewed additions remain in `content/projects/` and `content/project-updates.json`; there is no separate product catalog. Preserve stable project IDs when updating these records.

The October 31 app refresh adds Trackables, iPhone Microscope, Camera Monitor, Files & Backups and Casino Exit, and updates Home Page, ChewSense and existing app availability. Public Store releases, pending reviews and private TestFlight builds are described separately. Source content and public JSON output stay synchronized.

Articles support shareable search, series/tag/project filters, view and sort state. Work-log links use `/work-logs?project=<slug>&tab=activity&log=<existing-id>` and preserve browser history. Durations distinguish recorded, calculated, estimated, and unavailable values. The shared primary navigation works across indexes, products, demos, and professional pages.

[Content behavior and maintenance](docs/setup/content-reliability.md) · [Current validation and release status](docs/NEXT_STEPS.md)

## Professional presentation

The homepage leads with a professional introduction and Selected Work; `/about`, `/experience`, `/resume` and shareable `/explore/<focus>` views draw on one profile source (`lib/site-content.ts`) and the existing project metadata. [Managing featured work, focus areas, case studies and profile content](docs/setup/portfolio-presentation.md).

The archive includes recent work on local learning, Finder integration, evidence-based outreach, and Raspberry Pi infrastructure. [Browse projects](https://zacharysturman.com/projects).

## Better Workspace portfolio entry

Better Workspace has a public advanced Mac 1.0 download, source links, edition comparison, getting-started instructions and a no-account interactive browser demo using real sample screenshots. Local content survives Notion regeneration. [Maintaining, previewing and releasing the entry](docs/BETTER_WORKSPACE.md).

![Better Workspace public release page](docs/images/better-workspace/release-1280.png)

## Quick start

**Requirements:** Node.js 20+ (Node 22 is used in CI), npm, and Python 3. Install Playwright’s Chromium browser only when you run browser or media tests.

```bash
git clone https://github.com/ZSturman/ZSDynamics-V5.0.git
cd ZSDynamics-V5.0
cp .env.example .env.local
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The default `.env.local` leaves analytics and remote services disabled, so a regular local preview does not need credentials.

For the exact development, build, test, and GitHub publishing steps, see **[the operations guide](docs/development-and-deployment.md)**.

## Architecture

```text
                         ┌──────────────────────────────┐
                         │  Next.js static export (`out`) │
                         └──────────────┬───────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Firebase Hosting · zacharysturman.com                                    │
│ Portfolio UI · GA4 · anonymous session collector · read-only JSON      │
└─────────────────────┬───────────────────────────────────────────────────┘
                      │ form submissions / session batches
                      ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Cloudflare Worker · api.zacharysturman.com                               │
│ Contact intake · Turnstile · D1 session stream · private reports         │
└─────────────────────┬───────────────────────────────────────────────────┘
                      │
          ┌───────────┴────────────┐
          ▼                        ▼
┌──────────────────────┐  ┌─────────────────────────────────────────────┐
│ Resend                │  │ GitHub Actions                              │
│ Form + deployment     │  │ main push → deploy → live QA → previews    │
│ + analytics emails    │  │ GA4 + D1 → daily brief → Worker → Resend     │
└──────────────────────┘  └─────────────────────────────────────────────┘

Optional: Cloudflare R2 at media.zacharysturman.com serves hash-versioned media.
```

## Common commands

| Command | Use it when… |
| --- | --- |
| `npm run dev` | You want the normal local Next.js development server. |
| `npm run build` | You want to build the already-committed site content into `out/`. |
| `npm run build:full` | You intentionally want to sync/generate content and media before building; it requires the Notion configuration and can modify generated files. |
| `npm run lint` / `npm run typecheck` | You want quick code-quality checks. |
| `npm run test:unit` / `npm run test:python` | You want focused JavaScript or Python pipeline coverage. |
| `npm run test:e2e` | You want local Playwright browser coverage. |
| `npm run test:export` | You want Chromium/WebKit desktop and phone regression checks against the built export (run `npm run build` first). |
| `npm run test:media:smoke` | You want the fast desktop/mobile media check run by the pre-push hook. |
| `npm run test:all` | You want the full project test suite. |
| `npm run hooks:install` | You want Git to run the repository’s pre-push and post-push checks. |

Run `npx playwright install chromium webkit` before the first local browser/media run. The [operations guide](docs/development-and-deployment.md#testing) explains what each check covers and how production verification works.

## Publishing flow

The 3D collection is curated in `content/projects/3d-models-collection/`, with
14 selected parts, assemblies, characters and studies, including two isolated walk
cycles. Run `npm run sync:local-projects` before preview. Original Blender/STL files
stay outside the site; only display GLBs, renders and approved photos are published.
See [3D collection maintenance](docs/3D_MODELS.md) for curation and photo uploads, and the [ownership and download audit](docs/3d-models-download-audit.md) for which models offer downloads and why.

![Curated interactive robot walking preview](docs/images/3d-models/curated-desktop.png)

1. Make and review a change locally.
2. Run the relevant tests, then commit and push it to `main`.
3. The **Deploy to Firebase Hosting on merge** workflow builds that exact commit and deploys it to Firebase’s live channel.
4. After Firebase updates, the local publisher confirms the deployment marker on Firebase and the custom domain, runs live Playwright QA against `https://zacharysturman.com`, and captures cross-browser previews.
5. The local publisher stores reports, screenshots/traces, and deployment evidence for 30 days, then sends a Resend dashboard report with the local captures attached.

Pushes from a feature branch do not publish production. A pull request from this repository receives a Firebase Hosting preview. Read the **[full publishing checklist and post-push behavior](docs/development-and-deployment.md#publish-to-github-and-production)** before your first release.

## Service setup

Each integration is optional for a plain local preview. Never commit `.env.local`, API keys, service-account JSON, or Worker secrets.

| Service | Used for | Setup guide |
| --- | --- | --- |
| Firebase + GA4 | Hosting, analytics, UTM-aware event tracking, daily metrics | [Analytics setup](docs/setup/analytics.md) |
| Cloudflare Worker | Durable contact intake, confirmed subscriptions, Notion sync, rate limiting, internal mail relay | [Worker setup](docs/setup/worker.md) |
| Resend | Contact delivery, newsletter-interest notifications, deployment reports, daily analytics summaries | [Email setup](docs/setup/email.md) |
| Cloudflare R2 | Optional public media hosting with immutable, content-hashed URLs | [R2 media setup](docs/setup/r2-media.md) |
| Notion | Optional build-time portfolio content source | [Publishing pipeline](docs/setup/portfolio-daily-publish.md) |

### Email and notifications

The site itself is static—email is deliberately handled outside Firebase:

- **Visitor forms:** the browser sends contact and newsletter-interest requests to the Cloudflare Worker. Turnstile, a honeypot, and atomic D1 rate limits protect these endpoints. D1 saves messages and consent before cron jobs sync private Notion trackers and send through Resend. Writing updates require email confirmation and include unsubscribe links. See [contact operations](docs/setup/contact-intake.md).
- **Daily analytics:** GitHub Actions combines GA4 aggregates and the anonymous D1 session stream at 14:00 UTC. The Worker sends the brief through Resend. Detailed reports and session journeys require administrator sign-in. See [session analytics](docs/analytics/session-analytics.md).
- **Deployment reports:** after Firebase updates a `main` deployment, this Mac emails a success report only after local live QA and preview capture pass. On a failure, it sends a prioritized report with the affected stage and retained evidence. An email-delivery problem is reported separately and never turns a successful deployment into a failed one.

## Documentation map

- [Public project source](docs/PUBLIC_SOURCE.md) — reviewed GitHub snapshots, test notes, and maintenance.

- **[Run, build & publish](docs/development-and-deployment.md)** — the practical end-to-end guide.
- [Notion schema & storage architecture](docs/notion-and-storage-architecture.md) — the six Notion
  databases, project/asset schema mapping, and the Project/Workspace/legacy media resolution model
  shared conceptually with the Better Projects app.
- [Analytics](docs/setup/analytics.md) — GA4, Firebase Analytics, custom dimensions, and daily reporting.
- [Email](docs/setup/email.md) — Resend domain verification and sending behavior.
- [Worker](docs/setup/worker.md) — endpoints, Turnstile, KV namespaces, and Worker secrets.
- [R2 media](docs/setup/r2-media.md) — enabling media uploads and cache-safe URLs.
- [Daily publisher](docs/setup/portfolio-daily-publish.md) — the Hammerspoon/Notion content-publishing automation, Git-state handling, and email severity/deduplication rules.
- [Article ingestion](docs/setup/articles.md) — the GitHub-sourced article pipeline, draft handling, and failure isolation.
- [Static JSON API](docs/api.md) — public endpoint shapes and caching.
- [UTM conventions](docs/utm-conventions.md) — campaign naming and ready-to-use URLs.

## License and use

This is Zachary Sturman’s personal portfolio. Its content, imagery, and project materials are not offered as a reusable template unless explicitly stated otherwise.

### Social Posts Content Manager

The native review companion has a [public overview](https://zacharysturman.com/content-manager),
[setup/support](https://zacharysturman.com/content-manager/support), and
[privacy policy](https://zacharysturman.com/content-manager/privacy). Authored
project data lives in `content/projects/content-manager/`; `npm run sync:local-projects`
merges it into the portfolio and API output. Test the routes with
`npx playwright test tests/content-manager.spec.ts` (390px and 1280px).
The screenshot is a real iPhone simulator capture with fictional, in-memory
drafts. TestFlight requires an invitation; no public App Store link is claimed.

## Public project links and demos

Project cards lead with verified install/download, product/demo and public source actions. Reviewed updates survive the Notion content pipeline; see [maintenance and validation](docs/PROJECT_LINKS.md). Account-free walkthroughs are available for Transactions, Content Manager and Recallable. [October 24 access audit](docs/evidence/project-link-audit-20261024.json).
