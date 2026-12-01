import XCTest

/// End-to-end acceptance against production. Requires TEST_RUNNER_ADMIN_PASSWORD
/// (passed by xcodebuild as ADMIN_PASSWORD); the value is typed, never logged by this code.
final class AcceptanceUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() async throws {
        continueAfterFailure = false
        app = XCUIApplication()
    }

    /// Every failure carries a screenshot of the device screen.
    override func record(_ issue: XCTIssue) {
        var issue = issue
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = "failure.png"
        attachment.lifetime = .keepAlways
        issue.add(attachment)
        super.record(issue)
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name + ".png"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func tab(_ name: String) {
        let tabBarButton = app.tabBars.buttons[name]
        if tabBarButton.exists { tabBarButton.tap(); return }
        app.buttons[name].firstMatch.tap()
    }

    private func signOutIfNeeded() {
        guard !app.secureTextFields.firstMatch.waitForExistence(timeout: 3) else { return }
        app.buttons["Settings"].firstMatch.tap()
        tapSignOut()
    }

    private func tapSignOut() {
        let button = app.buttons["Sign Out"]
        for _ in 0..<6 where !(button.exists && button.isHittable) { app.swipeUp() }
        button.tap()
    }

    private func signIn(_ password: String) {
        let field = app.secureTextFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10))
        // The Passwords AutoFill bar can swallow the first keystrokes; retype until the button enables.
        for _ in 0..<3 where !app.buttons["Sign In"].isEnabled {
            field.tap()
            sleep(1)
            field.typeText(password)
        }
        XCTAssertTrue(app.buttons["Sign In"].isEnabled, "password entered")
        app.buttons["Sign In"].tap()
    }

    func testFullAcceptance() throws {
        let password = try XCTUnwrap(ProcessInfo.processInfo.environment["ADMIN_PASSWORD"], "set TEST_RUNNER_ADMIN_PASSWORD")
        app.launch()
        signOutIfNeeded()

        // Authentication: a wrong password is rejected with a clear message.
        signIn("definitely-not-the-password")
        XCTAssertTrue(app.staticTexts["The password was not accepted."].waitForExistence(timeout: 20))
        shot("01-sign-in-rejected")
        XCTAssertFalse(app.buttons["Sign In"].isEnabled, "the rejected password is cleared")
        signIn(password)

        // Live: loads, then refreshes on its own within ~30 s.
        let updated = app.staticTexts["updatedAt"]
        let liveLoaded = updated.waitForExistence(timeout: 30)
        shot("02-live")
        XCTAssertTrue(liveLoaded, "Live loaded")
        XCTAssertTrue(app.staticTexts["Active now (GA4)"].exists)
        let firstStamp = updated.label
        let refreshed = NSPredicate(format: "label != %@", firstStamp)
        let result = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: refreshed, object: updated)], timeout: 45)
        XCTAssertEqual(result, .completed, "Live refreshed automatically")
        shot("03-live-refreshed")

        // Traffic: default period, then 7 days and 12 months.
        tab("Traffic")
        XCTAssertTrue(app.staticTexts["Page views"].waitForExistence(timeout: 30))
        shot("04-traffic-30d")
        for period in ["7 days", "12 months"] {
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Period:'")).firstMatch.tap()
            app.buttons[period].firstMatch.tap()
            XCTAssertTrue(app.buttons["Period: \(period)"].waitForExistence(timeout: 30))
            XCTAssertTrue(app.staticTexts["Users"].waitForExistence(timeout: 30))
        }
        shot("05-traffic-12m")
        app.swipeUp(); app.swipeUp()
        shot("06-traffic-breakdowns")

        // Visitors: sessions and classification detail.
        tab("Visitors")
        XCTAssertTrue(app.staticTexts["Likely people"].waitForExistence(timeout: 30))
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Period:'")).firstMatch.tap()
        app.buttons["7 days"].firstMatch.tap()
        XCTAssertTrue(app.buttons["Period: 7 days"].waitForExistence(timeout: 30))
        shot("07-visitors")
        app.swipeUp()
        let session = app.buttons.matching(NSPredicate(format: "label CONTAINS ' active'")).firstMatch
        if session.waitForExistence(timeout: 10) {
            session.tap()
            XCTAssertTrue(app.staticTexts["Why this classification"].waitForExistence(timeout: 10) || app.otherElements["Why this classification"].exists || app.swipeUpUntil("Why this classification"))
            shot("08-session-detail")
            app.navigationBars.buttons.firstMatch.tap()
        }

        // Content: library sorted by least viewed, an item detail, then the timeline.
        tab("Content")
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label ENDSWITH ' items'")).firstMatch.waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'views across these pages' OR label BEGINSWITH 'Views unavailable'")).firstMatch.waitForExistence(timeout: 45), "library view counts loaded")
        shot("09-content-library")
        let item = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Updated '")).firstMatch
        XCTAssertTrue(item.waitForExistence(timeout: 15))
        item.tap()
        XCTAssertTrue(app.staticTexts["Last updated"].waitForExistence(timeout: 15))
        XCTAssertTrue(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH 'Views' OR label == 'No views in this period.' OR label BEGINSWITH 'GA4 isn'")).firstMatch.waitForExistence(timeout: 30), "page analytics loaded")
        shot("10-content-detail")
        app.navigationBars.buttons.firstMatch.tap()
        app.swipeDown()
        app.buttons["Timeline"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Live build"].waitForExistence(timeout: 30))
        XCTAssertTrue(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Site release'")).firstMatch.waitForExistence(timeout: 15))
        shot("11-content-timeline")

        // Sign out returns to sign-in and clears the credential.
        app.buttons["Settings"].firstMatch.tap()
        shot("12-settings")
        tapSignOut()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 10))
        app.terminate()
        app.launch()
        XCTAssertTrue(app.secureTextFields.firstMatch.waitForExistence(timeout: 10), "credential was removed")
    }
}

private extension XCUIApplication {
    func swipeUpUntil(_ text: String, attempts: Int = 6) -> Bool {
        for _ in 0..<attempts {
            if staticTexts[text].exists { return true }
            swipeUp()
        }
        return staticTexts[text].exists
    }
}
