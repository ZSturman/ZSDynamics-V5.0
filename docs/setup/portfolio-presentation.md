# Portfolio presentation controls

The site covers portfolio work only: leave out unrelated employment (owner decision, December 31, 2026). The home page is the introduction, Selected work and one link to every project; keep it that short. The navigation has four entries: Projects, About, Writing and Contact. Projects (`/projects`) lists everything by category. Creative, Writing, Lab and Earlier work start collapsed; searching or filtering opens them, and a visitor's own toggles last for the browser session. Projects links to Software (`/software`), which holds everything installable; `/apps` redirects to it. About links to Résumé, which holds the full experience; `/experience` redirects to it. Writing (`/articles`) links to development logs. Notion and the Workspace supply projects and work logs. `lib/local_projects.py` layers authored entries and reviewed overrides over synced content.

## Where each thing lives

| What | Source of truth | Notes |
| --- | --- | --- |
| Projects, status, phase, tags, media, work logs | Notion Projects / Work Logs (synced from Workspace) | Unchanged. |
| Homepage Selected Work order | `content/selected-work.json` | Single ranking control; Notion Featured is the fallback. |
| Authored product entries | `content/projects/<slug>/project.json` | Unchanged; same merge. |
| Small reviewed changes to Notion-owned projects | `content/project-updates.json` | Keys overlay the Notion record; `workLogs` merge by ID. |
| Intro, About, Experience, Education, Skills, hardware equipment | `lib/site-content.ts` | One file feeds the homepage, `/about`, `/resume`, and JSON-LD. |
| Public résumé PDF | `public/Zachary Sturman Resume.pdf` | Single public version. Replacing it needs [approval](professional-approval.md). |
| Focus areas and stage labels | `lib/project-presentation.ts` | Derived from existing tags/category/medium/status/phase. |

## Selected Work (homepage, 4–6 projects)

Ranking has exactly **one control**: the ordered slug list in `content/selected-work.json`.

```json
{ "projects": ["better-workspace", "grounded-memory", "hue-light-control", "recallable", "3d-models-collection"] }
```

- Order in the file is the order on the homepage; the first six are shown.
- Unknown, renamed or private slugs are skipped, so a Notion rename never breaks the page
  (the unit test `tests/project-presentation.test.mjs` fails if a listed slug disappears).
- Focus pages (`/explore/<focus>`) show listed projects that belong to that focus, in the same order.
- If the list is empty or missing, Selected Work falls back to Notion **Featured** projects
  ranked by **Featured Order**, then most recent update.

Use existing media and select projects that represent different kinds of work. An empty list (`"projects": []`) uses the Notion ranking.

## Focus areas and role-specific links

Five focus areas — Software Engineering, AI & Data, Hardware & Electronics, Research &
Experiments, Design & Creative Technology — are derived from each project's tags, category,
mediums and domain (`FOCUS_AREAS` in `lib/project-presentation.ts`). A project can belong
to several. To override, add `disciplines` (keys or labels), for example
`"disciplines": ["hardware", "software"]`.

Shareable views for applications:

- `https://zacharysturman.com/explore/software`
- `https://zacharysturman.com/explore/ai-data`
- `https://zacharysturman.com/explore/hardware` (includes the equipment list)
- `https://zacharysturman.com/explore/research`
- `https://zacharysturman.com/explore/creative`
- Filtered archive: `/projects?focus=hardware`, `/projects?has=demo,source`

Archive filters (`focus`, `has=demo|download|source`) combine with the existing search,
domain, status, tag, sort, group and view parameters. The `has` buttons appear only on links that use them.

## Stage labels

Project headers show an accurate stage from existing status/phase: Released, Complete,
Released · maintained, In testing, Working prototype, Research experiment, Active
development, Paused, Archived. Lists print the stage as small text for unfinished or paused
projects only (`getUnfinishedStageLabel`); there is no colored badge. Featured cards mix
released apps with prototypes, so each one states its stage. Fix a wrong label at the source (Notion status/phase).

## Case studies (optional)

Add a `caseStudy` object to an authored `project.json` or a `content/project-updates.json`
entry. Every section is optional; only filled sections render, under **Engineering notes**:

```json
"caseStudy": {
  "problem": "Why it exists.",
  "role": "What I personally did.",
  "architecture": ["Component A talks to B over …"],
  "decisions": ["Chose X over Y because …"],
  "challenges": ["…"],
  "validation": ["Tests, measurements, or how it was checked."],
  "results": ["What works now."],
  "limitations": ["What is incomplete or next."],
  "media": [{ "path": "images/wiring.png", "alt": "Wiring diagram", "caption": "Optional" }]
}
```

Only write what is verified. Do not add placeholder text: a project without `caseStudy`
keeps its full existing page (description, story, README, media, logs, articles).
`cardSummary` optionally shortens the Selected Work card text, and `images.featured`
optionally replaces the thumbnail on Selected Work cards. Cards use one link across Home, Work, focus and related project listings. Put installation, demos, source and documentation on the project or app page.

Project pages lead with the title, stage, concise summary, one relevant action and existing media. Keep the narrative and case-study outcomes visible. Use disclosures for technical notes, secondary resources and the README. Preserve public fragments such as `#description`, `#story`, `#readme`, `#case-study-*` and collection item links. A direct documentation fragment expands its containing disclosure.

Use `PageFrame`, shared foreground, background, muted, border, link and ring tokens, and readable prose widths. Keep media in its original colors. Check keyboard focus, forms and disclosures in both appearance modes.

## Media

For a Notion-owned project, `images` in `content/project-updates.json` replaces only the named
roles (for example `featured` and `hero`). Put those files in `public/featured/` with an
`-optimized.webp` name and a version in the name; the sync never touches that folder.

Existing conventions are unchanged: Notion asset roles (thumbnail, hero, banner, poster,
icon) and project assets flow through `projects_pipeline.py` and `media-optimizer.py`;
authored entries keep images in `content/projects/<slug>/images/`. Case-study `media`
paths resolve against the project's public folder, so diagrams, wiring photos, CAD renders
or charts added to an authored entry's `images/` folder can be referenced as
`images/<file>`. Always provide `alt` text. Label illustrations as illustrations.

Use a rooted public path for a cover that is already optimized, such as
`/projects/<folderName>/images/cover-optimized.webp`. Relative image names
refer to their source files and the page derives the optimized path. Keep the main
subject near the center for landscape cards and square list thumbnails. For silent
screen recordings, include a poster, native playback controls and a short text
description of the actions. Use isolated sample data and inspect the pixels for
private workspace information before adding media to the public export.

## Professional information

Edit `lib/site-content.ts`:

- `profile` — introduction, background, location, availability.
- `portfolioData.experience.roles` — copy from the public résumé; keep `engagement`
  accurate (Contract, Client project, Volunteer, Partner). `projectSlug` links a
  related portfolio project.
- `portfolioData.skills` — skills, education, certifications.
- `aboutSections`, `hardwareCapabilities`.

When the résumé changes, replace `public/Zachary Sturman Resume.pdf` and update the roles
to match. Keep application-specific résumés out of `public/`.

## Verification

```bash
npm run sync:local-projects          # applies authored entries and overrides
npm run test:unit                    # includes tests/project-presentation.test.mjs
uv run --with pytest python -m pytest -q tests_python/test_local_projects.py
npx playwright test tests/presentation.spec.ts tests/home.spec.ts --workers=2
npm run build && npm run validate:portfolio
```

`tests/presentation.spec.ts` checks three viewports, navigation, keyboard access, résumé
download, focus filters, case-study rendering, internal links, JSON-LD/sitemap, and
WCAG A/AA with axe in light and dark themes.
