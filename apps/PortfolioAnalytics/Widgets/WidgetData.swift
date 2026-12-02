import AppIntents
import Foundation
import WidgetKit

// MARK: - Deep links

/// URLs widgets open in the app. Widget taps reach the containing app's `onOpenURL` without a registered scheme.
enum WidgetLink {
    static let scheme = "siteanalytics"
    static let live = URL(string: "\(scheme)://live")!
    static func traffic(_ preset: RangePreset) -> URL { URL(string: "\(scheme)://traffic?period=\(preset.rawValue)")! }
}

enum WidgetKind {
    static let traffic = "SiteAnalyticsTraffic"
    static let live = "SiteAnalyticsLive"
}

// MARK: - Configuration

enum WidgetPeriod: String, AppEnum {
    case today, yesterday, last7, last30

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Period"
    static let caseDisplayRepresentations: [WidgetPeriod: DisplayRepresentation] = [
        .today: "Today", .yesterday: "Yesterday", .last7: "7 days", .last30: "30 days",
    ]

    var preset: RangePreset {
        switch self {
        case .today: .today
        case .yesterday: .yesterday
        case .last7: .last7
        case .last30: .last30
        }
    }
}

struct TrafficConfiguration: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Traffic"
    static let description = IntentDescription("Users, views and sessions for a period, compared with the period before.")

    @Parameter(title: "Period", default: .today)
    var period: WidgetPeriod
}

// MARK: - Snapshots

/// What a traffic widget draws: GA4 totals for one period plus a daily chart.
struct TrafficSnapshot: Codable, Hashable {
    var preset: RangePreset
    var rangeLabel: String
    var current: Totals?
    var previous: Totals?
    /// Daily points for the chart; for a single-day period, the 7 days ending on it.
    var series: [SeriesPoint]
    var pages: [PageStat]
    var partial: Bool
    var fetchedAt: Date

    static func placeholder(_ preset: RangePreset) -> TrafficSnapshot {
        let values: [Double] = [14, 22, 18, 31, 26, 40, 35]
        return TrafficSnapshot(
            preset: preset, rangeLabel: DayRange.preset(preset).label,
            current: Totals(activeUsers: 35, newUsers: 28, sessions: 41, screenPageViews: 96),
            previous: Totals(activeUsers: 26, newUsers: 20, sessions: 30, screenPageViews: 70),
            series: values.enumerated().map { SeriesPoint(date: "2026-11-2\($0.offset + 1)", users: $0.element, sessions: $0.element, views: $0.element * 2.5) },
            pages: [PageStat(path: "/", views: 40, users: 20, engagementSeconds: 0),
                    PageStat(path: "/projects", views: 22, users: 12, engagementSeconds: 0),
                    PageStat(path: "/articles", views: 9, users: 6, engagementSeconds: 0)],
            partial: false, fetchedAt: .now)
    }
}

/// What a live widget draws: GA4 realtime plus the first-party sessions seen in the last 30 minutes.
struct LiveWidgetSnapshot: Codable, Hashable {
    var activeUsers: Double?
    /// Users per minute, oldest first.
    var minutes: [Double]
    var topPage: String?
    var sessions: Int
    var people: Int
    var fetchedAt: Date

    /// "1 session · 0 people".
    var sessionsLine: String { "\(Format.units(Double(sessions), "session")) · \(people) \(people == 1 ? "person" : "people")" }

    static let placeholder = LiveWidgetSnapshot(activeUsers: 3, minutes: (0..<30).map { Double(($0 * 7) % 4) }, topPage: "Home", sessions: 4, people: 2, fetchedAt: .now)
}

/// A widget's state: fresh data, data from an earlier refresh with the reason the latest one failed, or no sign-in.
enum WidgetState<Value: Codable & Hashable>: Hashable {
    case ready(Value)
    case stale(Value, reason: String)
    case failed(String)
    case signedOut

    var value: Value? {
        switch self {
        case .ready(let value), .stale(let value, _): value
        default: nil
        }
    }
}

// MARK: - Loading

enum WidgetLoader {
    /// Widgets get a short time budget; fail fast rather than be killed mid-request.
    static func client() -> APIClient? {
        guard let password = CredentialStore.load() else { return nil }
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 20
        configuration.timeoutIntervalForResource = 25
        return APIClient(password: password, session: URLSession(configuration: configuration))
    }

    static func traffic(_ preset: RangePreset, wantsChart: Bool) async -> WidgetState<TrafficSnapshot> {
        guard let client = client() else { return .signedOut }
        let cacheKey = "traffic-\(preset.rawValue)"
        do {
            let range = DayRange.preset(preset)
            async let main = client.overview(range)
            // A single day has a one-point series; chart the week ending on that day instead.
            let weekRange = DayRange(start: ReportingCalendar.calendar.date(byAdding: .day, value: -6, to: range.end)!, end: range.end)
            let singleDay = range.dayCount == 1
            async let week: Overview? = wantsChart && singleDay ? try? client.overview(weekRange) : nil
            let overview = try await main
            let weekOverview = await week
            let snapshot = TrafficSnapshot(
                preset: preset,
                rangeLabel: DayRange(overview.range)?.label ?? range.label,
                current: overview.totals?.current,
                previous: overview.totals?.previous,
                series: (singleDay ? weekOverview?.series : overview.series) ?? [],
                pages: Array((overview.pages ?? []).prefix(5)),
                partial: !(overview.warnings ?? []).isEmpty,
                fetchedAt: .now)
            SnapshotCache.save(snapshot, key: cacheKey)
            return .ready(snapshot)
        } catch APIError.unauthorized {
            return .signedOut
        } catch {
            return fallback(cacheKey, error, sameDay: preset == .today)
        }
    }

    static func live() async -> WidgetState<LiveWidgetSnapshot> {
        guard let client = client() else { return .signedOut }
        do {
            let live = try await client.live()
            let snapshot = LiveWidgetSnapshot(
                activeUsers: live.ga?.activeUsers,
                minutes: (live.ga?.minutes ?? []).sorted { $0.minutesAgo > $1.minutesAgo }.map(\.users),
                topPage: live.ga?.pages.max { $0.users < $1.users }?.title,
                sessions: live.sessions.count,
                people: live.sessions.filter { $0.trafficKind == .people }.count,
                fetchedAt: .now)
            SnapshotCache.save(snapshot, key: "live")
            return .ready(snapshot)
        } catch APIError.unauthorized {
            return .signedOut
        } catch {
            return fallback("live", error, maxAge: 2 * 3600)
        }
    }

    /// The last good snapshot, if it still describes the same thing; otherwise the error.
    private static func fallback<Value: Codable & Hashable>(_ key: String, _ error: Error, sameDay: Bool = false, maxAge: TimeInterval = 36 * 3600) -> WidgetState<Value> {
        let reason = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
        guard let saved: SnapshotCache.Saved<Value> = SnapshotCache.load(key: key),
              Date.now.timeIntervalSince(saved.savedAt) < maxAge,
              !sameDay || ReportingCalendar.string(saved.savedAt) == ReportingCalendar.string(.now)
        else { return .failed(reason) }
        return .stale(saved.value, reason: reason)
    }
}

/// The extension's own record of each widget's last good data, used when a refresh fails.
enum SnapshotCache {
    struct Saved<Value: Codable>: Codable { var savedAt: Date; var value: Value }

    private static func url(_ key: String) -> URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appending(path: "widget-\(key).json")
    }

    static func save<Value: Codable>(_ value: Value, key: String) {
        try? JSONEncoder().encode(Saved(savedAt: .now, value: value)).write(to: url(key), options: .atomic)
    }

    static func load<Value: Codable>(key: String) -> Saved<Value>? {
        guard let data = try? Data(contentsOf: url(key)) else { return nil }
        return try? JSONDecoder().decode(Saved<Value>.self, from: data)
    }
}

// MARK: - Timelines

struct TrafficEntry: TimelineEntry {
    var date: Date
    var preset: RangePreset
    var state: WidgetState<TrafficSnapshot>
}

struct TrafficProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> TrafficEntry {
        TrafficEntry(date: .now, preset: .today, state: .ready(.placeholder(.today)))
    }

    func snapshot(for configuration: TrafficConfiguration, in context: Context) async -> TrafficEntry {
        let preset = configuration.period.preset
        if context.isPreview { return TrafficEntry(date: .now, preset: preset, state: .ready(.placeholder(preset))) }
        return TrafficEntry(date: .now, preset: preset, state: await WidgetLoader.traffic(preset, wantsChart: Self.wantsChart(context.family)))
    }

    func timeline(for configuration: TrafficConfiguration, in context: Context) async -> Timeline<TrafficEntry> {
        let preset = configuration.period.preset
        let state = await WidgetLoader.traffic(preset, wantsChart: Self.wantsChart(context.family))
        // Today keeps changing; finished periods only change as GA4 finishes processing. Always refresh after midnight.
        let interval: TimeInterval = switch state {
        case .ready: preset.includesToday ? 20 * 60 : 60 * 60
        case .stale, .failed: 10 * 60
        case .signedOut: 6 * 3600
        }
        let midnight = ReportingCalendar.calendar.date(byAdding: .day, value: 1, to: ReportingCalendar.calendar.startOfDay(for: .now))!.addingTimeInterval(120)
        return Timeline(entries: [TrafficEntry(date: .now, preset: preset, state: state)], policy: .after(min(Date.now.addingTimeInterval(interval), midnight)))
    }

    static func wantsChart(_ family: WidgetFamily) -> Bool { family == .systemMedium || family == .systemLarge || family == .systemExtraLarge }
}

struct LiveEntry: TimelineEntry {
    var date: Date
    var state: WidgetState<LiveWidgetSnapshot>
}

struct LiveProvider: TimelineProvider {
    func placeholder(in context: Context) -> LiveEntry { LiveEntry(date: .now, state: .ready(.placeholder)) }

    func getSnapshot(in context: Context, completion: @escaping @Sendable (LiveEntry) -> Void) {
        if context.isPreview { return completion(placeholder(in: context)) }
        Task { completion(LiveEntry(date: .now, state: await WidgetLoader.live())) }
    }

    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<LiveEntry>) -> Void) {
        Task {
            let state = await WidgetLoader.live()
            // WidgetKit's daily refresh budget allows roughly one refresh every 15 minutes.
            let interval: TimeInterval = if case .signedOut = state { 6 * 3600 } else { 15 * 60 }
            completion(Timeline(entries: [LiveEntry(date: .now, state: state)], policy: .after(.now.addingTimeInterval(interval))))
        }
    }
}

extension RangePreset {
    var includesToday: Bool { self != .yesterday }

    /// "today", "yesterday", "7 days".
    var phrase: String { self == .today || self == .yesterday ? title.lowercased() : title }

    /// What the change is measured against.
    var comparison: String {
        switch self {
        case .today: "vs yesterday"
        case .yesterday: "vs day before"
        default: "vs prior \(title)"
        }
    }
}
