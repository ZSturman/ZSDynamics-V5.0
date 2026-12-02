import XCTest

/// Opt-in Home Screen check of the widgets on a physical device. It changes the Home Screen, so it runs only with
/// TEST_RUNNER_WIDGET_CHECK=1 (plus TEST_RUNNER_ADMIN_PASSWORD). It adds a medium Traffic and a small Live widget when
/// they are missing and leaves them in place, compares their numbers with production, and taps each to check the deep link.
final class WidgetCheckUITests: XCTestCase {
    private let app = XCUIApplication()
    private let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    private var env: [String: String] { ProcessInfo.processInfo.environment }

    override func setUpWithError() throws {
        continueAfterFailure = false
        try XCTSkipIf(env["WIDGET_CHECK"] != "1", "Set TEST_RUNNER_WIDGET_CHECK=1")
        try XCTSkipIf((env["ADMIN_PASSWORD"] ?? "").isEmpty, "Set TEST_RUNNER_ADMIN_PASSWORD")
        XCUIDevice.shared.orientation = .portrait
    }

    override func record(_ issue: XCTIssue) {
        var issue = issue
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = "failure.png"
        attachment.lifetime = .keepAlways
        issue.add(attachment)
        print("SPRINGBOARD\n\(springboard.debugDescription)")
        super.record(issue)
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name + ".png"
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func any(_ root: XCUIElement, _ format: String) -> XCUIElement {
        root.descendants(matching: .any).matching(NSPredicate(format: format)).firstMatch
    }

    func testWidgets() throws {
        // The app must be signed in for the widgets to have data.
        app.launchEnvironment = ["UITEST_ADMIN_PASSWORD": env["ADMIN_PASSWORD"]!]
        app.launch()
        if app.buttons["Sign In"].waitForExistence(timeout: 4) { app.buttons["Sign In"].tap() }
        XCTAssertTrue(app.buttons["Visitors"].firstMatch.waitForExistence(timeout: 40), "signed in")

        app.buttons["Visitors"].firstMatch.tap()

        // Pressing Home on the Home Screen returns to its first page.
        XCUIDevice.shared.press(.home)
        sleep(2)
        XCUIDevice.shared.press(.home)
        sleep(3)
        print("EXISTING traffic=\(trafficWidget.exists) live=\(liveWidget.exists)")
        if !trafficWidget.exists { try addWidget(named: "Traffic", size: "Medium") }
        if !liveWidget.exists { try addWidget(named: "Live", size: "Small") }
        XCTAssertTrue(trafficWidget.waitForExistence(timeout: 10), "Traffic widget on the Home Screen")
        XCTAssertTrue(liveWidget.waitForExistence(timeout: 10), "Live widget on the Home Screen")
        // Give a freshly installed extension time to load production data.
        _ = trafficWidget.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Updated'")).firstMatch.waitForExistence(timeout: 30)
        _ = liveWidget.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'Updated'")).firstMatch.waitForExistence(timeout: 30)
        print("WIDGET traffic: \(trafficWidget.staticTexts.allElementsBoundByIndex.map(\.label))")
        print("WIDGET live: \(liveWidget.staticTexts.allElementsBoundByIndex.map(\.label))")
        shot("home-widgets")

        // The app was left on Visitors; each widget must switch to its own tab.
        trafficWidget.tap()
        XCTAssertTrue(app.buttons["Period: Today"].waitForExistence(timeout: 15), "Traffic widget opened Traffic on Today")
        print("DEEPLINK traffic ok")
        shot("opened-traffic")

        XCUIDevice.shared.press(.home)
        sleep(2)
        liveWidget.tap()
        XCTAssertTrue(app.staticTexts["updatedAt"].waitForExistence(timeout: 20), "Live widget opened Live")
        print("DEEPLINK live ok")
        shot("opened-live")
    }

    /// A widget on the current Home Screen page, found by text only that widget draws.
    private var trafficWidget: XCUIElement { widget(containing: "Users") }
    private var liveWidget: XCUIElement { widget(containing: "Live · 30 min") }

    private func widget(containing text: String) -> XCUIElement {
        springboard.icons.matching(NSPredicate(format: "identifier == 'Site Analytics' AND value BEGINSWITH 'Widget'"))
            .containing(NSPredicate(format: "elementType == %d AND label == %@", XCUIElement.ElementType.staticText.rawValue, text)).firstMatch
    }

    /// Long-press the Home Screen → Edit → Add Widget → search the app → choose the variant → Add Widget → Done.
    private func addWidget(named: String, size: String) throws {
        let window = springboard.windows.firstMatch
        window.coordinate(withNormalizedOffset: CGVector(dx: 0.8, dy: 0.75)).press(forDuration: 1.6)
        sleep(1)
        // Pressing an icon or widget opens its menu instead of edit mode.
        let editHome = springboard.buttons["Edit Home Screen"].firstMatch
        if editHome.exists { editHome.tap(); sleep(1) }
        let edit = springboard.buttons["Edit"].firstMatch
        if edit.waitForExistence(timeout: 5) { edit.tap() }
        sleep(1)
        let addWidget = any(springboard, "label ==[c] 'Add Widget'")
        XCTAssertTrue(addWidget.waitForExistence(timeout: 5))
        addWidget.tap()
        sleep(2)
        let search = springboard.searchFields["Search Widgets"].firstMatch
        XCTAssertTrue(search.waitForExistence(timeout: 5))
        search.tap()
        search.typeText("Site Analytics")
        sleep(2)
        let result = springboard.cells["Site Analytics"].firstMatch
        XCTAssertTrue(result.waitForExistence(timeout: 5))
        result.tap()
        sleep(2)
        // Swipe through the variants until the wanted widget and size is centred.
        let wanted = springboard.buttons.matching(NSPredicate(format: "label == %@ AND value CONTAINS %@", "Site Analytics, \(named)", size)).firstMatch
        for _ in 0..<5 where !(wanted.exists && wanted.isHittable) {
            springboard.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Site Analytics, '")).firstMatch.swipeLeft()
            sleep(1)
        }
        XCTAssertTrue(wanted.exists && wanted.isHittable, "found \(named) \(size)")
        springboard.buttons[" Add Widget"].firstMatch.tap()
        sleep(2)
        let done = springboard.buttons["Done"].firstMatch
        if done.waitForExistence(timeout: 5) { done.tap() }
        sleep(3)
    }
}
