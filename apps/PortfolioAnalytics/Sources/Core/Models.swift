import Foundation

// MARK: - GA4 overview (/analytics/app/overview)

struct RangeInfo: Codable, Hashable {
    var start: String
    var end: String
    var prevStart: String
    var prevEnd: String
    var days: Int
}

struct Totals: Codable, Hashable {
    var activeUsers: Double = 0
    var newUsers: Double = 0
    var sessions: Double = 0
    var engagedSessions: Double = 0
    var screenPageViews: Double = 0
    var userEngagementDuration: Double = 0
    var eventCount: Double = 0
    var engagementRate: Double = 0

    /// Average engaged time per active user, in seconds.
    var engagedSecondsPerUser: Double { activeUsers > 0 ? userEngagementDuration / activeUsers : 0 }
}

struct TotalsPair: Codable, Hashable {
    var current: Totals?
    var previous: Totals?
}

struct SeriesPoint: Codable, Hashable, Identifiable {
    var date: String
    var users: Double = 0
    var sessions: Double = 0
    var views: Double = 0
    var id: String { date }
}

struct PageStat: Codable, Hashable, Identifiable {
    var path: String
    var views: Double
    var users: Double
    var engagementSeconds: Double
    var id: String { path }
}

struct NamedCount: Codable, Hashable, Identifiable {
    var name: String
    var users: Double = 0
    var sessions: Double? = nil
    var id: String { name }
}

struct RegionStat: Codable, Hashable, Identifiable {
    var country: String
    var name: String
    var users: Double
    var id: String { country + "/" + name }
}

struct SourceStat: Codable, Hashable, Identifiable {
    var source: String
    var medium: String
    var sessions: Double
    var users: Double
    var engagedSessions: Double
    var id: String { source + "/" + medium }
}

struct EventStat: Codable, Hashable, Identifiable {
    var name: String
    var count: Double
    var users: Double
    var id: String { name }
}

struct LandingStat: Codable, Hashable, Identifiable {
    var path: String
    var sessions: Double
    var engagedSessions: Double
    var id: String { path }
}

struct Overview: Codable {
    var ok: Bool
    var gaConfigured: Bool?
    var range: RangeInfo?
    var generatedAt: String?
    var totals: TotalsPair?
    var series: [SeriesPoint]?
    var pages: [PageStat]?
    var countries: [NamedCount]?
    var regions: [RegionStat]?
    var sources: [SourceStat]?
    var devices: [NamedCount]?
    var events: [EventStat]?
    var landings: [LandingStat]?
    var audience: [NamedCount]?
    var warnings: [String]?
}

// MARK: - One page (/analytics/app/page)

struct PageTotals: Codable, Hashable {
    var views: Double
    var users: Double
    var engagementSeconds: Double
}

struct PageDetail: Codable {
    struct Point: Codable, Hashable, Identifiable {
        var date: String
        var views: Double
        var users: Double
        var id: String { date }
    }
    struct Named: Codable, Hashable, Identifiable {
        var name: String
        var users: Double?
        var views: Double?
        var id: String { name }
    }
    var ok: Bool
    var gaConfigured: Bool?
    var range: RangeInfo?
    var totals: Pair?
    var series: [Point]?
    var countries: [Named]?
    var sources: [Named]?
    var warnings: [String]?
    struct Pair: Codable { var current: PageTotals; var previous: PageTotals }
}

// MARK: - Live (/analytics/app/live)

struct LiveSnapshot: Codable {
    struct GA: Codable {
        struct Minute: Codable, Hashable, Identifiable { var minutesAgo: Int; var users: Double; var id: Int { minutesAgo } }
        struct Page: Codable, Hashable, Identifiable { var title: String; var users: Double; var views: Double; var id: String { title } }
        var activeUsers: Double?
        var minutes: [Minute]
        var pages: [Page]
        var countries: [NamedCount]
        var devices: [NamedCount]
    }
    var ok: Bool
    var generatedAt: String
    var windowMinutes: Int
    var ga: GA?
    var sessions: [VisitSession]
    var warnings: [String]
}

// MARK: - First-party sessions (/analytics/explorer/data and live)

struct VisitSession: Codable, Hashable, Identifiable {
    struct Classification: Codable, Hashable {
        struct Evidence: Codable, Hashable { var weight: Double; var code: String; var text: String }
        var category: String
        var label: String
        var confidence: String?
        var summary: String
        var evidence: [Evidence]?
    }
    struct TimelineItem: Codable, Hashable {
        var time: String
        var kind: String
        var text: String
        var detail: String?
        var sinceStart: Double?
        var `repeat`: Int?
    }
    struct PageTime: Codable, Hashable { var page: String; var ms: Double }

    var id: String
    var shortId: String?
    var startedAt: Double
    var lastAt: Double
    var elapsedMs: Double?
    var foregroundMs: Double?
    var activeMs: Double?
    var pageCount: Int?
    var landing: String?
    var landingPath: String?
    var exit: String?
    var referrer: String?
    var campaign: String?
    var device: String?
    var browser: String?
    var os: String?
    var network: String?
    var country: String?
    var projectTitles: [String]?
    var actions: [String]?
    var actionCount: Int?
    var engagement: String?
    var timeToFirstInputMs: Double?
    var activeByPage: [PageTime]?
    var path: [String]?
    var classification: Classification
    var timeline: [TimelineItem]?
    var narrative: String?

    var started: Date { Date(timeIntervalSince1970: startedAt / 1000) }
    var last: Date { Date(timeIntervalSince1970: lastAt / 1000) }
    var trafficKind: TrafficKind { TrafficKind(category: classification.category) }
}

enum TrafficKind: String, CaseIterable, Identifiable {
    case people, uncertain, automated, internalTest
    var id: String { rawValue }

    init(category: String) {
        switch category {
        case "likely_human": self = .people
        case "likely_automated", "known_automated": self = .automated
        case "known_internal": self = .internalTest
        default: self = .uncertain
        }
    }

    var title: String {
        switch self {
        case .people: "Likely people"
        case .uncertain: "Uncertain"
        case .automated: "Automated"
        case .internalTest: "Internal tests"
        }
    }
}

struct ExplorerData: Codable {
    struct Summary: Codable {
        struct Label: Codable, Hashable { var label: String; var count: Int }
        struct Action: Codable, Hashable { var label: String; var events: Int; var sessions: Int; var humanSessions: Int? }
        var total: Int
        var counts: [String: Int]?
        var engagement: [Label]?
        var sustainedHuman: Int?
        var multiPage: Int?
        var actionSessions: Int?
        var actions: [Action]?
        var medianActiveMsPeople: Double?
        var landings: [Label]?
        var exits: [Label]?
    }
    struct Flow: Codable, Hashable { var flow: String; var count: Int }
    var ok: Bool
    var truncated: Bool?
    var timeZone: String?
    var summary: Summary
    var flows: [Flow]?
    var sessions: [VisitSession]
}

// MARK: - Releases (/analytics/app/releases)

struct ReleaseHistory: Codable {
    struct Run: Codable, Hashable, Identifiable {
        var id: Int
        var title: String
        var sha: String
        var status: String?
        var conclusion: String?
        var startedAt: String?
        var updatedAt: String?
        var url: String?
    }
    struct Deployed: Codable, Hashable { var commitSha: String?; var builtAt: String? }
    var ok: Bool
    var deployed: Deployed?
    var runs: [Run]
    var warnings: [String]?
    /// Set when the API served its saved copy because GitHub refused the request.
    var staleSince: String?
}

// MARK: - Public content manifests (zacharysturman.com)

struct WorkLog: Codable, Hashable, Identifiable {
    var id: String
    var title: String?
    var entry: String?
    var date: String?
    var whatHappened: String?
    var durationMinutes: Double?
    var sessionType: [String]?
}

struct ProjectItem: Codable, Hashable, Identifiable {
    var id: String
    var slug: String
    var href: String?
    var title: String
    var oneLiner: String?
    var status: String?
    var phase: String?
    var category: String?
    var createdAt: String?
    var updatedAt: String?
    var workLogs: [WorkLog]?
}

struct ArticleItem: Codable, Hashable, Identifiable {
    var slug: String
    var title: String
    var oneLiner: String?
    var href: String?
    var publishedAt: String?
    var updatedAt: String?
    var series: String?
    var id: String { slug }
}

struct DeploymentMarker: Codable, Hashable {
    var commitSha: String?
    var builtAt: String?
}
