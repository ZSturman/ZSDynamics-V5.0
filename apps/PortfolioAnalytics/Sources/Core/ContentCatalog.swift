import Foundation

/// A project or article as one list item.
struct ContentEntry: Hashable, Identifiable {
    enum Kind: String, CaseIterable, Identifiable {
        case project, article
        var id: String { rawValue }
        var title: String { self == .project ? "Project" : "Article" }
        var plural: String { self == .project ? "Projects" : "Articles" }
        var symbol: String { self == .project ? "square.stack.3d.up" : "doc.text" }
    }

    var kind: Kind
    var slug: String
    var title: String
    var subtitle: String?
    var path: String
    var created: String?      // project createdAt / article publishedAt
    var updated: String?      // the later of updatedAt and created
    var status: String?
    var workLogs: [WorkLog]

    var id: String { path }
    var url: URL { APIClient.siteBase.appending(path: path) }
    var lastChanged: Date? { ReportingCalendar.day(updated ?? created ?? "") }
}

/// A dated publishing record for the timeline.
struct PublishingEvent: Hashable, Identifiable {
    enum Kind: String, CaseIterable, Identifiable {
        case release, projectCreated, projectUpdated, articlePublished, articleUpdated, workLog
        var id: String { rawValue }
        var title: String {
            switch self {
            case .release: "Site release"
            case .projectCreated: "Project added"
            case .projectUpdated: "Project updated"
            case .articlePublished: "Article published"
            case .articleUpdated: "Article updated"
            case .workLog: "Work log"
            }
        }
        var symbol: String {
            switch self {
            case .release: "arrow.up.circle.fill"
            case .projectCreated: "plus.square.fill"
            case .projectUpdated: "square.and.pencil"
            case .articlePublished: "doc.richtext.fill"
            case .articleUpdated: "doc.badge.ellipsis"
            case .workLog: "hammer.fill"
            }
        }
    }

    enum Filter: String, CaseIterable, Identifiable {
        case all, releases, content, workLogs
        var id: String { rawValue }
        var title: String {
            switch self {
            case .all: "All"
            case .releases: "Releases"
            case .content: "Content"
            case .workLogs: "Work logs"
            }
        }
        func includes(_ kind: Kind) -> Bool {
            switch self {
            case .all: true
            case .releases: kind == .release
            case .content: [.projectCreated, .projectUpdated, .articlePublished, .articleUpdated].contains(kind)
            case .workLogs: kind == .workLog
            }
        }
    }

    var id: String
    var kind: Kind
    var day: String          // yyyy-MM-dd (Pacific)
    var time: Date?          // exact time when known (releases)
    var title: String
    var detail: String?
    var contentPath: String?
    var url: URL?
}

struct ContentCatalog {
    var entries: [ContentEntry] = []

    init(projects: [ProjectItem] = [], articles: [ArticleItem] = []) {
        let projectEntries = projects.map { p in
            ContentEntry(kind: .project, slug: p.slug, title: p.title, subtitle: p.oneLiner,
                         path: p.href ?? "/projects/\(p.slug)", created: p.createdAt,
                         updated: Self.later(p.updatedAt, p.createdAt), status: [p.status, p.phase].compactMap { $0 }.first,
                         workLogs: (p.workLogs ?? []).sorted { ($0.date ?? "") > ($1.date ?? "") })
        }
        let articleEntries = articles.map { a in
            ContentEntry(kind: .article, slug: a.slug, title: a.title, subtitle: a.oneLiner,
                         path: a.href ?? "/articles/\(a.slug)", created: a.publishedAt,
                         updated: Self.later(a.updatedAt, a.publishedAt), status: a.series, workLogs: [])
        }
        entries = projectEntries + articleEntries
    }

    /// Dates are yyyy-MM-dd strings, so string order is date order.
    static func later(_ a: String?, _ b: String?) -> String? {
        switch (a, b) {
        case let (a?, b?): max(a, b)
        default: a ?? b
        }
    }

    /// Normalizes a GA4 page path for matching (no query, no trailing slash).
    static func normalize(_ path: String) -> String {
        var p = String(path.split(separator: "?", maxSplits: 1).first ?? "")
        if p.count > 1, p.hasSuffix("/") { p.removeLast() }
        return p.isEmpty ? "/" : p
    }

    private static let sectionTitles: [String: String] = [
        "/": "Home", "/projects": "Projects", "/articles": "Articles", "/experience": "Experience",
        "/about": "About", "/contact": "Contact", "/work-logs": "Work logs", "/apps": "Apps", "/privacy": "Privacy", "/resume": "Résumé",
    ]

    func title(forPath raw: String) -> String {
        let path = Self.normalize(raw)
        if let entry = entries.first(where: { $0.path == path }) { return entry.title }
        if let title = Self.sectionTitles[path] { return title }
        return Self.prettify(path)
    }

    /// "/better-workspace/demo" → "Better Workspace · Demo"
    static func prettify(_ path: String) -> String {
        let parts = path.split(separator: "/").map { part in
            part.split(separator: "-").map { $0.prefix(1).uppercased() + $0.dropFirst() }.joined(separator: " ")
        }
        return parts.isEmpty ? path : parts.joined(separator: " · ")
    }

    func entry(forPath raw: String) -> ContentEntry? {
        let path = Self.normalize(raw)
        return entries.first { $0.path == path }
    }

    /// Views per content path, merging GA4 rows that differ only by a trailing slash or query.
    static func viewsByPath(_ pages: [PageStat]) -> [String: (views: Double, users: Double)] {
        var out: [String: (views: Double, users: Double)] = [:]
        for page in pages {
            let key = normalize(page.path)
            // Users from separate GA4 rows can overlap, so the merged user count is a lower bound (max), never a sum.
            let existing = out[key] ?? (0, 0)
            out[key] = (existing.views + page.views, max(existing.users, page.users))
        }
        return out
    }

    func timeline(releases: [ReleaseHistory.Run]) -> [PublishingEvent] {
        var events: [PublishingEvent] = []
        for run in releases where run.conclusion == "success" {
            guard let date = Format.iso(run.startedAt) else { continue }
            events.append(PublishingEvent(id: "release-\(run.id)", kind: .release, day: ReportingCalendar.string(date), time: date,
                                          title: run.title, detail: String(run.sha.prefix(7)), contentPath: nil, url: run.url.flatMap(URL.init(string:))))
        }
        for entry in entries {
            let created = entry.kind == .project ? PublishingEvent.Kind.projectCreated : .articlePublished
            let updated = entry.kind == .project ? PublishingEvent.Kind.projectUpdated : .articleUpdated
            if let day = entry.created {
                events.append(PublishingEvent(id: "\(entry.path)-created", kind: created, day: day, title: entry.title, detail: entry.subtitle, contentPath: entry.path, url: entry.url))
            }
            if let day = entry.updated, day != entry.created {
                events.append(PublishingEvent(id: "\(entry.path)-updated", kind: updated, day: day, title: entry.title, detail: entry.subtitle, contentPath: entry.path, url: entry.url))
            }
            for log in entry.workLogs {
                guard let day = log.date else { continue }
                events.append(PublishingEvent(id: "log-\(log.id)", kind: .workLog, day: day, title: log.title ?? log.entry ?? "Work session",
                                              detail: entry.title, contentPath: entry.path, url: nil))
            }
        }
        return events.sorted { ($0.day, $0.time ?? .distantPast) > ($1.day, $1.time ?? .distantPast) }
    }
}
