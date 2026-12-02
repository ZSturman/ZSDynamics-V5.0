import Foundation
import Security

/// Stores the administrator password in the Keychain (this device only, after first unlock).
/// The item lives in a Keychain group shared with the widget extension, so widgets sign in with the app.
enum CredentialStore {
    private static let service = "com.zacharysturman.portfolioanalytics"
    private static let account = "portfolio-admin"
    /// Matches `keychain-access-groups` in both targets' entitlements; the team prefix is added at signing.
    static let sharedGroupSuffix = "com.zacharysturman.portfolioanalytics.shared"

    /// The full access group, read from the signed entitlements' team prefix (nil in unsigned simulator builds).
    static var sharedGroup: String? {
        guard let prefix = Bundle.main.object(forInfoDictionaryKey: "AppIdentifierPrefix") as? String, !prefix.isEmpty else { return nil }
        return prefix + sharedGroupSuffix
    }

    private static func baseQuery(group: String?) -> [String: Any] {
        var query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
        if let group { query[kSecAttrAccessGroup as String] = group }
        return query
    }

    private static func read(group: String?) -> String? {
        var query = baseQuery(group: group)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func load() -> String? {
        if let group = sharedGroup, let password = read(group: group) { return password }
        // Builds before widgets saved the password in the app's own group; move it so the widget can see it.
        guard let password = read(group: nil) else { return nil }
        if sharedGroup != nil { save(password) }
        return password
    }

    static func save(_ password: String) {
        delete()
        var attributes = baseQuery(group: sharedGroup)
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        attributes[kSecValueData as String] = Data(password.utf8)
        SecItemAdd(attributes as CFDictionary, nil)
    }

    /// Deletes the item from every group this process can reach (the shared one and the legacy app group).
    static func delete() {
        SecItemDelete(baseQuery(group: nil) as CFDictionary)
    }
}

enum APIError: LocalizedError {
    case unauthorized
    case notDeployed
    case http(Int)
    case decoding(String)
    case transport(String)

    var errorDescription: String? {
        switch self {
        case .unauthorized: "The password was not accepted."
        case .notDeployed: "The analytics API on api.zacharysturman.com doesn't have the app routes yet. Deploy the Worker (see docs/analytics/ios-app.md)."
        case .http(let code): "The server returned HTTP \(code)."
        case .decoding(let detail): "The response could not be read: \(detail)"
        case .transport(let detail): detail
        }
    }

    /// Plain-language text for network failures instead of raw NSURLErrorDomain codes.
    static func network(_ error: URLError) -> APIError {
        switch error.code {
        case .notConnectedToInternet, .networkConnectionLost, .dataNotAllowed, .internationalRoamingOff:
            .transport("You're offline. Check your connection and try again.")
        case .timedOut:
            .transport("The analytics server took too long to respond. Try again in a moment.")
        case .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed:
            .transport("Couldn't reach api.zacharysturman.com. Try again in a moment.")
        case .secureConnectionFailed, .serverCertificateUntrusted, .serverCertificateHasBadDate:
            .transport("A secure connection to the analytics server couldn't be made.")
        default:
            .transport(error.localizedDescription)
        }
    }
}

#if DEBUG
/// UI-test hooks, compiled into Debug builds only. UITEST_OFFLINE_AFTER / UITEST_OFFLINE_FOR (seconds from
/// launch) make every request fail as if the device were offline, to exercise error and recovery states.
enum DebugHooks {
    static let launchedAt = Date()
    static let environment = ProcessInfo.processInfo.environment

    static var isOffline: Bool {
        guard let duration = environment["UITEST_OFFLINE_FOR"].flatMap(Double.init) else { return false }
        let start = launchedAt.addingTimeInterval(environment["UITEST_OFFLINE_AFTER"].flatMap(Double.init) ?? 0)
        return Date() >= start && Date() < start.addingTimeInterval(duration)
    }

    static var prefilledPassword: String? { environment["UITEST_ADMIN_PASSWORD"] }

    /// UITEST_GITHUB_DOWN=1 reproduces production's GitHub refusal: the API returns no runs with a 403 warning,
    /// and the device's own GitHub request is refused too.
    static var gitHubDown: Bool { environment["UITEST_GITHUB_DOWN"] == "1" }
}
#endif

/// Talks to the portfolio API Worker and the public site. All analytics routes use
/// the same administrator Basic credential as the browser explorer.
struct APIClient: Sendable {
    static let apiBase = URL(string: "https://api.zacharysturman.com")!
    static let siteBase = URL(string: "https://zacharysturman.com")!

    var password: String
    var session: URLSession = .shared

    private var authorization: String {
        "Basic " + Data("portfolio-admin:\(password)".utf8).base64EncodedString()
    }

    private func get<T: Decodable>(_ type: T.Type, base: URL = apiBase, path: String, query: [String: String] = [:], authenticated: Bool = true) async throws -> T {
        var components = URLComponents(url: base.appending(path: path), resolvingAgainstBaseURL: false)!
        if !query.isEmpty { components.queryItems = query.sorted { $0.key < $1.key }.map { URLQueryItem(name: $0.key, value: $0.value) } }
        var request = URLRequest(url: components.url!, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 45)
        if authenticated { request.setValue(authorization, forHTTPHeaderField: "Authorization") }
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let data: Data
        let response: URLResponse
        #if DEBUG
        if DebugHooks.isOffline { throw APIError.network(URLError(.notConnectedToInternet)) }
        #endif
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            if error is CancellationError || (error as? URLError)?.code == .cancelled { throw CancellationError() }
            if let urlError = error as? URLError { throw APIError.network(urlError) }
            throw APIError.transport(error.localizedDescription)
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw APIError.unauthorized }
        if status == 404 && path.hasPrefix("/analytics/app/") { throw APIError.notDeployed }
        guard (200..<300).contains(status) else { throw APIError.http(status) }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch let DecodingError.keyNotFound(key, context) {
            throw APIError.decoding("missing \(key.stringValue) at \(context.codingPath.map(\.stringValue).joined(separator: "."))")
        } catch let DecodingError.typeMismatch(_, context) {
            throw APIError.decoding("unexpected type at \(context.codingPath.map(\.stringValue).joined(separator: "."))")
        } catch {
            throw APIError.decoding(error.localizedDescription)
        }
    }

    /// Confirms the password against the explorer route, which predates the app routes.
    func verify() async throws {
        _ = try await sessions(.preset(.today))
    }

    func overview(_ range: DayRange) async throws -> Overview {
        try await get(Overview.self, path: "/analytics/app/overview", query: ["start": range.startString, "end": range.endString])
    }

    func page(_ path: String, range: DayRange) async throws -> PageDetail {
        try await get(PageDetail.self, path: "/analytics/app/page", query: ["path": path, "start": range.startString, "end": range.endString])
    }

    func live() async throws -> LiveSnapshot {
        try await get(LiveSnapshot.self, path: "/analytics/app/live")
    }

    func releases() async throws -> ReleaseHistory {
        var history = try await get(ReleaseHistory.self, path: "/analytics/app/releases")
        #if DEBUG
        if DebugHooks.gitHubDown { history.runs = []; history.staleSince = nil; history.warnings = ["Release history: GitHub returned 403"] }
        #endif
        return history
    }

    /// First-party sessions by start day, analysed by the Worker (same data as the browser explorer).
    func sessions(_ range: DayRange) async throws -> ExplorerData {
        try await get(ExplorerData.self, path: "/analytics/explorer/data", query: ["from_date": range.startString, "to_date": range.endString, "tz": ReportingCalendar.timeZone.identifier])
    }

    /// Direct read of the public production-deploy history, used when the API's GitHub call is refused.
    func releasesFromGitHub() async throws -> [ReleaseHistory.Run] {
        #if DEBUG
        if DebugHooks.gitHubDown { throw APIError.http(403) }
        #endif
        struct Page: Decodable {
            struct Run: Decodable {
                var id: Int; var display_title: String?; var head_sha: String?; var status: String?; var conclusion: String?
                var run_started_at: String?; var created_at: String?; var updated_at: String?; var html_url: String?
            }
            var workflow_runs: [Run]
        }
        var request = URLRequest(url: URL(string: "https://api.github.com/repos/ZSturman/ZSDynamics-V5.0/actions/workflows/firebase-hosting-merge.yml/runs?per_page=100&branch=main")!, timeoutInterval: 30)
        request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        let (data, response) = try await session.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw APIError.http((response as? HTTPURLResponse)?.statusCode ?? 0) }
        return try JSONDecoder().decode(Page.self, from: data).workflow_runs.map {
            ReleaseHistory.Run(id: $0.id, title: $0.display_title ?? "", sha: $0.head_sha ?? "", status: $0.status, conclusion: $0.conclusion,
                               startedAt: $0.run_started_at ?? $0.created_at, updatedAt: $0.updated_at, url: $0.html_url)
        }
    }

    func projects() async throws -> [ProjectItem] {
        try await get([ProjectItem].self, base: Self.siteBase, path: "/projects/projects.json", authenticated: false)
    }

    func articles() async throws -> [ArticleItem] {
        try await get([ArticleItem].self, base: Self.siteBase, path: "/articles/articles.json", authenticated: false)
    }
}
