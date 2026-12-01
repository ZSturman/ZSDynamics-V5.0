import SwiftUI
import Charts

enum ContentMode: String, CaseIterable, Identifiable {
    case library, timeline
    var id: String { rawValue }
    var title: String { self == .library ? "Library" : "Timeline" }
}

enum ContentSort: String, CaseIterable, Identifiable {
    case updated, mostViewed, leastViewed, title
    var id: String { rawValue }
    var title: String {
        switch self {
        case .updated: "Recently updated"
        case .mostViewed: "Most viewed"
        case .leastViewed: "Least viewed"
        case .title: "Title"
        }
    }
}

struct ContentLibraryView: View {
    @Environment(AppModel.self) private var model
    @State private var mode: ContentMode = .library
    @AppStorage("content.range") private var preset: RangePreset = .last30
    @AppStorage("content.sort") private var sort: ContentSort = .updated
    @State private var kindFilter: ContentEntry.Kind?
    @State private var search = ""
    @State private var eventFilter: PublishingEvent.Filter = .all
    @State private var views: Loadable<Overview> = .idle

    private var range: DayRange { .preset(preset) }

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Picker("View", selection: $mode) {
                        ForEach(ContentMode.allCases) { Text($0.title).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                    .listRowInsets(EdgeInsets())
                }
                if let error = model.catalogState.error, model.catalog.entries.isEmpty {
                    Section { Label(error, systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
                }
                if mode == .library { RefreshFailedBanner(message: views.value == nil ? nil : views.error) }
                switch mode {
                case .library: library
                case .timeline: timeline
                }
            }
            .listStyle(.insetGrouped)
            .navigationTitle("Content")
            .searchable(text: $search, prompt: "Search titles")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SettingsButton() }
                ToolbarItem(placement: .topBarTrailing) {
                    if mode == .library { RangeMenu(selection: $preset) }
                }
            }
            .refreshable {
                await model.loadCatalog(force: true)
                if mode == .library { await loadViews() } else { await model.loadReleases(force: true) }
            }
            .task(id: preset) { await loadViews() }
            .task(id: mode) { if mode == .timeline { await model.loadReleases() } }
        }
    }

    private func loadViews() async {
        let requested = range
        views = .loading(previous: views.value)
        do {
            let overview = try await model.fetch { try await $0.overview(requested) }
            guard requested == range else { return }
            views = .loaded(overview, at: .now)
        } catch is CancellationError {
            views = views.settled
        } catch {
            views = .failed(error.localizedDescription, previous: views.value)
        }
    }

    // MARK: Library

    @ViewBuilder
    private var library: some View {
        let byPath = ContentCatalog.viewsByPath(views.value?.pages ?? [])
        let haveViews = views.value?.gaConfigured == true
        let entries = model.catalog.entries
            .filter { kindFilter == nil || $0.kind == kindFilter }
            .filter { search.isEmpty || $0.title.localizedCaseInsensitiveContains(search) }
            .sorted { a, b in
                let va = byPath[a.path]?.views ?? 0, vb = byPath[b.path]?.views ?? 0
                switch sort {
                case .updated: return (a.updated ?? "", a.title) > (b.updated ?? "", b.title)
                case .mostViewed: return va != vb ? va > vb : a.title < b.title
                case .leastViewed: return va != vb ? va < vb : a.title < b.title
                case .title: return a.title.localizedCompare(b.title) == .orderedAscending
                }
            }
        let totalViews = model.catalog.entries.filter { kindFilter == nil || $0.kind == kindFilter }.reduce(0) { $0 + (byPath[$1.path]?.views ?? 0) }
        let unseen = model.catalog.entries.filter { (kindFilter == nil || $0.kind == kindFilter) && (byPath[$0.path]?.views ?? 0) == 0 }.count

        Section {
            Picker("Type", selection: $kindFilter) {
                Text("All").tag(ContentEntry.Kind?.none)
                ForEach(ContentEntry.Kind.allCases) { Text($0.plural).tag(Optional($0)) }
            }
            .pickerStyle(.segmented)
            Picker("Sort", selection: $sort) {
                ForEach(ContentSort.allCases) { Text($0.title).tag($0) }
            }
        } footer: {
            let shown = DayRange(views.value?.range)
            if views.isLoading && (!haveViews || shown != range) {
                Text("Loading views for \(preset.title.lowercased())…")
            } else if haveViews {
                Text("\(Format.exact(totalViews)) views across these pages in \((shown ?? range).label). \(unseen) had no views.")
            } else if let error = views.error {
                Text("Views unavailable: \(error)")
            }
        }

        Section {
            if entries.isEmpty {
                if model.catalogState.isLoading { ProgressView() } else { Text("Nothing matches.").foregroundStyle(.secondary) }
            }
            ForEach(entries) { entry in
                NavigationLink { ContentDetailView(entry: entry) } label: {
                    ContentRow(entry: entry, stats: byPath[entry.path], showViews: haveViews)
                }
            }
        } header: {
            Text("\(entries.count) items")
        } footer: {
            Text("Views are GA4 page views of each item's page in the selected period.")
        }
    }

    // MARK: Timeline

    @ViewBuilder
    private var timeline: some View {
        let events = model.catalog.timeline(releases: model.releases.value?.runs ?? [])
            .filter { eventFilter.includes($0.kind) }
            .filter { search.isEmpty || $0.title.localizedCaseInsensitiveContains(search) || ($0.detail ?? "").localizedCaseInsensitiveContains(search) }
        let byDay = Dictionary(grouping: events.prefix(400), by: \.day)
        let days = byDay.keys.sorted(by: >)

        Section {
            Picker("Show", selection: $eventFilter) {
                ForEach(PublishingEvent.Filter.allCases) { Text($0.title).tag($0) }
            }
            .pickerStyle(.segmented)
            if let deployed = model.releases.value?.deployed, let built = Format.iso(deployed.builtAt) {
                LabeledContent("Live build", value: "\(String((deployed.commitSha ?? "").prefix(7))) · \(built.formatted(date: .abbreviated, time: .shortened))")
            }
        } footer: {
            if let error = model.releases.error {
                Text("Release history unavailable: \(error)")
            } else if let warnings = model.releases.value?.warnings, !warnings.isEmpty {
                Text(warnings.joined(separator: " "))
            }
        }

        if events.isEmpty {
            Section { Text(model.releases.isLoading || model.catalogState.isLoading ? "Loading…" : "No records.").foregroundStyle(.secondary) }
        }
        ForEach(days, id: \.self) { day in
            Section(Format.shortDay(day)) {
                ForEach(byDay[day] ?? []) { event in
                    timelineRow(event)
                }
            }
        }
    }

    @ViewBuilder
    private func timelineRow(_ event: PublishingEvent) -> some View {
        let row = HStack(alignment: .top, spacing: 10) {
            Image(systemName: event.kind.symbol).foregroundStyle(color(event.kind)).frame(width: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(event.title).lineLimit(2)
                HStack(spacing: 4) {
                    Text(event.kind.title)
                    if let time = event.time { Text("· \(Format.time(time))") }
                    if let detail = event.detail, event.kind == .workLog || event.kind == .release { Text("· \(detail)").lineLimit(1) }
                }
                .font(.caption)
                .foregroundStyle(.secondary)
            }
        }
        if let path = event.contentPath, let entry = model.catalog.entry(forPath: path) {
            NavigationLink { ContentDetailView(entry: entry) } label: { row }
        } else if let url = event.url {
            Link(destination: url) { row }.foregroundStyle(.primary)
        } else {
            row
        }
    }

    private func color(_ kind: PublishingEvent.Kind) -> Color {
        switch kind {
        case .release: .blue
        case .projectCreated, .articlePublished: .green
        case .projectUpdated, .articleUpdated: .teal
        case .workLog: .orange
        }
    }
}

struct ContentRow: View {
    var entry: ContentEntry
    var stats: (views: Double, users: Double)?
    var showViews: Bool

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: entry.kind.symbol).foregroundStyle(.tint).frame(width: 22)
            VStack(alignment: .leading, spacing: 2) {
                Text(entry.title).lineLimit(1)
                Text("Updated \(Format.shortDay(entry.updated))").font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            if showViews {
                VStack(alignment: .trailing, spacing: 0) {
                    Text(Format.exact(stats?.views ?? 0)).monospacedDigit().font(.body.weight(.medium))
                        .foregroundStyle((stats?.views ?? 0) == 0 ? .secondary : .primary)
                    Text("views").font(.caption2).foregroundStyle(.secondary)
                }
            }
        }
        .accessibilityElement(children: .combine)
    }
}

struct ContentDetailView: View {
    @Environment(AppModel.self) private var model
    var entry: ContentEntry
    @State private var preset: RangePreset = .last90
    @State private var state: Loadable<PageDetail> = .idle

    private var range: DayRange { .preset(preset) }

    var body: some View {
        List {
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Label(entry.kind.title, systemImage: entry.kind.symbol).font(.caption).foregroundStyle(.secondary)
                    Text(entry.title).font(.title3.weight(.semibold))
                    if let subtitle = entry.subtitle, !subtitle.isEmpty { Text(subtitle).foregroundStyle(.secondary) }
                }
                .padding(.vertical, 4)
                LabeledContent(entry.kind == .project ? "Added" : "Published", value: Format.shortDay(entry.created))
                LabeledContent("Last updated", value: Format.shortDay(entry.updated))
                if let status = entry.status { LabeledContent(entry.kind == .project ? "Status" : "Series", value: status) }
                Link(destination: entry.url) { Label("Open on site", systemImage: "safari") }
            }

            Section {
                if let detail = state.value, let totals = detail.totals {
                    HStack(spacing: 12) {
                        StatTile(title: "Views", value: Format.exact(totals.current.views), change: Format.change(totals.current.views, totals.previous.views), was: Format.exact(totals.previous.views))
                        StatTile(title: "Users", value: Format.exact(totals.current.users), change: Format.change(totals.current.users, totals.previous.users), was: Format.exact(totals.previous.users))
                    }
                    .listRowInsets(EdgeInsets())
                    .listRowBackground(Color.clear)
                    if let series = detail.series, series.contains(where: { $0.views > 0 }) {
                        Chart(series) { p in
                            BarMark(x: .value("Day", ReportingCalendar.day(p.date) ?? .now, unit: .day), y: .value("Views", p.views))
                                .foregroundStyle(Color.accentColor.gradient)
                            if let updated = entry.lastChanged, updated >= range.start {
                                RuleMark(x: .value("Updated", updated, unit: .day))
                                    .foregroundStyle(.orange)
                                    .annotation(position: .top, alignment: .leading) { Text("updated").font(.caption2).foregroundStyle(.orange) }
                            }
                        }
                        .chartYAxis { AxisMarks(position: .leading) }
                        .frame(height: 160)
                    } else {
                        Text("No views in this period.").foregroundStyle(.secondary)
                    }
                    if totals.current.users > 0 {
                        LabeledContent("Engaged time / user", value: Format.duration(seconds: totals.current.engagementSeconds / totals.current.users))
                    }
                } else if let error = state.error {
                    Label(error, systemImage: "exclamationmark.triangle").foregroundStyle(.orange)
                } else if state.value?.gaConfigured == false {
                    Text("GA4 isn't configured on the API yet.").foregroundStyle(.secondary)
                } else {
                    ProgressView()
                }
            } header: {
                HStack {
                    Text("Visits · \((DayRange(state.value?.range) ?? range).label)")
                    Spacer()
                    Menu(preset.title) {
                        Picker("Period", selection: $preset) { ForEach(RangePreset.allCases) { Text($0.title).tag($0) } }
                    }
                    .font(.caption)
                    .textCase(nil)
                }
            } footer: {
                if state.isLoading, DayRange(state.value?.range) != range {
                    Text("Loading \(preset.title.lowercased())…")
                } else if state.value?.totals != nil {
                    Text("Change compares with the previous \((DayRange(state.value?.range) ?? range).dayCount) days.")
                }
            }

            if let detail = state.value {
                if let sources = detail.sources, !sources.isEmpty {
                    Section("Came from") {
                        ForEach(sources) { s in LabeledContent(s.name == "(direct)" ? "Direct / unknown" : s.name, value: "\(Format.units(s.views ?? 0, "view"))") }
                    }
                }
                if let countries = detail.countries, !countries.isEmpty {
                    Section("Countries") {
                        ForEach(countries) { c in LabeledContent(c.name, value: "\(Format.units(c.users ?? 0, "user"))") }
                    }
                }
                WarningBanner(messages: detail.warnings ?? [])
            }

            if !entry.workLogs.isEmpty {
                Section("Work logs (\(entry.workLogs.count))") {
                    ForEach(entry.workLogs.prefix(30)) { log in
                        VStack(alignment: .leading, spacing: 2) {
                            HStack {
                                Text(log.title ?? log.entry ?? "Work session").lineLimit(2)
                                Spacer()
                                Text(Format.shortDay(log.date)).font(.caption).foregroundStyle(.secondary)
                            }
                            if let what = log.whatHappened, !what.isEmpty {
                                Text(what).font(.caption).foregroundStyle(.secondary).lineLimit(3)
                            }
                            if let minutes = log.durationMinutes, minutes > 0 {
                                Text(Format.duration(seconds: minutes * 60)).font(.caption2).foregroundStyle(.tertiary)
                            }
                        }
                    }
                }
            }
        }
        .navigationTitle(entry.title)
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: preset) { await load() }
    }

    private func load() async {
        let requested = range
        state = .loading(previous: state.value)
        do {
            let detail = try await model.fetch { try await $0.page(entry.path, range: requested) }
            guard requested == range else { return }
            state = .loaded(detail, at: .now)
        } catch is CancellationError {
            state = state.settled
        } catch {
            state = .failed(error.localizedDescription, previous: nil)
        }
    }
}
