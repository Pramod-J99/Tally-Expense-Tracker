@echo off
setlocal
cd /d "%~dp0"
if not exist compose.yaml (
  echo Copy Enable-Gmail.cmd into your Tally v2 folder next to compose.yaml and try again.
  pause
  exit /b 1
)
docker info >nul 2>&1
if errorlevel 1 (
  echo Open Docker Desktop and wait for Engine running, then try again.
  pause
  exit /b 1
)
echo Tally - enable password reset emails for all registered users
echo Use a dedicated Gmail sender with 2-Step Verification.
echo Generate an app password at https://myaccount.google.com/apppasswords
echo Never use your regular Google password. Docker admins can inspect container settings.
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $env:MAIL_HOST='smtp.gmail.com'; $env:MAIL_PORT='587'; $env:MAIL_USER=(Read-Host 'Gmail or Google Workspace sender address').Trim(); if($env:MAIL_USER -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$'){throw 'Enter a valid Google email address'}; $env:MAIL_FROM=$env:MAIL_USER; $secret=Read-Host '16-character Google app password' -AsSecureString; try { $env:MAIL_PASSWORD=[System.Net.NetworkCredential]::new('', $secret).Password.Replace(' ',''); if($env:MAIL_PASSWORD -notmatch '^[a-zA-Z0-9]{16}$'){throw 'Invalid app password format'}; docker compose -p expense-tracker -f compose.yaml up -d; if($LASTEXITCODE -ne 0){throw 'Docker startup failed. Check the messages above.'} } finally { Remove-Item Env:MAIL_PASSWORD -ErrorAction SilentlyContinue; $secret.Dispose() }; Write-Host 'Waiting for Tally...'; for($i=0;$i -lt 60;$i++){ Start-Sleep -Seconds 2; try { $health=Invoke-RestMethod -Uri 'http://127.0.0.1:8080/actuator/health' -TimeoutSec 3 } catch {continue}; if($health.status -eq 'UP'){Write-Host 'Tally is running. Test Forgot password with your registered address to verify delivery.'; Start-Process 'http://localhost:8080'; exit 0} }; throw 'Startup timed out. Check docker compose logs app.'"
pause
