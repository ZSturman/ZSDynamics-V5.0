import XCTest
@testable import Site_Analytics

@MainActor
final class AnalyticsLogicTests: XCTestCase {
    private func pacific(_ string: String) -> Date {
        let f = ISO8601DateFormatter()
        f.timeZone = ReportingCalendar.timeZone
        return f.date(from: string)!
    }

    func testPresetsUsePacificDaysAndIncludeToday() {
        // 11:30 p.m. Pacific on Dec 1 is already Dec 2 in UTC; the range must still end on Dec 1.
        let now = pacific("2026-12-01T23:30:00-08:00")
        let week = DayRange.preset(.last7, now: now)
        XCTAssertEqual(week.startString, "2026-11-25")
        XCTAssertEqual(week.endString, "2026-12-01")
        XCTAssertEqual(week.dayCount, 7)
        XCTAssertEqual(DayRange.preset(.yesterday, now: now).startString, "2026-11-30")
        XCTAssertEqual(DayRange.preset(.last365, now: now).dayCount, 365)
        XCTAssertEqual(DayRange.preset(.last30, now: now).dayCount, 30)
    }

    func testPathNormalizationAndTitles() {
        let catalog = ContentCatalog(
            projects: [ProjectItem(id: "1", slug: "hue", href: "/projects/hue", title: "Hue Light Control", createdAt: "2026-10-09", updatedAt: "2026-10-24")],
            articles: [ArticleItem(slug: "wolf", title: "Wolf", href: "/articles/wolf", publishedAt: "2026-04-28", updatedAt: "2026-04-18")]
        )
        XCTAssertEqual(catalog.title(forPath: "/projects/hue/"), "Hue Light Control")
        XCTAssertEqual(catalog.title(forPath: "/projects/hue?utm_source=x"), "Hue Light Control")
        XCTAssertEqual(catalog.title(forPath: "/"), "Home")
        XCTAssertEqual(catalog.title(forPath: "/better-workspace/demo"), "Better Workspace · Demo")
        // An article "updated" before it was published is treated as last changed on publish.
        XCTAssertEqual(catalog.entry(forPath: "/articles/wolf")?.updated, "2026-04-28")
    }

    func testMergedPageViewsAddViewsButNeverSumUsers() {
        let merged = ContentCatalog.viewsByPath([
            PageStat(path: "/projects/hue", views: 10, users: 6, engagementSeconds: 0),
            PageStat(path: "/projects/hue/", views: 3, users: 2, engagementSeconds: 0),
        ])
        XCTAssertEqual(merged["/projects/hue"]?.views, 13)
        XCTAssertEqual(merged["/projects/hue"]?.users, 6)
    }

    func testTimelineOrdersNewestFirstAndSkipsFailedReleases() {
        let catalog = ContentCatalog(projects: [ProjectItem(id: "1", slug: "hue", title: "Hue", createdAt: "2026-10-09", updatedAt: "2026-10-24",
                                                            workLogs: [WorkLog(id: "w", title: "Shipped firmware", date: "2026-10-24")])])
        let runs = [
            ReleaseHistory.Run(id: 1, title: "Good", sha: "abcdef123", conclusion: "success", startedAt: "2026-11-24T00:03:54Z"),
            ReleaseHistory.Run(id: 2, title: "Broken", sha: "fff", conclusion: "failure", startedAt: "2026-11-25T00:03:54Z"),
        ]
        let events = catalog.timeline(releases: runs)
        XCTAssertEqual(events.count, 4)
        XCTAssertEqual(events.map(\.day), ["2026-11-23", "2026-10-24", "2026-10-24", "2026-10-09"])
        XCTAssertEqual(events.first?.day, "2026-11-23", "a 00:03 UTC release lands on the Pacific day before")
        XCTAssertFalse(events.contains { $0.title == "Broken" })
        XCTAssertEqual(events.last?.kind, .projectCreated)
    }

    func testChangeNeedsABaseline() {
        XCTAssertNil(Format.change(5, 0))
        XCTAssertEqual(Format.change(15, 10)!, 0.5, accuracy: 1e-9)
    }

    func testDecodesLiveExplorerSession() throws {
        let json = """
        {"id":"de626fe3","startedAt":1795948054093,"lastAt":1795948062110,"activeMs":19831,"pageCount":3,"landing":"Arduino",
         "country":"US","actions":[],"engagement":"short","campaign":null,
         "classification":{"category":"likely_human","label":"Likely human","confidence":"low","summary":"s","reasons":["r"],
           "evidence":[{"weight":-2,"code":"direct_input","text":"t"}]},
         "timeline":[{"time":"02:27:34","kind":"navigation","text":"Arrived","sinceStart":0}]}
        """
        let session = try JSONDecoder().decode(VisitSession.self, from: Data(json.utf8))
        XCTAssertEqual(session.trafficKind, .people)
        XCTAssertEqual(session.timeline?.first?.kind, "navigation")
    }

    func testCancelledLoadsSettleInsteadOfSpinningForever() {
        XCTAssertNil(Loadable<Int>.loading(previous: nil).settled.value)
        XCTAssertFalse(Loadable<Int>.loading(previous: nil).settled.isLoading)
        XCTAssertEqual(Loadable<Int>.loading(previous: 7).settled.value, 7)
        XCTAssertFalse(Loadable<Int>.loading(previous: 7).settled.isLoading)
    }

    func testCountsAreGrammatical() {
        XCTAssertEqual(Format.units(1, "user"), "1 user")
        XCTAssertEqual(Format.units(2, "user"), "2 users")
        XCTAssertEqual(Format.units(0, "view"), "0 views")
    }

    func testNetworkErrorsArePlainLanguage() {
        XCTAssertEqual(APIError.network(URLError(.notConnectedToInternet)).errorDescription, "You're offline. Check your connection and try again.")
        XCTAssertFalse(APIError.network(URLError(.timedOut)).errorDescription!.contains("NSURLErrorDomain"))
    }

    func testReleaseHistoryFallsBackToTheSavedCopyWithItsDate() {
        ReleaseStore.clear()
        defer { ReleaseStore.clear() }
        let run = ReleaseHistory.Run(id: 1, title: "Ship", sha: "abc", conclusion: "success", startedAt: "2026-11-24T00:03:54Z")
        let fresh = ReleaseHistory(ok: true, runs: [run], warnings: [])
        XCTAssertEqual(AppModel.withSavedFallback(fresh).runs.count, 1)
        XCTAssertNotNil(ReleaseStore.load(), "a fresh history is saved")

        let refused = ReleaseHistory(ok: true, runs: [], warnings: ["Release history: GitHub returned 403"])
        let fallback = AppModel.withSavedFallback(refused)
        XCTAssertEqual(fallback.runs.map(\.title), ["Ship"], "the saved runs are shown")
        XCTAssertTrue(fallback.warnings?.first?.hasPrefix("GitHub didn't respond, so releases are as of") == true)

        ReleaseStore.clear()
        let nothingSaved = AppModel.withSavedFallback(refused)
        XCTAssertTrue(nothingSaved.runs.isEmpty)
        XCTAssertEqual(nothingSaved.warnings, ["Release history: GitHub returned 403"], "with no saved copy the refusal is shown as-is")
    }
}
