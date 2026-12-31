import Foundation

enum Money {
    static func paise(_ input: String) -> Int64? {
        let raw = input.trimmingCharacters(in: .whitespacesAndNewlines)
        let parts = raw.split(separator: ".", omittingEmptySubsequences: false)
        guard (1...2).contains(parts.count), (1...9).contains(parts[0].count),
              parts.allSatisfy({ !$0.isEmpty && $0.utf8.allSatisfy { (48...57).contains($0) } }),
              let whole = Int64(parts[0]) else { return nil }
        let fraction = parts.count == 2 ? String(parts[1]) : ""
        guard fraction.count <= 2, let cents = Int64((fraction + "00").prefix(2)) else { return nil }
        return whole * 100 + cents
    }

    static func show(_ value: Int64) -> String {
        let n = abs(value)
        return (value < 0 ? "-" : "") + "₹\(n / 100)." + String(format: "%02d", Int(n % 100))
    }

    static func split(_ amount: String, _ count: String, _ tip: String) -> String? {
        guard let p = paise(amount), p > 0, let people = Int64(count), (1...100).contains(people),
              let rate = paise(tip.isEmpty ? "0" : tip), rate <= 10000 else { return nil }
        let total = (p * (10000 + rate) + 5000) / 10000
        let extra = total % people, share = total / people
        let groups = extra == 0 ? "\(show(share)) each" :
            "\(extra) × \(show(share + 1)) and \(people - extra) × \(show(share))"
        return "\(groups)\nTotal with tip   \(show(total))"
    }
}
