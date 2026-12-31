# Tally Android preview

This is a test companion for Android 8.0 and later. Open my tracker launches the official HTTPS site in a browser custom tab or the default browser. The browser handles sign-in, speech and exports. The APK has no Android permission requests or account storage. Its native INR bill splitter works offline and divides rounding remainders across the group. It does not record an expense.

For the complete tracker in an app window, use Install Tally on the website. iPhones can install the web app from Safari. An iPhone cannot install an APK.

## Build the preview

Use GitHub Actions > Tally mobile checks > Run workflow from main. Wait for the Android preview job and download Tally-Android-preview. Extract it on your computer and transfer Tally-Preview.apk to the test phone. Check the APK with Get-FileHash before installing. Only permit installation from your chosen file manager temporarily if needed. Do not disable Play Protect. If the device blocks the install, use the web app.

To build locally on Linux, install JDK 17, zip, OpenSSL, Android SDK Platform 35 and Build Tools 35.0.0. Set ANDROID_HOME to your Android SDK directory and run `bash android/build-preview.sh` in the project root. Files appear in android/out.

Every preview build uses a new temporary signature. Uninstall a previous test APK before installing a rebuild. Your online records stay in PostgreSQL. Never use the preview signature for a public release.

## Store distribution

For Google Play, create a separate production application ID with a stable signing setup and a release Android App Bundle (AAB). Complete developer verification, financial features and data safety declarations, review access, testing as required by Play Console, and account deletion and privacy requirements. Review app functionality and content rules before submission. This preview is not a store submission.

For the Apple App Store, a separate signed iOS build and App Store Connect submission are required. An app with little functionality beyond a website can be rejected. Test on devices and review Apple's minimum functionality, account deletion and privacy rules first.
