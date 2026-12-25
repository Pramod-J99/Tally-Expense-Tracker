# Tally · Reset emails on Render

The public app sends password reset codes with the [Brevo transactional email API](https://developers.brevo.com/reference/sendtransacemail) over HTTPS. The existing Gmail setup still works on your laptop. This change needs no database changes.

## Activate delivery

1. Sign in to [Brevo](https://app.brevo.com/). In Settings, open **Senders, Domains & Dedicated IPs** and select **Senders**. Add your Tally sender if needed, use **Tally Support** as its name, then complete verification in that inbox. If Brevo requires domain authentication or approval for transactional emails, complete it first. A verified domain you control is best for deliverability.
2. Open **SMTP & API → API Keys**. Generate a dedicated API key named Tally Render. Keep the key private. An SMTP key or Gmail app password will not work.
3. In [Render](https://dashboard.render.com/) open the existing **Tally-Expense-Tracker** service. Choose **Environment → Edit**. Keep all existing database and JWT settings. Add the following two variables in the dashboard, without quotes.

| Key | Value |
|---|---|
| BREVO_API_KEY | The API key copied from Brevo |
| MAIL_FROM | The exact verified sender email address, by itself |

4. Save and deploy the latest commit containing this update. If auto-deploy is disabled, select **Manual Deploy → Deploy latest commit**. Wait for **Live**. Keep the API key out of Git, screenshots, browser code, logs and chat. Replace any exposed key in Brevo and Render.
5. Open the public Tally website. Use a test account registered on the public site. Choose **Forgot password → Email code**. Check the inbox and spam folder for a six-digit code. Use it within ten minutes, then log in with your new password. The account on your laptop is separate. Try a second test account to verify routing.

## Check delivery

- A missing mail configuration returns HTTP 503. Check both variable names, the deployed commit and the service restart.
- The public request has the same response for unknown accounts, a repeat within 60 seconds and delivery attempts. A 204 response alone does not prove delivery. A failed send invalidates its code. Five wrong attempts invalidate a code. A successful reset revokes the user's previous tokens.
- Render application logs show the provider status without addresses, keys or codes. An HTTP 401 suggests a missing or invalid API key, 403 an account or IP restriction, 400 invalid request or sender details, and 429 a sending limit. If Brevo accepted a message, check **Transactional → Logs** in Brevo for delivery, blocking or bounce details. Restrict access to those logs since messages contain codes.
- If a password reset email fails, wait at least 60 seconds before requesting another. Keep the reset form open to enter the code. To request a new one, close it and choose Forgot password again.
- The app sends to Brevo only when BREVO_API_KEY is set. It requires MAIL_FROM in this mode and never retries through SMTP. Do not enter your Gmail password in Render. For local SMTP use the existing Windows launcher without a Brevo key.
- Add rate limits at your gateway for public auth endpoints and monitor the provider's quota before inviting other people. The existing cooldown is per account. It is not a global quota.
