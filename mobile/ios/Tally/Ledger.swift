import Foundation
import SwiftUI

struct Week: Decodable {
    let currency: String
    let week: Decimal
    let priorWeek: Decimal
}

struct Summary: Decodable {
    struct Row: Decodable {
        let category: String
        let customCategory: String?
        let amount: Decimal
    }
    let count: Int
    let total: Decimal
    let categories: [Row]
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor final class Ledger: ObservableObject {
    @Published private(set) var signedIn = false
    @Published private(set) var summary: Summary?
    @Published private(set) var busy = false
    @Published var message = ""
    @Published private(set) var report: Week?
    var unit: String { report?.currency ?? "" }
    private var token = ""
    private let client: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.timeoutIntervalForRequest = 120
        return URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }()

    private enum Issue: Error { case expired, rejected }
    private func send(_ path: String, body: [String:Any]? = nil) async throws -> Data {
        let url = URL(string: "https://tally-expense-tracker.onrender.com/api/" + path)!
        var request = URLRequest(url: url)
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        if !token.isEmpty { request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization") }
        let (data,response) = try await client.data(for: request)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 || status == 403 { throw Issue.expired }
        if (400..<500).contains(status) { throw Issue.rejected }
        guard (200..<300).contains(status) else { throw URLError(.badServerResponse) }
        return data
    }

    func leave() {
        token = ""; signedIn = false; report = nil; summary = nil; message = ""
    }
    private func failed(_ error: Error, saving: Bool = false) {
        switch error {
        case Issue.expired:
            leave()
            message = "Sign in again. Check your email and password."
        case Issue.rejected: message = "Request declined. Check your details and try again later."
        default: message = saving ? "Save unconfirmed. Check your tracker before trying again." :
            "Could not reach Tally. Check your connection and try again."
        }
    }
    func login(_ email: String, _ password: String) async {
        guard !busy else { return }
        busy = true; message = ""
        defer { busy = false }
        do {
            struct Auth: Decodable { let token: String }
            let data = try await send("auth/login",body:["email":email, "password":password])
            let response = try JSONDecoder().decode(Auth.self, from:data)
            guard !response.token.isEmpty else { throw Issue.expired }
            token = response.token; signedIn = true
            try await load()
        } catch { failed(error) }
    }
    static func date(_ day: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier:"en_US_POSIX")
        f.calendar = Calendar(identifier: .gregorian)
        f.timeZone = .current
        f.dateFormat = "yyyy-MM-dd"
        return f.string(from:day)
    }
    private func load() async throws {
        summary = nil
        report = nil
        let profile = try await send("finance/assistant/checkup")
        let week = try JSONDecoder().decode(Week.self,from:profile)
        guard ["INR","USD"].contains(week.currency) else { throw Issue.rejected }
        report = week
        let today = Self.date(Date())
        let first = String(today.prefix(8)) + "01"
        let data = try await send("expenses/summary?startDate=\(first)&endDate=\(today)")
        summary = try JSONDecoder().decode(Summary.self,from:data)
    }
    func refresh() async {
        guard !busy else { return }
        busy = true; message = ""
        defer { busy = false }
        do { try await load() } catch { failed(error) }
    }
    func save(_ name:String, _ amount:Int64, _ category:String) async -> Bool {
        guard !busy else { return false }
        busy = true; message = ""
        defer { busy = false }
        do {
            _ = try await send("expenses",body:["title":name, "amount":NSDecimalNumber(value:amount).dividing(by:100),
                                                "category":category, "expenseDate":Self.date(Date())])
        } catch { failed(error, saving:true); return false }
        message = "Expense saved."
        do { try await load() } catch {
            if case Issue.expired = error { leave() }
            message = "Expense saved. Refresh to update totals."
        }
        return true
    }
}
