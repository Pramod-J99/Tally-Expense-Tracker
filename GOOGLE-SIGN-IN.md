# Turn on Continue with Google

The button appears on Sign in and Create account after you set a **Web application client ID**. Tally uses Google's official Identity Services popup. Email login stays available when the provider is disabled or blocked.

## 1. Create the Google client

1. Sign in to [Google Cloud Console](https://console.cloud.google.com/) with the account that should own this project. Choose or create a project, for example **Tally Expense Tracker**.
2. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). If prompted, select **Get started**. Enter the app name, support email and developer contact. Choose **External** for users outside your organization. Use accurate branding and follow Google's prompts. No Gmail, Drive or Calendar permissions are needed.
3. In **Audience**, add your own account as a test user while in Testing. To open access to others, complete any required branding or policy checks and publish the app in Google Auth Platform. A school administrator may restrict third-party sign-in.
4. Go to [Clients](https://console.cloud.google.com/auth/clients), choose **Create client**, then **Web application**. Give it a name such as **Tally Web**.
5. Under **Authorized JavaScript origins**, add the exact site origin, including https. For the existing deployment use `https://tally-expense-tracker.onrender.com`. A new deployment must use its own origin. Leave off /dashboard.html and the trailing slash. For local testing use a separate development client with `http://localhost` and `http://localhost:8080`.
6. Leave redirect URIs empty for this popup callback. Create the client. Copy the **client ID** ending in `.apps.googleusercontent.com`. No client secret, downloaded JSON, API key or billing upgrade is required by this integration. Keep any secret private.

## 2. Set one value

In [Render](https://dashboard.render.com/) choose **My Workspace > Tally-Expense-Tracker > Environment > Edit > Add Environment Variable**. Set `GOOGLE_CLIENT_ID` to the Web client ID, without quotes. Keep your existing variables. Choose **Save and deploy** and wait for **Live**.

For Docker on your computer, put `GOOGLE_CLIENT_ID=your-web-client-id` in the local .env file. Run `docker compose up -d --build` and use http://localhost:8080. The Web client ID is public by design.

## 3. Check the result

- Open a private browser window on the authorized origin. Choose **Continue with Google**. Select a verified Gmail or managed Google Workspace account. A new user should see an empty dashboard.
- Sign out, then sign in again with the same account. Previously saved expenses should remain.
- If an email account with that address already exists, confirm its **Tally password** once to link it. Never enter a Google password into Tally. Use Forgot password if needed. Cancel leaves the account unchanged.
- If the button is absent, visit `/api/auth/google` on that deployment. An empty clientId means configuration is missing or malformed. Check extensions that block Google scripts and allow popups. For origin errors, match the scheme, host and port and allow time for Google settings to propagate. Reload after 30 minutes or a server restart for a fresh challenge.
- To disable new sign-ins via Google, remove GOOGLE_CLIENT_ID and redeploy. Confirm password recovery works first so Google-only users can establish a local password.

## Security notes

The server verifies the signed ID token with Google's public keys, expected audience, issuer, verified email, timestamps and one-time nonce. Only Gmail and verified hosted-domain accounts are accepted. Other email addresses can use ordinary registration. Tally stores the Google subject on the same user record. Email changes and conflicting identities are rejected. Only the normal Tally session is persisted in the browser. No Google refresh token is requested.

Nonce storage is bounded and local to the single server. Use a shared, atomic one-use store before running multiple replicas. For public scale, rate-limit sign-in, recovery and account linking, monitor errors without logging credentials and provide a reviewed recovery process for changed addresses.

[Google setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) | [Server-side verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token)
