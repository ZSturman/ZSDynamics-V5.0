import Foundation
import Observation

/// Loading state for one screen's data.
enum Loadable<Value> {
    case idle
    case loading(previous: Value?)
    case loaded(Value, at: Date)
    case failed(String, previous: Value?)

    var value: Value? {
        switch self {
        case .idle: nil
        case .loading(let previous): previous
        case .loaded(let value, _): value
        case .failed(_, let previous): previous
        }
    }

    var isLoading: Bool { if case .loading = self { true } else { false } }

    /// After a cancelled load: keep the last good value, or go back to idle so the next appearance reloads.
    var settled: Loadable {
        switch self {
        case .loading(let previous?): .loaded(previous, at: .now)
        case .loading(nil): .idle
        default: self
        }
    }
    var error: String? { if case .failed(let message, _) = self { message } else { nil } }
    var loadedAt: Date? { if case .loaded(_, let at) = self { at } else { nil } }
}

/// Shared session state: the credential, the content catalog and release history.
@Observable
final class AppModel {
    private(set) var client: APIClient?
    var catalog = ContentCatalog()
    var catalogState: Loadable<Bool> = .idle
    var releases: Loadable<ReleaseHistory> = .idle
    var signedOutReason: String?

    init() {
        if let password = CredentialStore.load() { client = APIClient(password: password) }
    }

    var isSignedIn: Bool { client != nil }

    func signIn(password: String) async throws {
        let candidate = APIClient(password: password.trimmingCharacters(in: .whitespacesAndNewlines))
        try await candidate.verify()
        CredentialStore.save(candidate.password)
        signedOutReason = nil
        client = candidate
    }

    func signOut(reason: String? = nil) {
        CredentialStore.delete()
        client = nil
        signedOutReason = reason
        catalog = ContentCatalog()
        catalogState = .idle
        releases = .idle
    }

    /// Runs an authenticated request; a rejected password returns the app to sign-in.
    func fetch<T>(_ work: (APIClient) async throws -> T) async throws -> T {
        guard let client else { throw APIError.unauthorized }
        do {
            return try await work(client)
        } catch APIError.unauthorized {
            signOut(reason: "The saved password was rejected. It may have been rotated.")
            throw APIError.unauthorized
        }
    }

    func loadCatalog(force: Bool = false) async {
        if !force, case .loaded = catalogState { return }
        catalogState = .loading(previous: catalogState.value)
        do {
            async let projects = fetch { try await $0.projects() }
            async let articles = fetch { try await $0.articles() }
            catalog = ContentCatalog(projects: try await projects, articles: try await articles)
            catalogState = .loaded(true, at: .now)
        } catch {
            catalogState = .failed(error.localizedDescription, previous: catalogState.value)
        }
    }

    func loadReleases(force: Bool = false) async {
        if !force, case .loaded = releases { return }
        releases = .loading(previous: releases.value)
        do {
            var history = try await fetch { try await $0.releases() }
            if history.runs.isEmpty || history.staleSince != nil, let client {
                // GitHub sometimes refuses the API's shared Cloudflare address; the device has its own allowance.
                if let runs = try? await client.releasesFromGitHub(), !runs.isEmpty {
                    history.runs = runs
                    history.warnings = []
                    history.staleSince = nil
                } else if let saved = Format.iso(history.staleSince) {
                    history.warnings = ["GitHub didn't respond, so releases are as of \(saved.formatted(date: .abbreviated, time: .shortened))."]
                }
            }
            releases = .loaded(history, at: .now)
        } catch {
            releases = .failed(error.localizedDescription, previous: releases.value)
        }
    }
}
