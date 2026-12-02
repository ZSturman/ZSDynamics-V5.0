import SwiftUI

@main
struct PortfolioAnalyticsApp: App {
    @State private var model = AppModel()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
        }
    }
}

enum AppTab: String {
    case live, traffic, visitors, content
}

struct RootView: View {
    @Environment(AppModel.self) private var model
    @State private var tab: AppTab = .live

    var body: some View {
        Group {
            if model.isSignedIn {
                TabView(selection: $tab) {
                    Tab("Live", systemImage: "dot.radiowaves.left.and.right", value: .live) { LiveView() }
                    Tab("Traffic", systemImage: "chart.xyaxis.line", value: .traffic) { TrafficView() }
                    Tab("Visitors", systemImage: "person.2", value: .visitors) { VisitorsView() }
                    Tab("Content", systemImage: "square.stack.3d.up", value: AppTab.content) { ContentLibraryView() }
                }
                .task { await model.loadCatalog() }
            } else {
                SignInView()
            }
        }
        .onOpenURL(perform: open)
    }

    /// Widget taps: `siteanalytics://live` and `siteanalytics://traffic?period=last7`.
    private func open(_ url: URL) {
        guard url.scheme == "siteanalytics", let target = url.host().flatMap(AppTab.init(rawValue:)) else { return }
        if target == .traffic,
           let period = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "period" })?.value,
           RangePreset(rawValue: period) != nil {
            // TrafficView keeps its period in this @AppStorage key, so it opens on the widget's period.
            UserDefaults.standard.set(period, forKey: "traffic.range")
        }
        tab = target
    }
}

struct SignInView: View {
    @Environment(AppModel.self) private var model
    @State private var password = ""
    @State private var error: String?
    @State private var working = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Image(systemName: "chart.bar.xaxis")
                            .font(.largeTitle)
                            .foregroundStyle(.tint)
                        Text("zacharysturman.com")
                            .font(.title2.weight(.semibold))
                        Text("Sign in with the analytics administrator password, the same one the report explorer uses.")
                            .foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 8)
                }
                Section {
                    SecureField("Administrator password", text: $password)
                        .textContentType(.password)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .submitLabel(.go)
                        .onSubmit(signIn)
                } footer: {
                    Text("On your Mac, run `pbcopy < ~/.config/portfolio-analytics/admin-password` and paste it here with Universal Clipboard. It is stored only in this device's Keychain.")
                }
                if let message = error ?? model.signedOutReason {
                    Section { Label(message, systemImage: "exclamationmark.triangle").foregroundStyle(.orange) }
                }
                Section {
                    Button(action: signIn) {
                        HStack {
                            Spacer()
                            if working { ProgressView() } else { Text("Sign In").bold() }
                            Spacer()
                        }
                    }
                    .disabled(password.isEmpty || working)
                }
            }
            .navigationTitle("Site Analytics")
            #if DEBUG
            .onAppear { if password.isEmpty, let value = DebugHooks.prefilledPassword { password = value } }
            #endif
        }
    }

    private func signIn() {
        guard !password.isEmpty, !working else { return }
        working = true
        error = nil
        Task {
            defer { working = false }
            do {
                try await model.signIn(password: password)
            } catch {
                self.error = error.localizedDescription
                if case APIError.unauthorized = error { password = "" }
            }
        }
    }
}

/// Settings and data notes, reached from each tab's toolbar.
struct SettingsButton: View {
    @State private var showing = false

    var body: some View {
        Button { showing = true } label: { Image(systemName: "gearshape") }
            .accessibilityLabel("Settings")
            .sheet(isPresented: $showing) { SettingsView() }
    }
}

struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Where the numbers come from") {
                    note("Traffic", "Google Analytics 4 for the whole site history. Users are counted per browser, so one person on two devices counts twice. Totals for a period are de-duplicated by GA4, not summed from days.")
                    note("Live", "GA4 realtime (people with activity in the last 30 minutes) plus the site's own anonymous session stream.")
                    note("Visitors", "First-party session stream, kept 30 days and started November 23, 2026. Each session is classified as likely people, uncertain or automated from observed behavior.")
                    note("Content", "Published project and article manifests on zacharysturman.com, production releases from GitHub, and GA4 page views.")
                }
                Section("Accuracy notes") {
                    note("Days", "Days are Pacific time, matching GA4 and the daily email.")
                    note("Today", "GA4 takes minutes to hours to process events; today and yesterday can still rise.")
                    note("Comparisons", "Changes compare with the preceding period of the same length. A range ending today compares a partial day with a full one.")
                }
                Section {
                    Button("Sign Out", role: .destructive) {
                        model.signOut()
                        dismiss()
                    }
                }
            }
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }

    private func note(_ title: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.subheadline.weight(.semibold))
            Text(text).font(.footnote).foregroundStyle(.secondary)
        }
        .padding(.vertical, 2)
    }
}
