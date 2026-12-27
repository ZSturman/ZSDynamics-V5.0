# Setup: owner approval for professional content

Résumé and significant professional changes need the owner's recorded approval
before they are published. `content/professional-approval.json` holds the
approved version (a hash) of each item. Without a match, these three stop:

- the daily publisher, which holds the whole sync and emails an approval request
- the pre-push hook
- the production deploy workflow, so nothing reaches the site another way

## What needs approval

| Item | What is checked |
| --- | --- |
| `public/Zachary Sturman Resume.pdf` | Any change |
| `lib/site-content.ts` (introduction, availability, About, experience, education, skills) | Any change |
| `content/selected-work.json` (featured projects) | Any change |
| Featured projects and projects linked from the work history | Title, descriptions, case study, status and phase |
| Every other project | Being added or removed, and its status and phase |

Work logs, images, links, dates, articles and other projects' descriptions
publish without approval. New articles are approved by publishing them in the
Articles repository.

## Approving a change

Agents: run `approve` only after the owner has seen that change and accepted it.
Put what they approved in the note. A general "continue" is not approval of a
new résumé.

A change made in this repository:

```bash
npm run approval:check
npm run approval:approve -- --note "Owner approved the new résumé on …"
git add content/professional-approval.json   # commit with the change
```

A change the daily publisher held (from Notion):

```bash
npm run approval:approve -- --request artifacts/approval-request.json --note "…"
git add content/professional-approval.json && git commit && git push
```

This approves that exact version. The next daily run publishes it. If the text
changes again first, it is held again. To reject a change, edit the source in
Notion, or override it in `content/project-updates.json`.

The record is a safeguard against automatic or accidental publishing. It is not
a security control: anyone who can push to this repository can edit it.
