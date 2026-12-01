import SwiftUI

enum VisitorFilter: String, CaseIterable, Identifiable {
    case all, people, uncertain, automated
    var id: String { rawValue }
    var title: String {
        switch self {
        case .all: "All"
        case .people: "People"
        case .uncertain: "Uncertain"
        case .automated: "Automated"
        }
    }
    func matches(_ s: VisitSession) -> Bool {
        switch self {
        case .all: s.trafficKind != .internalTest
        case .people: s.trafficKind == .people
        case .uncertain: s.trafficKind == .uncertain
        case .automated: s.trafficKind == .automated
        }
    }
}

struct VisitorsView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("visitors.range") private var preset: RangePreset = .today
    @State private var filter: VisitorFilter = .all
    @State private var onlyActions = false
    @State private var state: Loadable<ExplorerData> = .idle
    @State private var loadedRange: DayRange?

    private var range: DayRange { .preset(preset) }

    var body: some View {
        NavigationStack {
            Group {
                if let data = state.value {
                    content(data)
                } else if let error = state.error {
                    ErrorState(message: error) { await load() }
                } else {
                    ProgressView("Loading sessions…").frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .navigationTitle("Visitors")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SettingsButton() }
                ToolbarItem(placement: .topBarTrailing) { RangeMenu(selection: $preset, options: RangePreset.sessionPresets) }
            }
            .refreshable { await load() }
            .task(id: preset) {
                if !RangePreset.sessionPresets.contains(preset) { preset = .today }
                await load()
            }
        }
    }

    private func load() async {
        let requested = range
        state = .loading(previous: state.value)
        do {
            let data = try await model.fetch { try await $0.sessions(requested) }
            guard requested == range else { return }
            loadedRange = requested
            state = .loaded(data, at: .now)
        } catch is CancellationError {
            state = state.settled
        } catch {
            state = .failed(error.localizedDescription, previous: state.value)
        }
    }

    @ViewBuilder
    private func content(_ data: ExplorerData) -> some View {
        let all = data.sessions.filter { $0.trafficKind != .internalTest }
        let counts = Dictionary(grouping: all, by: \.trafficKind).mapValues(\.count)
        let shown = all.filter { filter.matches($0) && (!onlyActions || ($0.actionCount ?? 0) > 0) }.sorted { $0.startedAt > $1.startedAt }
        List {
            RefreshFailedBanner(message: state.error)
            if state.isLoading, loadedRange != range { PeriodLoadingRow(loading: preset.title.lowercased(), showing: loadedRange?.label) }
            Section {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                    StatTile(title: "Sessions", value: "\(all.count)", caption: (loadedRange ?? range).label)
                    StatTile(title: "Likely people", value: "\(counts[.people] ?? 0)", caption: "\(counts[.uncertain] ?? 0) uncertain · \(counts[.automated] ?? 0) automated")
                    StatTile(title: "Took an action", value: "\(data.summary.actionSessions ?? 0)", caption: "opened a link, download or demo")
                    StatTile(title: "Median active (people)", value: Format.duration(ms: data.summary.medianActiveMsPeople), caption: "\(data.summary.sustainedHuman ?? 0) stayed engaged")
                }
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            } footer: {
                if (loadedRange ?? range).start < sessionStreamStart {
                    Text("The session stream started on November 23, 2026 and keeps 30 days. Use Traffic for older history.")
                }
            }

            if let actions = data.summary.actions, !actions.isEmpty {
                let maxAction = Double(actions.map(\.sessions).max() ?? 0)
                RankedSection(title: "What visitors did", items: actions.map { IdentifiedAction(action: $0) }) { item in
                    RankedRow(title: item.action.label, value: Double(item.action.sessions), maxValue: maxAction,
                              valueText: "\(item.action.sessions) · \(item.action.humanSessions ?? 0) people")
                }
            }

            if let landings = data.summary.landings, !landings.isEmpty {
                let maxLanding = Double(landings.map(\.count).max() ?? 0)
                RankedSection(title: "Where sessions started", items: landings.map { IdentifiedLabel(label: $0) }) { item in
                    RankedRow(title: item.label.label, value: Double(item.label.count), maxValue: maxLanding)
                }
            }

            Section {
                Picker("Show", selection: $filter) {
                    ForEach(VisitorFilter.allCases) { Text($0.title).tag($0) }
                }
                .pickerStyle(.segmented)
                Toggle("Only sessions with an action", isOn: $onlyActions)
                if shown.isEmpty {
                    Text("No matching sessions.").foregroundStyle(.secondary)
                }
                ForEach(shown) { session in
                    NavigationLink { SessionDetailView(session: session) } label: { SessionRow(session: session) }
                }
            } header: {
                Text("Sessions (\(shown.count))")
            } footer: {
                VStack(alignment: .leading, spacing: 4) {
                    if data.truncated == true { Text("Showing the first 3,000 sessions in this period.") }
                    Text("Classification uses behavior (input, timing, page pace) and never location or device alone. Internal QA runs are hidden.")
                    UpdatedFooter(date: state.loadedAt)
                }
            }
        }
        .listStyle(.insetGrouped)
    }
}

private struct IdentifiedAction: Identifiable {
    var action: ExplorerData.Summary.Action
    var id: String { action.label }
}

private struct IdentifiedLabel: Identifiable {
    var label: ExplorerData.Summary.Label
    var id: String { label.label }
}

struct SessionRow: View {
    var session: VisitSession
    var live = false

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(session.landing ?? "Unknown page").font(.body.weight(.medium)).lineLimit(1)
                Spacer()
                Text(live ? Format.relative(session.last) : Format.time(session.started))
                    .font(.caption).foregroundStyle(.secondary).monospacedDigit()
            }
            HStack(spacing: 6) {
                TrafficBadge(kind: session.trafficKind)
                Text(details).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            }
            if let actions = session.actions, let first = actions.first {
                Label(actions.count > 1 ? "\(first) +\(actions.count - 1)" : first, systemImage: "hand.tap")
                    .font(.caption).foregroundStyle(.tint).lineLimit(1)
            }
        }
        .padding(.vertical, 2)
    }

    private var details: String {
        var parts: [String] = []
        if let pages = session.pageCount { parts.append(pages == 1 ? "1 page" : "\(pages) pages") }
        parts.append(Format.duration(ms: session.activeMs) + " active")
        if let country = session.country { parts.append(Format.flag(country) + " " + country) }
        if let device = session.device { parts.append(device) }
        return parts.joined(separator: " · ")
    }
}

struct SessionDetailView: View {
    var session: VisitSession

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 8) {
                    TrafficBadge(kind: session.trafficKind)
                    if let narrative = session.narrative { Text(narrative) }
                }
                .padding(.vertical, 4)
            }
            Section("Visit") {
                LabeledContent("Started", value: session.started.formatted(date: .abbreviated, time: .shortened))
                LabeledContent("Last activity", value: Format.time(session.last))
                LabeledContent("Active time", value: Format.duration(ms: session.activeMs))
                LabeledContent("Time on screen", value: Format.duration(ms: session.foregroundMs))
                if let pages = session.pageCount { LabeledContent("Pages", value: "\(pages)") }
                if let first = session.timeToFirstInputMs { LabeledContent("First interaction", value: "after " + Format.duration(ms: first)) }
                LabeledContent("Came from", value: session.referrer ?? "—")
                if let campaign = session.campaign { LabeledContent("Campaign", value: campaign) }
            }
            Section("Device") {
                LabeledContent("Location", value: session.country.map { "\(Format.flag($0)) \(Format.countryName($0))" } ?? "—")
                LabeledContent("Device", value: [session.device, session.os, session.browser].compactMap { $0 }.joined(separator: " · "))
                LabeledContent("Network", value: session.network == "datacenter" ? "Hosting / cloud" : "Consumer or unknown")
            }
            if let pages = session.activeByPage, !pages.isEmpty {
                let maxMs = pages.map(\.ms).max() ?? 0
                Section("Active time by page") {
                    ForEach(pages, id: \.page) { p in
                        RankedRow(title: p.page, value: p.ms, maxValue: maxMs, valueText: Format.duration(ms: p.ms))
                    }
                }
            }
            if let timeline = session.timeline, !timeline.isEmpty {
                Section("Timeline") {
                    ForEach(Array(timeline.enumerated()), id: \.offset) { _, item in
                        HStack(alignment: .top, spacing: 10) {
                            Image(systemName: symbol(item.kind)).foregroundStyle(.tint).frame(width: 20)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.text + ((item.repeat ?? 1) > 1 ? " ×\(item.repeat!)" : ""))
                                if let detail = item.detail { Text(detail).font(.caption).foregroundStyle(.secondary) }
                            }
                            Spacer()
                            Text(item.time).font(.caption).monospacedDigit().foregroundStyle(.secondary)
                        }
                    }
                }
            }
            Section {
                Text(session.classification.summary).font(.subheadline)
                ForEach(session.classification.evidence ?? [], id: \.self) { e in
                    HStack(alignment: .top) {
                        Text(e.weight > 0 ? "+\(Int(e.weight))" : "\(Int(e.weight))")
                            .font(.caption.monospacedDigit().weight(.semibold))
                            .foregroundStyle(e.weight > 0 ? .orange : .green)
                            .frame(width: 28, alignment: .leading)
                        Text(e.text).font(.caption)
                    }
                }
            } header: {
                Text("Why this classification")
            } footer: {
                Text("Positive weights point to automation, negative to a person.")
            }
        }
        .navigationTitle("Session \(session.shortId ?? String(session.id.prefix(8)))")
        .navigationBarTitleDisplayMode(.inline)
    }

    private func symbol(_ kind: String) -> String {
        switch kind {
        case "navigation": "arrow.right.circle"
        case "action": "hand.tap.fill"
        case "attention": "eye"
        case "engagement": "sparkles"
        case "end": "stop.circle"
        default: "circle"
        }
    }
}
