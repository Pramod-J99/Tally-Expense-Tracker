# Tally v2 password recovery on Windows

Use the existing v2 project with Docker Desktop running. Place Enable-Gmail.cmd next to compose.yaml. If starting from the full archive with a previous v1 image, follow UPGRADE.md first to build v2.

1. Enable 2-Step Verification on a Gmail or Google Workspace sender account. Create an app password named Tally at https://myaccount.google.com/apppasswords. Managed accounts may block this. Use a personal sender if needed.
2. Double-click Enable-Gmail.cmd. Enter the sender Gmail address and app password locally. The launcher uses your existing expense-tracker Compose project. It checks app health, not Gmail credentials.
3. In Tally select Forgot password and enter your own registered email. Check that inbox and spam. Use the six digits within 10 minutes. Wait 60 seconds before requesting another code. Users can register with other email providers. Only the sender needs setup.
4. After restarting Windows, open Docker Desktop and run docker compose -p expense-tracker start from this directory. If recreating containers or changing the app password, run the launcher again.

The app password is passed to the Docker container, not written into the project. Docker administrators can read it. Never share container settings or secrets. Revoke the app password in Google if exposed. For a hosted application set MAIL_HOST, MAIL_PORT, MAIL_USER, MAIL_PASSWORD and MAIL_FROM using your host's secret settings. The host must allow outbound SMTP on port 587.
