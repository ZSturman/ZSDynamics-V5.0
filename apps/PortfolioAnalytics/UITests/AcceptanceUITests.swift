import XCTest

/// On-device acceptance against the production API. Run on a physical device with
/// TEST_RUNNER_ADMIN_PASSWORD set (xcodebuild passes it to this runner as ADMIN_PASSWORD).
/// The password reaches the app only through a Debug-only launch variable that pre-fills the
/// field; it is never typed, so XCTest's activity log cannot record it.
/// Tests run in name order and share the app's Keychain state.
final class AcceptanceUITests: XCTestCase {
    private var app: XCUIApplication!
    private var password: String { ProcessInfo.processInfo.environment["ADMIN_PASSWORD"] ?? "" }

    override func setUpWithError() throws {
        continueAfterFailure = false
        try XCTSkipIf(password.isEmpty, "Set TEST_RUNNER_ADMIN_PASSWORD")
        XCUIDevice.shared.orientation = .portrait
        app = XCUIApplication()
    }

    override func tearDown() {
        XCUIDevice.shared.orientation = .portrait
        super.tearDown()
    }

    /// Every failure carries a screenshot.
    override func record(_ issue: XCTIssue) {
        var issue = issue
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = "failure.png"
        attachment.lifetime = .keepAlways
        issue.add(attachment)
        super.record(issue)
    }

    // MARK: Helpers

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name + ".png"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    /// Logs a timing line ("PERF <label> <ms>") for the report.
    @discardableResult
    private func timed(_ label: String, _ element: XCUIElement, timeout: TimeInterval = 30) -> Bool {
        let start = Date()
        let found = element.waitForExistence(timeout: timeout)
        print("PERF \(label) \(Int(Date().timeIntervalSince(start) * 1000)) ms\(found ? "" : " (not found)")")
        return found
    }

    private func launch(_ environment: [String: String] = [:]) {
        app.launchEnvironment = environment
        app.launch()
    }

    private func tab(_ name: String) {
        let tabBarButton = app.tabBars.buttons[name]
        if tabBarButton.exists { tabBarButton.tap() } else { app.buttons[name].firstMatch.tap() }
    }

    private func any(_ format: String, _ args: CVarArg...) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: format, argumentArray: args)).firstMatch
    }

    private func pickPeriod(_ title: String) {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Period:'")).firstMatch.tap()
        app.buttons[title].firstMatch.tap()
        XCTAssertTrue(app.buttons["Period: \(title)"].waitForExistence(timeout: 10), "period \(title) selected")
    }

    /// The value inside a stat tile ("Users, 63, Up 12% …" → "63").
    private func tileValue(_ title: String, timeout: TimeInterval = 30) -> String? {
        let tile = app.descendants(matching: .any)["tile-\(title)"]
        guard tile.waitForExistence(timeout: timeout) else { return nil }
        let parts = tile.label.components(separatedBy: ", ")
        return parts.count > 1 ? parts[1] : nil
    }

    private func pullToRefresh() {
        let list = app.collectionViews.firstMatch
        // A deliberate, human-speed pull with a short hold, as a person would do it.
        list.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.2))
            .press(forDuration: 0.2, thenDragTo: list.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.8)),
                   withVelocity: .slow, thenHoldForDuration: 0.6)
    }

    private func scrollTo(_ element: XCUIElement, attempts: Int = 10) -> Bool {
        for _ in 0..<attempts where !(element.exists && element.isHittable) { app.swipeUp() }
        return element.exists
    }

    private func openSettingsAndSignOut() {
        app.buttons["Settings"].firstMatch.tap()
        let button = app.buttons["Sign Out"]
        _ = scrollTo(button)
        button.tap()
    }

    private func isSignedIn() -> Bool {
        !app.secureTextFields.firstMatch.waitForExistence(timeout: 4)
    }

    /// Reads production JSON the same way the app does (Basic credential), for accuracy comparisons.
    private func fetch(_ url: URL, authenticated: Bool) throws -> Any {
        var request = URLRequest(url: url, timeoutInterval: 60)
        if authenticated {
            request.setValue("Basic " + Data("portfolio-admin:\(password)".utf8).base64EncodedString(), forHTTPHeaderField: "Authorization")
        }
        var result: Result<Data, Error> = .failure(URLError(.unknown))
        let done = expectation(description: url.path)
        URLSession.shared.dataTask(with: request) { data, _, error in
            result = data.map { .success($0) } ?? .failure(error ?? URLError(.badServerResponse))
            done.fulfill()
        }.resume()
        wait(for: [done], timeout: 70)
        return try JSONSerialization.jsonObject(with: result.get())
    }

    private func api(_ path: String) throws -> [String: Any] {
        try XCTUnwrap(fetch(URL(string: "https://api.zacharysturman.com\(path)")!, authenticated: true) as? [String: Any])
    }

    private func pacificDay(offset: Int) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let day = calendar.date(byAdding: .day, value: offset, to: calendar.startOfDay(for: Date()))!
        let f = DateFormatter()
        f.calendar = calendar; f.timeZone = calendar.timeZone; f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: day)
    }

    private func number(_ value: Any?) -> Int { Int(((value as? NSNumber)?.doubleValue ?? 0).rounded()) }

    /// Path of a project or article from the public manifests, by title.
    private func contentPath(title: String) throws -> String? {
        for (file, prefix) in [("projects/projects.json", "/projects/"), ("articles/articles.json", "/articles/")] {
            let list = try fetch(URL(string: "https://zacharysturman.com/\(file)")!, authenticated: false) as? [[String: Any]] ?? []
            if let item = list.first(where: { $0["title"] as? String == title }) {
                return (item["href"] as? String) ?? "\(prefix)\(item["slug"] as? String ?? "")"
            }
        }
        return nil
    }

    // MARK: 1. Authentication and persistence

    func test1_AuthenticationAndPersistence() throws {
        launch()
        if isSignedIn() { openSettingsAndSignOut() }
        let field = app.secureTextFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        XCTAssertFalse(app.buttons["Sign In"].isEnabled, "Sign In is disabled while the field is empty")

        field.tap()
        field.typeText("definitely-not-the-password")
        XCTAssertTrue(app.buttons["Sign In"].isEnabled)
        app.buttons["Sign In"].tap()
        XCTAssertTrue(app.staticTexts["The password was not accepted."].waitForExistence(timeout: 20))
        XCTAssertFalse(app.buttons["Sign In"].isEnabled, "a rejected password is cleared")
        shot("01-sign-in-rejected")

        // Correct password: pre-filled by the Debug-only hook, then submitted through the real button.
        app.terminate()
        launch(["UITEST_ADMIN_PASSWORD": password])
        XCTAssertTrue(app.buttons["Sign In"].waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["Sign In"].isEnabled)
        app.buttons["Sign In"].tap()
        XCTAssertTrue(timed("sign-in→live", app.staticTexts["updatedAt"], timeout: 40), "signed in and Live loaded")

        // Session persistence across termination and relaunch (no password supplied).
        app.terminate()
        launch()
        XCTAssertTrue(timed("relaunch→live", app.staticTexts["updatedAt"], timeout: 40), "still signed in after relaunch")
        shot("02-relaunch-signed-in")
    }

    // MARK: 2. Live

    func test2_Live() throws {
        launch()
        let updated = app.staticTexts["updatedAt"]
        XCTAssertTrue(timed("live", updated))
        XCTAssertNotNil(tileValue("Active now (GA4)"))
        XCTAssertNotNil(tileValue("Sessions seen"))
        shot("03-live")

        // Automatic refresh within ~30 s.
        let first = updated.label
        let auto = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "label != %@", first), object: updated)], timeout: 45)
        XCTAssertEqual(auto, .completed, "Live refreshed on its own")

        // Pull to refresh.
        let second = updated.label
        sleep(1)
        pullToRefresh()
        let manual = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "label != %@", second), object: updated)], timeout: 20)
        XCTAssertEqual(manual, .completed, "pull to refresh reloaded Live")

        // A recent session opens to its detail, if one exists; otherwise the empty state shows.
        let session = app.buttons.matching(NSPredicate(format: "label CONTAINS ' active'")).firstMatch
        if scrollTo(session, attempts: 4) {
            session.tap()
            XCTAssertTrue(scrollTo(app.staticTexts["Why this classification"]))
            shot("04-live-session")
            app.navigationBars.buttons.firstMatch.tap()
        } else {
            print("NOTE no first-party session in the last 30 minutes; checking the empty state")
            XCTAssertTrue(scrollTo(app.staticTexts["No first-party sessions in the last 30 minutes."]))
        }

        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        app.swipeDown(); app.swipeDown()
        shot("05-live-landscape")
        XCUIDevice.shared.orientation = .portrait
    }

    // MARK: 3. Traffic: accuracy, periods, metrics, navigation

    func test3_Traffic() throws {
        launch()
        tab("Traffic")
        XCTAssertTrue(timed("traffic", app.descendants(matching: .any)["tile-Users"]))

        // Accuracy: Yesterday's tiles equal the production overview for the same Pacific day.
        let yesterday = pacificDay(offset: -1)
        let overview = try api("/analytics/app/overview?start=\(yesterday)&end=\(yesterday)")
        let current = try XCTUnwrap((overview["totals"] as? [String: Any])?["current"] as? [String: Any])
        pickPeriod("Yesterday")
        let users = number(current["activeUsers"]), sessions = number(current["sessions"]), views = number(current["screenPageViews"])
        XCTAssertLessThan(max(users, sessions, views), 1000, "exact comparison needs uncompacted numbers")
        XCTAssertEqual(tileValue("Users"), "\(users)")
        XCTAssertEqual(tileValue("Sessions"), "\(sessions)")
        XCTAssertEqual(tileValue("Page views"), "\(views)")
        print("ACCURACY traffic \(yesterday) users=\(users) sessions=\(sessions) views=\(views) matched")
        shot("06-traffic-yesterday")

        // Every period loads.
        for period in ["Today", "7 days", "30 days", "90 days", "12 months"] {
            let start = Date()
            pickPeriod(period)
            XCTAssertNotNil(tileValue("Users"), period)
            print("PERF traffic-\(period.replacingOccurrences(of: " ", with: "")) \(Int(Date().timeIntervalSince(start) * 1000)) ms")
        }
        pickPeriod("30 days")

        // Metric picker.
        for metric in ["Sessions", "Views", "Users"] {
            let segment = app.buttons[metric].firstMatch
            XCTAssertTrue(scrollTo(segment))
            segment.tap()
            XCTAssertTrue(segment.isSelected, metric)
        }
        shot("07-traffic-30d")

        // "Show all" opens the full list and returns.
        let showAll = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Show all'")).firstMatch
        XCTAssertTrue(scrollTo(showAll))
        showAll.tap()
        XCTAssertTrue(app.navigationBars.buttons.firstMatch.waitForExistence(timeout: 5))
        shot("08-traffic-show-all")
        app.navigationBars.buttons.firstMatch.tap()

        // A content page in Top pages opens its detail.
        let page = app.buttons.matching(NSPredicate(format: "label CONTAINS '/projects/' OR label CONTAINS '/articles/'")).firstMatch
        if !page.exists { for _ in 0..<6 { app.swipeDown() } }
        XCTAssertTrue(scrollTo(page))
        page.tap()
        XCTAssertTrue(app.staticTexts["Last updated"].waitForExistence(timeout: 10))
        app.navigationBars.buttons.firstMatch.tap()

        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        for _ in 0..<6 { app.swipeDown() }
        shot("09-traffic-landscape")
        XCUIDevice.shared.orientation = .portrait
    }

    // MARK: 4. Visitors: accuracy, filters, empty state, detail

    func test4_Visitors() throws {
        launch()
        tab("Visitors")
        XCTAssertTrue(timed("visitors", app.descendants(matching: .any)["tile-Sessions"]))

        let yesterday = pacificDay(offset: -1)
        let data = try api("/analytics/explorer/data?from_date=\(yesterday)&to_date=\(yesterday)&tz=America/Los_Angeles")
        func category(_ s: [String: Any]) -> String? { (s["classification"] as? [String: Any])?["category"] as? String }
        let sessions = (data["sessions"] as? [[String: Any]] ?? []).filter { category($0) != "known_internal" }
        let people = sessions.filter { category($0) == "likely_human" }.count
        pickPeriod("Yesterday")
        XCTAssertEqual(tileValue("Sessions"), "\(sessions.count)")
        XCTAssertEqual(tileValue("Likely people"), "\(people)")
        print("ACCURACY visitors \(yesterday) sessions=\(sessions.count) people=\(people) matched")
        shot("10-visitors-yesterday")

        for period in ["Today", "30 days", "7 days"] {
            let start = Date()
            pickPeriod(period)
            XCTAssertNotNil(tileValue("Sessions"), period)
            print("PERF visitors-\(period.replacingOccurrences(of: " ", with: "")) \(Int(Date().timeIntervalSince(start) * 1000)) ms")
        }

        // Filters and the action toggle.
        let header = any("label BEGINSWITH 'Sessions ('")
        for filter in ["People", "Uncertain", "Automated", "All"] {
            let segment = app.buttons[filter].firstMatch
            XCTAssertTrue(scrollTo(segment), filter)
            segment.tap()
            XCTAssertTrue(segment.isSelected, filter)
            XCTAssertTrue(header.exists || scrollTo(header), filter)
        }
        app.buttons["Automated"].firstMatch.tap()
        let toggle = app.switches["Only sessions with an action"]
        XCTAssertTrue(scrollTo(toggle))
        toggle.switches.firstMatch.tap()
        XCTAssertTrue(any("label BEGINSWITH 'Sessions ('").waitForExistence(timeout: 5))
        if app.staticTexts["No matching sessions."].waitForExistence(timeout: 3) { shot("11-visitors-empty-state") }
        toggle.switches.firstMatch.tap()
        app.buttons["All"].firstMatch.tap()

        let session = app.buttons.matching(NSPredicate(format: "label CONTAINS ' active'")).firstMatch
        XCTAssertTrue(scrollTo(session))
        session.tap()
        XCTAssertTrue(app.staticTexts["Started"].waitForExistence(timeout: 5))
        XCTAssertTrue(scrollTo(app.staticTexts["Why this classification"]))
        shot("12-visitors-session-detail")
        app.navigationBars.buttons.firstMatch.tap()
    }

    // MARK: 5. Content: library, search, sort, detail accuracy, links, timeline

    func test5_Content() throws {
        launch()
        tab("Content")
        XCTAssertTrue(timed("content-library", any("label CONTAINS 'views across these pages'"), timeout: 45), "library view counts loaded")
        shot("13-content-library")

        for kind in ["Projects", "Articles", "All"] {
            app.buttons[kind].firstMatch.tap()
            XCTAssertTrue(app.buttons[kind].firstMatch.isSelected, kind)
            XCTAssertTrue(any("label ENDSWITH ' items'").waitForExistence(timeout: 5), kind)
        }
        for sort in ["Most viewed", "Least viewed", "Title", "Recently updated"] {
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Sort'")).firstMatch.tap()
            app.buttons[sort].firstMatch.tap()
            XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Sort' AND label CONTAINS %@", sort)).firstMatch.waitForExistence(timeout: 5), sort)
        }

        // Search: a match, then the empty state.
        let search = app.searchFields.firstMatch
        if !search.exists { app.swipeDown() }
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("Recallable")
        XCTAssertTrue(any("label CONTAINS 'Recallable' AND label CONTAINS 'Updated'").waitForExistence(timeout: 5))
        search.typeText("zzqx")
        XCTAssertTrue(app.staticTexts["Nothing matches."].waitForExistence(timeout: 5))
        shot("14-content-search-empty")
        // iPhone shows Cancel; the iPad toolbar search field has only a clear button.
        if app.buttons["Cancel"].exists {
            app.buttons["Cancel"].tap()
        } else {
            let clear = search.buttons.firstMatch
            if clear.exists { clear.tap() } else { search.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 20)) }
            if app.keyboards.firstMatch.exists { app.keyboards.buttons["Hide keyboard"].firstMatch.tap() }
        }
        XCTAssertFalse(app.staticTexts["Nothing matches."].waitForExistence(timeout: 2), "search cleared")

        // Detail: views match the production page report for the same 90-day range.
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Sort'")).firstMatch.tap()
        app.buttons["Most viewed"].firstMatch.tap()
        let item = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Updated '")).firstMatch
        XCTAssertTrue(item.waitForExistence(timeout: 10))
        item.tap()
        XCTAssertTrue(timed("content-detail", app.descendants(matching: .any)["tile-Views"]))
        let title = app.navigationBars.firstMatch.identifier
        let path = try XCTUnwrap(contentPath(title: title), "path for \(title)")
        let page = try api("/analytics/app/page?path=\(path)&start=\(pacificDay(offset: -89))&end=\(pacificDay(offset: 0))")
        let views = number(((page["totals"] as? [String: Any])?["current"] as? [String: Any])?["views"])
        XCTAssertEqual(tileValue("Views"), "\(views)")
        print("ACCURACY content \(path) 90d views=\(views) matched")
        shot("15-content-detail")

        // Period menu inside the detail.
        app.buttons["90 days"].firstMatch.tap()
        app.buttons["7 days"].firstMatch.tap()
        XCTAssertTrue(app.buttons["7 days"].firstMatch.waitForExistence(timeout: 10))
        XCTAssertNotNil(tileValue("Views"))

        // "Open on site" opens Safari; return to the app.
        let open = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS 'Open on site'")).firstMatch
        for _ in 0..<8 where !(open.exists && open.isHittable) { app.swipeDown() }
        XCTAssertTrue(open.isHittable, "Open on site is reachable")
        open.tap()
        let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari")
        XCTAssertTrue(safari.wait(for: .runningForeground, timeout: 15), "Safari opened the page")
        app.activate()
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 10))
        app.navigationBars.buttons.firstMatch.tap()

        // Timeline with every filter (scroll back to the segment control first).
        let timelineSegment = app.buttons["Timeline"].firstMatch
        for _ in 0..<10 where !(timelineSegment.exists && timelineSegment.isHittable) { app.swipeDown() }
        timelineSegment.tap()
        XCTAssertTrue(timed("timeline", app.staticTexts["Live build"]))
        XCTAssertTrue(any("label BEGINSWITH 'Site release'").waitForExistence(timeout: 20), "releases listed")
        shot("16-timeline")
        for filter in ["Releases", "Content", "Work logs", "All"] {
            app.buttons[filter].firstMatch.tap()
            XCTAssertTrue(app.buttons[filter].firstMatch.isSelected, filter)
        }
        app.buttons["Releases"].firstMatch.tap()
        XCTAssertTrue(any("label BEGINSWITH 'Site release'").waitForExistence(timeout: 5))
        XCTAssertFalse(any("label BEGINSWITH 'Project updated'").exists, "the release filter hides content updates")
        app.buttons["All"].firstMatch.tap()

        XCUIDevice.shared.orientation = .landscapeLeft
        sleep(2)
        shot("17-timeline-landscape")
        XCUIDevice.shared.orientation = .portrait

        // GitHub refuses both the API and the device: the saved history is still shown, clearly dated.
        app.terminate()
        launch(["UITEST_GITHUB_DOWN": "1"])
        tab("Content")
        let timeline = app.buttons["Timeline"].firstMatch
        XCTAssertTrue(timeline.waitForExistence(timeout: 10))
        timeline.tap()
        XCTAssertTrue(any("label BEGINSWITH \"GitHub didn't respond, so releases are as of\"").waitForExistence(timeout: 20), "dated fallback note")
        XCTAssertTrue(any("label BEGINSWITH 'Site release'").exists, "saved releases remain visible")
        shot("17b-timeline-github-down")
        app.buttons["Library"].firstMatch.tap()
    }

    // MARK: 6. Network interruption and recovery (simulated in the app's network layer)

    func test6_NetworkInterruption() throws {
        // Offline from launch for 25 s: error state, retry fails, then succeeds after recovery.
        launch(["UITEST_OFFLINE_FOR": "25"])
        XCTAssertTrue(app.staticTexts["Couldn't load"].waitForExistence(timeout: 15), "error state while offline")
        XCTAssertTrue(any("label CONTAINS[c] 'offline'").exists, "the error explains the cause")
        shot("18-offline-error")
        app.buttons["Try again"].tap()
        XCTAssertTrue(app.staticTexts["Couldn't load"].waitForExistence(timeout: 10), "retry while offline still fails cleanly")
        sleep(22)
        app.buttons["Try again"].tap()
        XCTAssertTrue(app.staticTexts["updatedAt"].waitForExistence(timeout: 30), "recovered after connectivity returned")

        // Loaded, then offline from 10 s to 45 s: the 30 s refresh fails visibly, a later refresh recovers.
        app.terminate()
        launch(["UITEST_OFFLINE_AFTER": "10", "UITEST_OFFLINE_FOR": "35"])
        XCTAssertTrue(app.staticTexts["updatedAt"].waitForExistence(timeout: 10))
        let banner = app.descendants(matching: .any)["refreshFailed"]
        XCTAssertTrue(banner.waitForExistence(timeout: 40), "stale data is flagged when a refresh fails")
        shot("19-refresh-failed-banner")
        let cleared = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: banner)], timeout: 50)
        XCTAssertEqual(cleared, .completed, "the banner clears after the next successful refresh")
    }

    // MARK: 7. Settings and sign-out

    func test7_SettingsAndSignOut() throws {
        launch()
        app.buttons["Settings"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Where the numbers come from"].waitForExistence(timeout: 5))
        shot("20-settings")
        app.buttons["Done"].tap()
        XCTAssertTrue(app.staticTexts["updatedAt"].waitForExistence(timeout: 20))

        openSettingsAndSignOut()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 10))
        app.terminate()
        launch()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 10), "sign-out removed the saved credential")

        // Leave the device signed in so the installed Release build keeps working (Keychain survives reinstall).
        app.terminate()
        launch(["UITEST_ADMIN_PASSWORD": password])
        app.buttons["Sign In"].tap()
        XCTAssertTrue(app.staticTexts["updatedAt"].waitForExistence(timeout: 40))
    }

    // MARK: 8. Real network loss (Airplane Mode via Control Center) — run only on a USB-connected device

    private var springboard: XCUIApplication { XCUIApplication(bundleIdentifier: "com.apple.springboard") }

    private func openControlCenter() {
        let top = springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.005))
        top.press(forDuration: 0.1, thenDragTo: springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.97, dy: 0.6)))
        XCTAssertTrue(springboard.buttons["Airplane Mode"].firstMatch.waitForExistence(timeout: 8) || springboard.switches["Airplane Mode"].firstMatch.waitForExistence(timeout: 2), "Control Center opened")
    }

    private func closeControlCenter() {
        XCUIDevice.shared.press(.home)   // dismisses Control Center (and any Wi-Fi menu it opened)
        sleep(1)
    }

    private func airplaneToggle() -> XCUIElement {
        let button = springboard.buttons["Airplane Mode"].firstMatch
        return button.exists ? button : springboard.switches["Airplane Mode"].firstMatch
    }

    /// Airplane Mode is the only switch touched: turning it off makes iOS restore Wi-Fi and cellular as they were.
    private func setNetwork(offline: Bool) {
        openControlCenter()
        let airplane = airplaneToggle()
        let label = { "\(airplane.label) \(airplane.value as? String ?? "")".lowercased() }
        let currentlyOn = label().contains("on") && !label().contains("off")
        if currentlyOn != offline { airplane.tap(); sleep(3) }
        print("NETWORK airplane=\(label())")
        shot(offline ? "21-control-center-offline" : "23-control-center-online")
        closeControlCenter()
        app.activate()
    }

    func test8_RealNetworkLoss() throws {
        try XCTSkipUnless(ProcessInfo.processInfo.environment["REAL_NETWORK"] == "1", "Set TEST_RUNNER_REAL_NETWORK=1 on a USB-connected device")
        addTeardownBlock { [self] in setNetwork(offline: false) }   // never leave the device offline
        launch()
        tab("Traffic")
        XCTAssertTrue(app.descendants(matching: .any)["tile-Users"].waitForExistence(timeout: 30), "Traffic loaded online")
        tab("Live")
        let updated = app.staticTexts["updatedAt"]
        XCTAssertTrue(updated.waitForExistence(timeout: 30), "Live loaded online")

        setNetwork(offline: true)
        let banner = app.descendants(matching: .any)["refreshFailed"]
        XCTAssertTrue(banner.waitForExistence(timeout: 45), "a real offline refresh is flagged on Live")
        XCTAssertTrue(banner.label.lowercased().contains("offline") || banner.label.lowercased().contains("connection"), banner.label)
        shot("22-real-offline-live")
        tab("Traffic")
        pullToRefresh()
        XCTAssertTrue(app.descendants(matching: .any)["refreshFailed"].waitForExistence(timeout: 20), "Traffic flags the outage over its earlier data")
        shot("22b-real-offline-traffic")
        tab("Live")

        setNetwork(offline: false)
        let cleared = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: banner)], timeout: 75)
        XCTAssertEqual(cleared, .completed, "Live recovers on its own once the network returns")
        shot("24-real-recovered")
    }
}
