import Charts
import SwiftUI
import WidgetKit

@main
struct SiteAnalyticsWidgets: WidgetBundle {
    var body: some Widget {
        TrafficWidget()
        LiveWidget()
    }
}

// MARK: - Traffic

struct TrafficWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: WidgetKind.traffic, intent: TrafficConfiguration.self, provider: TrafficProvider()) { entry in
            TrafficWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(WidgetLink.traffic(entry.preset))
        }
        .configurationDisplayName("Traffic")
        .description("Users, views and sessions from GA4, compared with the previous period.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct TrafficWidgetView: View {
    @Environment(\.widgetFamily) private var family
    var entry: TrafficEntry

    var body: some View {
        if let snapshot = entry.state.value {
            content(snapshot)
        } else {
            WidgetMessage(state: entry.state, title: "Traffic · \(entry.preset.title)")
        }
    }

    @ViewBuilder
    private func content(_ s: TrafficSnapshot) -> some View {
        switch family {
        case .accessoryInline:
            Text("\(value(s.current?.activeUsers)) users \(s.preset.phrase)")
        case .accessoryCircular:
            VStack(spacing: 0) {
                Text(value(s.current?.activeUsers)).font(.title3.weight(.semibold)).minimumScaleFactor(0.5)
                Text("users").font(.caption2)
            }
            .widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text("Site · \(s.preset.title)").font(.headline).widgetAccentable()
                Text("\(value(s.current?.activeUsers)) users · \(value(s.current?.screenPageViews)) views")
                if let change = change(\.activeUsers, s) {
                    Text("\(arrow(change)) \(Format.percent(abs(change))) \(s.preset.comparison)").foregroundStyle(.secondary)
                } else {
                    Text(s.rangeLabel).foregroundStyle(.secondary)
                }
            }
            .font(.caption)
        case .systemSmall:
            VStack(alignment: .leading, spacing: 6) {
                header(s)
                Spacer(minLength: 0)
                BigMetric(title: "Users", value: value(s.current?.activeUsers), change: change(\.activeUsers, s), was: was(\.activeUsers, s))
                Spacer(minLength: 0)
                HStack(spacing: 12) {
                    SmallMetric(title: "Views", value: value(s.current?.screenPageViews))
                    SmallMetric(title: "Sessions", value: value(s.current?.sessions))
                }
                footer(s)
            }
        case .systemMedium:
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 6) {
                    header(s)
                    Spacer(minLength: 0)
                    BigMetric(title: "Users", value: value(s.current?.activeUsers), change: change(\.activeUsers, s), was: was(\.activeUsers, s))
                    Spacer(minLength: 0)
                    HStack(spacing: 12) {
                        SmallMetric(title: "Views", value: value(s.current?.screenPageViews))
                        SmallMetric(title: "Sessions", value: value(s.current?.sessions))
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                VStack(alignment: .trailing, spacing: 4) {
                    UsersChart(series: s.series, highlightLast: s.preset == .today)
                    footer(s)
                }
                .frame(maxWidth: .infinity)
            }
        default:
            VStack(alignment: .leading, spacing: 10) {
                header(s)
                HStack(alignment: .top) {
                    BigMetric(title: "Users", value: value(s.current?.activeUsers), change: change(\.activeUsers, s), was: was(\.activeUsers, s))
                    BigMetric(title: "Views", value: value(s.current?.screenPageViews), change: change(\.screenPageViews, s), was: was(\.screenPageViews, s))
                    BigMetric(title: "Sessions", value: value(s.current?.sessions), change: change(\.sessions, s), was: was(\.sessions, s))
                }
                UsersChart(series: s.series, highlightLast: s.preset == .today)
                    .frame(maxHeight: 90)
                if !s.pages.isEmpty {
                    VStack(alignment: .leading, spacing: 3) {
                        Text("Top pages").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
                        ForEach(s.pages.prefix(4)) { page in
                            HStack {
                                Text(page.path).lineLimit(1).truncationMode(.middle)
                                Spacer(minLength: 8)
                                Text(Format.exact(page.views)).monospacedDigit().foregroundStyle(.secondary)
                            }
                            .font(.caption)
                        }
                    }
                }
                Spacer(minLength: 0)
                footer(s)
            }
        }
    }

    private func header(_ s: TrafficSnapshot) -> some View {
        HStack(spacing: 4) {
            Image(systemName: "chart.xyaxis.line").foregroundStyle(.tint)
            Text(family == .systemSmall ? s.preset.title : "\(s.preset.title) · \(s.rangeLabel)").lineLimit(1)
        }
        .font(.caption.weight(.semibold))
    }

    private func footer(_ s: TrafficSnapshot) -> some View {
        StatusFooter(state: entry.state, fetchedAt: s.fetchedAt, partial: s.partial)
    }

    /// "—" when GA4 failed that batch, never a misleading 0.
    private func value(_ v: Double?) -> String { v.map(Format.count) ?? "—" }

    /// Today is partial, so a percentage against all of yesterday always reads as a drop; Today shows yesterday's value instead.
    private func change(_ key: KeyPath<Totals, Double>, _ s: TrafficSnapshot) -> Double? {
        guard s.preset != .today, let current = s.current?[keyPath: key], let previous = s.previous?[keyPath: key] else { return nil }
        return Format.change(current, previous)
    }

    private func was(_ key: KeyPath<Totals, Double>, _ s: TrafficSnapshot) -> String? {
        guard let previous = s.previous?[keyPath: key] else { return nil }
        return s.preset == .today ? "Yesterday \(Format.count(previous))" : "was \(Format.count(previous))"
    }

    private func arrow(_ change: Double) -> String { abs(change) < 0.005 ? "=" : change > 0 ? "↑" : "↓" }
}

// MARK: - Live

struct LiveWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetKind.live, provider: LiveProvider()) { entry in
            LiveWidgetView(entry: entry)
                .containerBackground(.fill.tertiary, for: .widget)
                .widgetURL(WidgetLink.live)
        }
        .configurationDisplayName("Live")
        .description("People on the site in the last 30 minutes. Refreshes about every 15 minutes.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct LiveWidgetView: View {
    @Environment(\.widgetFamily) private var family
    var entry: LiveEntry

    var body: some View {
        if let snapshot = entry.state.value {
            content(snapshot)
        } else {
            WidgetMessage(state: entry.state, title: "Live")
        }
    }

    @ViewBuilder
    private func content(_ s: LiveWidgetSnapshot) -> some View {
        let active = s.activeUsers.map(Format.exact) ?? "—"
        switch family {
        case .accessoryInline:
            Text("\(active) on site now")
        case .accessoryCircular:
            VStack(spacing: 0) {
                Image(systemName: "dot.radiowaves.left.and.right").font(.caption2)
                Text(active).font(.title3.weight(.semibold)).minimumScaleFactor(0.5)
                Text("live").font(.caption2)
            }
            .widgetAccentable()
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Text("Live · \(active) active").font(.headline).widgetAccentable()
                Text(s.sessionsLine)
                Text("as of \(Format.time(s.fetchedAt))").foregroundStyle(.secondary)
            }
            .font(.caption)
        default:
            VStack(alignment: .leading, spacing: 6) {
                HStack(spacing: 4) {
                    Image(systemName: "dot.radiowaves.left.and.right").foregroundStyle(.tint)
                    Text("Live · 30 min")
                }
                .font(.caption.weight(.semibold))
                Spacer(minLength: 0)
                VStack(alignment: .leading, spacing: 0) {
                    Text(active).font(.system(size: 40, weight: .semibold, design: .rounded)).monospacedDigit().minimumScaleFactor(0.5)
                    Text(s.activeUsers == 1 ? "active user" : "active users").font(.caption).foregroundStyle(.secondary)
                }
                MinuteBars(values: s.minutes)
                    .frame(height: 22)
                Text(s.sessionsLine).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                StatusFooter(state: entry.state, fetchedAt: s.fetchedAt, partial: s.activeUsers == nil)
            }
        }
    }
}

// MARK: - Pieces

struct BigMetric: View {
    var title: String
    var value: String
    var change: Double?
    var was: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(title).font(.caption2).foregroundStyle(.secondary)
            Text(value).font(.system(.title, design: .rounded).weight(.semibold)).monospacedDigit().minimumScaleFactor(0.5).lineLimit(1)
            if let change {
                HStack(spacing: 3) {
                    ChangeBadge(change: change)
                    if let was { Text(was).font(.caption2).foregroundStyle(.secondary).lineLimit(1) }
                }
            } else if let was {
                Text(was).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            } else {
                Text("No prior data").font(.caption2).foregroundStyle(.tertiary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct SmallMetric: View {
    var title: String
    var value: String

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(value).font(.subheadline.weight(.semibold)).monospacedDigit()
            Text(title).font(.caption2).foregroundStyle(.secondary)
        }
    }
}

struct ChangeBadge: View {
    var change: Double

    var body: some View {
        let flat = abs(change) < 0.005
        HStack(spacing: 1) {
            Image(systemName: flat ? "equal" : change > 0 ? "arrow.up.right" : "arrow.down.right")
            Text(flat ? "0%" : Format.percent(abs(change)))
        }
        .font(.caption2.weight(.medium))
        .foregroundStyle(flat ? Color.secondary : change > 0 ? Color.green : Color.orange)
    }
}

/// Daily users, with today's partial bar dimmed.
struct UsersChart: View {
    var series: [SeriesPoint]
    var highlightLast: Bool

    var body: some View {
        if series.isEmpty {
            Text("No daily data").font(.caption2).foregroundStyle(.tertiary).frame(maxWidth: .infinity, maxHeight: .infinity)
        } else {
            Chart(Array(series.enumerated()), id: \.offset) { index, point in
                BarMark(x: .value("Day", ReportingCalendar.day(point.date) ?? .now, unit: .day), y: .value("Users", point.users))
                    .foregroundStyle(.tint.opacity(highlightLast && index == series.count - 1 ? 1 : 0.55))
                    .cornerRadius(2)
            }
            .chartXAxis(.hidden)
            .chartYAxis {
                AxisMarks(position: .trailing, values: .automatic(desiredCount: 2)) { _ in
                    AxisGridLine()
                    AxisValueLabel()
                }
            }
        }
    }
}

/// GA4 realtime users per minute over the last 30 minutes.
struct MinuteBars: View {
    var values: [Double]

    var body: some View {
        let peak = max(values.max() ?? 0, 1)
        HStack(alignment: .bottom, spacing: 1) {
            ForEach(Array(values.enumerated()), id: \.offset) { _, value in
                RoundedRectangle(cornerRadius: 1)
                    .fill(.tint.opacity(value > 0 ? 0.9 : 0.2))
                    .frame(maxHeight: .infinity, alignment: .bottom)
                    .scaleEffect(x: 1, y: max(value / peak, 0.08), anchor: .bottom)
            }
        }
        .accessibilityLabel("Users per minute over the last 30 minutes")
    }
}

/// When the numbers are from, and whether they are complete or held over from a failed refresh.
struct StatusFooter<Value: Codable & Hashable>: View {
    var state: WidgetState<Value>
    var fetchedAt: Date
    var partial: Bool

    var body: some View {
        Group {
            if case .stale = state {
                Label("As of \(Format.time(fetchedAt))", systemImage: "exclamationmark.arrow.circlepath").foregroundStyle(.orange)
            } else if partial {
                Label("Partial · \(Format.time(fetchedAt))", systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
            } else {
                Text("Updated \(Format.time(fetchedAt))").foregroundStyle(.secondary)
            }
        }
        .font(.caption2)
        .lineLimit(1)
        .minimumScaleFactor(0.8)
    }
}

/// Shown when there is nothing to draw: not signed in, or the first refresh failed.
struct WidgetMessage<Value: Codable & Hashable>: View {
    @Environment(\.widgetFamily) private var family
    var state: WidgetState<Value>
    var title: String

    private var text: String {
        if case .failed(let reason) = state { return reason }
        return "Open Site Analytics and sign in."
    }

    var body: some View {
        switch family {
        case .accessoryInline:
            Text(state == .signedOut ? "Sign in to Site Analytics" : "Site Analytics unavailable")
        case .accessoryCircular:
            Image(systemName: state == .signedOut ? "person.crop.circle.badge.exclamationmark" : "wifi.exclamationmark").font(.title2)
        default:
            VStack(alignment: .leading, spacing: 6) {
                Text(title).font(.caption.weight(.semibold))
                Spacer(minLength: 0)
                Image(systemName: state == .signedOut ? "person.crop.circle.badge.exclamationmark" : "wifi.exclamationmark")
                    .font(.title2).foregroundStyle(.secondary)
                Text(text).font(.caption).foregroundStyle(.secondary).lineLimit(4)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}
