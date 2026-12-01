import SwiftUI
import Charts

enum TrafficMetric: String, CaseIterable, Identifiable {
    case users, sessions, views
    var id: String { rawValue }
    var title: String { rawValue.capitalized }
    func value(_ p: SeriesPoint) -> Double {
        switch self {
        case .users: p.users
        case .sessions: p.sessions
        case .views: p.views
        }
    }
}

struct TrafficView: View {
    @Environment(AppModel.self) private var model
    @AppStorage("traffic.range") private var preset: RangePreset = .last30
    @State private var metric: TrafficMetric = .users
    @State private var state: Loadable<Overview> = .idle

    private var range: DayRange { .preset(preset) }

    var body: some View {
        NavigationStack {
            Group {
                if let overview = state.value {
                    content(overview)
                } else if let error = state.error {
                    ErrorState(message: error) { await load() }
                } else {
                    ProgressView("Loading traffic…").frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .navigationTitle("Traffic")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SettingsButton() }
                ToolbarItem(placement: .topBarTrailing) { RangeMenu(selection: $preset) }
            }
            .refreshable { await load() }
            .task(id: preset) { await load() }
        }
    }

    private func load() async {
        let requested = range
        state = .loading(previous: state.value)
        do {
            let overview = try await model.fetch { try await $0.overview(requested) }
            guard requested == range else { return }
            state = .loaded(overview, at: .now)
        } catch is CancellationError {
            state = state.settled
        } catch {
            state = .failed(error.localizedDescription, previous: state.value)
        }
    }

    @ViewBuilder
    private func content(_ o: Overview) -> some View {
        // A failed totals report shows "—", never zeros that look like real numbers.
        let hasTotals = o.totals?.current != nil
        let current = o.totals?.current ?? Totals()
        let previous = o.totals?.previous
        let catalog = model.catalog
        List {
            RefreshFailedBanner(message: state.error)
            let shown = DayRange(o.range)
            if state.isLoading, shown != range { PeriodLoadingRow(loading: preset.title.lowercased(), showing: shown?.label) }
            Section {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 12), GridItem(.flexible(), spacing: 12)], spacing: 12) {
                    StatTile(title: "Users", value: hasTotals ? Format.count(current.activeUsers) : "—", change: !hasTotals ? nil : previous.flatMap { Format.change(current.activeUsers, $0.activeUsers) }, caption: hasTotals ? nil : "Unavailable", was: !hasTotals ? nil : previous.map { Format.count($0.activeUsers) })
                    StatTile(title: "New users", value: hasTotals ? Format.count(current.newUsers) : "—", change: !hasTotals ? nil : previous.flatMap { Format.change(current.newUsers, $0.newUsers) }, caption: hasTotals ? nil : "Unavailable", was: !hasTotals ? nil : previous.map { Format.count($0.newUsers) })
                    StatTile(title: "Sessions", value: hasTotals ? Format.count(current.sessions) : "—", change: !hasTotals ? nil : previous.flatMap { Format.change(current.sessions, $0.sessions) }, caption: hasTotals ? nil : "Unavailable", was: !hasTotals ? nil : previous.map { Format.count($0.sessions) })
                    StatTile(title: "Page views", value: hasTotals ? Format.count(current.screenPageViews) : "—", change: !hasTotals ? nil : previous.flatMap { Format.change(current.screenPageViews, $0.screenPageViews) }, caption: hasTotals ? nil : "Unavailable", was: !hasTotals ? nil : previous.map { Format.count($0.screenPageViews) })
                    StatTile(title: "Engaged sessions", value: hasTotals ? Format.percent(current.engagementRate) : "—", change: !hasTotals ? nil : previous.flatMap { Format.change(current.engagementRate, $0.engagementRate) }, caption: hasTotals ? nil : "Unavailable", was: !hasTotals ? nil : previous.map { Format.percent($0.engagementRate) })
                    StatTile(title: "Engaged time / user", value: hasTotals ? Format.duration(seconds: current.engagedSecondsPerUser) : "—", change: !hasTotals ? nil : previous.flatMap { Format.change(current.engagedSecondsPerUser, $0.engagedSecondsPerUser) }, caption: hasTotals ? nil : "Unavailable", was: !hasTotals ? nil : previous.map { Format.duration(seconds: $0.engagedSecondsPerUser) })
                }
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            } header: {
                Text((DayRange(o.range) ?? range).label)
            } footer: {
                if let r = o.range {
                    Text("Compared with \(r.prevStart == r.prevEnd ? Format.shortDay(r.prevStart) : "\(Format.shortDay(r.prevStart)) – \(Format.shortDay(r.prevEnd))").\((DayRange(r) ?? range).includesToday ? " Today is still in progress." : "")")
                }
            }

            if o.gaConfigured == false {
                WarningBanner(messages: o.warnings ?? [])
            } else {
                if let series = o.series, series.count > 1 {
                    Section {
                        Picker("Metric", selection: $metric) {
                            ForEach(TrafficMetric.allCases) { Text($0.title).tag($0) }
                        }
                        .pickerStyle(.segmented)
                        Chart(series) { point in
                            let date = ReportingCalendar.day(point.date) ?? .now
                            if series.count <= 45 {
                                BarMark(x: .value("Day", date, unit: .day), y: .value(metric.title, metric.value(point)))
                                    .foregroundStyle(Color.accentColor.gradient)
                            } else {
                                AreaMark(x: .value("Day", date, unit: .day), y: .value(metric.title, metric.value(point)))
                                    .foregroundStyle(Color.accentColor.opacity(0.15).gradient)
                                LineMark(x: .value("Day", date, unit: .day), y: .value(metric.title, metric.value(point)))
                                    .foregroundStyle(Color.accentColor)
                            }
                        }
                        .chartYAxis { AxisMarks(position: .leading) }
                        .frame(height: 180)
                        .accessibilityLabel("\(metric.title) per day")
                    } header: {
                        Text("Per day")
                    } footer: {
                        Text("Daily users can't be added up: someone visiting on two days counts once in the total above.")
                    }
                }

                let pages = o.pages ?? []
                let maxViews = pages.map(\.views).max() ?? 0
                RankedSection(title: "Top pages", items: pages) { page in
                    pageRow(page, catalog: catalog, maxViews: maxViews)
                }

                let sources = o.sources ?? []
                let maxSource = sources.map(\.sessions).max() ?? 0
                RankedSection(title: "Where visits came from", items: sources) { s in
                    RankedRow(title: s.source == "(direct)" ? "Direct / unknown" : s.source, subtitle: s.medium == "(none)" ? nil : s.medium,
                              value: s.sessions, maxValue: maxSource, valueText: "\(Format.units(s.sessions, "session"))")
                }

                let countries = o.countries ?? []
                let maxCountry = countries.map(\.users).max() ?? 0
                RankedSection(title: "Countries", items: countries) { c in
                    RankedRow(title: c.name.isEmpty ? "(not set)" : c.name, value: c.users, maxValue: maxCountry, valueText: "\(Format.units(c.users, "user"))")
                }

                let regions = o.regions ?? []
                let maxRegion = regions.map(\.users).max() ?? 0
                RankedSection(title: "States and regions", items: regions) { r in
                    RankedRow(title: r.name.isEmpty || r.name == "(not set)" ? "Unknown region" : r.name, subtitle: r.country, value: r.users, maxValue: maxRegion)
                }

                Section("Audience") {
                    ForEach(o.devices ?? []) { d in
                        LabeledContent(d.name.capitalized, value: "\(Format.units(d.users, "user"))")
                    }
                    ForEach(o.audience ?? []) { a in
                        LabeledContent(a.name == "new" ? "New" : a.name == "returning" ? "Returning" : a.name.capitalized, value: "\(Format.units(a.users, "user"))")
                    }
                }

                let landings = o.landings ?? []
                let maxLanding = landings.map(\.sessions).max() ?? 0
                RankedSection(title: "Landing pages", footer: "The first page of each session.", items: landings) { l in
                    RankedRow(title: catalog.title(forPath: l.path), subtitle: l.path, value: l.sessions, maxValue: maxLanding,
                              valueText: "\(Format.exact(l.sessions)) · \(l.sessions > 0 ? Format.percent(l.engagedSessions / l.sessions) : "–") engaged")
                }

                let events = o.events ?? []
                let maxEvent = events.map(\.count).max() ?? 0
                RankedSection(title: "Events", footer: "Every GA4 event, including the site's custom actions (project opens, resource clicks, downloads).", items: events) { e in
                    RankedRow(title: e.name, value: e.count, maxValue: maxEvent, valueText: "\(Format.exact(e.count)) · \(Format.units(e.users, "user"))")
                }

                WarningBanner(messages: o.warnings ?? [])
            }

            Section {} footer: { UpdatedFooter(date: state.loadedAt, note: "Google Analytics 4 · Pacific time") }
        }
        .listStyle(.insetGrouped)
    }

    @ViewBuilder
    private func pageRow(_ page: PageStat, catalog: ContentCatalog, maxViews: Double) -> some View {
        let row = RankedRow(title: catalog.title(forPath: page.path), subtitle: page.path, value: page.views, maxValue: maxViews,
                            valueText: "\(Format.units(page.views, "view"))")
        if let entry = catalog.entry(forPath: page.path) {
            NavigationLink { ContentDetailView(entry: entry) } label: { row }
        } else {
            row
        }
    }
}
