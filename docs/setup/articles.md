# Setup: Article ingestion

Articles are **not** sourced from Notion. `npm run generate-articles` (`python3 lib/sync_articles.py`)
downloads the public GitHub repository `ZSturman/Articles` (tarball, no auth required) at ref `main`
and builds `public/articles/articles.json` plus one `public/articles/<slug>/index.md` (and any
referenced local assets) per article. Every run fully replaces `public/articles/`, so an article
removed from the source repo is correctly removed from the site on the next sync — there is no
stale-content accumulation to manage.

## What identifies an article

Each article is a Markdown file with YAML-lite frontmatter, either `articles/<slug>/index.md`
(directory layout, for articles with local images) or a flat `articles/<slug>.md`. The slug comes
from the file/directory name. Metadata (title, summary, tags, series, `publishedAt`, `coverImage`,
`projectIds`, `sourceUrl`) is read from frontmatter; project relationships are resolved against
`public/projects/projects.json` by alias matching, and standalone URLs in the body get a fetched
link-preview card (title/description/image) where reachable.

## Draft handling

**The only draft signal in the schema is a missing `publishedAt`.** This is enforced, not just
cosmetic: a draft is excluded from `articles.json` (which gates both `/articles` and
`generateStaticParams` for `/articles/[slug]`) **and** its `index.md`/assets are never written to
`public/articles/<slug>/` at all — Next's static export copies `public/` verbatim regardless of
routing, so an unlisted-but-present file on disk would still be a reachable, public URL.

To preview a draft locally (never in a production sync), set:

```bash
PORTFOLIO_INCLUDE_DRAFT_ARTICLES=true npm run generate-articles
```

`public/articles/sync-report.json` (written on every sync) records `discovered`, `imported`,
`skipped` (malformed articles, with reasons), and `excludedDrafts` for observability without
re-reading logs.

## Failure isolation

One malformed new article (missing frontmatter, a required field missing, or any unexpected parse
error) is skipped, logged with its slug and reason, and does not prevent the rest from importing.

An article that is already on the site is never dropped this way. If one cannot be read, or the source
is empty, the sync stops with an error before it replaces anything. (On December 29, 2026 a rehearsal
showed that the released files' wrapped YAML lines were unreadable to the old line-by-line parser; a
real run would have removed all nine articles.) Frontmatter is now read with PyYAML, with the old parser
kept for older files that are not valid YAML.

## Corrections made during the sync

- Links to `zachary-sturman.com` become `zacharysturman.com`. The hyphenated domain lapsed and belongs to
  someone else since October 2026. The source articles were corrected on December 29, 2026; this stays as a safeguard.
- `_SUPERSEDED_URLS` replaces expired deployment addresses. `_PRIVATE_REPOSITORIES` turns links to private
  repositories into plain text; remove an entry when that repository is public.

## Testing

- `python3 -m pytest -q tests_python/test_sync_articles.py` — discovery, frontmatter parsing, slug
  generation, link rewriting, draft exclusion (both directions), the typo correction, per-article
  failure isolation, and missing-optional-field handling.
- `npm run test:e2e -- tests/articles.spec.ts` — rendering, cards, previews, breadcrumbs, and
  project/article relationships against real generated output.
- Manual real sync: `python3 lib/sync_articles.py` from the repo root (`.env.local` needs no
  credentials for this step — the source repo is public), then inspect
  `public/articles/articles.json` and `public/articles/sync-report.json` directly.

## Publication chronology and browsing

Source `publishedAt` controls chronological ordering; `updatedAt` retains the original edit date and is displayed only if later than publication. Optional `createdAt` and `substantiallyRevisedAt` pass through from explicit frontmatter. Ingestion never changes these dates. Filters and browser history follow [content behavior](content-reliability.md).
