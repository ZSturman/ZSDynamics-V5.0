# Run, build, test, and publish the portfolio

This is the practical guide for changing `zacharysturman.com` safely—from a fresh clone to a verified production release. The normal site is a static Next.js export hosted by Firebase. Dynamic services (forms, mail, analytics reporting, and media hosting) are separate and opt in through configuration.

## Before you begin

| You need | Why |
| --- | --- |
| Node.js 20 or newer | Required by the project; CI uses Node 22. |
| npm | Installs the lockfile-pinned JavaScript dependencies. |
| Python 3 | Runs the optional content and media build pipeline, plus Python tests. |
| Git + access to `origin` | Required to push to GitHub. |
| Playwright Chromium | Required for browser and media tests. |
| Service credentials | Needed only for the integration or full content workflow you choose to run. |

Clone and install dependencies:

```bash
git clone https://github.com/ZSturman/ZSDynamics-V5.0.git
cd ZSDynamics-V5.0
cp .env.example .env.local
npm ci
```

`.env.example` is safe to copy: it disables analytics by default and contains no secrets. Put private values only in `.env.local`, GitHub Actions secrets/variables, or Cloudflare Worker secrets as appropriate. Do not add `.env.local` to Git.

## Run locally

For the normal site preview:

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000). This uses the public content already committed to the repository and does not require Notion, Firebase Analytics, Cloudflare, Resend, or R2 credentials.

Use `npm run dev:full` only when you intentionally need to regenerate articles, synchronize Notion projects, optimize media, and post-process the public data before starting Next.js. It can change generated files under `public/`, so start with a clean working tree and review the changes afterward.

### Optional local services

| Service | Command | Local address | When to use it |
| --- | --- | --- |
| Firebase Hosting emulator | `npx firebase-tools emulators:start --only hosting` | `http://127.0.0.1:5033` | Check the static `out/` export against Hosting rules. Run `npm run build` first. |
| Cloudflare Worker | `cd worker && npm ci && npm run dev` | `http://localhost:8787` | Develop or test contact/newsletter APIs. |

The Worker has its own local variables and secrets. Follow [Worker setup](setup/worker.md#local-development) rather than placing Worker secrets in the frontend environment.

## Build the right thing

There are two intentionally different build paths.

| Command | Intended use | Reads remote content? | Can change tracked generated content? |
| --- | --- | ---: | ---: |
| `npm run build` | Build the current committed portfolio for CI or a normal code-only change. | No | Merges locally maintained portfolio entries and refreshes their API output, then updates the deployment marker before export. |
| `npm run build:full` | Refresh articles/projects, optimize media, create API output, then build. | Yes—Notion when configured | Yes. |
| `npm run build:full:hosted` | Same full refresh, plus upload changed media to R2. | Yes | Yes, and it writes to configured R2. |

For a normal code or design change, use:

```bash
npm run build
```

The static site is written to `out/`. To test that output with Firebase’s rules rather than the Next development server:

```bash
npx firebase-tools emulators:start --only hosting
```

Then open `http://127.0.0.1:5033`.

For a content refresh, first configure the required Notion values in `.env.local`; then use `npm run build:full`. See [the daily publisher guide](setup/portfolio-daily-publish.md) for the six required database IDs, local safeguards, and the automated Notion-to-production flow, and [article ingestion](setup/articles.md) for the separate GitHub-sourced article sync and draft handling. R2 is optional—if its five `R2_*` variables are absent, the pipeline retains local media paths and does not upload anything.

## Testing

Install the browsers once before running Playwright-based checks. The local
post-deployment verifier uses both Chromium and WebKit:

```bash
npx playwright install chromium webkit
```

Run the smallest useful check first:

```bash
npm run lint
npm run typecheck
npm run test:unit
npm run test:python
npm run test:e2e
```

For media-specific checks, use `npm run test:media:smoke`; it exercises desktop and mobile smoke coverage. The complete local suite is:

```bash
npm run test:all
```

`test:all` includes unit tests, Python pipeline tests, local browser tests, and the Playwright media matrix, so it is slower and needs the relevant browsers installed. After Firebase deploys, the local Hammerspoon publisher uses Chromium and WebKit against the live custom domain.

## Publish to GitHub and production

This is the standard release path for a reviewed change:

```bash
# Optional but recommended once per clone: enables the repository hooks.
npm run hooks:install

# Check exactly what will be included; do not commit generated or unrelated work by accident.
git status
git add <the-files-you-intend-to-publish>
git commit -m "Describe the portfolio update"
git push origin main
```

Before pushing, make sure `main` is current with `origin/main` and that you have already run the relevant checks. The installed **pre-push hook** runs `npm run test:media:smoke` and refuses a push when the canonical media sources have uncommitted changes. It protects the media pipeline; it does not replace the broader test suite.

If another preview is already using port 3100, keep it running and choose an
unused port for the same pre-push media checks:

```bash
PORTFOLIO_MEDIA_TEST_PORT=3113 git push origin main
```

The non-blocking **post-push hook** probes the live Worker’s health, CORS, origin allow-list, and internal-auth guard. It is informational; a failed post-push probe does not undo the GitHub push.

### What happens after a `main` push

The `Deploy to Firebase Hosting on merge` GitHub Actions workflow runs automatically:

```text
push to main
  → install exact lockfile dependencies
  → npm run build
  → deploy that commit to Firebase Hosting (live)
  → local publisher confirms Firebase + custom-domain deployment markers
  → local publisher runs live Playwright QA at https://zacharysturman.com
  → local publisher captures production previews and emails the dashboard report
```

The workflow locks production deployments into a queue. The local publisher waits for the deployed marker before it starts cross-browser live tests, then retains its JSON/HTML reports, screenshots, traces, previews, and deployment evidence under `artifacts/hammerspoon-runs/` for 30 days.

For a pull request opened from this repository, GitHub also creates a Firebase Hosting preview. A feature-branch push alone does not publish the live site.

### Verify the release

1. Open the GitHub Actions run named **Deploy to Firebase Hosting on merge** for the pushed commit and confirm all jobs are green.
2. Visit [zacharysturman.com](https://zacharysturman.com) and check the changed route on the custom domain.
3. Open the matching directory under `artifacts/hammerspoon-runs/` for the local QA report, screenshots, trace, and visual evidence.
4. Check the dashboard deployment email; it includes the locally captured screenshots as attachments.

## Configure the connected services

### Firebase Hosting and analytics

Firebase Hosting serves the `out/` directory with clean URLs and the cache headers defined in `firebase.json`. The production deployment uses the Firebase service-account secret configured in GitHub Actions.

### Domains, Cloudflare and media caching

- **Canonical address:** `https://zacharysturman.com`. Cloudflare proxies the apex to Firebase Hosting and upgrades HTTP to HTTPS.
- **`www.zacharysturman.com`:** answered at Cloudflare's edge by the `zacharysturman-www-redirect` Worker ([`worker/www-redirect`](../worker/www-redirect/wrangler.toml)), which returns `301` to the same path and query on the apex. Firebase Hosting does not serve `www`, so without the Worker it returns "Site Not Found". Redeploy with `cd worker/www-redirect && npx wrangler deploy`. A Cloudflare Redirect Rule (www → apex, preserve path and query) would replace the Worker if you prefer dashboard configuration; delete the Worker afterwards.
- **Removing a published file for privacy:** versioned files are served `immutable`, so Cloudflare can keep a removed file at its old URL long after the origin returns 404. The local Wrangler login has no cache-purge permission. Instead, add a route for the old name (ending in `*` to cover its variants) to [`worker/retired-media/wrangler.toml`](../worker/retired-media/wrangler.toml) and run `cd worker/retired-media && npx wrangler deploy`. Workers run in front of Cloudflare's cache, so the URL returns `410 Gone` (`no-store`) at once. A dashboard purge (Caching → Configuration → Custom purge) also works and frees the cached copy; keep the route anyway, because it also covers caches that were not purged.
- **Removing historical Hosting copies:** after deploying the clean files, match the retired names against the retained version manifests on live and preview channels. Where necessary, use Release History to delete only an affected historical release. Confirm the live release and clean rollback versions before and after deletion. Firebase schedules the affected content for deletion and retains release metadata. [Firebase release management](https://firebase.google.com/docs/hosting/manage-hosting-resources#manually_delete_a_release)
- **Firebase Hosting storage:** the live channel keeps the 10 most recent releases (set December 10, 2026; before that it kept every release and a deploy failed with "exceeded the Hosting storage quota", HTTP 429). Rollback is possible to those 10 only. Change it in Firebase console → Hosting → ⋮ → Release storage settings. Removing a file from the site does not remove it from retained releases; they are visible only to project members.
- **Why media names carry a hash:** Cloudflare keeps media at its edge for hours, and Firebase deploys do not purge Cloudflare. A file changed under the same name therefore stayed stale for visitors (the Hue Light Control artwork, December 2026). `lib/media_versions.py` renames every referenced project and article media file, with its `-optimized`, `-thumb`, `-placeholder` and `-preview-NN` variants, to `<name>-v<8 hex><suffix>` and rewrites `projects.json`, `articles.json`, READMEs and article bodies. The hash covers the generated variants (the files visitors receive), so it is the same locally and in CI, where git-ignored originals are absent. Files whose names already carry a generator hash (the 3D collection) are left as they are.
- **When it runs:** on every `npm run build` (through `npm run sync:local-projects`, including in the deploy workflow) and after `npm run optimize` in `build:full`/`dev:full`. Run it alone with `npm run version-media`; `python3 lib/media_versions.py --check --verbose` lists pending renames.
- **Changing an image:** replace the file (its current versioned name, or the plain name in a `content/projects` overlay), regenerate its variants with `python3 lib/media-optimizer.py <file>`, then run `npm run build` or `npm run version-media` and commit the renamed files. The new name is a new URL, so no Cloudflare purge is needed. Old versions are removed only when a newer file of the same kind replaces them; a local-only original is never deleted.
- **Caching:** versioned files are served with `Cache-Control: public, max-age=31536000, immutable` (`firebase.json`). Other files keep Firebase's default. Page code names media by its plain path and resolves it at build time: `versionedMediaPath("/projects/<folder>/images/hero.png")` from `lib/project-media.ts` (server components; pass results to client components as props), or `loadProjectAssetPath(slug, assetId)` from `lib/load-projects.ts` for a project asset. A quoted literal path in `app/`, `components/` or `lib/` keeps that file unversioned so the code does not break; a templated path built in code is not detected, so always resolve it with one of the helpers.

Analytics is optional. To enable Firebase Analytics/GA4, add the public `NEXT_PUBLIC_FIREBASE_*` values and set `NEXT_PUBLIC_FIREBASE_ANALYTICS_ENABLED=true`. Because the site is statically exported, these public values are read at build time. The full setup, tracked events, UTM behavior, GA4 custom dimensions, and daily-report secrets are in [Analytics setup](setup/analytics.md).

### Forms, security, and Resend email

The static frontend sends form requests to `NEXT_PUBLIC_API_BASE_URL`, normally `https://api.zacharysturman.com`. The Cloudflare Worker supplies:

- `POST /contact` for contact-form delivery;
- `POST /newsletter-interest` for opt-in collection;
- `GET /health` for liveness checks; and
- `POST /internal/daily-summary` for authenticated deployment and analytics reports.

It rejects disallowed origins, uses a honeypot and Cloudflare Turnstile for form spam defense, and rate-limits with Cloudflare KV. Set it up with [Worker setup](setup/worker.md), then configure Resend using [Email setup](setup/email.md). Resend’s verified domain and Worker secrets (`RESEND_API_KEY`, recipient address, Turnstile secret, and internal token) stay in Cloudflare—they never belong in the repository.

### Which emails are sent

| Email | Trigger | Delivery path |
| --- | --- | --- |
| Contact-form notification | A visitor successfully submits the contact form. | Browser → Worker → Resend → configured contact inbox. |
| Newsletter-interest notification | A visitor submits the newsletter-interest form. | Browser → Worker → Resend. |
| Daily analytics summary | GitHub Actions schedule at 14:00 UTC. | GA4 Data API → GitHub Action → Worker → Resend. |
| Production deployment report | A `main` push is visible on Firebase and local production QA finishes, or a deploy/QA stage fails. | This Mac → authenticated Worker endpoint → Resend. |

Successful deployment reports wait until the static release, exact-release confirmation, local live Playwright QA, and local preview capture all succeed. Failure reports identify the failing stage and include retained evidence where available. A mail-delivery failure creates a visible warning/artifact but does not hide or alter the actual deployment status.

### Optional R2 media

Local files remain the default source for portfolio media. To serve versioned media from `media.zacharysturman.com`, configure the five `R2_*` variables described in [R2 media setup](setup/r2-media.md) and run `npm run build:full:hosted` or `npm run upload-media`. Uploaded objects use content-hashed paths and immutable caching, so a changed asset receives a new URL without stale-cache collisions.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| `next build` fails after a content refresh | Confirm the six Notion IDs and token are set in `.env.local`; use `npm run build` if you do not intend to refresh content. |
| `generate-projects` fails with "Resolved root path is not a readable directory" | The Notion Config DB's `root path` value doesn't exist on this machine — it's read live from Notion every run, not cached. See [Notion architecture: Failure isolation and troubleshooting](notion-and-storage-architecture.md#failure-isolation-and-troubleshooting). `python3 lib/folio-prebuild.py --root-path /some/path` overrides it for one run without touching Notion. |
| `generate-projects` succeeds but most assets show "Downloaded missing Notion asset" or "Missing source file" | The build now prints a `[root_path] N local, N redownloaded, N missing` summary and a warning when almost nothing resolves locally — that's the signal `root_path` itself may be pointed at the wrong directory, not just missing individual files. |
| Browser/media tests cannot start | Run `npx playwright install chromium`; CI installs Chromium and WebKit itself. |
| Contact form fails locally | Start the Worker, set `NEXT_PUBLIC_API_BASE_URL`, and configure its local variables/secrets. |
| Contact form fails in production | Check the Worker `/health` endpoint, allowed origins, Turnstile keys, Worker secrets, and Resend domain verification. |
| Push is blocked by a media error | Review `git status` for `public/projects` or `public/image-hostnames.json`, resolve the intended media changes, then re-run `npm run test:media:smoke`. |
| Deployment workflow fails | Read the matching GitHub Actions logs and download its `portfolio-*` artifacts. The live site may remain healthy if deployment failed before Firebase’s release switch. |

For the complete reference set, return to the [README](../README.md#documentation-map).


## Reliability checks added October 29, 2026

`npm run validate:portfolio` checks generated assets/internal links and route-specific canonical/social metadata. The daily pipeline invokes the metadata check and runs the exported-site browser suite before media checks; Firebase production and preview workflows run validation and unit tests before deployment. The static architecture and Mac/Pi publish coordination remain unchanged.

After building, `npm run test:export` runs Chromium and WebKit desktop/phone regressions against `out/` through the local clean-URL server. It covers query hydration, history, session links, foreground attention, meaningful demo milestones, and tracking without production GA4 or real submissions. The local preview server uses persistent connections and a larger accept queue for concurrent browser assets.

Native TypeScript unit-test imports require Node 22.18+ (the workflows use Node 22); the normal app startup retains the package's declared requirement. Python tests can use `.venv/bin/python -m pytest -q tests_python --ignore=tests_python/test_notion_integration.py` when the system Python lacks pytest.

Do not merge/push this cycle to `main` or dispatch a production deployment until the owner approves. The Worker code is unchanged by this cycle, so a Worker redeploy is not needed. GA4 custom-definition setup and a human inbox/Turnstile journey remain external acceptance steps in `NEXT_STEPS.md`.

## October 31 authorized app refresh

The owner authorized production integration of the completed reliability work and native-app portfolio updates. The earlier hold above is historical. This does not resume the daily publisher or require a Worker deployment. The Apps index now includes 12 entries; the project archive has 51. Current source and release details are in `docs/NEXT_STEPS.md`.

`serve-export.py` uses its explicit loopback address rather than reverse DNS during server startup, avoiding an observed mDNS stall before listening. Run `npm run test:export` for the 36 existing static-export browser checks.
