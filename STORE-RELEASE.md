# Tally mobile release guide

Use the web app while you enroll. The mobile projects are release candidates. The online database remains on Neon, and the API points to https://tally-expense-tracker.onrender.com/. No store listing or paid service is created by these builds.

## Start here

1. Check that the name is available and that you have the rights to publish under it. The proposed identifier for both stores is **io.github.pramodj99.tally**. Confirm availability before the first upload. If changing it, update the Android manifest and Java packages, generated code references, iOS project.yml and simulator checks, then rebuild. Never reuse the old preview app ID.
2. Try **mobile/out/Tally-QA.apk** on a test Android device running Android 8 or newer. Verify its SHA-256 against the included file. The short-lived QA key is for tests only. Uninstall this QA build before another build or a Google Play installation. Keep Play Protect enabled.
3. The native tracker uses existing email/password accounts. Google login, account creation, password recovery and the AI assistant live on the website and use a separate browser session. Expenses and weekly totals use your account currency. Standalone budget and bill tools use INR. After a network interruption, check the ledger before resubmitting a purchase.
4. Test only with a dedicated synthetic account. Verify login, sign-out, wrong password, no expenses, a single recorded expense, categories, month rollover, currency changes, app restart and network timeout. Compare signed-in totals with the website and confirm account isolation. Never test deletion with personal records.

## Google Play on Windows

1. Enroll at https://play.google.com/console/signup and follow its identity, contact, device and fee prompts. Use a developer identity you control. Review the account type and current requirements. Create a free app in the console when ready.
2. For a **new** upload identity, install a full JDK 17 or newer and confirm keytool and jarsigner are on PATH. Inspect mobile/android/Sign-Tally.cmd in a text editor. Run it from the extracted ZIP. It signs mobile/out/Tally-unsigned.aab, prompts privately for a keystore password and verifies mobile/android/Tally-Play.aab. The key file stays in %LOCALAPPDATA%\TallyUpload\upload.p12. Keep an encrypted offline backup, with the password stored separately. Never send either through chat or commit them. This key signs uploads. Google Play App Signing manages the distribution key.
3. Use the signed AAB for internal testing. Test installation from Play, review the pre-launch reports and complete any closed testing and production access requirements that Play Console shows for the account. Increase versionCode before each new upload.
4. Complete the store checklist below before requesting public release. Do not use the test APK or unsigned AAB as a store upload.

## Apple App Store

1. Enroll at https://developer.apple.com/programs/enroll/ and complete the membership, identity and legal steps with your Apple Account. Confirm that the intended team owns the app identifier. Register it and create the corresponding iOS app record in App Store Connect.
2. On a Mac use Xcode with a currently accepted iOS SDK. Open Tally.xcodeproj from the generated Xcode package, or install XcodeGen and run `bash mobile/ios/prepare.sh` in the source repository. Select the Tally target, your Apple team and automatic signing. Verify bundle ID and build number. The project targets iPhone on iOS 16 or later.
3. Run on a physical device. Select the generic iOS device destination, choose Product > Archive, then use Organizer > Distribute App > App Store Connect. The unsigned archive cannot be uploaded as-is. Use a signed archive for TestFlight, check the processed build and complete review details. Increase the build number for each new upload.
4. Add real store screenshots, finish declarations and submit for review only after verifying the release checklist.

## Before submitting either store

- Review mobile/store/listing.md and mobile/store/privacy-review.md. Confirm a monitored support address, public support page, effective privacy policy, retention terms, and working account deletion flow for the web service and mobile users. Current support contact alone is insufficient for a self-service deletion requirement.
- Test with two distinct accounts and check currency, saved expenses and token expiry on real devices. Check that the deployed API is available during review. Free hosting can sleep. Do not expose personal accounts, private keys or developer credentials to reviewers.
- Confirm current target SDK requirements, age rating, data safety, financial features, availability, accessibility and encryption declarations. Supply private reviewer credentials for a dedicated test account directly in each console.
- Use internal testing and TestFlight first. After approval, use a limited rollout where available. Watch for startup errors, failed saves and slow API responses before expanding.

## Rebuild

Source lives on the mobile/store-builds branch. GitHub Actions runs the Tally store candidates workflow for mobile changes. The Android job verifies the pinned Bundletool download and creates an unsigned AAB plus a test APK. Use JDK 17, Android platform 36, build tools 36.0.0 and Bundletool 1.18.2 to run mobile/android/build.sh and mobile/android/check.sh on Linux. The iOS job builds with Xcode and runs the simulator check. The jobs have read-only repository permissions and require no signing secrets. No uploads to either store occur.
