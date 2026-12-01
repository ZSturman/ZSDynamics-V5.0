import SwiftUI

/// A headline number with optional change against the previous period.
struct StatTile: View {
    var title: String
    var value: String
    var change: Double? = nil
    var caption: String? = nil
    /// The previous period's value, shown beside the change so large percentages on small numbers read honestly.
    var was: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.caption)
                .foregroundStyle(.secondary)
            Text(value)
                .font(.title2.weight(.semibold))
                .monospacedDigit()
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            if let change {
                HStack(spacing: 4) {
                    ChangeLabel(change: change)
                    if let was { Text("· was \(was)").font(.caption2).foregroundStyle(.secondary) }
                }
            } else if let caption {
                Text(caption).font(.caption2).foregroundStyle(.secondary)
            } else {
                Text("No prior data").font(.caption2).foregroundStyle(.tertiary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.background.secondary, in: .rect(cornerRadius: 12))
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("tile-\(title)")
    }
}

struct ChangeLabel: View {
    var change: Double

    var body: some View {
        let flat = abs(change) < 0.005
        Label {
            Text(flat ? "No change" : Format.percent(abs(change)))
        } icon: {
            Image(systemName: flat ? "equal" : change > 0 ? "arrow.up.right" : "arrow.down.right")
        }
        .font(.caption2.weight(.medium))
        .foregroundStyle(flat ? Color.secondary : change > 0 ? Color.green : Color.orange)
        .labelStyle(.titleAndIcon)
        .accessibilityLabel(flat ? "No change from previous period" : "\(change > 0 ? "Up" : "Down") \(Format.percent(abs(change))) from previous period")
    }
}

/// One row of a ranked list, with a proportional bar behind the value.
struct RankedRow: View {
    var title: String
    var subtitle: String? = nil
    var value: Double
    var maxValue: Double
    var valueText: String? = nil
    var leading: String? = nil

    var body: some View {
        HStack(spacing: 10) {
            if let leading, !leading.isEmpty { Text(leading) }
            VStack(alignment: .leading, spacing: 4) {
                HStack(alignment: .firstTextBaseline) {
                    Text(title).lineLimit(1)
                    Spacer(minLength: 8)
                    Text(valueText ?? Format.exact(value))
                        .monospacedDigit()
                        .foregroundStyle(.secondary)
                }
                if let subtitle {
                    Text(subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                }
                GeometryReader { proxy in
                    Capsule()
                        .fill(Color.accentColor.opacity(0.35))
                        .frame(width: max(3, proxy.size.width * (maxValue > 0 ? value / maxValue : 0)))
                }
                .frame(height: 4)
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }
}

/// Shows the first few items of a ranked list with a link to the rest.
struct RankedSection<Item: Identifiable, Row: View>: View {
    var title: String
    var footer: String? = nil
    var items: [Item]
    var limit = 5
    @ViewBuilder var row: (Item) -> Row

    var body: some View {
        Section {
            if items.isEmpty {
                Text("No data for this period").foregroundStyle(.secondary)
            }
            ForEach(items.prefix(limit)) { row($0) }
            if items.count > limit {
                NavigationLink("Show all \(items.count)") {
                    List { ForEach(items) { row($0) } }
                        .navigationTitle(title)
                        .navigationBarTitleDisplayMode(.inline)
                }
            }
        } header: {
            Text(title)
        } footer: {
            if let footer { Text(footer) }
        }
    }
}

struct WarningBanner: View {
    var messages: [String]

    var body: some View {
        if !messages.isEmpty {
            Section {
                ForEach(messages, id: \.self) { message in
                    Label(message, systemImage: "exclamationmark.triangle.fill")
                        .font(.footnote)
                        .foregroundStyle(.orange)
                }
            } footer: {
                Text("Other sections are still accurate; only the listed parts are missing.")
            }
        }
    }
}

struct ErrorState: View {
    var message: String
    var retry: () async -> Void

    var body: some View {
        ContentUnavailableView {
            Label("Couldn't load", systemImage: "wifi.exclamationmark")
        } description: {
            Text(message)
        } actions: {
            Button("Try again") { Task { await retry() } }
                .buttonStyle(.borderedProminent)
        }
    }
}

struct RangeMenu: View {
    @Binding var selection: RangePreset
    var options: [RangePreset] = RangePreset.allCases

    var body: some View {
        Menu {
            Picker("Period", selection: $selection) {
                ForEach(options) { Text($0.title).tag($0) }
            }
        } label: {
            Label(selection.title, systemImage: "calendar")
                .labelStyle(.titleAndIcon)
        }
        .accessibilityLabel("Period: \(selection.title)")
    }
}

struct UpdatedFooter: View {
    var date: Date?
    var note: String? = nil
    var seconds = false

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let date {
                Text("Updated \(seconds ? date.formatted(.dateTime.hour().minute().second()) : Format.time(date))")
                    .accessibilityIdentifier("updatedAt")
            }
            if let note { Text(note) }
        }
        .font(.caption)
        .foregroundStyle(.secondary)
    }
}

extension TrafficKind {
    var color: Color {
        switch self {
        case .people: .green
        case .uncertain: .gray
        case .automated: .orange
        case .internalTest: .purple
        }
    }

    var symbol: String {
        switch self {
        case .people: "person.fill"
        case .uncertain: "questionmark.circle"
        case .automated: "cpu"
        case .internalTest: "testtube.2"
        }
    }
}

struct TrafficBadge: View {
    var kind: TrafficKind

    var body: some View {
        Label(kind.title, systemImage: kind.symbol)
            .font(.caption2.weight(.medium))
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .foregroundStyle(kind.color)
            .background(kind.color.opacity(0.12), in: .capsule)
    }
}

/// Shown above data that is still on screen after a refresh failed, so stale numbers are never silent.
struct RefreshFailedBanner: View {
    var message: String?

    var body: some View {
        if let message {
            Section {
                Label {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Couldn't refresh. Showing earlier data.").font(.subheadline.weight(.semibold))
                        Text(message).font(.caption).foregroundStyle(.secondary)
                    }
                } icon: {
                    Image(systemName: "wifi.exclamationmark").foregroundStyle(.orange)
                }
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("refreshFailed")
            }
        }
    }
}

/// Shown while a different period is loading; the numbers below still describe `showing`.
struct PeriodLoadingRow: View {
    var loading: String
    var showing: String?

    var body: some View {
        Section {
            HStack(spacing: 10) {
                ProgressView()
                VStack(alignment: .leading, spacing: 2) {
                    Text("Loading \(loading)…").font(.subheadline.weight(.semibold))
                    if let showing { Text("Showing \(showing) until it arrives.").font(.caption).foregroundStyle(.secondary) }
                }
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("periodLoading")
        }
    }
}
