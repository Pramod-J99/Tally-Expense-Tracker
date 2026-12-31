# Tally mobile privacy review

Working draft for the publisher. Verify the details below and publish a reviewed privacy policy and support page on a public, stable website before submitting. Confirm the legal operator, jurisdictions, effective date, retention periods for expenses, backups, security logs and support mail, and the process for exercising rights. Include the operator's legal name and contact details. This file is not a completed legal declaration.

## Data used by the phone apps

Signing in sends the email and password to Tally's Spring Boot service over HTTPS. The service checks a password hash. The mobile app holds its access token in memory. Signing out clears the local session. The mobile app does not revoke a previously issued token on the server. The website has its own browser session.

Expense entries include a title, category, amount and date linked to your account. Tally uses this information for storage and to show monthly totals and spending by category. Hosting and data processing involve Render and Neon PostgreSQL. Network infrastructure may handle IP addresses and diagnostic information. The native apps contain no ad SDKs. The split and daily plan calculations run locally. Switching to the full website opens separate web features. Document Google login, email recovery through Brevo, voice services and any external model processing separately according to the actual live configuration.

## Support and deletion

The proposed support address is tallyhelpservice@gmail.com. Confirm it receives mail and is monitored. Do not request passwords, login codes or payment information by email. Provide an authenticated in-app deletion flow and an accessible web deletion request page for the connected account before rollout. Validate deletion of linked records with a test account. Disclose any retention exceptions and timelines. A sign-out, an uninstall or a support link alone does not delete hosted records.

## Store forms to reconcile

Review data linked to the user including email, identifiers, expenses and other financial information, user-entered titles and support mail. Determine collection, sharing, usage purposes and retention from the entire service, including provider agreements and actual logging. Verify privacy manifests, required reason API use and any included SDKs from the final archive. Avoid claiming that the entire app is offline or collects no data.
