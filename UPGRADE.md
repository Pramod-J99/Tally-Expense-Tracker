# Tally 2 · Upgrade from the first release

Your Windows setup uses Docker Desktop and the Compose project named `expense-tracker`. The upgraded app reuses that project's PostgreSQL volume. Keep your original folder and a database backup.

## 1. Back up your database in Windows PowerShell

Open a **new terminal** in the old project while Docker Desktop is running. If the original terminal is showing logs, use the **+** button in IntelliJ's terminal pane. Run these commands one at a time. Stop if a command fails.

```powershell
docker compose -p expense-tracker up -d --wait db
docker compose -p expense-tracker exec -T db pg_dump -U tally -d tally -Fc -f /tmp/tally-before-v2.dump
docker compose -p expense-tracker exec -T db pg_restore -l /tmp/tally-before-v2.dump
docker compose -p expense-tracker cp db:/tmp/tally-before-v2.dump "$HOME\tally-before-v2.dump"
Get-Item "$HOME\tally-before-v2.dump"
docker compose -p expense-tracker stop
```

Check that the listing includes your expense and user tables and that the local backup has a nonzero length. Store this backup privately. It includes your email, password hash and financial records. If you repeat this process, choose another backup filename to preserve the first copy.

## 2. Open your new copy

1. Right-click **Tally-v2.zip → Extract All**. Choose a separate folder.
2. In IntelliJ use **File → Open** and pick the new **expense-tracker** folder containing **compose.yaml** and **pom.xml**.
3. Open a terminal with **Alt + F12**. Run the following commands in the new project.

```powershell
docker compose -p expense-tracker up -d --build
docker compose -p expense-tracker logs -f app
```

Wait for **Started TallyApplication**. Press **Ctrl+C** to leave this log viewer. The containers keep running because the first command used `-d`. Open [localhost:8080](http://localhost:8080) and press **Ctrl+F5**. Sign in with the same email and password. A fresh local signing key may end the old login session.

The first start applies Flyway V2 automatically. Leave V1 intact. Keep the same project name. Never use **down -v** or delete the database volume if you want to keep your records. If your account looks missing, stop and check `docker volume ls` for the original `expense-tracker_tally_data` volume and inspect the app logs before creating another account.

For future sessions run `docker compose -p expense-tracker start` or `docker compose -p expense-tracker stop`. Rebuild after changing source code.

## 3. Explore the new features

| Where | What to try |
|---|---|
| Your name or avatar | Edit the display name, add a profile photo or switch between INR and USD. JPEG, PNG and WebP photos up to 5 MB are cropped to a square and compressed locally. The sign-in email stays the same. |
| Moon or sun | Toggle dark mode. This browser remembers your choice. |
| Monthly plan → Add income | Record each salary payment or another source of income with its date. Delete an incorrect payment and add the corrected one. |
| Monthly plan → Set budget | Choose a month and set a limit. Enter zero to remove it. Spending above the limit shows an in-app warning. The banner tracks the current month. The plan shows the selected month's balance. |
| Monthly plan → Savings | See all income minus all posted expenses in the selected month, including any negative balance. Overview filters do not change this calculation. |
| Monthly plan → Add rule | Schedule a monthly bill by first payment date. A past date posts every payment due through today. Pick a future date if you've already entered this month's charge. Stop a rule to prevent future charges. Posted expenses stay editable. |
| Add expense → New category | Add a category for your account. Select it in the editor, expense filter or recurring rules. |
| Overview | Search by part of the expense title. Combine with inclusive dates and a category. The highest category and percentage reflect all matching expenses. |
| PDF or Excel | Download all matching expense rows, including other pages, with a total in your account currency. Only expense data is exported. |
| Trends | Select a month for daily bars, a year using the month picker for monthly bars, or yearly bars for the five years ending in the selected year. Select a bar to see its value and the change from the preceding period. |
| Sign in → Forgot password | Request a six-digit email code, then choose a new password. Configure mail below first. |

**Currency.** New accounts start with INR. Existing accounts retain USD. Switching currency changes the unit used for all saved amounts. It does not recalculate amounts or perform exchange-rate conversion.

**Recurrence.** Tally checks for due charges every minute while running, using India time (Asia/Kolkata). It catches up when restarted. A bill dated the 31st falls on the last day in shorter months and returns to the 31st where possible. Refresh the page to see newly scheduled charges. Stopping a rule does not reverse past charges.

## 4. Enable email password recovery

**Render Free** uses [Brevo over HTTPS](BREVO.md). Configure your verified sender and API key in Render.

**Local Gmail or SMTP** uses the steps below. Everything else works without email configuration. The repository contains no credentials. Do not post passwords or reset codes in chat.

1. Choose an SMTP provider supporting STARTTLS on port 587. For example, if Gmail allows app passwords for your account, enable two-step verification and generate a dedicated [app password](https://support.google.com/accounts/answer/185833). Use your own verified sender address.
2. Create a local file called `.env` beside `compose.yaml`. For Gmail, use the following settings with your own address and dedicated app password. Remove spaces from the generated Google app password. Keep this file private and out of Git.

```text
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your-address@example.com
MAIL_PASSWORD=your-app-password
MAIL_FROM=your-address@example.com
```

3. Run `docker compose -p expense-tracker up -d --force-recreate app`. For a native JVM with SMTP access, set the five values as runtime environment variables and restart the app.
4. Sign out and use **Forgot password?**. Enter the registered email, then check the inbox and spam folder. A code expires after 10 minutes or five unsuccessful attempts. Wait at least 60 seconds before requesting another. Successful resets invalidate prior JWTs.
5. If delivery fails, check the sender's SMTP policy, credentials, outbound port access and logs. Some free hosts restrict outbound SMTP. Apply request limits at your gateway for public deployments.

## Smoke test

Create a test account. Enter ₹25,000 in salary, set a ₹10,000 budget and add ₹11,500 in expenses for the same month. You should see ₹13,500 in savings and a ₹1,500 over-budget warning. Search for one purchase, download its report and verify that another account cannot see it.
