import SwiftUI

private let pine = Color(red:0.06,green:0.34,blue:0.27)
private let mint = Color(red:0.78, green:0.97,blue:0.83)
private let site = URL(string:"https://tally-expense-tracker.onrender.com/")!
private let categories = ["FOOD","TRANSPORT","UTILITIES","ENTERTAINMENT","HEALTHCARE","SHOPPING","OTHER"]

@main struct TallyApp: App {
    @StateObject private var ledger = Ledger()
    @Environment(\.scenePhase) var phase
    var body: some Scene {
        WindowGroup {
            TabView {
                Tracker(model:ledger).tabItem { Label("Tracker",systemImage:"wallet.pass") }
                Tools().tabItem { Label("Split & plan",systemImage:"person.2") }
                About().tabItem { Label("About",systemImage:"info.circle") }
            }.tint(.teal)
            .overlay { if phase != .active { Color(uiColor:.systemBackground).ignoresSafeArea() } }
        }
    }
}

struct Hero: View {
    let label: String, title: String, detail: String
    var body: some View {
        VStack(alignment:.leading,spacing:10) {
            Label(label,systemImage:"wallet.pass.fill").font(.headline).foregroundColor(mint)
            Text(title).font(.title.bold()).monospacedDigit()
            Text(detail).font(.subheadline)
        }.foregroundStyle(.white).frame(maxWidth:.infinity,alignment:.leading)
            .padding(22).background(pine.gradient,in:RoundedRectangle(cornerRadius:22))
            .listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
    }
}

struct Tracker: View {
    @ObservedObject var model: Ledger
    @State private var email = ""
    @State private var password = ""
    @State private var name = ""
    @State private var amount = ""
    @State private var category = "FOOD"
    var body: some View {
        NavigationStack {
            Form {
                if model.signedIn {
                    if let summary = model.summary {
                        Hero(label:"This month through today",title:summary.total.formatted(.currency(code:model.unit)),
                             detail:"\(summary.count) expenses")
                        if let report = model.report {
                            Section("Weekly spending") {
                                LabeledContent("Last 7 days",value:report.week.formatted(.currency(code:model.unit)))
                                LabeledContent("Previous 7 days",value:report.priorWeek.formatted(.currency(code:model.unit)))
                            }
                        }
                        if !summary.categories.isEmpty {
                            Section("Spending by category") {
                                ForEach(Array(summary.categories.enumerated()),id:\.offset) { _, item in
                                    LabeledContent(item.customCategory ?? item.category.capitalized,
                                                   value:item.amount.formatted(.currency(code:model.unit)))
                                }
                            }
                        }
                    }
                    Section("Record an expense today") {
                        TextField("What did you buy?",text:$name)
                        TextField("Amount in \(model.unit)",text:$amount).keyboardType(.decimalPad)
                        Picker("Category",selection:$category) {
                            ForEach(categories,id:\.self) { Text($0.capitalized) }
                        }
                        let title = name.trimmingCharacters(in:.whitespacesAndNewlines)
                        let value = Money.paise(amount) ?? 0
                        Button("Save expense") {
                            Task { if await model.save(title,value,category) { name = ""; amount = "" } }
                        }.disabled(model.unit.isEmpty || value < 1 || title.isEmpty || title.utf16.count > 120)
                    }
                    Button("Refresh month") { Task { await model.refresh() } }
                    Button("Sign out",role:.destructive) {
                        model.leave(); name = ""; amount = ""; email = ""; password = ""; category = "FOOD"
                    }
                } else {
                    Hero(label:"Tally",title:"Your month in focus",detail:"See where your money went and record today's expenses.")
                    Section("Existing Tally account") {
                        TextField("Email",text:$email).keyboardType(.emailAddress)
                            .autocorrectionDisabled().textInputAutocapitalization(.never).textContentType(.username)
                        SecureField("Password",text:$password).textContentType(.password)
                        Button("Sign in") {
                            let current = password
                            password = ""
                            Task { await model.login(email,current) }
                        }.disabled(password.isEmpty || email.isEmpty)
                    }
                }
                if model.busy { ProgressView("Connecting to Tally...") }
                if !model.message.isEmpty { Text(model.message).font(.callout) }
                Section { Link("Open full tracker in browser",destination:site) }
                footer: { Text("Use the website for Google sign-in, password help and Ask Tally. The browser signs in separately.") }
            }.disabled(model.busy).navigationTitle("Tracker").scrollDismissesKeyboard(.interactively)
        }
    }
}

struct Tools: View {
    @State private var amount = ""
    @State private var people = "2"
    @State private var tip = ""
    @State private var budget = ""
    @State private var spent = ""
    @State private var days = "7"
    var body: some View {
        NavigationStack {
            Form {
                Hero(label:"Offline tools",title:"Split & plan",detail:"Try different amounts without changing your tracker.")
                Section("Split a bill") {
                    TextField("Bill in INR",text:$amount).keyboardType(.decimalPad)
                    LabeledContent("People") { TextField("1 to 100",text:$people).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    TextField("Optional tip (%)",text:$tip).keyboardType(.decimalPad)
                    if !amount.isEmpty {
                        Text(Money.split(amount, people, tip) ?? "Use positive amounts, 1 to 100 people and a tip up to 100%.")
                            .font(.headline).monospacedDigit()
                    }
                }
                Section("Daily spending plan") {
                    TextField("Budget in INR",text:$budget).keyboardType(.decimalPad)
                    TextField("Already spent in INR",text:$spent).keyboardType(.decimalPad)
                    LabeledContent("Days left") { TextField("Days",text:$days).keyboardType(.numberPad).multilineTextAlignment(.trailing) }
                    if let cap = Money.paise(budget), let used = Money.paise(spent), let n = Int64(days),(1...366).contains(n) {
                        Text(cap >= used ? "\(Money.show((cap-used)/n)) per day" : "Over by \(Money.show(used-cap))").font(.headline)
                    } else if !budget.isEmpty { Text("Enter both amounts and 1 to 366 days.") }
                }
                Button("Clear amounts") { amount = ""; people = "2"; tip = ""; budget = ""; spent = ""; days = "7" }
            }.navigationTitle("Tools").scrollDismissesKeyboard(.interactively)
        }
    }
}

struct About: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Privacy") {
                    Text("Sign-in sends your email and password over HTTPS to Tally on Render. This app keeps the session in memory. Sign out to clear it.")
                    Text("Saved expenses belong to your online account in Neon PostgreSQL. Split and plan inputs stay on this device. No advertising or analytics SDKs are included.")
                    Text("The browser uses its own session. Sign out there separately. For account deletion or privacy questions, contact support from your registered email. Never send your password or codes.")
                    Link("Email Tally support",destination:URL(string:"mailto:tallyhelpservice@gmail.com")!)
                }
                Section("Version 1.0") { Link("Open Tally online",destination:site) }
            }.navigationTitle("About Tally")
        }
    }
}
