@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"
where keytool >nul 2>nul || goto missing
where jarsigner >nul 2>nul || goto missing
set "DIR=%LOCALAPPDATA%\TallyUpload"
set "KEY=%DIR%\upload.p12"
set "SOURCE=Tally-unsigned.aab"
if not exist "%SOURCE%" set "SOURCE=..\out\Tally-unsigned.aab"
if not exist "%SOURCE%" goto fail
if exist "Tally-Play.aab" (
  echo Rename the previous Tally-Play.aab before signing again.
  goto fail
)
if exist "%KEY%" goto sign
echo Only create a new upload key for a new Play app.
echo If you have already created one, CANCEL and restore it first.
choice /M "Create your permanent upload key on this PC"
if errorlevel 2 exit /b 1
if not exist "%DIR%" mkdir "%DIR%"
if errorlevel 1 goto fail
echo Choose a strong unique password and store it in a password manager.
keytool -genkeypair -alias upload -storetype PKCS12 -keystore "%KEY%" -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Tally Android Upload"
if errorlevel 1 goto fail
:sign
echo Signing. Enter your upload keystore password when asked.
jarsigner -keystore "%KEY%" -storetype PKCS12 -sigalg SHA256withRSA -digestalg SHA-256 -signedjar "Tally-Play.aab" "%SOURCE%" upload
if errorlevel 1 goto fail
jarsigner -verify -strict -keystore "%KEY%" -storetype PKCS12 "Tally-Play.aab" upload
if errorlevel 1 goto fail
echo Verification succeeded. Back up "%KEY%" securely and separately from the password.
echo Only upload Tally-Play.aab to Google Play Console. Never upload the private key.
pause
exit /b 0
:missing
echo Install a full JDK 17 or newer. Add its bin folder to PATH and reopen this file.
:fail
echo Signing stopped. Do not upload any output from a failed run.
pause
exit /b 1
