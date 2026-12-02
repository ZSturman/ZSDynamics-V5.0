# Site Analytics iOS app

A personal iPhone/iPad app, with Home Screen and Lock Screen widgets, for checking portfolio traffic and publishing records any time, instead of waiting for the daily email. Source: `apps/PortfolioAnalytics/` (XcodeGen, SwiftUI, Swift Charts, iOS 18+). Bundle id `com.zacharysturman.portfolioanalytics`, team `MF8J7AY2X3`. It is installed directly from Xcode with development signing. There is no App Store or TestFlight distribution.

## Tabs

| Tab | Shows | Source |
| --- | --- | --- |
| **Live** | Active users in the last 30 minutes with a per-minute chart, pages being viewed, countries and devices. Lists first-party sessions seen in the last 30 minutes with their classification. Refreshes every 30 s while open. | GA4 Realtime API + D1 session stream |
| **Traffic** | Users, new users, sessions, page views, engaged-session rate and engaged time per user for Today, Yesterday, 7/30/90 days or 12 months. Each figure is compared with the preceding period of the same length. Also shows a daily chart and top pages, sources, countries, states/regions, devices, new vs returning, landing pages and every GA4 event. | GA4 Data API |
| **Visitors** | First-party sessions (Today … 30 days), split into likely people, uncertain and automated. Shows what visitors did and where sessions started. Each session opens to its full timeline, active time by page and classification evidence. | `/analytics/explorer/data` (same as the browser explorer) |
| **Content** | *Library*: every project and article with its last-updated date and GA4 views in a chosen period, sortable by recently updated, most viewed or least viewed. Each item opens to dates, status, a views chart with an "updated" marker, sources, countries and work logs. *Timeline*: production releases, projects added/updated, articles published/updated and work logs, newest first, with the live build. | Site manifests, GitHub Actions `firebase-hosting-merge.yml` runs, GA4 |

## Widgets

The `SiteAnalyticsWidgets` extension (`apps/PortfolioAnalytics/Widgets/`) puts the numbers on the Home Screen and Lock Screen. Long-press the Home Screen, tap **Edit → Add Widget**, and search for **Site Analytics**.

| Widget | Sizes | Shows | Refresh |
| --- | --- | --- | --- |
| **Traffic** | Small, medium, large; Lock Screen circular, rectangular, inline | GA4 users with the change against the previous period and its old value, plus views and sessions. Medium adds a daily users chart; for Today or Yesterday that is the 7 days ending on that day, with today's partial bar highlighted. Large adds the change for every figure and the top pages. Long-press → **Edit Widget** to choose Today, Yesterday, 7 days or 30 days. | About every 20 min for periods that include today, hourly for Yesterday, and always just after midnight Pacific |
| **Live** | Small; Lock Screen circular, rectangular, inline | GA4 realtime active users, a per-minute bar strip for the last 30 minutes, and first-party sessions and likely people in the same window. | About every 15 min (WidgetKit's daily budget), so it is a recent snapshot rather than live |

Tapping a widget opens the matching tab; a Traffic widget also switches the Traffic tab to its period. The Today widget shows yesterday's value ("Yesterday 41") rather than a percentage, because a partial day against a full one always reads as a drop.

- **Sign-in:** widgets read the app's Keychain password through the shared group `MF8J7AY2X3.com.zacharysturman.portfolioanalytics.shared` (`keychain-access-groups` in both targets). The team's wildcard profile already allows it, so no App Group or portal change is needed. Builds before widgets stored the password in the app's own group; the first app launch after updating moves it. Until then, and after sign-out, widgets say "Open Site Analytics and sign in". Signing in or out reloads every widget.
- **Failures:** each widget keeps its last good data in the extension's caches. If a refresh fails, the widget shows that data with an orange "As of <time>". It shows an error only when there is nothing recent to fall back on: a Today snapshot from an earlier day is never shown, and Live data expires after 2 hours. When GA4 fails a report batch, the footer reads "Partial" and missing totals show "—", never 0.
- **Requests:** widgets call the same `/analytics/app/overview` and `/analytics/app/live` routes as the app, with a 20 s timeout. A medium or large Today/Yesterday widget makes one more overview request for the 7-day chart. The Worker caches overview for 2 minutes, so widgets add little GA4 load.

## Accuracy rules

- Days are **Pacific time** (`America/Los_Angeles`), the same as GA4 and the daily email. Multi-day presets end today, so they include the partial current day.
- Period totals come from one GA4 range query and are de-duplicated by GA4. Daily user rows are never summed. When GA4 returns the same page with and without a trailing slash, the views are added together and users take the larger row, so users are never double-counted.
- Comparisons return "No prior data" when the previous period is zero. Each change is shown beside the previous value (for example "↑ 666% · was 80"), so a large percentage on a small base reads honestly.
- If a GA4 report batch fails, the screen shows a warning and keeps the sections that succeeded, as the daily email does.
- Article "updated" dates earlier than the publish date are treated as the publish date.
- Visitors only covers what the first-party stream can see: it started November 23, 2026, keeps 30 days and excludes Global Privacy Control visitors and internal QA runs. Its counts differ from GA4 by design. See [session analytics](./session-analytics.md).

## Backend: `/analytics/app/*` on the API Worker

`worker/src/app-api.ts` adds four read-only GET routes. They use the same `portfolio-admin` Basic credential as the explorer, and the automation bearer is rejected:

- `overview?start&end` runs ten GA4 reports in two `batchRunReports` calls and adds the previous-period totals. Results are cached for 2 minutes when the range includes the last two days and for 30 minutes otherwise.
- `page?path&start&end` returns one page's daily views, totals, countries and sources.
- `live` combines GA4 realtime with sessions whose `last_seen_at` falls within the last 30 minutes.
- `releases` returns production deploy runs from the public GitHub API and the live `deployment.json`. It is cached for 5 minutes, and a last-good copy is kept for a week. GitHub intermittently refuses unauthenticated calls from Cloudflare's shared egress (HTTP 403). When the Worker has no runs to return, the app reads the same public endpoint directly from the device, which has its own rate allowance.
- Daily series are zero-filled across the whole range, because GA4 omits days without data even with `keepEmptyRows`.
- `overview` returns `timingsMs`, the GA4 latency of each report batch, so slow responses can be diagnosed in production.

### Release history when GitHub refuses

GitHub intermittently answers the Worker's unauthenticated requests with HTTP 403, because Cloudflare's egress is shared. The fallbacks run in this order:
1. The Worker serves its last good copy, kept for up to a week in that data centre's cache, with a warning.
2. The app then reads the public GitHub endpoint directly from the device, which has its own allowance.
3. If that fails too, the app shows the history it last saved on the device (`Application Support/release-history.json`) with "GitHub didn't respond, so releases are as of …".

Content updates and work logs come from the site's manifests and are unaffected. Sign-out deletes the saved copy. `UITEST_GITHUB_DOWN=1`, a Debug-only hook, reproduces the double refusal for on-device testing.

### Latency (measured December 1, 2026)

| Request | Typical | Notes |
| --- | --- | --- |
| Any period, served from the Worker cache | 0.1–0.2 s | 2 min cache for ranges ending in the last two days, 30 min otherwise |
| 7–90 days, uncached | 0.5–1.0 s | 20+ samples, no outliers |
| 12 months, uncached | median 0.8 s, p90 0.9 s | about 1 request in 10–20 stalls for 5–20 s |

The stalls happen inside GA4's Data API. Per-batch timings showed the stall landing in a different batch each time (`sources` once, `totals` another), while the other batch finished in about 0.5 s. A hedged duplicate request sent after 2.5 s was equally slow, so it was removed rather than kept as needless complexity. Splitting reports into more batches didn't help either. The app is built to tolerate this:
- While a different period loads, it shows "Loading 12 months… Showing Nov 2 – Dec 1 until it arrives".
- Headers and footers always name the period the numbers actually cover.
- If GA4 fails a report batch, those tiles show "—" with "Unavailable" rather than zeros, and a warning lists the missing sections.

GA4 access needs two Worker secrets: the reporting service account already used by the daily workflow, and the property id.

```sh
cd worker
npx wrangler secret put GA_PROPERTY_ID            # 453629949
npx wrangler secret put GA_SERVICE_ACCOUNT_JSON   # paste the same JSON as the GitHub secret
npm test && npx wrangler deploy
```

Without the GA4 secrets the Worker still serves Live sessions, Visitors, the Content library (without view counts) and the Timeline. GA4 sections show a "not configured" warning.

## Install, update and reinstall

The app is installed directly from this Mac with the team's automatic **development** signing. No App Store Connect record is involved.

**Install or update** (also after pulling changes). The iPhone must be unlocked, and on the same network if it is paired wirelessly:

```sh
cd apps/PortfolioAnalytics
xcodegen generate
xcodebuild build -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build/DerivedData-ios -allowProvisioningUpdates
xcrun devicectl device install app --device 00008140-000538120A43801C \
  "build/DerivedData-ios/Build/Products/Release-iphoneos/Site Analytics.app"
```

Use the **Release** configuration for the installed copy. Debug builds contain UI-test hooks (`DebugHooks`: simulated offline windows and a pre-filled password) that Release builds compile out. Installing over an existing copy keeps the Keychain sign-in. Run `xcrun devicectl list devices` to find another device's UDID.

**Provisioning and expiry.** Builds are signed with `iOS Team Provisioning Profile: *` (team MF8J7AY2X3, paid program). The current profile was created September 9, 2026, includes this iPhone and the iPad, and **expires September 9, 2027**. After that date the app will not launch. Before then, rebuild and reinstall with the commands above. `-allowProvisioningUpdates` fetches a renewed profile, so no other step is needed while the membership is active. To check a build's expiry:

```sh
security cms -D -i "build/DerivedData-ios/Build/Products/Release-iphoneos/Site Analytics.app/embedded.mobileprovision" | plutil -extract ExpirationDate raw -
```

If the app shows "Untrusted Developer" or won't open, reinstall it. A new device must be registered with the team first: connect it once and let Xcode register it, or add it in the developer portal. If Xcode reports that the device is locked, unlock it and run the install again.

**Sign in:** on the Mac, run `pbcopy < ~/.config/portfolio-analytics/admin-password` and paste the password into the app. Universal Clipboard carries it to the device. The password is kept only in that device's Keychain (`AfterFirstUnlockThisDeviceOnly`). If the password is rotated, the app signs out on its next request and asks again.

## Tests

- **Unit tests** (simulator): `xcodebuild test -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics -only-testing:PortfolioAnalyticsTests -destination 'platform=iOS Simulator,name=iPhone 17 Pro' -derivedDataPath build/DerivedData-ios`
- **Worker tests:** `cd worker && npm test`. `tests/app-api.test.mjs` mocks Google and GitHub.
- **On-device acceptance** (`UITests/AcceptanceUITests.swift`) runs against **production** on a physical, unlocked device, and takes about 10 minutes:

  ```sh
  TEST_RUNNER_ADMIN_PASSWORD="$(cat ~/.config/portfolio-analytics/admin-password)" xcodebuild test \
    -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics -only-testing:PortfolioAnalyticsUITests \
    -destination 'id=<device udid>' -derivedDataPath build/DerivedData-ios -resultBundlePath build/Acceptance.xcresult
  ```

  The suite covers:
  1. Authentication and persistence across relaunch.
  2. Live, including automatic and pull-to-refresh.
  3. Traffic: Yesterday's tiles compared with the production API, every period, metrics, "Show all" and page detail.
  4. Visitors: Yesterday's counts compared with the explorer data, filters, the action toggle and session detail.
  5. Content: type, sort and search, item views compared with the production page report, the detail period, "Open on site", and the Timeline filters.
  6. Simulated network loss and recovery.
  7. Settings and sign-out.
  8. Real network loss with Airplane Mode (USB only, opt-in).

  It also rotates to landscape and logs `PERF` and `ACCURACY` lines. The password is passed to the app through a Debug-only launch variable and is never typed, so XCTest's activity log never contains it. Delete the `.xcresult` after exporting what you need. The suite ends signed in. Because it runs the Debug build, reinstall the Release build afterwards; the sign-in carries over.

**Widget check** (`UITests/WidgetCheckUITests.swift`, opt-in because it changes the Home Screen). It goes to the first Home Screen page and adds a medium Traffic widget and a small Live widget if they aren't already there. It logs their text as `WIDGET` lines for comparison with production, and taps each one to confirm it opens Traffic (on Today) or Live. The widgets are left in place. Add `TEST_RUNNER_WIDGET_CHECK=1` to the acceptance command and use `-only-testing:PortfolioAnalyticsUITests/WidgetCheckUITests`. It only looks at the first page, so if the widgets live on another page, move them to the first page or skip this check, or it adds duplicates.

Test 6 simulates network interruption in the app's network layer (`UITEST_OFFLINE_AFTER` / `UITEST_OFFLINE_FOR`). **Test 8 cuts the network for real.** It turns on Airplane Mode through Control Center, checks that Live and Traffic flag the outage over their earlier data, and turns Airplane Mode off; iOS then restores Wi-Fi. It confirms that Live recovers on its own. Restoration runs as a teardown step even if the test fails. Test 8 runs only with `TEST_RUNNER_REAL_NETWORK=1` and only on a **USB-connected** device, because a Wi-Fi-paired device would lose its test connection. Check the transport with `xcrun devicectl list devices --json-output -` (`transportType: wired`).

Test 5 also relaunches with `UITEST_GITHUB_DOWN=1`. In that state both the API and the device's own GitHub request are refused, and the Timeline must still list the saved releases with a dated note.

**Independence from the Mac.** A Release build has no test hooks: `strings "…/Site Analytics" | grep -c UITEST_` returns 0. It needs no debugger or Xcode connection. It reads the Keychain credential and talks only to `api.zacharysturman.com`, `zacharysturman.com` and `api.github.com`. To confirm on a device, launch it normally and watch `cd worker && npx wrangler tail --format json`. Requests with the user agent `Site%20Analytics/1` reach `/analytics/app/live` every 30 s.

**Shared devices.** Other projects run UI tests on the same iPad, and two XCTest sessions on one device interfere with each other: each launches its app over the other's and steps stall. Agree on turns before running the suite.
