import Foundation

/// Reporting days follow the GA4 property and the daily email: Pacific time.
enum ReportingCalendar {
    static let timeZone = TimeZone(identifier: "America/Los_Angeles")!

    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        return calendar
    }

    static let dayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = timeZone
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    static func day(_ string: String) -> Date? { dayFormatter.date(from: String(string.prefix(10))) }
    static func string(_ date: Date) -> String { dayFormatter.string(from: date) }
}

/// The first day the first-party session stream recorded (Nov 23, 2026, 3:56 p.m. Pacific).
let sessionStreamStart = ReportingCalendar.day("2026-11-23")!

enum RangePreset: String, CaseIterable, Identifiable, Codable {
    case today, yesterday, last7, last30, last90, last365

    var id: String { rawValue }

    var title: String {
        switch self {
        case .today: "Today"
        case .yesterday: "Yesterday"
        case .last7: "7 days"
        case .last30: "30 days"
        case .last90: "90 days"
        case .last365: "12 months"
        }
    }

    /// The first-party session stream keeps 30 days and the explorer serves up to 32 days per request.
    static let sessionPresets: [RangePreset] = [.today, .yesterday, .last7, .last30]
}

/// An inclusive range of reporting days.
struct DayRange: Hashable {
    var start: Date
    var end: Date

    /// The range a response actually covers, so labels never describe data that hasn't arrived yet.
    init?(_ info: RangeInfo?) {
        guard let info, let start = ReportingCalendar.day(info.start), let end = ReportingCalendar.day(info.end) else { return nil }
        self.init(start: start, end: end)
    }

    init(start: Date, end: Date) {
        self.start = start
        self.end = end
    }

    var startString: String { ReportingCalendar.string(start) }
    var endString: String { ReportingCalendar.string(end) }

    var dayCount: Int {
        (ReportingCalendar.calendar.dateComponents([.day], from: start, to: end).day ?? 0) + 1
    }

    var includesToday: Bool { endString == ReportingCalendar.string(.now) }

    /// Ranges of several days end today, so they include the partial current day.
    static func preset(_ preset: RangePreset, now: Date = .now) -> DayRange {
        let calendar = ReportingCalendar.calendar
        let today = calendar.startOfDay(for: now)
        func back(_ days: Int) -> Date { calendar.date(byAdding: .day, value: -days, to: today)! }
        switch preset {
        case .today: return DayRange(start: today, end: today)
        case .yesterday: return DayRange(start: back(1), end: back(1))
        case .last7: return DayRange(start: back(6), end: today)
        case .last30: return DayRange(start: back(29), end: today)
        case .last90: return DayRange(start: back(89), end: today)
        case .last365: return DayRange(start: back(364), end: today)
        }
    }

    var label: String {
        let formatter = DateFormatter()
        formatter.timeZone = ReportingCalendar.timeZone
        formatter.setLocalizedDateFormatFromTemplate("MMM d")
        if start == end { return formatter.string(from: start) }
        return "\(formatter.string(from: start)) – \(formatter.string(from: end))"
    }
}

// MARK: - Formatting

enum Format {
    static func count(_ value: Double) -> String {
        value.formatted(.number.notation(.compactName).precision(.fractionLength(0...1)))
    }

    static func exact(_ value: Double) -> String {
        Int(value.rounded()).formatted()
    }

    /// "1 user", "2 users", "1,204 views".
    static func units(_ value: Double, _ singular: String) -> String {
        let n = Int(value.rounded())
        return "\(n.formatted()) \(n == 1 ? singular : singular + "s")"
    }

    static func percent(_ value: Double) -> String {
        value.formatted(.percent.precision(.fractionLength(0)))
    }

    static func duration(seconds: Double) -> String {
        let total = Int(seconds.rounded())
        if total < 60 { return "\(total)s" }
        let minutes = total / 60, secs = total % 60
        if minutes < 60 { return secs == 0 ? "\(minutes)m" : "\(minutes)m \(secs)s" }
        return "\(minutes / 60)h \(minutes % 60)m"
    }

    static func duration(ms: Double?) -> String { duration(seconds: (ms ?? 0) / 1000) }

    /// Percentage change; nil when there is no meaningful baseline.
    static func change(_ current: Double, _ previous: Double) -> Double? {
        guard previous > 0 else { return nil }
        return (current - previous) / previous
    }

    static func shortDay(_ string: String?) -> String {
        guard let string, let date = ReportingCalendar.day(string) else { return "—" }
        return date.formatted(.dateTime.month(.abbreviated).day().year())
    }

    static func time(_ date: Date) -> String {
        date.formatted(.dateTime.hour().minute())
    }

    static func relative(_ date: Date) -> String {
        date.formatted(.relative(presentation: .named, unitsStyle: .abbreviated))
    }

    static func iso(_ string: String?) -> Date? {
        guard let string else { return nil }
        let withFraction = ISO8601DateFormatter()
        withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return withFraction.date(from: string) ?? ISO8601DateFormatter().date(from: string)
    }

    static func countryName(_ code: String) -> String {
        if code.count == 2, let name = Locale.current.localizedString(forRegionCode: code) { return name }
        return code.isEmpty ? "(not set)" : code
    }

    static func flag(_ code: String) -> String {
        guard code.count == 2 else { return "" }
        return code.uppercased().unicodeScalars.compactMap { UnicodeScalar(127397 + $0.value) }.map(String.init).joined()
    }
}
