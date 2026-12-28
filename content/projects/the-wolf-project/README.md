# The Wolf Project

**[Open the live demonstration](https://the-wolf-pack.vercel.app)** · [Source code](https://github.com/ZSturman/The-Wolf-Project) · [The Wolf Project's official site](https://yourdogcanstay.com)

The Wolf Project is an Access to Care Lifeline, an initiative under the non-profit SGT Canines. It helps families cover the upfront deposits that emergency veterinary hospitals require before treatment begins, so dogs can stay at home. I volunteer with The Wolf Project and am building the web platform the lifeline will run on.

## What's operational, demonstrated, or waiting

| Feature | Status |
|---|---|
| Case pages, transparency dashboard, admin dashboard, case and story editors | Built; ready once production is configured |
| Application review and approval (approving creates a case and a private family portal link) | Built; ready once production is configured |
| Family update portal, admin access by role | Built; ready once production is configured |
| Live applications from families | Built, switched off until the organization approves intake |
| Donations | Simulated in the demonstration; in production the site links to the organization's existing donation form and never processes payments |
| Email notifications, photo uploads | Not built yet |

The lifeline itself is not yet operational, so the public site runs in **demonstration mode**. Cases, applications, clinics and donation figures are sample data and are labelled as such. Every workflow is interactive, but forms save only to the visitor's browser, and a server-side request proxy rejects every write. Production mode connects to Firebase, requires an admin role for staff, and keeps intake and donation links behind explicit settings.

## How it's built

- Next.js 16 (App Router, React 19), TypeScript, Zod and Tailwind CSS
- One set of pure business rules runs in the browser sandbox and behind the authenticated Firestore API
- Deterministic sample dataset with integrity tests; Firebase emulator integration tests
- Accessibility tested with axe (WCAG 2.1 AA) across 15 pages, plus keyboard and mobile layout checks
- 216 automated tests: 41 unit, 5 integration and 170 end-to-end (Chromium, Firefox, WebKit, mobile)

December 2026: I audited and hardened the earlier prototype, closing its public forms and tightening admin access, then rebuilt the platform with the protections above.

The software is open source under the MIT license. The Wolf Project's name, logo, photographs and organizational content are excluded from the license.
