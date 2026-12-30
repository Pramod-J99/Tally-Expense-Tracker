# Browser checks

Run these scripts from the repository root against a **disposable local test database**. They create test users, income, expenses, savings goals and other data. Never point the local server at a live database. Use local-only credentials, no real Brevo or AI key, and no external SMTP relay.

1. Install Python 3, then run `python -m pip install playwright aiosmtpd` and `python -m playwright install chromium`. For the receipt test the server needs Tesseract with English data. The Compose image includes it.
2. Use a fresh folder and Compose project with an unused local port. For example, in PowerShell run `docker compose -p tallytest up --build -d` and check that http://127.0.0.1:8080/actuator/health is UP.
3. In PowerShell, from the repository folder, run the following. These tests do not need a real Google client or microphone.

```powershell
$env:TALLY_TEST_PORT = "8080"
Get-ChildItem src/test/browser/*.py | ForEach-Object {
    python $_.FullName
    if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

4. For the optional email test, run the Java app **directly on the same host as the test** with a disposable local DB. Set MAIL_HOST to 127.0.0.1, MAIL_PORT to 18444 and MAIL_FROM to test@example.org. Leave MAIL_USER, MAIL_PASSWORD and BREVO_API_KEY empty. Set TALLY_TEST_SMTP to 18444 in the test shell and run journey.py. The script starts an in-memory inbox and closes it when finished.
5. Stop the local stack with `docker compose -p tallytest stop`. For JavaScript checks run `Get-ChildItem src/test/js/*.cjs | ForEach-Object { node $_.FullName }`. Java tests run with `mvn clean verify`.

| Script | Coverage |
| --- | --- |
| ai_chat.py | Spending and transfer previews, follow-ups, simulated browser AI and cloud chat, privacy and history reset |
| theme_money.py | Tab hover contrast, calculator precision and draft transfer, borrowing, loan follow-ups and date questions |
| google.py | Emulated Google provider callback, account linking, cancellation, password rejection, disabled fallback |
| journey.py | Sign-up and login, optional recovery, expense lifecycle, settings, labels, filters, exports, budget, recurrence, failed refresh |
| layout.py | Ten widths across four tabs, optional screenshots via TALLY_SCREENSHOTS |
| diagnostics.py | Offline recovery, synthetic audio, permissions and disabled cloud AI |
| concurrency.py | Repeated confirmations, concurrent saves and reporting |
| coach.py | Financial assistant and coaching features |
| recovery.py | Local simulated hosting interruption and recovery |
| voice_receipt.py | Scripted multilingual speech plus real OCR from a fabricated receipt |

Real Google account selection, hardware speech recognition, live email deliverability and paid AI requests require separate manual checks with the relevant providers. Use **Ask Tally > Check setup** for the microphone and optional AI connection.
