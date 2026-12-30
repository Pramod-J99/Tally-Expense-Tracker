# Ask Tally

Open the dashboard and select **Ask Tally**. This version works with the existing Tally v2 database, JWT sign-in and Brevo recovery. The standard assistant uses a compact text classifier, rules, SQL and browser speech features. It needs no paid AI key. An optional language model can help with more open-ended questions. This conversation upgrade requires no new database migration.


## Choosing how Tally answers

Open **Ask Tally > AI options**. Smart plan runs by default and works without an AI account. A browser refresh returns you to Smart plan.

| Mode | Best use | What happens to your data |
| --- | --- | --- |
| Smart plan | Spending decisions, shortfalls, emergency funds and exact calculations | A small nearest-neighbor classifier compares your words and short character sequences with labeled examples bundled in coach.js. It combines this with amount checks and your own totals. No external model is required. |
| Device AI | Talking through a dilemma in English on a supported device | The browser's built-in LanguageModel API, such as Gemini Nano on compatible Chrome desktops, processes a prompt locally. A large first download may be required. The browser decides availability. The web service still provides your account totals. |
| OpenAI | Discussing trade-offs in your own words with GPT-4.1 mini | Only available after server setup. Choosing **Allow and use OpenAI** shares each typed question, up to three previous AI exchanges and selected monthly totals until you change modes or reload. API charges can apply. |

**Try a conversation.** With 4,000 spent, no remaining bills and no income recorded, type “I want to spend 6000”. Tally shows that your costs would reach 10,000. Type “I earn 30000”, then “Save 5000” and “What about 8k instead?” The last preview should show 13,000 left after the new purchase and savings. Try “How long to save up?” and “2000” to see a four-month savings plan starting from zero. Ask “Show the math” for the calculation. Tally does not treat a missing income as a zero bank balance.

[See a spending preview](docs/decision.png) · [See the mode picker](docs/modes.png)

Other examples include “My salary is late”, “Build an emergency fund”, and “I earn 30000 and want to buy a laptop for 50000 and save 5000”. A possible money transfer gets a clarification. Tally cannot send money. Estimates assume all amounts are in your profile currency and spending and bills are up to date.

**Privacy and control.** The generative modes only produce text. Switch to Smart plan to draft expenses. Switching modes, changing month or clearing chat resets model context. Clearing chat removes the displayed turns and leaves the selected mode unchanged. Earlier displayed Smart plan questions never enter the AI history. Keep account numbers, codes, personal identifiers and passwords out of prompts. Sensitive-text filters are a precaution and can miss details. AI answers can be wrong. Confirm the numbers before making a decision.

The authenticated POST /api/finance/assistant/conversation endpoint builds its own totals from the signed-in account. It sends month, currency, monthly income and spending, previous spending, spending limit, pending bills and calculated room to OpenAI along with the question, short history and instructions. It excludes transaction descriptions, profile names, IDs, account credentials and category labels. OpenAI requests use store=false. Provider policies can still apply. No model receives a payment tool or write permission. The separate one-question checkbox in Smart plan continues to use the earlier tool selector. Voice uses the local path unless you select Device AI or explicitly check the single-transcript cloud option. Browser speech services have their own privacy policy.


## Spending coach

- Ask "What if I cut food by 20%?" Then try "What about 10%?" or "Show those purchases". Use a whole percentage from 1 to 100 and one category, including your custom labels. The two bars show the recorded amount and the example target.
- Tally uses the selected calendar month, including any future-dated purchases in that month. Savings are rounded down to a cent or paisa. The example subtracts the savings from recorded expenses and keeps pending bills unchanged. It also shows remaining budget and net income when those amounts are recorded. A simulation never writes a purchase or changes a limit.
- Ask "What changed this week?" or ask for a weekly report and follow up with "Why?". The explanation lists up to three categories with the largest absolute changes. It compares counts or average purchase size. These are observations about your data, not a claim about your motives.
- In Add expense or a receipt draft, type a previously used title. The assistant suggests a category when at least two of the 200 most recent entries have that title and at least 75% of its occurrences agree. Title matching ignores case and repeated spaces. Suggestions use your account alone. Click the suggestion to use it. New titles can still get keyword hints.
- For an optional cloud scenario try "How much could I free up by trimming my grocery bill by a quarter?" with the OpenAI checkbox selected. The model may map the question to one built-in category and percentage. Check both before relying on the result. Only Tally reads your records and performs the calculation. Unsupported requests can fall back to a general reply.

## Talk to Tally

1. On a supported browser such as Chrome, open the live HTTPS site or localhost. Sign in and open **Ask Tally**. Use the month picker to choose a period.
2. Select **Talk to Tally**. Read the privacy notice. If you only want one question at a time, uncheck **Listen again after each reply**. Press **Start talking** and allow microphone access. Use headphones in shared spaces.
3. When you see **Listening**, ask in English, "How much did I spend on food?" After the spoken reply, try "Why did that go up?" or "Show those purchases." Ask a new question after the listening indicator returns. Voice and typing use the same conversation.
4. To stop, say "stop" while listening, select **End voice** or press Escape. During a reply, tap **Interrupt and ask** to start your next turn. The microphone is off during speech playback, so it cannot hear an interruption while speaking. Silence, an error, or ten turns pauses automatic listening. Hiding the page closes voice mode.
5. Review the recognized date, amounts, currency and categories before confirming. A voice confirmation writes expense records. It never moves money or pays bills. Saving a budget requires a separate review on screen. **Clear chat** clears the session in Tally.

Voice uses browser speech recognition and synthesis with English (India), Telugu or Hindi selected. English has the widest coverage. Telugu and Hindi support common commands and spending questions. Some replies remain in English. Try “ఈ వారం ఎంత ఖర్చు” or “इस महीने कितना खर्च किया”. It can understand common spoken amounts, including "thirty thousand". Speech support, voices and permission settings vary by browser and device. If the microphone is blocked, check the browser's site permissions. Use text if voice services are unavailable.

Tally does not record or store audio. The browser or OS may send audio or text to its own speech services. Tally uses the recognized question with its existing financial and help tools. The app may send question text to its Spring Boot server. If a key is configured, a separate optional checkbox allows OpenAI guidance or tool selection for the next question only. Leave it off to avoid sending a transcript to OpenAI through Tally. Do not speak passwords, reset codes, private keys or account numbers. Audio replies can include financial details.

## Log a purchase by voice

1. With an INR profile, say "Today I spent 250 rupees on biryani and 100 on petrol." Tally reads a draft. Say "Change item two to 125" if needed.
2. Review the updated amounts and entries. Say "Confirm save" to record both, or "Cancel" to discard them. A plain "yes" does not authorize a save. Confirm in the same mode within 90 seconds of the original draft. If you are unsure whether the save succeeded, look in Overview before trying again.
3. To move around, try "Open trends", "Open monthly plan" or "Open overview". For a typed draft, use Confirm save or Cancel in the conversation.

Use up to five items, each with one amount, separated by "and". Today is the default. You can specify yesterday. Entries use your device date and profile currency, regardless of the chat month. Use the regular editor for another date, ambiguous titles or precise categories. Keep voice off around other speakers. Any audible voice could confirm an active draft.

## This week

- Ask for a "weekly report" or open **Details** for the last seven days compared with the seven before that. This panel always uses the present day in India, even if the conversation shows an older month.
- The month-end forecast starts on day seven. It projects spending at the current daily pace and uses spending plus pending bills as a minimum. The in-app warning appears at 85% of a saved limit based on your commitments or estimate. There are no background emails or push alerts.
- Try "unusual purchases" or "subscriptions". Tally flags up to three purchases above three times your prior 60-day average when there are at least five prior purchases. Up to four possible subscriptions match the same trimmed title and amount in three of the last four calendar months. Check these suggestions yourself. No charge is cancelled or changed.
- **Savings goal** stores one target per account. Set the amount already saved and your planned contribution. The month count assumes a constant contribution. Update your progress manually.
- **Scan receipt** accepts a JPEG, PNG or WebP up to 8 MB. Crop out sensitive information. The browser sends grayscale pixels to Tally for English Tesseract OCR. The server uses temporary files and cleans them up after processing. Tally opens a manual draft. Check the merchant, amount, currency, category and date. Missing dates default to today. A scan alone never saves an expense.

## Try a conversation

Use a month that has expenses. Start with a message in the left column and send each follow-up separately. Enter amounts in your profile currency.

| First message | Follow-up | What to expect |
| --- | --- | --- |
| What can u do? | What did I spend today? | See examples and check spending on today's date in the browser's time zone. |
| How much on food? | What about yesterday? | Check the same category on the previous date, even across a month boundary. |
| Why is my balance negative? | How do I add income? | Compare recorded income with expenses, then open Monthly plan. |
| Can I borrow some money? | Estimate an EMI | Tally can help plan repayments but cannot lend money or approve a loan. |
| EMI 10000 at 12% for 12 months | What about 24 months? | Compare monthly repayments and total interest at the same amount and annual rate. |
| How many purchases? | What is my savings rate? | See the count and average, then check the percentage of income left after expenses. |
| How much on food? | Why did that go up? | Two months of totals, counts and average purchases when both have records. |
| How much on food? | Show those purchases | Up to five of your largest food purchases with dates. |
| I earn 30000 and want to save 8000 | What if I save 2000 more? | The draft spending limit changes from 22,000 to 20,000. |
| Can I afford a new phone? | 1500 | Tally checks your last draft or saved limit and asks for missing information. |
| How can I save more? | Show Shopping purchases | An example of cutting spending by 10%, followed by expenses to review. |
| Check for duplicates | Missing expense | Check possible matches and troubleshoot filters. Nothing is deleted. |
| OTP not arriving | Still not working | See the reset time window and how to get more help. Never paste a code. |

- **What can I ask?** shows built-in examples. Tally uses local rules and authenticated summaries. It can miss new wording and cannot answer every general question. The optional OpenAI connection is separate. Loan estimates assume fixed monthly payments and exclude fees. No loan is requested or recorded.
- **Calculator** opens in Overview or beside the Amount field in an expense. Try `1200 / 3 + 10%` for a three-way split with a tip. Check the result, then select **Use in new expense** or **Use amount** to fill a draft. Close the calculator to leave the existing amount untouched. Percentages after plus or minus are relative to the preceding subtotal. Only saving the expense changes your records.
- **Get help** covers sign-in, reset codes, missing expenses, recurring charges, budgets, exports and slow loading. The guide cannot inspect email delivery, recover an account, fix an outage or contact support. For a persistent issue, report the time and a redacted error message to the site owner.
- **Clear chat** removes the conversation and draft, then loads a fresh summary. The most recent 10 exchanges are held in the page. Refreshing, signing out or using the month picker starts over. Switching dashboard tabs keeps the chat and refreshes the balance card on return. Previous answers are snapshots. Ask again after edits.
- The date picker sets the month. "Last month" refers to the month before today. Comparisons look at the calendar month preceding the selected one, even during a partial month. Overview filters do not affect these answers.
- **Plan my savings** gives full control of the amounts. The preview subtracts expenses and upcoming recurring bills from the limit. The daily allowance includes today in India time and rounds down. Each recurring rule counts once per forecast month starting from its next due date. Missing entries can affect the estimate. Changing currency only relabels values.
- **Review limit** opens a separate confirmation. Only **Save limit** writes the proposed budget. A changed budget in another tab blocks a stale save. Recalculate after changing purchases or rules. Estimates never create income or purchases.
- In **Add expense**, type Lunch or Uber to see an optional category suggestion.

## Implementation and limits

- This is a domain-specific assistant. Local English rules support the examples above, common variations and short follow-ups. Unusual phrasing, multiple goals, complex dates and abbreviations can be misunderstood. Enter full amounts and verify the figures. A 10% reduction example is hypothetical, not a forecast.
- The browser keeps the topic in memory and resolves follow-ups. The app does not store a chat history table. The optional one-question tool selector and the separate ongoing conversation mode have different sharing scopes, described above. Do not include secrets. Basic checks catch some sensitive inputs but cannot recognize everything. Help replies run in the browser. Financial requests go to Tally, even with cloud mode off.
- POST /api/finance/assistant takes month, question and optional focus, percent, purchase, income, goal and cloud flag. Tally takes the account from the signed-in user. MoneyAssistant runs two owner-scoped aggregate queries in one read-only transaction. A drill-down or duplicate check adds a bounded result query. Duplicate candidates share the same date, amount and trimmed case-insensitive title. Up to five groups are shown, and genuine repeated purchases can match.
- QuestionPlanner chooses a limited set of read tools. The model never runs SQL or saves a budget. PUT /api/finance/reviewed-budget requires a separate authenticated request with a positive limit and the last observed budget.

- POST /api/finance/assistant/reviewed-expenses checks the account, currency, explicit confirmation and review ID. Each batch is written in one transaction. Retrying the same ID returns the original count without adding records again. A new draft gets a new ID, so check Overview if the connection drops.
- Other authenticated endpoints under /api/finance/assistant include GET /patterns, GET /checkup, PUT and DELETE /goal and POST /scan. One scan runs per process at a time, limited to 1500 pixels on each side and a 15-second OCR timeout.

## Optional OpenAI guidance

To disable OpenAI calls, leave TALLY_AI_KEY unset. Browser speech processing can still use an online service. Device AI can run on supported browsers without an API key. OpenAI can incur API charges. Local mode uses rules, including learned title associations and keyword suggestions.

1. Create a dedicated OpenAI project API key with permission to call Chat Completions. Review billing, usage controls and data processing terms before enabling this on a public service.
2. In Render, select the web service, then **Environment**, then add **TALLY_AI_KEY**, save and deploy. Preserve JWT_SECRET, DB settings and Brevo settings. Never paste the key into Git, screenshots or chat. For local Docker Compose, supply the variable in the shell or an ignored .env file.
3. In Smart plan, check the OpenAI box to allow a short educational reply or external tool selection for one question. Recognized local follow-ups, help and calculations stay on the local path even with the box checked. The integration sends the question text, a generic instruction and fixed tool schemas to gpt-4.1-mini with store=false. Data typed in the question can be sensitive. The server does not attach account IDs, database records, tool results or login tokens. The shortcuts, initial view and savings form run locally.
4. For ongoing typed conversation use **AI options > Allow and use OpenAI**. Chat reports service failures. Switch to Smart plan for local replies. The built-in caps are four calls per user and twenty per process per minute, two concurrent requests and timeouts of eight seconds for the tool selector and sixteen seconds for conversation. These limits reset on restart and do not constitute a billing cap. For multiple replicas, use shared rate limiting.
5. Unset TALLY_AI_KEY and redeploy to disable external requests. The app still works.

## Refresh and performance

- Chart totals are indexed by day, month and year on each finance refresh. The dashboard cancels superseded display requests. Paging can reuse a matching summary for 15 seconds and refetches if the record count changes.
- Report follow-ups in the same tab can reuse the prior checkup for 15 seconds. A new visit to Ask Tally or a confirmed expense, limit or goal change refreshes it. The title suggestions stay in the current page for up to a minute and are invalidated on a full account refresh. Reload after changes on another device.
- Creating a recurring rule processes only the current account. The background task still handles every account that has due entries.

## Deployment and checks

Before upgrading production, back up the database and test with a separate database. Flyway runs V3__assistant_reviews.sql on startup to create assistant_goals and reviewed_batches. Keep the existing database, JWT and Brevo settings. Rotate any previously exposed credentials. Changing JWT_SECRET signs existing sessions out.

The Dockerfile includes English Tesseract. For a non-Docker launch, install tesseract and English language data on the server PATH to use scanning. Missing OCR still allows manual entry. On Render keep the Docker runtime, deploy the updated commit, check startup logs and verify /actuator/health. The JVM and HTTP settings reduce startup work and bound resources. Render Free can still sleep. For consistent availability consider an always-on instance.

For a new local copy, run docker compose up --build in this directory and visit http://localhost:8080. Use a separate Compose project name for a disposable demo. Keep the existing project name and volumes to use your existing local records. Avoid docker compose down -v.

For optional client checks with Node.js, run `node src/test/js/conversation.test.cjs`, `node src/test/js/plus.test.cjs`, `node src/test/js/trends.test.cjs` and `node src/test/js/voice.test.cjs`. Voice tests simulate the microphone and speaker. Node.js is not required by the website. For a Maven test run, use Java 17 and mvn test. The suite uses an isolated H2 database by default and a loopback HTTP stub for provider responses. Do not point tests at production. After the Render deploy, test Ask Tally from a signed-in demo account. The existing free host can still sleep between visits.


## Optional local browser and concurrency tests

Use a disposable local database. These scripts create test accounts and expenses. They connect only to 127.0.0.1. Never use an instance connected to your real Neon database. The scripts use Python for testing only. The website itself uses Java and JavaScript.

1. Start a separate local Tally test instance using Docker Compose with an unused project name, for example `docker compose -p tallycoachtest up --build -d`. Verify that ports 8080 and 5432 are available beforehand.
2. In PowerShell, set `$env:TALLY_TEST_PORT = "8080"` for that test server. Run `python src/test/browser/concurrency.py` for the duplicate-save and parallel report checks.
3. To run the browser checks, install Playwright in a Python test environment with `python -m pip install playwright` and `python -m playwright install chromium`. Run `python src/test/browser/coach.py`. This simulates browser speech events. Test on a real phone separately.
4. Stop the test instance with `docker compose -p tallycoachtest down`. Its test volume remains available.

## Verify a deployment

1. Sign in and go to **Ask Tally > Check setup**. Use the HTTPS site in Chrome. In Windows, allow the browser under Settings > Privacy & security > Microphone. In Chrome, allow the correct input device for this site.
2. Choose **Test microphone** and speak. This uses a local audio meter. Detecting sound only checks input. If it fails, check the mute switch, device and permissions.
3. Choose **Test recognition** and say "monthly summary" in English. A pass requires a matching final transcript. The browser may use an online speech provider. Tally does not send this sample to its backend. Then use **Talk to Tally** and try a spoken question in your preferred language.
4. **Test OpenAI** checks a real tool response when the Render secret is configured. Each click can generate one API charge and counts toward the chat quota. The check uses a fixed phrase with no financial records, and never saves a transaction. If disabled, local features remain available.
5. For returning browsers, a small service worker handles slow or failed page navigation. It retries the health endpoint while the waiting page is open and stops after roughly three minutes. It does not cache financial data, answer API requests or keep the service awake in the background. First visits and browsers without a worker can still see Render's own waiting or error page. The optional Open-Tally.html desktop shortcut checks the public icon before opening the live site.

Run the optional browser checks above with **python src/test/browser/diagnostics.py** against a disposable local instance with OpenAI disabled. This uses Chromium's synthetic audio device, mocked speech transcripts and an offline-to-online transition. Run the two manual microphone steps on the actual device before relying on speech.
