## Transactions 1.1.1 — January 1, 2027

- App Store Connect confirmed build 4, and the US and UK storefronts list 1.1.1. The Software and Transactions pages identify the release and link to the same public App Store listing.
- The release entry explains two-person consent for auto-approve and email verification for invitations. Gallery captions identify the 1.1.0 widget screenshots.
- Check `/software` and `/projects/transactions` after the Firebase production deployment.

---

## Train of Thought Agent 0.8.1 — January 2, 2027

- The project and Software pages link to the current PyPI package, GitHub release and public browser demo. The project page explains desktop installation and the iPhone and iPad test coverage.
- Physical Android and screen-reader testing remain open. The two gallery images show the 0.8.0 interface and are labeled with that version.
- Open `/projects/train-of-thought-agent` and `/software` to verify that both show version 0.8.1 and link to the browser demo.

---

## Files & Backups 1.1, Camera Monitor 1.1 and the Home Services status app — January 1, 2027

- **Changed:** downloads, versions, descriptions, pictures and work logs for both apps; a section and picture about the Mac status app on Home Services (it says that the app is not released); Camera Monitor's privacy policy now covers saving pictures.
- **When Apple approves the iPhone and iPad versions:** add the App Store links, change "private beta" in both `project.json` files and "not on the App Store yet" in both READMEs, and add work logs.
- **Try it:** `/projects/home-services`, `/projects/files-backups`, `/projects/camera-monitor`, `/software`, `/camera-monitor/privacy`.

---

## Content Manager App Store availability — December 31, 2026

- The overview, project description and install buttons point to the public App Store listing for iPhone, iPad and Mac. Version 1.0 is the current public release.
- Check `/content-manager` and `/projects/content-manager`. Both should show an App Store action for all three platforms and open the same product page.
- The next app version is in review. Update the portfolio version once Apple makes it available.

---

## Transactions 1.1.0 — December 31, 2026

- **Changed:** 1.1.0 is on the App Store, so the description, `/software` version, work log and widget image now say so. The owner approved the new description wording before release.
- **Try it:** open `/projects/transactions` and `/software`.

---

## Simpler site, portfolio work only — December 31, 2026

- **Changed (owner requested):** removed the casino jobs from the résumé page and About. The home page is now the introduction, six projects and a link to the rest. The navigation has four entries, the footer five links, and `/experience` redirects to `/resume`. No project or article was removed.
- **Approved December 31, 2026:** the owner approved the new wording and résumé v5, which has no "Other employment" section. The public PDF is replaced.
- **Not changed:** LinkedIn and the seven role résumés used for outreach still list the casino jobs.
- **Try it:** open `/`, `/projects`, `/about` and `/resume` on a phone and a computer.

---

## Trackables 1.1.0 — December 31, 2026

- **Changed:** added a work log, two images of the new version, and README sections on how the app is built and what 1.1.0 brings. All of them say 1.1.0 is in App Store review.
- **Not released:** the App Store still has 1.0.2. When 1.1.0 is live, follow "After Apple approves" in the Trackables repository's `docs/release/CHECKLIST.md`: it lists the labels, version and text to change, and the check to run.
- **Waiting for the owner:** the description still covers 1.0.2 only. Trackables is a featured project, so new wording needs approval first. A draft is in that checklist.
- **Images:** project pages crop to a wide strip, so tall phone screenshots lose most of their content. Place several screens side by side in a 16:9 image instead.
- **Try it:** open `/projects/trackables`.

---

## Train of Thought Agent 0.8.0 — December 31, 2026

- **Changed:** new description, engineering notes, two screenshots, links and a work log for version 0.8.0. The main button and the `/software` card now open the browser demo. Status and phase are unchanged ("Active", "Research"). The setup text on the page is the current GitHub README.
- **Removed:** the "Computer Vision" and "Cognition" tags, because the agent only measures brightness.
- **When a new version is released:** change the version in `content/software-catalog.json` and in the install link and screenshot labels in `content/project-updates.json`.
- **Try it:** open `/projects/train-of-thought-agent` and `/software`.

---

## PsycheAgent case study — December 31, 2026

- **Changed (owner requested):** the entry now describes PsycheAgent as a research and engineering project: aims, architecture, tests, safety work, results and known failures. New screenshots, all with invented people. The approved status and phase are unchanged.
- **Public preview:** the project page links to the questionnaires, score import, and persona builder on Vercel Hobby. Hosted AI chat remains in private testing. In the physical iPhone 16 Pro Max regression, all 12 invented messages sent on the first tap with the onscreen keyboard visible.
- **Try it:** open `/projects/psyche-agent` and select **Try the free public preview**.

---

## Mac Pulse 1.0.4 — December 30, 2026

- **Changed:** download links and version now point to 1.0.4. The project README lists which macOS versions were tested. Removed the "Swift Charts" tag because the app no longer uses it. The approved description is unchanged.
- **December 31:** the README now says that Intel macOS 26 had only basic checks, and that the app isn't related to the paid MacPulse on Setapp. The release is closed.
- **Try it:** open `/projects/mac-pulse` and `/software`.

---

## Home Services, Camera Monitor and Files & Backups 1.0 — December 30, 2026

- **Changed:** Home Services is described as a server with two apps. Camera Monitor has its public Mac download, new text and screenshots, and is on `/software`. Added `/files-backups/privacy`, used by the app and the App Store.
- **Status:** all three are "Released", and Files & Backups has its own page and entry on `/software`.
- **Not released:** the iPhone and iPad apps are not on the App Store. Change "private beta" and the README lines when they are.
- **Try it:** open `/projects/home-services`, `/projects/camera-monitor`, `/files-backups/privacy` and `/software`.

---

## Checkdown closed out — December 31, 2026

- **Changed (owner requested):** the page now calls Checkdown a completed experiment, says plainly that the original goal was not achieved, explains how it works, and separates the Mac download from the source-only iPhone app. The project now has an MIT license. The approved status and phase are unchanged.
- **Try it:** open `/projects/checkdown` and `/software`.

---

## Checkdown published — December 30, 2026

- **Added (owner requested):** a project entry and a Mac download for Checkdown, a stopped experiment in asking Claude for a poker bot. Source: `ZSturman/Checkdown`.
- **Known limits:** no iPhone download. Playing on an iPhone through the Mac was never tested. No further work is planned.
- **Try it:** open `/projects/checkdown` and `/software`.

---

## Mac Pulse 1.0.3 — December 29, 2026

- **Changed:** download links and version now point to 1.0.3. The project README explains what a storage scan reads, that a few cleanup commands delete permanently, and what hasn't been tested. The approved description is unchanged.
- **Try it:** open `/projects/mac-pulse` and `/software`.

---

## ZSDynamics archive repositories replaced — December 29, 2026

- **Done (owner approved):** the V1.0, V1.1, V2.0, V3.0 and V4.0 repositories were republished at the same addresses with cleaned history. Repository and archive-site links in the Frontend Collection did not need to change.
- **Effect:** commit IDs changed, so old links to individual commits no longer work. This site had none. Re-clone instead of pulling into an old copy.
- **Try it:** open `/projects/frontend-collection` and follow each version's links.

---

## Article sync repaired and run — December 29, 2026

- **Fixed:** the sync could not read the Articles repository's newer files and would have removed all nine articles from the site. It now reads them, and it stops without replacing anything if a published article cannot be read ([articles](setup/articles.md)). `requirements.txt` gained PyYAML; run `.venv/bin/python -m pip install -r requirements.txt`. The disabled Pi image needs a rebuild too.
- **Changed on the site:** Google Sheets and Location-First link to the contact page instead of a Gmail address; the two n8n articles have the December note; How I Sync My Portfolio has current screenshots; the Wolf Project demo card shows its real address and title. Articles show "Updated December 29, 2026"; publication dates are unchanged.
- **Checked, nothing to change:** Resend lists only `zacharysturman.com` (verified), Firebase Authentication is not configured, and the contact form refuses the old domain (403). All 115 pages load, and none mentions the old domain.
- **Open:** the `portfolio` policy is still paused; this was an article-only sync pushed by hand. A full rehearsal of the daily job passed on December 29 without publishing: no project text changed, only link-preview titles and re-encoded images. ChewSense links stay plain text while those repositories are private.
- **Try it:** `npm run generate-articles && npm run version-media`, then `git diff --stat public/articles`.

---

## Adaptive Generative Visual Memory guide — December 30, 2026

- **Changed (owner asked for it):** the project page now explains how it works, what it is for, and how to start on iPhone, Android, Mac, Windows and Linux, with one explaining picture and a link to the full guide. The approved description is unchanged.
- **Done January 1, 2027:** AGVM 0.3.0 is released. The page has the new version, tested devices, known limits and the test of other ways to forget.
- **Open:** the demo has not run on a real Android phone. Update the page when it has.
- **Try it:** open `/projects/agvm` on a phone and a computer.

---

## Adaptive Generative Visual Memory 0.2.0a1 — December 29, 2026

- **Changed (owner approved the description):** new description, install command, links and README for version 0.2.0a1, plus a link to the browser demo. The picture now shows output of 0.2.0a1. Removed the "PyPI" tag because the package is not there yet.
- **Done December 30, 2026:** 0.2.0a1 is on PyPI. The install command is `pipx install agvm==0.2.0a1`, the install link opens the PyPI page, and the "PyPI" tag is back.
- **Try it:** open `/projects/agvm` and `/software`.

---

## Access cleanup and app count — December 29, 2026

- **App count checked:** "10 free iPhone and iPad apps" is correct. Apple lists 12 apps for the developer, but Folio Studio and Home Page are Mac apps. Count only listings of kind `software`.
- **Access:** the 2024 deploy key belonging to ZSDynamics V4.0 is disabled. This site's workflow uses a separate key from October 2025.
- **Try it:** `curl -s https://zacharysturman.com/deployment.json` should show the latest commit after a push.

---

## Mac Pulse 1.0.2 — December 29, 2026

- **Changed:** download links and version now point to 1.0.2. The description no longer says duplicates and large files can be safely cleared; the owner approved the new wording.
- **Try it:** open `/projects/mac-pulse` and `/software`.

---

## Accuracy fixes and private repositories — December 29, 2026

- **Wording (owner approved):** Production Scheduling now says it schedules around working hours and holidays, not capacity.
- **Portfolio history:** removed the unverified 2020, 2021 and 2022 dates from Frontend Collection. The earliest verified code is from December 2022 (Portfolio 1.1); the real start date is unknown, so do not state one.
- **Private repositories:** Drifting Priorities and Lost & Hound have no source links while their repositories are private for a privacy review. `privateRepository` in `content/project-updates.json` controls this; delete that line when a repository is public again, then run `npm run sync:local-projects`.
- **Try it:** open `/projects/production-scheduling-web-app`, `/projects/frontend-collection`, `/projects/drifting-priorities` and `/projects/lost-and-hound`.

---

## Mac Pulse 1.0.1 — December 28, 2026

- **Changed:** download links and version now point to 1.0.1. New Overview, Storage and Cleanup review screenshots (Storage uses sample data), and a purpose-made share card. Wording is unchanged.
- **Open:** a widget screenshot.
- **Try it:** open `/projects/mac-pulse` and `/software`.

---

## Old hyphenated domain no longer trusted — December 28, 2026

- **Why:** `zachary-sturman.com` lapsed and someone else registered it in October 2026, but the live Worker still accepted it as an allowed origin.
- **Done and deployed:** the Worker (version `b34bcc43`) accepts only the apex and `www` domains, with tests. The session collector and `scripts/analytics-verify.mjs` count the old domain as an outside referrer, and the preview bot names the current one. The deploy also dropped `SOCIAL_POSTS_DATA_SOURCE_ID`, an unused variable renamed on December 13.
- **Kept on purpose:** `lib/sync_articles.py` still rewrites the old domain in imported articles.
- **Done December 29:** both old hostnames were removed from Firebase Hosting (restorable until January 28, 2027). Firebase Authentication is not set up on this project. A leftover Turnstile hostname would be harmless, because the Worker rejects that origin.
- **Open:** missed-post alerts stay off until `SOCIAL_NOTION_TOKEN` is stored with `worker/scripts/configure-missed-post-alerts.sh`.
- **Known test issue:** `npm run test:contact` can fail two tests when parallel workers wait on the dev server's first compile; `npm run test:contact -- --workers=1` passes.
- **Try it:** `npm test --prefix worker`. A POST to `https://api.zacharysturman.com/contact` with `Origin: https://zachary-sturman.com` must return 403.
- **Roll back:** from `worker/`, `npx wrangler rollback 030baefc-a238-4a05-9f4e-6c31c135149a`. That version trusts the old domain again.

---

## Domain, links and role résumé review — December 28, 2026

- Removed the retired hyphenated domain from the Worker's allowed origins, the analytics check and the preview user agent.
  The Worker was deployed the same day; see the entry above.
- Fixed the broken article source link on The Wolf Project. All other public links and downloads answered.
- Done December 29: Production Scheduling no longer claims capacity planning, in the description or the README shown on its page.
- Role résumé drafts were reviewed and ranked outside this repository. Automatic publishing is still paused.
- Try it: `npm run check:links`, `cd worker && npm test`.

## Legacy sites archived and profile cleanup — December 28, 2026

- **Changed:** the ZSDynamics V1.0–V4.0 GitHub Pages sites now show an archive notice, and their current source has no old résumés or contact details. V4.0 no longer has the workflow that could deploy over this site. The GitHub profile README leaves out links to private repositories, and Content Manager's iPhone icon is fixed in source.
- **Résumés:** 34 private role-specific drafts match the approved v4 facts. They are not in this repository, and the public résumé is unchanged.
- **Open:** the owner decides on the legacy repositories' visibility, the Content Manager app update and the draft résumés. The GitHub profile website still needs changing by hand. ChewSense repositories stay private and daily publishing stays paused.
- **Try it:** open `https://zsturman.github.io/ZSDynamics-V4.0/`.

---

## Résumé v4 and matching wording published — December 27, 2026

- **Changed:** the owner approved the v4 résumé and the matching work history, degree, certifications, skills, About wording and project descriptions ([CONTENT_REVIEW](CONTENT_REVIEW.md) 4–7).
- **Open:** the Ameristar reporting line needs a concrete detail from the owner. ChewSense repositories stay private until their cleanup is confirmed. Daily publishing stays paused.
- **Try it:** open `/experience`, `/about` and `/resume`.

---

## Evidence audit, publishing rehearsal and lighter articles — December 27, 2026

- **Articles:** pages show compressed WebP copies (67 MB of images became 4.7 MB). The sync writes them, and validation fails if one is missing. The site icon shrank from 329 KB to 41 KB.
- **Links:** the ChewSense article no longer links to private repositories, and the sync keeps it that way. The weekly link check now covers articles.
- **Publishing:** a full run with a new article was rehearsed on this Mac against a private Git remote, a local stand-in for the live site, and the real Worker code with email intercepted. Release checks, one email per subscriber, retry, rollback and 21 failure cases passed. Rename protection was added ([portfolio-daily-publish](setup/portfolio-daily-publish.md)).
- **Open:** the `portfolio` policy stays paused and the Pi's worker disabled until the owner decides. The résumé was published later the same day. Firebase's console rollback was not rehearsed.
- **Try it:** `npm run build && npm run test:export`, then open `/articles`.

---

## Work history, approval gate and Mac-only publishing — December 27, 2026

- **Work history:** Ameristar is Casino Dealer everywhere. `/experience` and `/resume` separate contract, client and team software work, independent software, and employment. Availability reads "Open to on-site, hybrid, remote, and contract opportunities."
- **Projects:** every featured card states its stage. Grounded Memory's cover uses its real iPhone screenshots. Internal audit notes no longer appear on Lost & Hound and Math and Happiness; validation rejects such text. Their Notion records still contain it.
- **Approval:** résumé and professional changes stop in the daily publisher, the pre-push hook and the deploy workflow until approved. See [professional-approval](setup/professional-approval.md).
- **Publisher:** change detection ignores timestamps, retaken link screenshots and follower counts. A killed run leaves a record. The Mac stays awake during a run.
- **Rehearsed** against a private Git remote, coordinator database and mail server: one full real sync with every test suite, then no-change, routine, held, approved, failed, rejected-push, killed, duplicate, simultaneous and unreachable-coordinator runs. The real Firebase deploy step was stubbed.
- **Open:** the `portfolio` policy stays paused until the owner resumes it (Mac only; the Pi's worker is disabled in its own `portfolio.json`). A run interrupted by network loss must be reconciled by hand. The live résumé PDF is from April 2026 and still shows the old Ameristar title; a revised proposal awaits approval. Lost & Hound tools need confirming ([CONTENT_REVIEW](CONTENT_REVIEW.md) item 5).
- **Links:** the Chew-Sense repository is private, so ChewSense project links to it were removed. The article links were removed later the same day.
- **Try it:** `npm run approval:check`, then open `/experience` and `/projects`.

---

## Work, Software and homepage reorganization — December 27, 2026

- **Work:** Featured work shows the six projects in `content/selected-work.json`. Lab (24) and Earlier work (7) start collapsed and open when searching or filtering. The amber "Work in progress" pill is now small text with the specific stage.
- **Software:** `/apps` merged into `/software` (301 redirect). Software gained icons, browser-demo links and the unreleased apps. The sitemap now lists `/software` and `/lab`.
- **Homepage:** availability, location and four capability areas sit under the introduction.
- **Media:** Top Note uses its real 2.0 screenshots. Social Posts Content Manager's icon was a solid black image; the site now uses the icon from the Mac app source.
- **Accuracy:** Bench Lens reads "In testing" instead of "In App Review". The dead links in the Marina Departure and Obsidian READMEs are fixed in their repositories.
- **Known issues:** the App Store listing for Social Posts Content Manager also has a black icon and needs an app update. Hue Light Control needs a real photo. The public résumé is from April 2026; a proposed replacement awaits the owner's review, together with item 5 in [CONTENT_REVIEW](CONTENT_REVIEW.md). Daily publishing stays paused until the owner resumes it.
- **Try it:** `npm run build && npm run test:export`, then open `/projects`, `/software` and `/apps`.

---

## Portfolio freshness review — December 27, 2026

- **Changed:** Selected Work fills its rows for 4, 5 or 6 projects. Better Workspace shows Mac 1.0.7 everywhere, and its page no longer calls iOS 1.0.6 "upcoming". Social Posts Content Manager no longer says "private beta" for iPhone and iPad. The Wolf Project article links to the current demo. Article `sourceUrl` values match the Articles repository's layout; `lib/sync_articles.py` keeps both fixes on the next sync.
- **Link check:** HTTP 429 is reported as rate-limited instead of failing the weekly workflow. Apple rate-limited GitHub's runner on December 21; every link worked.
- **Verified:** iOS App Store versions match Apple's lookup API. A fresh Notion export had no public content changes since December 19.
- **Known issues:** the daily publisher skips runs because the `portfolio` policy is paused in Publishing Coordinator; only the owner should resume it. Two project READMEs have dead links that must be fixed in their own repositories: Marina Departure (NOAA URL builder) and Obsidian Toolkit (`zsdynamics.com`).
- **Try it:** `npm run build && npm run test:export`, then open `/` and `/software`.

---

## Content Manager missed-post email

The API Worker reads the Social Posts data source every 15 minutes and sends the
configured owner a Resend digest. The Mac, mobile apps and Pi do not participate
in email delivery. An unresolved post/date can get one reminder per UTC day.
New misses can produce another digest without repeating earlier entries. D1
keeps the pending batch stable across restarts so Resend can deduplicate retries
after a lost acknowledgement. A batch that becomes stale during an ambiguous
send is closed for the rest of that day. Unresolved entries can appear the next
day.

From `worker/`, run `npm run typecheck` and `npm test`. Apply the additive
migration with `npx --no-install wrangler d1 migrations apply portfolio-intake --remote`
before deploying with `npm run deploy`.

Use a Notion internal integration with only Read content enabled and access
granted at the Social Posts database. From the repository root run
`bash worker/scripts/configure-missed-post-alerts.sh` and paste the database link
and integration secret at the hidden prompts. Both Worker bindings are stored
as Cloudflare secrets. Watch `npx --no-install wrangler tail zacharysturman-api`
from `worker/` for `missed_posts_check`. A successful query reports `none`,
`emailed`, or `deduplicated`. The contact-form Notion health flag is separate.

To send one synthetic email to the configured owner, queue the current UTC day
from `worker/` with Cloudflare account access:

```sh
npx --no-install wrangler d1 execute portfolio-intake --remote --command \
  "INSERT INTO missed_post_email (day_stream, state) VALUES (date('now') || ':test', json_object('sent', json_array())) ON CONFLICT DO NOTHING"
```

The next quarter-hour check logs `missed_posts_test` as `emailed` and later
checks log `deduplicated`. Verify exactly one message titled
**[Content Manager test] Missed social post** in the owner's inbox. This
fixture does not query or write Notion and uses its own D1 row. The production
query continues on its normal schedule. Check the installed apps' Calendar
after opening the test message's app link.

## Portfolio handoff — December 11, 2026

- **App Store:** Home Page 1.0 (7), Screenshot to Calendar 1.0 (5), and Top Note 2.0.0 (41) are listed in the US App Store. App Store Connect accepted their manual releases and shows Ready for Distribution. Portfolio app records and the corresponding Notion Projects records have the verified availability. [Release evidence](NATIVE_APP_RELEASES.md#app-store-releases--december-11-2026).
- **Analytics:** All six Event definitions are registered in the portfolio property. Data API metadata contains all recommended dimensions. The existing reporting account stayed on Viewer. Follow up on new dimension values after 24–48 hours and relevant visits. [Verification](analytics/anomalies.md#six-ga4-event-scoped-custom-dimensions).
- **GitHub:** The support request to purge unreachable sensitive objects is open. The protected backup and ticket receipt remain in private storage. The review found one remote branch, five historical PR refs that predate the withdrawal, zero forks, and no release assets or Actions artifacts. The only Actions cache was the dependency cache.
- **Firebase:** With owner approval, the last affected retained version was deleted individually. The other affected version expired under the existing retention policy. A fresh file-list audit found zero retired paths across all nine finalized versions at the time of cleanup, including production and eight clean rollback choices. Retention remains 10, with only the live channel. The protected receipt records release IDs and readbacks.
- **3D:** The private release review in the local 3D archive has the per-model inventory, evidence and millimetre candidates. Existing download holds remain in effect. Candidates still need the approval, provenance, fit or print checks listed in that review. [Download audit](3d-models-download-audit.md).
- **Hue Light Control:** Reproduced the editable SVGs, verified the portfolio image sources, compiled both firmware environments, and passed all 22 automated checks. The prototype did not appear over USB. Reconnect it by USB data cable, identify it with `pio device list`, then follow the [hardware checklist](https://github.com/ZSturman/Hue-Light-Control/blob/main/docs/BUILD.md#development-and-validation).
- **Release checks:** Type checking, lint, all 107 unit tests, 204 Python tests with 10 subtests, the static build and validation (65 projects, 9 articles, 114 routes), 40 export checks, 12 3D checks, and all 74 browser tests passed. The live suite passed all 24 checks, and seven affected routes passed 42 desktop, tablet and phone layout checks in light and dark. All 23 withheld download URLs returned 404 on both production domains. The 46 live Notion integration tests and the 11 mocked contact and analytics browser checks passed. Run the latter with `npm run test:contact -- --workers=1` to avoid the navigation timeouts observed on the first cold parallel run.
- **Try it:** Open [/apps](https://zacharysturman.com/apps) and check the three App Store actions. Use `npm run build && npm run validate:portfolio` for the static export and metadata checks.

---

## Grounded Memory: physical iPhone results — December 10, 2026

- Updated only `content/projects/grounded-memory/` (README status table and evidence, case-study validation and limitations) and the regenerated manifests. The badge stays **Work in progress** (phase "In development"); no other project's status changed.
- New claims are limited to what ran on an iPhone 16 Pro Max with the licensed trial photos: identical outcomes to the Mac on 36 photos, about 53 ms per view, Neural Engine compute plan, relaunch persistence. Camera, Live mode and touch interaction on the phone are listed as not yet verified. Source: the Grounded Memory repo, `docs/ON_DEVICE.md`.

## Final privacy, ownership and verification pass — December 10, 2026

Ran alongside `idea-review-82` (Idea Review and Better Workspace repositories, not touched here) and `grounded-memory-1a` (idle). The owner approved rewriting this repository's public history.

### Completed and independently verified

- **Git history rewritten (owner-approved).** The 14 withdrawn Idea Review screenshots (7 that showed real idea titles, 7 whose demo ideas were modelled on real ones) are no longer reachable from any branch, tag or pull-request ref of `ZSturman/ZSDynamics-V5.0`.
  - **Before the rewrite:** the refs were `main` and `refs/pull/1-5/head`, with no tags, releases, forks, Actions artifacts or GitHub deployments. The GitHub Pages site returns 404. All five PR refs predate the images. This repository was the only clone with work, with no stashes or other worktrees. The Idea Review session agreed not to touch it.
  - **Backup:** `~/Workspace/Backups/zacharysturman-portfolio/pre-history-rewrite-2026-12-10.bundle` (710 MB, mode 600, folder mode 700, not cloud-synced). It verifies as complete history, and a test restore checked out `e362bf2` with a clean `git fsck`. It still contains the images. Keep it private, and delete it once you no longer need the old history.
  - **Method:** only commits from `386c76d` onward contain the images. git-filter-repo would have rewritten 224 commits, because it drops the GitHub signatures on older merge commits. Instead, `git filter-branch --index-filter` was run on the range `e4064ac..main` only. Every older commit, its signature included, is byte-identical. Each of the 11 rewritten commits differs only by the removed image paths, with author, dates and message unchanged. The final tree is byte-identical to the deployed `e362bf2` (`3ad6fba`). Pushed with `--force-with-lease=main:e362bf2`.
  - **Old → new commits:**

    | Old | New |
    | --- | --- |
    | `386c76d` | `bbaffe3` |
    | `1c0c358` | `9ef59e5` |
    | `6c388b7` | `7269a80` |
    | `0b4b00a` | `021e972` |
    | `1feafab` | `d9616f1` |
    | `75945a9` | `c6ca972` |
    | `2862088` | `69de08a` |
    | `6b4e559` | `1f3dba9` |
    | `69e6374` | `d72623b` |
    | `9b7e7cc` | `322ebe9` |
    | `e362bf2` | `f7e2df9` |

    Older notes below still use the old IDs.
  - **After:** `git rev-list --objects main` contains none of the 14 blobs. This checkout was reset to the new `main` and garbage-collected, and the blobs are gone locally. The deploy of the new tip ([run 48667736147](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48667736147)) is live, and `deployment.json` reports `f7e2df9`.
- **Other copies:**
  - The `retired-media` Worker still answers all 14 image URLs with 410 at Cloudflare. Rechecked after this deploy.
  - Firebase Hosting keeps earlier releases for rollback; only project members can see them.
  - No Actions artifacts or caches exist.
  - Deploy logs contain no image data.
- **3D ownership and downloads:** all 79 catalog entries audited. Report: [3d-models-download-audit.md](3d-models-download-audit.md).
  - Each source was scanned in Blender, and every published GLB, STL and zip was parsed.
  - Downloads are withheld for the nine "pending review" entries, Purse Holder, the two Claude remakes derived from them, Sword (tutorial textures and HDRI) and Evolution Mold (an unofficial Arial Narrow font file).
  - 17 STLs are withheld because their source scenes are in metres or have unverifiable scale, or because the files are not closed. The Triceratops Token exported flat.
  - 11 STLs and 49 GLBs are still offered, and every model stays viewable.
  - No GLB embeds a texture.
  - "Animated" labels and clip counts match every file.
  - Evolution Mold's copy said "5 cm"; its file is 4 cm, so the size was removed.
  - Holds are recorded as `page.download_hold` in both catalogs. Staging honours them; staging reads the archive catalog, so the December 9 Purse Holder withdrawal would otherwise have been undone. `tests_python/test_model_downloads.py` enforces this.
  - A license proposal is in the report. No license was published.
- **App Store Connect:** read with the existing API key, via Screenshot to Calendar's own `Scripts/app-store-connect.py`, using GET requests only; nothing was changed or exposed.
  - **Home Page** (Mac 1.0) and **Screenshot to Calendar** (iOS 1.0) are approved by App Review and in *Pending Developer Release*: both were submitted November 20 and neither is public. The portfolio said "Waiting for App Review", and the Home Page page said the submission "was rejected". Both now read "Approved, awaiting release", with a new stage label "Approved · awaiting release" (badge still **Work in progress**).
  - **Top Note** 2.0.0 is also pending developer release; 1.10.3 is live.
  - **Bench Lens:** Mac 1.1 and iOS Camera 1.1 are *Rejected* with unresolved issues, matching the portfolio.
  - **Live and matching the portfolio and its links:** Recallable 1.0.4 (Mac), Trackables 1.0.1, Transactions 1.0.0, Better Workspace iOS 1.0.5, Better Signals 1.5.2, MediLedger 1.2.1, Chew Sense 1.0 and Folio Studio 1.0.2.
  - **Not submitted:** Content Manager, Camera Monitor, Files & Backups, Casino Exit, Opportunity Review and Trackables for Mac, all consistent with their "Testing", "Beta" or "Private" phases.
  - Better Workspace's Mac App Store version was withdrawn by the developer; the portfolio offers the GitHub release zip, which resolves.
- **GA4:** read-only verification ([run 48669010849](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48669010849)) shows collection and reporting working, and the daily summary succeeded today. The six dimensions are still missing; no automated credential can create them without a role change (see below).
- **Lint:** the 5 warnings are fixed, and `npm run lint` is clean.
  - Three helpers in the daily analytics script were unused since the email redesign (`MANUAL_UTM_DIMENSIONS`, `renderScorecards`, `renderHighlights`) and were removed, along with an unused `warnings` parameter.
  - Home Page's `<img>` keeps the plain element with the same annotated disable as other static-export pages.
- **Skipped browser test restored.** "Invalid project ID" had been permanently skipped, because `next dev` answers ungenerated static-export paths with 500.
  - `scripts/serve-export.py` now serves `404.html` with status 404, as Firebase does.
  - `tests/export-404.spec.ts` checks unknown project and article paths on all four export browsers.
  - The production spec checks the live 404.
  - The default suite now runs 74 tests with 0 skipped.
- **Tests before deploy:** typecheck; lint (clean); unit (107); Python (204 + 10 subtests, with the new download and preview-image tests); build; `validate:portfolio` (65 projects, 9 articles, 114 routes); Playwright default (74, 0 skipped); export (40); 3D release (12, including a new verified-download test).
  - Homebrew's `python3` is now 3.15 without pytest. Run `PATH="$PWD/.venv/bin:$PATH" npm run test:python` (or install pytest for 3.15).
- **Firebase Hosting storage quota (owner-approved fix).** The deploy of `e7527f8` ([run 48670782923](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48670782923)) failed: "exceeded the Hosting storage quota" (429).
  - The live channel kept every release (`retainedReleaseCount` unlimited, more than 170 versions).
  - It now keeps the 10 most recent; this was set through the Hosting API with the existing Firebase CLI login.
  - Firebase pruned the rest at once: 11 versions remain finalized (2.61 GB), 126 deleted and 41 expired.
  - The next deploy succeeded. Future deploys keep the latest 10 automatically.
  - Five retained releases (deploys of `6c388b7` through `6b4e559` on December 9) still include old Idea Review screenshots. Only Firebase project members can roll back to them; they are not publicly addressable.
- **Expired third-party image:** The Wolf Project article's Instagram link preview pointed at a signed `cdninstagram.com` URL that had expired, causing a 403 on every visit (found by the production suite). `lib/sync_articles.py` now drops images from expiring social CDNs and upgrades `http` preview images to `https`. `validate:portfolio` rejects both, with a unit test, and the published data was corrected.
- **3D copy:** the collection overview said "35 printable designs with downloadable STL files". It now reads "35 printable designs, 11 with a downloadable STL", and staging computes both numbers. The download and product notes say STLs are offered only when closed and in millimetres, and that none has a recorded test print.
- **Deploys:**

  | Commit | Deploy | Result |
  | --- | --- | --- |
  | `f7e2df9` (rewritten history) | run 48667736147 | succeeded |
  | `e7527f8` | run 48670782923 | failed on the quota |
  | `cc055a4` (Grounded Memory session, contains `e7527f8`) | run 48672930280 | succeeded |
  | `60f3508` (article preview fix) | run 48674169306 | succeeded |

  The final docs and copy commit follows below.
- **Live verification of `60f3508`:**
  - **Crawl:** 84 pages, 541 media and download URLs, all 200. The 23 fewer URLs than before are the withheld downloads, which now return 404. All 346 versioned files are served `immutable`, and the 14 retired screenshot URLs return 410.
  - **Production suite:** 24 passed, including the live 404 check.
  - **3D release suite against production:** 12 passed. Robot offers no download; Wall Can Holder offers its STL and GLB.
  - **Browser sweep:** every route at desktop (1440 × 900), iPad and iPhone 13, in light and dark, with analytics blocked: 91 routes and 546 loads, plus the 4 product sub-pages in all six modes. No broken images or videos, page errors, horizontal overflow, clipped text or missing theme backgrounds.
  - **Flags that are not defects:**
    - three guessed top-level paths that have only sub-pages (`/screenshot-to-calendar`, `/transactions`, `/grounded-memory`), which correctly return 404;
    - Cloudflare Turnstile's token probes on `/contact` (401, expected in a headless browser);
    - one permissions-policy message from inside the YouTube embed.
  - `/projects` shows 34 **Work in progress** and 4 **Paused** badges.
  - **Screenshots inspected:** Home Page (desktop light; approved-awaiting-release text), Screenshot to Calendar (iPhone dark; "Work in progress · Approved · awaiting release"), the 3D collection (iPad dark) and The Wolf Project (iPhone light). Every route was also captured in all six modes.
- **Privacy inspection of this pass's changes:** the new docs contain no credentials; only blob and commit IDs and local backup paths in the owner's home folder, as before. App Store Connect output stayed in the session scratchpad, which is outside the repository. The scratch clones that contained the old images were deleted after the rewrite.

### December 10 handoff

The December 11 status above supersedes the owner actions identified in this pass.
The earlier manual release, registration and support steps are recorded in the
current native release and analytics records. Keep the protected pre-rewrite backup
until GitHub confirms removal and an exact-SHA recheck verifies it.

### Repository and deployment status

At the end of this pass, local `main` equals `origin/main`, and production serves the final commit of this section (see the deploy table above; the docs commit deploys the same way). This repository has `main` only on GitHub, one worktree and no stashes. The local repository also holds hidden tool checkpoint refs (`refs/agents/6600f17e…` from October 19, and `refs/codex/*` from October 24 to November 23); they were never pushed and contain no withdrawn images. They were left in place because their tools' sessions may still use them. Delete them with `git update-ref -d <ref>` once you're sure.

---

## Privacy, cleanup and completeness pass — December 9, 2026 (evening)

Ran alongside the active Idea Review session (`idea-review-82`), which owns the Idea Review and Better Workspace repositories; neither was touched here.

### Completed

- **Old Idea Review screenshots blocked:** the seven URLs that showed real idea titles were still served from Cloudflare's cache (HIT, `immutable`; the origin already returned 404). The Wrangler login has no cache-purge permission, so a new Worker, `zacharysturman-retired-media` ([`worker/retired-media`](../worker/retired-media/wrangler.toml)), now answers exactly those seven paths (every variant) with `410 Gone`, `no-store`, ahead of the cache. Verified at once for the plain URL, query-string variants, a percent-encoded path, `www` and `http`; the replacement screenshots still load (200). How to retire a file this way: [deployment guide](development-and-deployment.md).
- **Privacy audit of all 1,983 public files** (`public/`, `content/`):
  - No credentials, API keys, tokens or private keys in text or binaries. Email addresses are only the intentional public contact links in articles and the ZSDynamics 4.0 page.
  - Images (1,472): no GPS, camera owner, serial or author metadata. Videos: only encoder tags. PDFs: the résumé and three scripts, with generator metadata only. Zips contain only the named STLs. GLBs carry only the Blender exporter tag.
  - OCR of all 525 published full-size images, plus frames from every non-3D video: app screenshots use fixture or sample data (Better Workspace's "Garden journal", Recallable decks, Transactions' Alice and Sam, Content Manager fixtures, Grounded Memory test objects, Opportunity Discovery's fictional museum).
  - Local paths appear only in the owner's own article screenshots (Folio's recent documents under `~/Downloads/PORTFOLIO/…`, a portfolio build log) and in one Finder Workspace Extensions screenshot (`Workspace/Projects`). They show the public name as the macOS user name and public project names only. Left as published.
  - The Notion and Linear article videos show the owner's own task titles (for example "Consciousness Article"). These are the owner's published walkthroughs, left as published.
- **Link-preview originals (the "eight unpublished" URLs):** captured link previews are saved as PNGs in `previews/`, which `.gitignore` keeps out of the repository. Pages already rendered the published `-optimized.webp`, but the page data still named the PNG (seven link previews and one Wolf Project item thumbnail). `lib/local_projects.py` now points those references at the optimized file. `validate:portfolio` fails if one reappears (it flags all eight in the old data), and `tests_python/test_link_preview_images.py` covers the rewrite. Decision: exclude the originals and reference the published variant.
- **Status badges:** every unfinished stage now shows the same amber **Work in progress** badge (previously also In development, In testing, Prototype or Experimental). Paused work keeps a muted **Paused** badge, and finished, released, maintained and archived work has none. The project page still names the specific stage beside the badge. Idea Review (Active, In development) stays **Work in progress**; its session will say when verification is done.
- **App Store (public lookup, December 9):** live under the owner's developer account: Top Note 1.10.3, MediLedger 1.2.1, Folio Studio 1.0.2, Chew Sense 1.0, Recallable 1.0.4, Better Workspace 1.0.5, Better Signals 1.5.2, Trackables 1.0.1 and Transactions 1.0.0, consistent with their portfolio status. Home Page and Screenshot to Calendar are **not** on the public App Store. Their repositories last recorded **Waiting for Review** (November 19 and 20), so the portfolio keeps "Waiting for App Review". This session was not permitted to use the local App Store Connect key, so the current review state is unverified.
- **3D downloads:** the catalog marks Purse Holder "preview-only-pending-review" and flags objects named `GeometricWallHook_V1` in its source, but its STL and GLB were offered as downloads. Both downloads are withdrawn and the STL removed, matching how Microscope Holder and the iPad mount are handled. The model is still viewable.
- **GA4 dimensions:** rechecked ([run 48445248704](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/48445248704)): the six are still missing, and the Viewer service account can read but not create them. Exact grant-and-register steps: [anomalies](analytics/anomalies.md#register-six-event-scoped-custom-dimensions).
- **Hue Light Control repository:** the 57 uncommitted items were the finished November 12 single-QR phone/USB onboarding (firmware 2.4.3, `setup/` wizard, public `site/` help page, tests and docs). Re-ran `node --test test/*.test.cjs` (22 passed) and both PlatformIO builds (passed). Checked the files against the local `.env` values (none present) and replaced the physical unit's device ID with a placeholder. Editor and macOS files are now ignored. Committed and pushed as `36a57cf`; the tree is clean and in sync with GitHub.
- **Backup bundle:** `~/Workspace/Backups/zacharysturman-portfolio/backup-primary-checkout-2026-10-27.bundle` verifies (complete history), and a fresh clone checks out `51e10e9` (1,594 files, clean `git fsck`). The result is recorded in its README.
- **Repository state:** this repository has only `main` (local and GitHub), one worktree and no stashes.

- **Deployed and verified:** `6b4e559` (run 48446346017), `69e6374` (run 48447332868) and `9b7e7cc` (run 48447722783); `deployment.json` reports `9b7e7cc`. Live crawl of 84 pages: 564 media URLs, all 200, and every one of the 346 versioned files is served `immutable`. The Idea Review page references exactly its nine current images (the Idea Review session compared all seven new images byte for byte). The retired-media Worker (version `913a078a`) answers 14 routes with 410. The peer branch `claude/idea-review-invented-samples` was integrated and deleted; this repository again has only `main`. Browser sweep of all 73 live pages at desktop, iPad and iPhone 13 sizes in light and dark mode (438 loads, analytics hosts blocked): no failed requests, broken media, page errors, horizontal overflow or clipped text. The archive shows 34 **Work in progress** and 4 **Paused** badges. Screenshots of /projects, Idea Review, the 3D collection and The Wolf Project were inspected at every size and theme.

### Remaining, deferred or needing the owner

- **Owner decision, Git history (done December 10: history rewritten, see the section above):** the seven old screenshots remained in this public repository's history, in commit `386c76d` under `content/projects/idea-review/images/` and `public/projects/idea-review_…/images/` (blobs `01d524f`, `f0362a1`, `6b78a3b`, `135f56b`, `b06448d`, `cee0a6c`, `172ea22`). Removing them needs a history rewrite of `main` and a force push, which was not done without approval. The repository has no forks and no CI artifacts. Safe procedure if approved:
  1. Pause other sessions on this repository and take a mirror backup (`git clone --mirror`).
  2. Run `git filter-repo --invert-paths --path-glob '*idea-review*/images/*-optimized.webp'` on a fresh clone, then re-add the current images in one commit. A narrower option is `--strip-blobs-with-ids` with the seven blob IDs, which keeps the current images.
  3. Force-push `main` with `--force-with-lease`, then reset every local clone and worktree to the new `main`.
  4. Ask GitHub Support to purge cached views of `386c76d`, since commits stay reachable by SHA until GitHub garbage-collects them.

  This changes every commit SHA after `386c76d`, including the deployment records in these notes. The Idea Review session identified 14 blobs in total: the seven above, plus seven from `1feafab`/`75945a9` whose demo ideas were modelled on real ones. For `--strip-blobs-with-ids`: `01d524f3937b7d690247fcbb3e1d1077f1270eb9 135f56bd60a033bb59ed477678afa2c5f58e9714 172ea22ba94a1b19605f47928533eff88fbce1d8 2341375fb7074c22fdd7bd01606a5486eaf2e143 65141066cef733c0427751546cfc7d799d94cf76 66e5d470c5eb2322bf1019f12c8a6c18a65fc44e 6b78a3b97a28e91abb1d35bed0fee60316647a81 7f3b4ebf6fc623e44f1582bd9471e577dba9a0ca 8966e647b5c64ebf6fc68d0cd50116303e2c5492 b06448df2de2e7f73c0358be0518eb32b33e3996 cee0a6c6ebf9eb69d85c38dd8a553f07c35f4002 ddac2fb4800bc0d015fa82f62c1d5ef6658030d9 e430d44fab89fbdf23c65b6479e0310f1934335e f0362a1c91baba0adabeb58591eeaf9c4325633a`. All 14 of their URLs return 410.
- **Idea Review demo data (interim):** the Idea Review session confirmed that eight demo ideas were modelled on real ones: Hear-the-gaps, Lab notebook, Why do cats knead, the gutter pair, Stop-motion explainer, Kitchen timer, Diagram tool like Canva and the widgets' short-film premise. It replaced them with fictional ones. Until the recaptures arrive, the seven screenshots that show them (board, map, scoring, iphone-ipad, widgets-large/medium/small) are withdrawn from the page and repository. Their generation-2 URLs are added to `worker/retired-media` (410). Cover and review-idea show only the Tide-pool idea, which has no real counterpart, and stay. Resolved the same evening: the seven recaptures (Idea Review session branch `claude/idea-review-invented-samples`, `30478de` and `00996d9`; reviewed here, every title invented) shipped in `69e6374` (five) and the following commit (board and map). Cover and review-idea are kept as they are.
- **Deferred to the Idea Review session:** only its own verification (home-screen widgets need the owner). Idea Review keeps **Work in progress** until that session says it is done. The demo-data replacement and recaptures are complete (see above).
- **Owner decision, 3D downloads (audited December 10; downloads now withheld where unconfirmed, see the section above):** no license is stated for the downloadable STLs and GLBs. STL dimensions exported from `.blend` scene units are not re-measured. The catalog (`tools/model-collection/models.json`) marks ownership "unreviewed" for 77 of 79 entries. Nine further entries flagged "preview-only-pending-review" still offer downloads: Robot, Main Character, Grumpy Old Man, Mansion, Mushrooms, Belt Holder, Under-desk Drawer, Arduino Case and Keyboard Riser. Confirm ownership and choose a license (or withdraw their downloads) before calling them releases.
- **Owner check, App Review (resolved December 10):** both are approved and pending developer release; see the section above.
- **Owner action, GA4:** grant Editor and run the workflow, or create the six dimensions by hand ([steps](analytics/anomalies.md#register-six-event-scoped-custom-dimensions)).

---

## Consolidated portfolio and 3D collection follow-up — December 9, 2026

One session took over the remaining work of the Portfolio Redesign and 3D Models Collection sessions.

- **Cache-busting for all portfolio media:** `lib/media_versions.py` gives every referenced project and article media file (and its `-optimized`, `-thumb`, `-placeholder`, `-preview-NN` variants) a content-hashed name, `<name>-v<8 hex><suffix>`, and rewrites `projects.json`, `articles.json`, READMEs and article bodies. It runs on every `npm run build` and after `npm run optimize`. A changed file always gets a new URL, so Cloudflare's 4-hour edge cache can no longer serve an old version and no purge is needed. Versioned files are served `immutable` for a year. The 3D collection's own hashed names are kept. Details and the image-update procedure: [development and deployment](development-and-deployment.md#domains-cloudflare-and-media-caching).
  - The Recallable, Home Page and Content Manager landing pages now look their screenshots up by asset id (`loadProjectAssetPath`) instead of literal paths, so those are versioned too. Home Page now shows the optimized WebP instead of the 1280 px JPEG.
  - Fixed with it: the static API's `primaryImageUrl` picked git-ignored originals when they existed locally (the earlier "local sync caveat"); it now prefers the optimized variant.
  - Incident during the change, fully recovered: an early run deleted 178 local-only (git-ignored, never deployed) originals in `public/projects`. All were restored byte for byte from the last local export in `out/`. The final algorithm never deletes a file unless a newer file of the same kind replaces it, and the tests cover that.
- **`www.zacharysturman.com`:** Firebase Hosting has only the apex connected, so Cloudflare's proxied `www` record reached Firebase and got "Site Not Found". The new `zacharysturman-www-redirect` Worker (`worker/www-redirect`, deployed with the existing Wrangler login) answers `www` at Cloudflare's edge with `301` to the same path and query on `https://zacharysturman.com`. HTTP `www` goes through Cloudflare's HTTPS upgrade first, then the same redirect. Removed the `firebase.json` redirects for `zachary-sturman.com`, which could never match (Firebase redirects cannot match a host name, and that domain does not resolve to this site).
- **Flaky "media request returns 500" test, root cause fixed:** the test opens a project by its UUID alias. The page then canonicalized the address with `router.replace`, a client-side navigation that re-rendered the route and replaced the whole `<main>`, so any element the test (or a visitor) was using was detached; failure depended on timing. The address is now updated with `history.replaceState`, which Next.js keeps in sync without re-rendering. Separately, `useSearchParams` moved into a small child Suspense boundary, so the static HTML hydrates in place instead of being swapped after hydration. Before: about half of fresh-server runs failed. After: 20 of 20 runs on freshly started servers (three with `.next` deleted) passed, desktop and mobile, retries off.
- **Branches and worktrees:** `codex/ga4-dimension-registration` was cherry-picked to `main` (opt-in **Register the six approved Portfolio GA4 event dimensions** input on the Analytics verify workflow; it needs the Editor role, see [anomalies](analytics/anomalies.md#register-six-event-scoped-custom-dimensions)). `claude/portfolio-presentation-analytics` and `codex/better-signals-showcase` had nothing outside `main`; their worktrees in `~/Workspace/Temporary` held only build caches and old test reports and were removed with the branches. `backup/primary-checkout-2026-10-27` (local only, never pushed because the repository is public): 275 of its 331 files landed on `main` unchanged, and the rest are older versions that `main` changed deliberately later or generated JSON. It was saved as a git bundle in `~/Workspace/Backups/zacharysturman-portfolio/` (restore steps in the README there) and the branch deleted.
- **3D Models Collection:** its authoring archive (`~/Workspace/Projects/_Collections/3D Models Collection`) is not a Git repository; its versioned tooling lives in this repository under `tools/model-collection`, so this checkout covers both.
- Tests before push (all passing): `npm run typecheck`; `npm run lint` (the 5 existing warnings); `npm run test:unit` (107); `npm run test:python` (194, including 6 new media-version tests); `npm run build`; `npm run validate:portfolio` (65 projects, 9 articles, 114 canonical routes); full Playwright suite (73); media matrix across Chromium, mobile, Firefox and WebKit (55); media smoke with retries off (33); 3D release suite (10); static export suite (36). A clean `git archive` of the commit, built without local originals as in CI, produced the same names and manifests.
- **Deployed and checked live** (ordinary URLs, no cache-bypass parameters): `1c0c358` (run 48397953148), then three follow-ups found by the live checks, then the Idea Review images: `6c388b7` (percent-encoded article video links), `0b4b00a` (collection items resolved in their own folder; Folio's GitHub link restored; article videos render as `<video>`; `validate:portfolio` checks every collection item), `75945a9` (run 48404372095). `deployment.json` reports `75945a9`; local `main` equals `origin/main`.
  - A crawl of 84 live pages found 566 media URLs: all return 200 except eight link-preview PNG originals that appear only in serialized page data (pages render their optimized WebP; the PNGs were never published, as before). Versioned files return `cache-control: public, max-age=31536000, immutable` from Cloudflare.
  - The corrected Hue thumbnail, hero and poster are served at their ordinary URLs (Cloudflare HIT, bytes equal to `main`). Big Bang plays the 24 fps film and the Longsword card shows the reframed still. `www.zacharysturman.com/<path>?<query>` returns 301 to the apex with path and query.
  - The 3D release suite against production passed (10).
  - Browser sweep of all 73 live pages at desktop (1440 × 900), tablet (iPad) and phone (iPhone 13), each in light and dark mode (438 loads, analytics hosts blocked): no failed requests, broken images or videos, page errors, horizontal overflow or clipped text; both themes render their own background on every page. Status badges: 8 Work in progress, 6 In development, 8 In testing, 9 Prototype, 2 Experimental, 4 Paused. Screenshots of the home page, Hue (desktop dark, phone light), the 3D collection (Big Bang, Longsword, Big Bang viewer), Idea Review, Frontend Collection and the Notion article videos were inspected by eye.
- **Idea Review images (privacy):** seven screenshots in the first Idea Review deploy showed titles of the owner's real ideas. The Idea Review session recaptured them with invented titles (`1feafab`); deployed in `75945a9`. **Update: blocked at the edge later on December 9 by the retired-media Worker; still in Git history (see the section above).** Earlier note: the old files remain in Cloudflare's edge cache at their old, unlinked URLs (served `immutable`), and in this public repository's history. Purge these in Cloudflare (Caching → Configuration → Custom purge → URL), all under `https://zacharysturman.com/projects/idea-review_72488fc9-2a61-4ff1-ad5f-d0a4cdded417/images/`: `board-va221e0bc-optimized.webp`, `iphone-ipad-v844031c0-optimized.webp`, `map-v3ae69049-optimized.webp`, `scoring-v224d2f10-optimized.webp`, `widgets-large-v174a8613-optimized.webp`, `widgets-medium-v714f2ebd-optimized.webp`, `widgets-small-v00f55e75-optimized.webp`. Removing them from git history would need a history rewrite and force-push of `main`; not done.
- Trade-off of immutable caching: a file removed for privacy stays at its old URL in Cloudflare's cache. Resolved later on December 9 with the `retired-media` Worker (see the section above).
- Owner actions still open: register the six GA4 dimensions (Editor role needed); 3D download license, STL dimensions and character ownership (see the 3D sections below); Home Page / Screenshot to Calendar App Review status and the Notion "Production" phases (see the badges section below).

---

## 3D collection QA and repository consolidation — December 9, 2026

- Big Bang plays at full 24 fps (115 frames rendered through the scene camera; the second pass rendered only the 57 missing odd frames). The sword and the particle zoo have new stills: the sword is tipped diagonally with the new `showcase.roll` option, and the particle zoo is shown side-on as a grid.
- The video viewer's hover play/mute buttons were removed. They covered the native controls' time display, stayed on top on touch screens, and showed the wrong mute state for autoplaying videos.
- Render tooling: `render_job.py` stops Blender when the runner is signalled, and `status` reports abandoned, orphaned and quiet jobs. Resumed renders re-render truncated PNGs (`frames.png_complete`). `tests_python/test_render_job.py` covers these cases (12 tests, one rendering a tiny scene with real Blender).
- Integrated into `main`: Site Analytics Home Screen and Lock Screen widgets (from local `main`; 10 unit tests pass and the widget extension builds) and the Hue centered-caption artwork.
- Branches, worktrees and the API `primaryImageUrl` caveat recorded here were resolved on December 9; see the consolidated section above.

---

## Project status badges and Grounded Memory reliability — December 9, 2026

- Cards and project pages now show a development badge in the 3D collection's amber "Work in progress" pill style, derived from the existing status/phase by `getProjectBadge` (`lib/project-presentation.ts`): Work in progress (active), In development (working and in use, privately deployed, preview, or waiting for App Review), In testing, Prototype, Experimental (research), Paused (muted). Released, maintained, complete and archived work has no badge. The page subtitle keeps the existing stage label.
- Grounded Memory's phase changed from Research to In development, so it shows **Work in progress**. Its README and case study separate implemented, experimental and unverified capabilities and report the December 9 results; the demo page carries the same badge.
- The browser learner mirrors the Grounded Memory reliability changes (reinforcing confirmations, independent-unit calibration, category agreement, related-kind mixture); parity fixture refreshed. The answer-key replay now names 24 of 30 familiar photos and none wrongly (before: 27 and 1).
- Needs review (status not determinable from repositories here): Home Page and Screenshot to Calendar still say "Waiting for App Review" (submitted November 19–20); the Notion phase "Production" on Psyche Agent, Bias Detecting AI, Train of Thought Agent, Math and Happiness, Media Organizer and My Notion Pipeline reads as active development ("Work in progress") — update in Notion if any of these is finished or dormant.
- The **View source & tests** link now reaches a public snapshot that includes the iPhone learner (ZSturman/grounded-memory-public, December 9).

---

## Grounded Memory: iPhone learner and live demo — December 8, 2026

- New page `/grounded-memory/demo`: the Grounded Memory recognizer in TypeScript (`lib/grounded-memory/learner.ts`), matched to the Python reference on 56 probe views (`tests/grounded-memory-learner.test.mjs`). Visitors teach from 36 licensed Commons photos (credited under each; features precomputed by `scripts/grounded-memory/build-samples.mjs`) or their own camera/photos, which load the 24 MB quantized DINOv2-small from jsDelivr and Hugging Face into the tab. Nothing is uploaded.
- The project entry gains five iPhone screenshots, a rewritten case study and a **Try the learner** action.
- Verified: `npm run test:unit` (106 passed), `npm run lint` (only the 5 existing warnings), `npm run build`, `npm run validate:portfolio`, and `tests/grounded-memory-demo.browser.mjs` in headless Chromium against the export (answer-key replay: 27 named correctly, 1 named wrongly, validation shown; an uploaded photo recognized after the model loaded; no page errors; no horizontal overflow at 390 px).
- Known: with every recognized photo confirmed, the replay names the first (never-taught) electric kettle a mug. The page shows it as a red ✕. Try it: open /grounded-memory/demo, choose **Play the rest with the answer key**, then **Choose a photo** of a mug.
- The **View source & tests** link points to the public repository, which does not yet contain the iPhone learner.

---

## Thumbnail coverage — December 8, 2026

- Every project, animation and 3D model now has a thumbnail. A browser sweep of Home, the Work archive (grid and list) and all 64 project pages found no broken or missing card images.
- Seven projects had no thumbnail. Arduino Sensor Telemetry uses its real dashboard screenshot and Warehouse Wanderer uses its real Statistics screen. Analyze Speech, Flow Review, Multi-Context Memory System, Picture Sorter CLI and Workspace Telemetry use generated technical illustrations in the same style as Hue Light Control, labelled "Illustration" with sample values. The Flow Review launch screenshot was not used because it shows personal folder and file names.
- The 14 animated 3D model cards were video-only, so they stayed blank until the loop loaded or wherever autoplay is blocked. Each now has a `poster` (its studio beauty render). `stage_portfolio.py` writes `poster` for future exports, and the card and viewer use it.
- Fixed broken images: three History of Everything Coloring Book pages whose file names began with a space (renamed; `projects_pipeline.py` now strips edge whitespace from copied names), and Home Page's `workspace-setup` screenshot, which had no optimized variant.
- `npm run build`, `npm run test:unit` (103 passed), `npm run typecheck`, `npm run test:python` (176 passed) and `npm run validate:portfolio` passed.
- Hue Light Control artwork, fixed at the source (December 9): [Hue-Light-Control `cfdf7b0`](https://github.com/ZSturman/Hue-Light-Control/commit/cfdf7b0e78c0cf0dadfd30fcc5e517d111373625) corrects `scripts/generate_portfolio_artwork.py`, so regeneration keeps the fixes.
  - Thumbnail: the diagram is scaled to fit above the divider, the ESP32 label is no longer clipped, and "Technical illustration" is right-aligned instead of sitting on "Rotary encoder".
  - Thumbnail, hero and poster: the "SSD1306 · 128 × 64" label is moved to the right of the OLED connector line, which ran through it. This overlap was in the earlier production version too.
  - A label-bounds check of all six SVGs found no clipped labels and no text crossing a shape. The hero's two title lines touch only as text boxes; the letters have a visible gap.
  - A fresh clone of the pushed commit regenerates identical SVGs, and Sharp re-exports all six PNGs pixel-identical to the committed files.
  - Deployed `06718f9` (run 48286965589, success). With caching bypassed, all eight Hue image files on the live site matched byte for byte. One CDN node kept serving the previous thumbnail at its plain URL for up to its 4-hour `max-age`. By 15:03 UTC the plain URL also served the deployed file.
  - Live checks on December 9 at desktop (1280 × 900) and mobile (Pixel 7) sizes: the Hue card in /projects list view and the detail page hero both loaded, with no failed Hue requests, no page errors and no horizontal overflow. The live thumbnail, hero and poster show no overlapping text or clipped labels.
  - Follow-up fix: the "ESP32" and "ROTARY ENCODER" captions were off-center under their components (ESP32 by 86 px in the hero). Fixed in the generator: [Hue-Light-Control `79a021f`](https://github.com/ZSturman/Hue-Light-Control/commit/79a021f). Both captions now measure 0 px from their component's center in all three images. A clean clone reproduces all six images exactly.
  - Centered-caption exports: committed as `14211e1` and rebased onto `main` as `b698e90` (same image bytes). Deployed with `8f012e2` (run 48333980236, success); `deployment.json` reports that commit. With caching bypassed, all nine live Hue thumbnail, hero and poster files match `main` byte for byte. Desktop and mobile checks of the card and detail page with those files passed: images loaded, the captions are centered, and there are no overlaps, page errors or horizontal overflow.
  - Resolved December 9: the Cloudflare staleness (now prevented by content-hashed media names), the flaky "media request returns 500" test and the `www` "Site Not Found" response. See the consolidated section at the top of this file.
  - Still open in that repository, not part of this change: about 50 uncommitted firmware, setup and documentation items. Its `docs/PORTFOLIO.md` still says "the project has no Git repository".
- Later: replace the five illustrations with real screenshots when those tools have a UI worth showing.
- Try it: open /projects in list view and scroll to Analyze Speech; open /projects/3d-models-collection with Low Power Mode on an iPhone. The animated cards should show stills instead of black.

---

## 3D modeling page: paced animation, new clips and remakes — December 8, 2026 (second pass)

- Clips no longer loop back to back. Cycles (walk, run, idle, dance) run for about three seconds and rest; one-shot moves play once (very short ones at reduced speed), hold, then repeat. Card videos pause at the end of each move.
- Short game sub-clips are joined into whole moves (Robot Jump/Duck/Stretch, Main Character Jump). New clips credited to Claude with Zachary Sturman: Robot Idle/Wave/Dance, Main Character Wave/Look Around, low-poly player Wave, a dinosaur walk, the under-desk drawer opening and the Mega case assembly.
- Robot Remake and the Arduino Mega Controller Case (both Claude × Zachary Sturman) are now on the page. Grumpy Old Man is painted by region, and the tall alien and head study show their original materials. 71 published models in total.
- `npm run build`, `npm run test:unit` (103 passed) and the 3D release suite (8 passed) passed locally. Download buttons use an inline icon because a lazily loaded SVG icon never loaded in long tabs.

---

## 3D modeling page expansion — December 8, 2026

- The Blender 3D Modeling page grew from 12 to 59 published models in six tabs: Characters, Breakdowns, Motion & simulation, Environments & props, Science visualization and Product design. Robot (6 clips), Main Character (7 clips, now from the game-ready `Player.blend`), Vic's Unity animation set (5 clips baked to morph targets), two more game characters, a dinosaur idle and three motion/physics studies animate in the viewer. Animated models show looping video cards.
- The viewer frames the posed model (skinning and morphs included), adds a clip picker and download buttons, and shows status badges such as "Work in progress" and "Remix". Printable designs link their STL. Large STLs are zipped. Microscope Holder, iPad mount and the sensor drawer have no download because of third-party or remix provenance.
- `npm run build`, `npm run test:unit` (103 passed) and `npx playwright test -c playwright.3d-models.config.ts` (8 passed, desktop and mobile) passed locally.
- Try it: open /projects/3d-models-collection, open Robot, switch to Death, then download the GLB. Open Product design and download an STL.
- Owner decisions still open: a license for downloads (none is stated), dimensions of STLs exported from `.blend` files (scene units, not re-measured), and ownership of characters marked "unreviewed" in the catalog.

---

## Production contact intake — December 6, 2026

- Matched the owner's live contact test and writing signup from 11:27 p.m. Pacific on December 5 to both Gmail inbox deliveries at 11:30 p.m. and the corresponding Notion rows in Website Messages and Writing Subscribers. The writing signup was Pending. It appears in the confirmed-reader view and sends a separate owner alert after the recipient confirms.
- `npm run test:contact` passed all 11 browser checks. `cd worker && node --test tests/intake.test.mjs` passed all 12 intake checks. The fresh automated production browser checks did not complete Turnstile and sent no additional submissions. The owner's submissions provided the live verification.

---

## Portfolio analytics after the redesign — December 3, 2026

- Production is serving `6557cff`. The read-only GA4 reporting run and the app's live Swift client independently returned 37 page views for the day at the time of the check. The Google tag on the live site generated the expected page views, featured selection and documentation expansion. Those browser test requests were intercepted before delivery. The two new event names had not appeared in the GA4 report at the time of the check.
- The production Worker stored the tagged page view, featured selection and documentation expansion. Site Analytics' Swift client authenticated and decoded Live, Traffic, Visitors, the Better Workspace page report, all 64 projects and nine articles, and the live build marker. Release history used the direct GitHub fallback and confirmed the current deployment after the Worker served a cached list. The widget's Live request returned HTTP 200.
- Open the installed Site Analytics app on an unlocked device to check its rendered tabs. This verification exercised the real mobile data client and widget request. The physical devices were locked when a fresh foreground app run was attempted.

[GA4 verification run](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/47076511802)

---

## Portfolio redesign review — December 3, 2026

The redesign is implemented on local branch `codex/portfolio-redesign` for the approved release. Use the release verification steps below to confirm the deployed version. [Review, screenshots, verification and rollback](portfolio-redesign.md) · [Measurement plan](analytics/portfolio-measurement.md).

**Try it:** Open [the Firebase emulator](http://127.0.0.1:5033/). From the repository, run `npm run build && npm run validate:portfolio` and restart the emulator with `firebase emulators:start --only hosting --project demo-portfolio-redesign` if needed. The preview should open Home and expose Work, About, Writing and Contact. Work includes the complete 64-project archive.

**Release follow-up:** The owner approved production deployment on December 3, 2026. Confirm GA4's history-based Enhanced Measurement is disabled, then verify account receipt in DebugView after release. The Worker taxonomy bundle needs to be released for first-party coverage of the two new interactions. A real contact/Turnstile/inbox check and device app installations require separate acceptance.

---

## Site Analytics widgets — December 2, 2026

Site Analytics now has a **Traffic** widget (small, medium, large and Lock Screen; period configurable as Today, Yesterday, 7 days or 30 days) and a **Live** widget (small and Lock Screen). See [Widgets](analytics/ios-app.md#widgets) in the app guide.

- The password moved to a shared Keychain group so the widget extension can use it. The app migrates the existing item on its first launch, so no new sign-in is needed.
- **Device check (December 2, about 3:20–3:45 a.m. Pacific), on both the iPhone and the iPad:**
  - Acceptance tests 1–3 passed: sign-in and persistence, Live, and Traffic. Yesterday's Traffic figures matched production (41/41/41).
  - Widget check passed. Both widgets drew production data, and the Today widget matched `/analytics/app/overview` exactly (11 users, 18 views, 14 sessions). Live matched `/analytics/app/live`. Tapping Traffic opened Traffic on Today, and tapping Live opened Live.
  - The iPhone's first test 3 run failed because another session ran Better Workspace UI tests on the iPhone at the same time; it passed when rerun alone.
- **Fixed during the check:**
  - The widget extension crashed on launch because it implemented `recommendations()`, a watchOS-only API.
  - The Today widget showed "↓73%" against all of yesterday early in the morning; it now shows yesterday's value.
  - The Live widget said "1 sessions"; it now says "1 session".
- **Installed:** the final Release build on both devices (no `UITEST_` strings). Both copies called `/analytics/app/live` with 200. The test runner app was removed from both.
- **Widgets placed:** Traffic (medium, Today) and Live (small). On the iPad they are on the first Home Screen page; on the iPhone they are on the page that was showing (page 3).
- Not rerun this time: acceptance tests 4–8 (Visitors, Content, network loss, Settings). These changes didn't touch them.

**Try it:** glance at the Site Analytics widgets on either device and tap one. To change the Traffic widget's period, long-press it and choose Edit Widget. To add Lock Screen widgets, long-press the Lock Screen, tap Customize, and search for Site Analytics.

---

## Site Analytics iOS app — December 1, 2026

**Site Analytics** (`apps/PortfolioAnalytics/`) is a personal iPhone/iPad app for checking the portfolio at any time instead of waiting for the daily email. It is installed directly from Xcode with development signing; there is no App Store or TestFlight distribution. It has four tabs:
- *Live*: GA4 realtime and first-party sessions from the last 30 minutes, refreshed every 30 s.
- *Traffic*: GA4 from Today through 12 months, compared with the previous period.
- *Visitors*: first-party sessions classified as people, uncertain or automated.
- *Content*: a projects-and-articles library with update dates and per-item views, and a publishing timeline.

See the [app guide](analytics/ios-app.md) for install, update, reinstall and provisioning expiry.

**Production (Cloudflare Worker `zacharysturman-api`):** version `499fa184-445f-4afd-a732-3caca87f6652` (deployed December 1 afternoon, which adds per-batch `timingsMs`) serves the read-only `/analytics/app/*` routes. The rollback target is `8186cbbe-6ef2-4a28-884b-28e1a8b23b3b`. The Worker secrets `GA_PROPERTY_ID` and `GA_SERVICE_ACCOUNT_JSON` are set. The owner rotated the admin password on December 1 at 10:11. The new value is not the one whose prefix leaked, the server accepts it, and the old one no longer works.

**Installed:** Release builds are on the iPad Pro (`00008103-000261C91EC3001E`, verified on December 1) and the iPhone 16 Pro Max (`00008140-000538120A43801C`). The iPhone copy predates the afternoon fixes below and is pending reinstall (see *Open*). Both are signed in. The team profile expires **September 9, 2027**.

**iPad acceptance (physical, USB, production data, December 1 afternoon).** Coordinated with the Home Page session, which was also testing on the iPad. Results:
- Tests 1–4, 6 and 7 passed in the full run. Tests 5 and 8 passed after test-only fixes for the iPad search field and Control Center.
- **Real network loss:** with Airplane Mode on, Live and Traffic showed "Couldn't refresh. Showing earlier data. You're offline…". With Airplane Mode off, Wi-Fi reconnected and Live recovered on its own.
- **GitHub refusal:** with both the API and the device refused, the Timeline kept the saved releases with a dated note.
- **Accuracy matched production:** Traffic Nov 30 (63/63/68), Visitors Nov 30 (31 sessions, 2 people), Better Workspace 90 days (76 views).
- **Release build:** passed the Live test, and contains no test hooks.
- **Standalone:** launched without a debugger, the app called production `/analytics/app/live` every 30 s (14:03:48, 14:04:19, 14:04:49; all 200).

**Earlier iPhone acceptance (morning build):** 7 of 7 passed. Real Airplane Mode testing was not possible over its Wi-Fi pairing.

**Fixed this afternoon:**
- Headers and footers named the newly selected period while the previous period's numbers were still on screen, for up to 20 s during a slow GA4 response. They now name the period the data covers, and a "Loading <period>…" row shows what's on the way.
- A failed GA4 totals batch would have shown "0" tiles. It now shows "—" with "Unavailable".
- Release history is saved on the device and shown with its date when both the Worker and GitHub fail.
- The Worker reports per-batch GA4 timings (`timingsMs`), deployed as Worker `499fa184-445f-4afd-a732-3caca87f6652`. The rollback target is `8186cbbe-6ef2-4a28-884b-28e1a8b23b3b`.

**Latency findings:** see the guide's Latency section. Uncached 12-month requests have a median of 0.8 s, and about 1 in 10–20 stalls for 5–20 s inside GA4. A hedged duplicate request didn't help, so it was not kept.

**Production checks (December 1):**
- Auth returns 401/401/401 for none, bearer and wrong, and 200 for the right password.
- First-party collection is ingesting (7 sessions today).
- GA4 overview and live respond.
- The release timeline served the Worker's saved copy while GitHub was refusing.
- The contact preflight returns 204, and `/collect` rejects foreign origins with 403.

**Open:**
- Reinstall the current Release build on the iPhone and run the suite there, including test 8 over USB. This needs the iPhone connected by USB and unlocked.

**Try it:** open Site Analytics on the iPhone. Compare Traffic → Yesterday with the morning email.

---

## Portfolio session analytics — November 23, 2026

The anonymous first-party stream is live from **3:56 p.m. Pacific on November 23, 2026** (`2026-11-23T23:56:36Z`). The launch day has partial first-party coverage. D1 migration `0002_sessions.sql` is applied, with no pending production migrations. The release starts new session-level history while GA4 remains the source of historical aggregates.

- Code: initial release `ff8d2a4`, verified final release `b369856`. Firebase version `93defc3aef67da68` and [Hosting workflow 45294047531](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45294047531). Both the production build and the live canonical deployment marker identify the release commit.
- Cloudflare: Worker version `8186cbbe-6ef2-4a28-884b-28e1a8b23b3b`, deployment `1ff4b700-732a-4018-9b88-a08cb865caf2`. The browser administrator password is separate from the reporting bearer. Public ingestion and contact endpoints remain available.
- Configuration: `NEXT_PUBLIC_SESSION_ANALYTICS_ENABLED=true`, `ANALYTICS_ACCESS_ENABLED=true`, and `ANALYTICS_SESSION_STARTED_AT=2026-11-23T23:56:36Z`.
- Live acceptance: two controlled runs checked desktop and emulated mobile journeys, cross-document and concurrent navigation, simulated backgrounding and inactivity, first-input timing, scroll, a real PDF download, UTM/referrer capture, an accepted batch replayed after a simulated 503, D1 deduplication, and the authenticated explorer. Run `session-qa-mwtxlwxi` recorded 21 distinct desktop events. Its project page showed 10.8 s active and 41.1 s foreground, with the first session input 8.0 s after arrival. Controlled visits attempted zero GA4 requests and were filtered from the brief.
- Email: [acceptance send 45293108859](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45293108859) reached the configured inbox. Desktop and phone-width renders of the delivered HTML passed inspection. [Storage-only run 45294119220](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45294119220) stored the final live-data detail report. Its browser view returned 200 with the separate administrator credential, and 401 for both anonymous and automation-bearer requests.
- Local: 99 site unit tests, 23 Worker tests, four targeted browser tests and both typechecks passed. Media smoke had 35 passes and three documented skips. Firebase validated 64 projects, nine articles and 112 canonical routes. The live contact form rendered and its Worker rejected foreign origins. Real Turnstile completion and live contact submission were not exercised.
- Scheduled report: the active daily workflow runs the same entry point at 14:00 UTC. The post-release schedule was verified by configuration and manual execution. The next timed invocation after rollout remains to be observed.

**Email-first follow-up:** The daily email leads with top GA4 countries and states or regions, summarizes project and action activity inline, and keeps links in an optional footer. The geography uses standard GA4 dimensions independently of the pending custom event definitions. All 102 unit tests pass. Coverage includes zero traffic, missing region data and GA4 fallbacks on days with no first-party activity. The [live-data sample](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45296357260) reached the inbox with country and state counts. A [fresh custom-dimension write attempt](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/45296411804) still returned 403. See [daily report setup](setup/analytics.md#daily-report-what-it-means).

**Owner action:** Register the six event-scoped GA4 definitions in property 453629949. The reporting credential failed the authorized write with 403. [Exact definitions and November 22 findings](analytics/anomalies.md).

**Try it:** Open the authenticated explorer from the email. The username is `portfolio-admin`. On the deployment Mac run `pbcopy < ~/.config/portfolio-analytics/admin-password` to copy its password. To replay the production checks, run `node --env-file=.env.local scripts/verify-production-sessions.mjs` from this repository. It should report tagged sessions, zero GA4 requests and a passing authenticated journey. [Operations, privacy limits and recovery](analytics/session-analytics.md).

---

## Bench Lens QR setup — November 12, 2026

`public/iphone-microscope/connect.html` is an analytics-free App Store fallback for the iPhone app's universal link. Pairing credentials remain in the URL fragment; the page sends no analytics or pairing request. `public/apple-app-site-association.json` retains Recallable and adds the exact Bench Lens connect path. Deploy both together before installing companion 1.2 (6), then check the AASA response and Apple's CDN. An uninstalled iPhone goes to the App Store; installed-device QR handling needs physical confirmation. App Store availability still depends on Apple approval. No deferred pairing after install: scan a fresh QR.

# ChewSense research update — November 10, 2026

The authored `chewsense` override in `content/project-updates.json` now links
to the active Chew-Sense repository and its validity study. The case study,
README, research stage, tags and work log distinguish the public collector
from the experimental detector and describe the one-wearer evidence,
resampling issue and pending confound recordings. Existing images are retained.
The override survives cached and Notion builds without freezing imported media
or work history. The generated project detail and list APIs use the same content.

Validation: static build passed, 34 focused portfolio tests passed, and the
output validator passed for 57 projects, 9 articles and 102 canonical routes.
The pre-push media checks accept `PORTFOLIO_MEDIA_TEST_PORT` (default 3100)
so an existing preview can stay running while the checks use another port.
Verify again with `npm run build && npm run validate:portfolio`. After the normal
main-branch deployment, check `/projects/chewsense` for the November 10 date,
Research stage, current source/study links and the one-wearer limitations.

---

# Portfolio refresh — November 9, 2026

Compared the live 52-project API at commit `b80edc0` with local source, recent
work, and release records. The refresh keeps all 52 existing project IDs and
adds five entries through the normal authored-project merge.

| New project | Public evidence |
| --- | --- |
| Grounded Memory | Crops from the real teaching console using a synthetic clip. The research prototype has replay evidence, and physical iPhone acceptance is pending. |
| Finder Workspace Extensions | Two native recordings from the October fixture, with Finder's sidebar cropped out. Current Better Workspace metadata integration is described separately from the recorded build. |
| Opportunity Discovery | Real dashboard captures from an isolated SQLite database populated with a fictional organization. |
| Home Services | A labeled architecture diagram for the private Raspberry Pi deployment and its app clients. |
| Inbox Review | Existing native captures of the review dashboard and sample file and folder flows. |

Better Workspace, Content Manager, Casino Exit, Trackables and Screenshot to Calendar
have refreshed covers or galleries. Content Manager's product pages now describe
the private Mac generation connection. ChewSense documents the encrypted handoff
validated on iPhone. Public Store checks found Better Workspace 1.0.4, Recallable
1.0.4, Trackables 1.0.1 and Better Signals 1.5.2. Home Page and Screenshot to
Calendar still had no public listing. Selected Work now leads with Better Workspace,
Grounded Memory and Content Manager while retaining Recallable and the Hue controller
and adding Screenshot to Calendar.

The API now resolves rooted cover URLs and uses the existing optimized variant when
the original is absent. Authored entries and their optimized media live under
`content/projects/`. Selected Work order lives in `content/selected-work.json`.
The local monitor remains Better Workspace infrastructure. Private service
addresses, workspace data and draft research are excluded from the public media.

Run `npm run build && npm run validate:portfolio` and expect 57 projects and
102 canonical routes. Run `python3 scripts/serve-export.py` and review the
homepage, `/projects/finder-workspace-extensions#asset-finder-status`, and
`/content-manager/demo` on a phone or desktop. When Apple publishes Home Page or
Screenshot to Calendar, verify the listing before adding an install action.

---

# Daily analytics email redesign + Cloudflare observability check — November 6, 2026

The daily GA4 email now opens with an at-a-glance section modeled on Google's console emails. It has a light header, an inbox preview line, and eight KPI tiles (users, new users, sessions, views, engaged sessions, engagement rate, avg. session, high-intent actions) with ▲/▼ day-over-day chips. Below the tiles are the key takeaways and bar lists for top countries (users), cities, sources and pages. All previous detailed sections follow under a "Full report" divider and are unchanged. Table headers are now sentence case and cells wrap, which fixes the earlier sideways scroll on phones. The plain-text email gained an "At a glance" block. Queries, metrics and privacy posture are unchanged. Not yet sent to a real inbox; try it with `ANALYTICS_DRY_RUN=true npm run daily-analytics` (needs the GA4 credentials from `.env.local`; does not send), then let the next scheduled email arrive and check it in Gmail and iOS Mail.

Validation: 67 unit tests pass (`npm run test:unit`), including new at-a-glance assertions. Lint shows 0 errors (6 existing warnings). A rendered sample has no horizontal overflow at 390 px.

## Cloudflare Observability pricing (effective December 1, 2026)

The Worker `zacharysturman-api` has `[observability] enabled = true` (`worker/wrangler.toml`). Under the new pricing, Free accounts get 0.5 GB/day of ingestion with "Additional usage: Not available", so there is no metered overage on Free. Workers Paid includes 50 GB ingest plus 10 GB-month storage, then $0.25/GB ingested and $0.10/GB-month stored. The Worker writes roughly 312 cron invocations per day plus contact/subscribe requests (about a few MB/day), far below either allowance. The repo cannot show which Workers plan the account is on (the wrangler token has no billing scope).

Owner check: Cloudflare dashboard → Workers & Pages → Plans (expect "Free"), and Manage Account → Billing → Subscriptions (expect none). If both are empty/free, no bill can come due.

**Applied November 6, 2026 (owner-approved):** steps 1–2 are done. `[observability] enabled = false` was deployed as Worker version `c95029a4-aa12-41ba-86b0-f8dc986aa43c`. The deployed source matched the repo apart from Worker tests, and Worker tests pass (12/12). `https://api.zacharysturman.com/health` returns 200, and both cron triggers and the custom domain are intact. Workers Logs no longer ingests, so use `npx wrangler tail` for live debugging. On November 6, 2026 the owner confirmed in the dashboard that the account is on **Workers Free**, with no paid subscription (Billing offers the $5 upgrade). Steps 3–4 are therefore not needed: Free has no metered overage, so Cloudflare Observability cannot produce a bill. Keep the Worker's Observability tab and R2/AI Gateway logging off unless a future change needs them.

Zero-cost hardening plan, applied only if the account is on Workers Paid or the owner wants a belt-and-braces guarantee:
1. Set `[observability] enabled = false` (or `head_sampling_rate = 0.01`) in `worker/wrangler.toml`. Contact/subscription failures are already persisted in D1 and emailed, so dashboard logs are not required.
2. Redeploy with `cd worker && npx wrangler deploy`, then confirm the Worker's Observability tab stops ingesting.
3. If the account is on Workers Paid only for this Worker, downgrade to Free under Workers & Pages → Plans. Free limits (100k requests/day, 10 ms CPU, 5 cron triggers, D1 free tier) cover this Worker's load; confirm CPU time in the dashboard metrics first.
4. Check that R2 Data Access Logs and AI Gateway logs are not enabled. `media.zacharysturman.com` R2 stays within its separate free tier unless storage exceeds 10 GB.

---

# Screenshot to Calendar addition — November 1, 2026

Added a curated native iPhone project and Apps entry, real simulator screenshots with invented appointments, and dedicated support/privacy routes. Source content is in `content/projects/screenshot-to-calendar/` and survives the local/Notion merge. Images are optimized derivatives of actual app captures and its existing icon. The source app now has a native launch screen, first-launch introduction and four contextual TipKit stages.

The owner requested App Store publication and this production portfolio update. Version 1.0 (4) is VALID and both its version and submission are WAITING_FOR_REVIEW, with automatic release after Apple approval. All five App Store screenshots are COMPLETE. No public installation is claimed. After approval, verify the public listing and add its installation resource to the curated entry. The daily publisher remains paused and the Worker is unchanged.

Validation: static build and 52-project/97-route output checks pass; eight focused project-presentation tests pass. Native source has 13 passing core tests and a passing simulator onboarding flow. Physical iPhone permission/import and accessibility acceptance remain manual.

Run `npm run build && npm run validate:portfolio` to refresh and verify the static export. Expected: 52 projects and 97 canonical routes. Published commit `3590ce290bdda9b48ae08f339c34fadbf6752b15` through the existing main/Firebase workflow; [workflow 41371249743](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/41371249743) succeeded. Both hosting-domain deployment markers and all changed app routes were verified. Live product image bytes match their reviewed source. [Release evidence](evidence/screenshot-calendar-20261101.json). For future updates verify `/projects/screenshot-to-calendar`, `/apps`, `/screenshot-to-calendar/support` and `/screenshot-to-calendar/privacy` against the exact `/deployment.json` commit marker.

---

# Native app thumbnails — October 31, 2026

Added recognizable thumbnails and identity icons to Home Page, Trackables, iPhone Microscope, Camera Monitor, Files & Backups and Casino Exit. ChewSense already has its published thumbnail. Artwork comes from the actual app icon assets; no screenshots or source activity were fabricated. The icon and title stay within the center square of a 16:9 canvas for both project grid and square list crops.

Curated originals and derivatives live under each `content/projects/<slug>/images/` and are copied by the normal local-project merge into `public/projects/`. To refresh after replacing an icon: `node scripts/generate-native-app-thumbnails.mjs`, then `npm run build && npm run validate:portfolio`. The generator uses the existing Sharp dependency. Project identities, release status and source app files are unchanged.

Validation: build and 51-project/94-route checks pass; all seven relevant project/API thumbnail fields resolve, including existing ChewSense media. Safari preview confirms Camera Monitor renders beside its project in square list view and in landscape grid view. The same generated layout and embedded PNG format is used for all six additions. The Apps index now explicitly renders each app’s icon beside its title, using the same optimized project-image resolver. The normal pre-push media gate and Firebase workflow publish the change; inspect `/projects` and `/apps`. The previous native release/deployment record below remains dated evidence.

---

# Native app portfolio release — October 31, 2026

The owner explicitly authorized this production release. This supersedes the earlier local-only hold for the completed reliability cycle below; it does not resume the paused daily publisher or redeploy the Worker.

Added curated Trackables, iPhone Microscope, Camera Monitor, Files & Backups and Casino Exit entries. Updated Home Page's workspace/setup/privacy/real preview image, ChewSense's research collector/beta scope, Recallable Mac and Transactions public availability, and current app review/beta versions. The portfolio now has 51 projects, 12 Apps entries and 94 canonical routes. Curated content survives the existing cached/Notion merge.

All 15 relevant platform builds are VALID / IN_BETA_TESTING. Six public version/platform submissions (Home Page, Recallable iOS/Mac, Trackables iOS, Better Signals and Better Workspace mobile) are WAITING_FOR_REVIEW with automatic release after approval. ChewSense Collect and the Microscope companion stay in private beta pending their documented physical checks. No public beta invitations or unapproved public download claims were added. [Current native release table](NATIVE_APP_RELEASES.md). Full signed/archive/Apple receipts are in Home Page `docs/RELEASE_AUDIT_2026-10-31.md` and `docs/RELEASE_RECEIPT_2026-10-31.json`.

Validation: static build, output/link/metadata checks, 67 unit tests and all 36 Chromium/WebKit desktop/phone export regressions pass. A local preview startup hang was traced to reverse DNS in mDNS; `serve-export.py` now uses its explicit loopback address without a DNS lookup. The mandatory push gate passed 35 media checks with three explicit existing skips.

Exact local refresh: `npm run build && npm run validate:portfolio`; expected 51 projects and 94 canonical routes. Browser regression: `npm run test:export`; expected 36 passes. Check `/apps`, `/home-page` and `/projects/iphone-microscope` after deployment. Native device installation/Watch/widget/camera/collector acceptance and Apple review remain separate. The existing daily publisher remains paused.

## Verified production deployment

Published source commit **`29a06c61edd35fa8341e8b978dd6e2f3376114c7`** through the existing `main` → Firebase workflow. [GitHub run 41205145522](https://github.com/ZSturman/ZSDynamics-V5.0/actions/runs/41205145522) succeeded. The custom-domain `/deployment.json` reports that exact commit and workflow ID. Ten changed routes, all 51 public project API entries, and the new Home Page JPEG returned the expected live content. HTTP verification did not execute browser JavaScript or production analytics. [Machine-readable receipt](evidence/native-app-release-20261031.json).

The following documentation-only receipt commit uses `[skip ci]`; production intentionally remains on the verified source commit above. No code or content rebuild is required for that receipt. Accept the ChewSense/Bench Lens personal TestFlight invitations, update in place, perform the source-specific device checks, and await Apple review. No repeat upload or site deployment is needed.

---

# Portfolio reliability cycle — October 29, 2026

Current checkout: `codex/portfolio-content-analytics`, based on `fb9468f`. Implementation commits: `9a28e3a` (report accuracy) and `8260087` (site, content, tracking and quality gates). No production deployment is authorized by this cycle.

## Implemented

- Shared primary navigation with a keyboard-accessible phone/tablet menu; Apps discovery reads the Workspace-generated manifest.
- URL-authoritative article filters, work-log tabs/filters and stable session links. Campaign parameters survive filter edits.
- Publication dates retain source chronology. Earlier source edits are no longer labelled post-publication updates. Reading estimates, heading anchors and contents use parsed Markdown.
- Foreground-only viewport-relative attention; visit-based event deduplication; stable product context and meaningful demo milestones.
- Report observations no longer infer human/bot counts or session paths. Optional failed queries warn and preserve unavailable values.
- Existing subscription architecture retained; mocked confirmation/retry/unsubscribe checks cover delivery and renewed consent.

## Validation and release

Local validation passed: 67 unit tests; 174 Python tests plus 10 subtests; 12 Worker tests; 73 development browser tests (2 documented skips); 7 contact/campaign browser tests; 59 media matrix checks (17 explicit engine/fixture skips); and all 36 static-export browser checks in Chromium/WebKit desktop/phone. Site and Worker typechecks pass. ESLint has zero errors and five existing warnings. Axe A/AA checks pass in both themes across 12 routes, with phone/tablet/desktop overflow and keyboard checks.

The production static build and export validators pass: 46 projects, 9 articles, 89 canonical routes, valid internal links/assets. All original 45 project identities/URLs, 63 work logs and nine article records are preserved. [Machine-readable evidence](evidence/reliability-cycle-20261029.json).

Initial hydration, fault-injection and layout-test failures were fixed and final relevant checks pass. Live Notion integration, production hosting, GA4 data/configuration, real Turnstile/inbox placement, and native/store installation acceptance were not run. No Worker code changes or Worker deployment are required. All work is committed locally; the existing publisher stays paused. This is local release readiness, not production acceptance.

Existing release process: [development and deployment](development-and-deployment.md). Push/integration to `main` deploys through Firebase; do not do so until the owner approves production deployment. Build and tests run locally without production analytics or real submissions.

## External acceptance

- GA4 Admin: register `product_id`, `product_slug`, `action_type`, `log_id` as Event-scoped custom dimensions, alongside the existing definitions in [analytics setup](setup/analytics.md). Website referrals/download actions measure intent; authoritative installation reporting remains external.
- Real Turnstile and inbox placement require an owner-operated browser journey. Worker integration tests use mocked providers and do not establish live email delivery.
- Home Page remains release-pending; no public download or native app screenshot is claimed. Source app device acceptance remains in each app repository.
- The daily publisher remains paused by its existing policy. This work does not resume the publisher or alter Mac/Pi coordination.

## Review locally

From the repository root, run `python3 scripts/serve-export.py` and open `http://127.0.0.1:3001/apps`. Expect the built site with the new navigation and six application entries. Check a filtered article collection, open a work-log session and copy its Share link, then complete a sample demo. To rebuild after source edits: `npm run build && npm run validate:portfolio && npm run test:export`.

The next agent action after owner approval is integration through the existing documented `main`/Firebase workflow, followed by exact deployment-marker and analytics-suppressed live checks. Until then, do not push to `main`, dispatch production deployment, or resume the paused publisher.

## Historical evidence

Prior release notes and conflict alternatives are preserved in [historical checkpoints](history/NEXT_STEPS-before-reliability-cycle.md). Older hold/release instructions there are not current operational instructions.


## Bench Lens store support — November 12, 2026
Added `/iphone-microscope/privacy` and `/iphone-microscope/support` for the Mac/iPhone app release, using the existing page layout and contact route. These describe encrypted local pairing, Keychain trust, local recordings, keyboard controls and pending store availability. Validate the live routes after deployment; app review status remains owned by the iPhoneMicroscope project.


## Workspace capture refresh — November 12, 2026

Updated the maintained Better Workspace and Finder Workspace Extensions entries and
regenerated their public README/API/manifests. Ownership now correctly identifies
Finder as owner of project metadata. The new capture behavior and development
preview limitations are described without implying a Finder App Store edition.
Finder 0.1.1 preview is notarized/stapled and public. Better Workspace 1.0.5 Mac is notarized/stapled and Gatekeeper accepted; mobile build 57 is VALID, in internal TestFlight and Waiting for Review with automatic release after approval. Production deploy 43266354725 succeeded for content commit 8fdc3f0. Both live product JSON entries/pages and both signed-download URLs were checked successfully. No browser analytics executed.
Validation: 9 local-project/published-workspace Python checks pass using `.venv/bin/python`.
The push hook performs the existing media smoke checks, and main pushes trigger
Firebase production deployment. Preserve unrelated entries and media.


<!-- PUBLIC-SOURCE-RELEASE:START -->
## Public source release — November 12, 2026

Published 13 curated source repositories and verified unauthenticated GitHub access. The portfolio has 64 project entries, including seven new entries, and source resources for all 13 selected projects. See [Public source](PUBLIC_SOURCE.md) for the full list and maintenance boundaries.

Private repositories, histories, credentials, personal inputs, running services and unrelated development changes remain separate. Exact snapshot Git histories passed local Gitleaks scans with narrowly scoped, manually reviewed synthetic/test-vector exceptions. Source checks covered Python fixture tests, Android authentication/Jest/type checks and microscope Swift unit tests; Camera Monitor and Files & Backups received package-manifest validation rather than native builds. No physical hardware, Android devices, production storage or signing flows were exercised.

Portfolio validation: seven local-content tests, eight presentation tests, TypeScript checking, static export and metadata/link validation. The installed pre-push media checks passed for the first release (35 passed, three skipped). First-release Firebase deployment succeeded; real browser clicks verified all six initial source controls, including Home Services, Grounded Memory and Transactions, with analytics suppressed. The final batch follows the same existing deployment workflow; deployment confirmation is reported in the release chat.

Future maintenance: edit source links in local project metadata/overrides; run `npm run sync:local-projects`, `.venv/bin/python -m pytest -q tests_python/test_local_projects.py`, `node --test tests/project-presentation.test.mjs`, `npm run typecheck`, `npm run build`, and `npm run validate:portfolio`. Review and commit generated output before pushing `main`. Source snapshots require an explicit reviewed refresh; private source changes do not propagate automatically. Physical-device/hardware compatibility remains each project's documented follow-up.
<!-- PUBLIC-SOURCE-RELEASE:END -->

## Idea Review entry — December 9, 2026

- Local entry `content/projects/idea-review/` (project.json, README.md, 9 WebP images). Status Active, phase
  "In development", so it shows the **Work in progress** badge. All screenshots are the real app, widgets and
  simulator running on fictional sample data (`scripts/create-demo.py` in the Idea Review repo); no real ideas appear.
- Committed and deployed with the December 9 consolidation (see the section at the top of this file). Seven images were
  recaptured the same day (`1feafab`, deployed in `75945a9`) because the first set showed titles of real ideas; the new set
  uses invented titles and shows the app's DEMO title. Old copies still need a Cloudflare purge (URLs at the top of this file).

## December 13, 2026 · app distribution links and media

Better Workspace now points its product page, support, project card and public
project manifests to notarized Mac 1.0.6 (83). The scoring widget image is an
actual SwiftUI render with the Atlas test fixture, labeled as an iPhone preview.
Content Manager's landing page reflects its first iPhone and iPad review.

Run `npm run build && npm run validate:portfolio`. Expect the static export to
include the image and the current Mac ZIP link on the product and support pages.
After deployment, compare /deployment.json to the release commit. Check the live
App Store before changing public install links for releases still in review.
