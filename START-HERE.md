# Tally | Start here

**Already using the live app?** Open [Tally](https://tally-expense-tracker.onrender.com/). Your hosted data lives in the configured Neon database. The ZIP contains code and setup files only. It excludes accounts, real secrets and personal finance records.

**Want Google login?** Follow [GOOGLE-SIGN-IN.md](GOOGLE-SIGN-IN.md) to create the Web client and set one Render variable. Keep your existing database and JWT settings.

## Run on Windows with Docker Desktop

1. Extract the whole ZIP. In File Explorer go into **expense-tracker**, the folder containing compose.yaml and pom.xml. Start Docker Desktop in Linux containers mode.
2. Click the folder address bar, type `powershell` and press Enter. Run the commands below. The first build downloads Java dependencies and runs tests.

```powershell
docker compose up --build -d
docker compose logs -f app
```

3. When the log says **Started TallyApplication**, press Ctrl+C to leave the logs. Visit [localhost:8080](http://localhost:8080) and create a local account. If port 8080 or 5432 is occupied, stop the conflicting local service first.
4. To stop, run `docker compose stop`. To resume, run `docker compose start`. Avoid deleting the volume. The laptop database is separate from the online one.

**Existing local project**. Back up your database as described in [UPGRADE.md](UPGRADE.md). Keep the same Compose project name, folder and .env. In a clean checkout on main run `git pull --ff-only` followed by `docker compose up --build -d`. Save any local changes before updating. Flyway applies outstanding migrations automatically. V4 adds a nullable, unique Google identifier and leaves existing users unlinked.

## Use the packaged Java app

The complete release ZIP includes **dist/tally.jar**. Install Java 17 and PostgreSQL. With Docker Desktop you can start just the local database with `docker compose up -d db`. Once the database is healthy, run `java -jar .\dist\tally.jar` from the extracted folder. Run one app at a time. For OCR on the standalone JAR, put Tesseract and its English language data on PATH. The Docker build includes both. A Git checkout builds the JAR with `mvn clean verify` in target.

## Deploy on Render

**Existing service**. A push to main is configured to deploy automatically. Check the latest revision on the Deploys tab. If needed, select **Manual Deploy > Deploy latest commit**. Keep existing environment values. Avoid creating a second service against the production database.

**Fresh installation**. Use a new database and a new service.

1. Create a Neon PostgreSQL project near the app, for example Singapore. Under Connect, select the correct branch, database and role. Use a direct connection. Keep the password private.
2. Push the source folder to your GitHub repository with Dockerfile and render.yaml at its root. Leave out .env, dist, target and any local backups. Review every staged file for secrets.
3. On Render choose **New > Blueprint**, connect the repository and review render.yaml. It defines a Docker web service on Free with a generated JWT secret. Review the plan and limits before creating it. Supply the three Neon values below. The host is the part after @ and before the slash in the Neon URL.
4. If creating a Web Service manually instead, select Docker, set the health path to `/actuator/health`, set `SPRING_PROFILES_ACTIVE=prod` and generate a unique random `JWT_SECRET` of at least 32 bytes. Add the same three database values. Leave PORT to Render.

| Variable | What to enter |
| --- | --- |
| DB_URL | `jdbc:postgresql://YOUR_HOST:5432/neondb?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory` |
| DB_USERNAME | The exact Neon role, often neondb_owner |
| DB_PASSWORD | The raw Neon role password from Connect > Show password |

Replace YOUR_HOST and use the actual database name. Keep credentials outside the URL. Never reuse a secret shown in a screenshot. Rotate exposed database passwords at Neon and update Render, and replace exposed JWT signing keys in Render. Changing JWT_SECRET logs everyone out.

## Optional services and release checks

- [Google sign-in](GOOGLE-SIGN-IN.md) uses GOOGLE_CLIENT_ID. [Email recovery](BREVO.md) uses BREVO_API_KEY and MAIL_FROM, a verified sender. Renew credentials before expiry.
- [Ask Tally](ASK-TALLY.md) includes local queries, goals and receipt scanning. Optional OpenAI features require TALLY_AI_KEY and may incur API charges. Use Check setup on a supported browser over HTTPS or localhost. Grant microphone access only when needed.
- After **Live**, check that /actuator/health returns UP. Sign up with a test address, save an expense, filter, export, sign out and sign in again. Test OTP delivery and Google separately with accounts you control.
- Render Free can sleep after inactivity. A first visit may take minutes. Check Events and Logs if 502 persists. Returning visitors can get automatic retries. No free hosting plan guarantees uninterrupted or instant responses.
- For rollback, choose the last working deployment under Deploys. Leave V4 and the data in place. Keep a backup before upgrades. Check Flyway compatibility in staging before rolling back an older application.
- See [README.md](README.md) for build, API, tests and deployment alternatives. The .env.example is a blank template. Docker Compose reads .env. Standalone Java requires environment variables in its process.
