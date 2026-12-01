import SwiftUI
import Charts

struct LiveView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.scenePhase) private var scenePhase
    @State private var state: Loadable<LiveSnapshot> = .idle
    @State private var visible = false

    var body: some View {
        NavigationStack {
            Group {
                if let live = state.value {
                    content(live)
                } else if let error = state.error {
                    ErrorState(message: error) { await load() }
                } else {
                    ProgressView("Loading live activity…").frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .navigationTitle("Live")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { SettingsButton() }
                ToolbarItem(placement: .topBarTrailing) {
                    if state.isLoading { ProgressView() }
                }
            }
            .refreshable { await load() }
            .task { await load() }
            // Refresh every 30 seconds while this tab is on screen and the app is active,
            // and immediately when the app returns to the foreground.
            .onReceive(Timer.publish(every: 30, on: .main, in: .common).autoconnect()) { _ in
                guard visible, scenePhase == .active, !state.isLoading else { return }
                Task { await load() }
            }
            .onChange(of: scenePhase) { _, phase in
                if visible, phase == .active, !state.isLoading { Task { await load() } }
            }
            .onAppear { visible = true }
            .onDisappear { visible = false }
        }
    }

    private func load() async {
        state = .loading(previous: state.value)
        do {
            state = .loaded(try await model.fetch { try await $0.live() }, at: .now)
        } catch is CancellationError {
            state = state.settled
        } catch {
            state = .failed(error.localizedDescription, previous: state.value)
        }
    }

    @ViewBuilder
    private func content(_ live: LiveSnapshot) -> some View {
        let people = live.sessions.filter { $0.trafficKind == .people }.count
        List {
            RefreshFailedBanner(message: state.error)
            Section {
                HStack(spacing: 12) {
                    StatTile(title: "Active now (GA4)", value: live.ga?.activeUsers.map(Format.exact) ?? "—", caption: "users, last 30 min")
                    StatTile(title: "Sessions seen", value: "\(live.sessions.count)", caption: "\(people) likely people")
                }
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            } footer: {
                UpdatedFooter(date: state.loadedAt ?? Format.iso(live.generatedAt), note: "Refreshes every 30 seconds while open.", seconds: true)
            }

            if let ga = live.ga {
                Section("Users per minute") {
                    Chart(ga.minutes) { minute in
                        BarMark(x: .value("Minutes ago", -minute.minutesAgo), y: .value("Users", minute.users))
                            .foregroundStyle(Color.accentColor.gradient)
                    }
                    .chartXAxis {
                        AxisMarks(values: [-29, -20, -10, 0]) { value in
                            AxisGridLine()
                            AxisValueLabel { if let v = value.as(Int.self) { Text(v == 0 ? "now" : "\(-v)m") } }
                        }
                    }
                    .chartYAxis { AxisMarks(position: .leading) }
                    .frame(height: 140)
                    .accessibilityLabel("Active users in each of the last 30 minutes")
                }

                let maxPage = ga.pages.map(\.users).max() ?? 0
                RankedSection(title: "Pages being viewed", items: ga.pages) { page in
                    RankedRow(title: page.title.isEmpty ? "(not set)" : page.title, value: page.users, maxValue: maxPage,
                              valueText: "\(Format.units(page.users, "user")) · \(Format.units(page.views, "view"))")
                }
                let maxCountry = ga.countries.map(\.users).max() ?? 0
                RankedSection(title: "Where they are", items: ga.countries) { c in
                    RankedRow(title: Format.countryName(c.name), value: c.users, maxValue: maxCountry)
                }
                if !ga.devices.isEmpty {
                    Section("Devices") {
                        Text(ga.devices.map { "\($0.name.capitalized) \(Format.exact($0.users))" }.joined(separator: " · "))
                            .foregroundStyle(.secondary)
                    }
                }
            }

            Section {
                if live.sessions.isEmpty {
                    Text("No first-party sessions in the last 30 minutes.").foregroundStyle(.secondary)
                }
                ForEach(live.sessions) { session in
                    NavigationLink { SessionDetailView(session: session) } label: { SessionRow(session: session, live: true) }
                }
            } header: {
                Text("Recent sessions")
            } footer: {
                Text("From the site's anonymous session stream. Visitors with Global Privacy Control or blockers don't appear here, so it can differ from GA4.")
            }

            WarningBanner(messages: live.warnings)
        }
        .listStyle(.insetGrouped)
    }
}
