# Site Analytics iOS app

A private iPhone/iPad app for checking portfolio traffic and publishing records any time, instead of waiting for the daily email. Source: `apps/PortfolioAnalytics/` (XcodeGen, SwiftUI, Swift Charts, iOS 18+). Bundle id `com.zacharysturman.portfolioanalytics`, team `MF8J7AY2X3`. Not distributed through the App Store.

## Tabs

| Tab | Shows | Source |
| --- | --- | --- |
| **Live** | Active users in the last 30 minutes with a per-minute chart, pages being viewed, countries and devices. Lists first-party sessions seen in the last 30 minutes with their classification. Refreshes every 30 s while open. | GA4 Realtime API + D1 session stream |
| **Traffic** | Users, new users, sessions, page views, engaged-session rate and engaged time per user for Today, Yesterday, 7/30/90 days or 12 months. Each figure is compared with the preceding period of the same length. Also shows a daily chart and top pages, sources, countries, states/regions, devices, new vs returning, landing pages and every GA4 event. | GA4 Data API |
| **Visitors** | First-party sessions (Today … 30 days), split into likely people, uncertain and automated. Shows what visitors did and where sessions started. Each session opens to its full timeline, active time by page and classification evidence. | `/analytics/explorer/data` (same as the browser explorer) |
| **Content** | *Library*: every project and article with its last-updated date and GA4 views in a chosen period, sortable by recently updated, most viewed or least viewed. Each item opens to dates, status, a views chart with an "updated" marker, sources, countries and work logs. *Timeline*: production releases, projects added/updated, articles published/updated and work logs, newest first, with the live build. | Site manifests, GitHub Actions `firebase-hosting-merge.yml` runs, GA4 |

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

GA4 access needs two Worker secrets: the reporting service account already used by the daily workflow, and the property id.

```sh
cd worker
npx wrangler secret put GA_PROPERTY_ID            # 453629949
npx wrangler secret put GA_SERVICE_ACCOUNT_JSON   # paste the same JSON as the GitHub secret
npm test && npx wrangler deploy
```

Without the GA4 secrets the Worker still serves Live sessions, Visitors, the Content library (without view counts) and the Timeline. GA4 sections show a "not configured" warning.

## Build, test and install

```sh
cd apps/PortfolioAnalytics
xcodegen generate
xcodebuild test -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics \
  -destination 'platform=iOS Simulator,name=iPhone 17 Pro' -derivedDataPath build/DerivedData-ios
xcodebuild build -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics \
  -destination 'generic/platform=iOS' -derivedDataPath build/DerivedData-ios -allowProvisioningUpdates
xcrun devicectl device install app --device <udid> "build/DerivedData-ios/Build/Products/Debug-iphoneos/Site Analytics.app"
```

Worker tests: `cd worker && npm test`. `tests/app-api.test.mjs` mocks Google and GitHub.

On-device acceptance (`UITests/AcceptanceUITests.swift`) runs against production on a physical device. It covers rejected and accepted sign-in, Live loading and refreshing on its own, Traffic periods, Visitors and session detail, the Content library, item detail and Timeline, and sign-out clearing the Keychain. Pass the password only through the environment:

```sh
TEST_RUNNER_ADMIN_PASSWORD="$(cat ~/.config/portfolio-analytics/admin-password)" xcodebuild test \
  -project PortfolioAnalytics.xcodeproj -scheme PortfolioAnalytics -only-testing:PortfolioAnalyticsUITests \
  -destination 'id=<device udid>' -derivedDataPath build/DerivedData-ios -resultBundlePath build/Acceptance.xcresult
```

XCTest's activity log records the first characters of any typed text. Treat the console output and `.xcresult` as sensitive: filter `Type '` lines and delete the bundle after exporting screenshots.

## TestFlight

`scripts/testflight.sh` follows the pattern of the other apps (`Content Manager/scripts/testflight.sh`). The App Store Connect API key stays outside the repository:

```sh
cd apps/PortfolioAnalytics
export ASC_KEY_ID=… ASC_ISSUER_ID=…     # key file: ~/.appstoreconnect/private_keys/AuthKey_<ASC_KEY_ID>.p8
BUILD_NUMBER=1 bash scripts/testflight.sh all      # archive → export → validate → upload
```

Before the first upload, an App Store Connect app record must exist for `com.zacharysturman.portfolioanalytics`. Distribute through the existing **internal** tester group only. Internal builds need no beta review and last 90 days, so rerun the script with a higher `BUILD_NUMBER` before expiry. The release includes `PrivacyInfo.xcprivacy` (UserDefaults, reason CA92.1, no tracking or collected data) and declares no non-exempt encryption.

**Sign in:** on the Mac, run `pbcopy < ~/.config/portfolio-analytics/admin-password` and paste the password into the app. Universal Clipboard carries it to the device. The password is kept only in that device's Keychain (`AfterFirstUnlockThisDeviceOnly`). If the password is rotated, the app signs out on its next request and asks again.

Development-signed builds expire with the team provisioning profile. Reinstall with the commands above when that happens.
