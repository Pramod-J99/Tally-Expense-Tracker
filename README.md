# Tally 2 · Personal expense tracker

[Open Tally](https://tally-expense-tracker.onrender.com/) | [Start here and deploy](START-HERE.md) | [Enable Continue with Google](GOOGLE-SIGN-IN.md) | [Assistant preview](docs/assistant.png) | [Startup shortcut](Open-Tally.html)

**Sign in** with email and password or configure a Google Web client for Gmail and managed Workspace accounts. Existing accounts must confirm their Tally password once before linking. The Google button stays hidden until the app receives a validly formatted client ID.

**Calculator** is in Overview and the expense form. Use the keypad or type a calculation to split a bill, add a tip or apply a discount. Results transfer to an editable draft. [Calculator preview](docs/calculator.png) | [Dark mode chat](docs/assistant-dark.png)

**[Ask Tally instructions](ASK-TALLY.md)** · Open **Ask Tally > AI options** to choose Smart plan, on-device chat where supported, or optional GPT-4.1 mini. Try “I want to spend 6000” and “What about 4000 instead?” Open **Ask Tally > Check setup** to test microphone input, speech recognition and the optional OpenAI connection.

**Already using Tally?** Follow the [Windows upgrade and feature guide](UPGRADE.md) before starting the new version. It includes backup steps, INR settings and email password recovery.

[Monthly plan](docs/monthly-plan.png) · [Dark mode](docs/dark.png)

Tally is a multi-user Spring Boot application for tracking personal spending. Register an account, record a purchase, then click a category in the chart to see the underlying expenses. Select a preset or a custom date range to focus on a particular period. All totals cover **every matching page**. Each account starts empty.

**Quick start** · Install Docker with Compose, open a terminal in the folder containing `pom.xml`, run `docker compose up --build`, then visit [localhost:8080](http://localhost:8080). Select **Create account** the first time.

[Run locally](#local-setup) · [Architecture](#architecture) · [API](#api-reference) · [Tests](#verification) · [Deploy](#deploy-to-render) · [Interview guide](#interview-guide) · [Project tree](#project-tree)

![Dashboard with illustrative expenses](docs/dashboard.png)

[Sign-in screen](docs/sign-in.png) · [Mobile dashboard](docs/mobile.png)

The screenshots show fictional data from a browser test. No demo credentials or seed expenses are installed.

## Local setup

### Option A · Everything in Docker

1. Install [Docker Desktop](https://docs.docker.com/get-started/get-docker/) or Docker Engine with Compose v2. Verify `docker compose version`. Make sure ports 5432 and 8080 are free.
2. Unzip the download and open a terminal inside `expense-tracker`.
3. Start PostgreSQL 17 and the Java app. The first build downloads dependencies and runs the test suite.

```sh
docker compose up --build
```

4. Wait for `Started TallyApplication`. Open the [website](http://localhost:8080), [Swagger UI](http://localhost:8080/swagger-ui/index.html) or [health check](http://localhost:8080/actuator/health).
5. Stop with Ctrl+C and `docker compose down`. The named volume keeps the database between runs. The default local signing key changes on restart, so sign in again. Compose publishes both ports on loopback only.

### Option B · Run Java in an IDE or terminal

Install JDK 17 and Maven 3.9+. Check `java -version` and `mvn -version`. If you use IntelliJ, import `pom.xml` as a Maven project, choose the JDK, and enable annotation processing for Lombok. Start only the database with Docker, or use the native instructions below.

```sh
docker compose up -d --wait db
mvn clean verify
mvn spring-boot:run
```

You can also run `TallyApplication.main` in the IDE or `java -jar target/tally.jar` after the build. Use one launch method at a time. No Node.js installation or frontend server is required.

**Using an existing PostgreSQL installation.** Run these commands as a PostgreSQL administrator in `psql` for a fresh local installation. The password here matches local development defaults. Keep it confined to your computer.

```sql
CREATE ROLE tally LOGIN PASSWORD 'tally_local';
CREATE DATABASE tally OWNER tally;
```

Then run `mvn spring-boot:run`. Flyway applies pending schema migrations automatically. Hibernate validates the resulting schema. To make a later change, add a new numbered migration and keep applied migrations unchanged.

### Runtime configuration

Spring reads OS environment variables and IDE run configuration variables. A standalone `.env` file is not automatically loaded by `java -jar`. Keep secrets out of source control, the Docker build context, logs and screenshots.

| Variable | Local default | Meaning |
|---|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5432/tally` | PostgreSQL JDBC URL without embedded credentials. Compose substitutes host `db`. |
| `DB_USERNAME` | `tally` | Login role with rights to migrate the application schema |
| `DB_PASSWORD` | `tally_local` | Database password, supplied separately in raw form |
| `JWT_SECRET` | Fresh random 32-byte key on startup | Supply a high-entropy secret of at least 32 UTF-8 bytes. All replicas need the same value. |
| `GOOGLE_CLIENT_ID` | Disabled | Public Web client ID for Google Identity Services. Configure the exact site origin in Google Auth Platform. |
| `BREVO_API_KEY`, `MAIL_FROM` | Disabled | Transactional email API key and verified sender address for recovery. |
| `TALLY_AI_KEY` | Disabled | Optional server-side OpenAI API key for enhanced assistant features. |
| `JWT_TTL` | `PT1H` | ISO 8601 duration, e.g. `PT30M` for 30 minutes |
| `DB_POOL_SIZE` | `5` | Maximum open connections per application instance |
| `PORT` | `8080` | HTTP listening port. Render injects this value. |
| `SPRING_PROFILES_ACTIVE` | Default locally, `local` in Compose | Docker image defaults to `prod`. That profile requires external database settings and a signing key. |
| `API_DOCS_ENABLED` | `true` locally, `false` in prod | Enables both OpenAPI and Swagger UI |

Generate a persistent secret locally with `openssl rand -hex 32`. Each invocation produces a new value. It is used as text. Rotating it invalidates all earlier tokens. Store the result in your deployment secret settings.

**Troubleshooting.** If port 8080 is occupied, stop the other server or set `PORT=8090` for a native run. With Compose, change the host side of the app port mapping. If the database connection fails, check the hostname, database name, account, TLS settings and `docker compose logs db`. A previously initialized volume retains its original database credentials. If an old token stops working, sign in again.

## Architecture

```mermaid
flowchart TD
    Browser["Browser · Bootstrap 5 + HTML + CSS + Fetch"]
    Static["Spring MVC static resources"]
    Security["Spring Security filter chain"]
    JWT["JwtAuthenticationFilter + JwtService"]
    Auth["AuthController → AuthServiceImpl"]
    Manager["AuthenticationManager + BCrypt"]
    Expense["ExpenseController → ExpenseServiceImpl"]
    Mapping["ExpenseMapper → response DTOs"]
    Users["UserRepository"]
    Data["ExpenseRepository · owner-scoped JPQL"]
    DB[("PostgreSQL · app_users + expenses")]
    Flyway["Flyway migrations"]
    Browser -->|GET pages and assets| Static
    Browser -->|JSON requests| Security
    Security -->|Public auth routes| Auth
    Auth --> Manager --> Users
    Auth -->|Register| Users
    Auth -->|Issue token| JWT
    Security -->|Bearer token| JWT
    JWT -->|Load current user| Users
    JWT -->|Authenticated principal| Expense
    Expense --> Data
    Expense --> Mapping -->|JSON| Browser
    Users --> DB
    Data --> DB
    Flyway --> DB
    Security -->|Authenticated| Finance["FinanceController · profile, income, labels and budgets"]
    Finance --> JDBC["JdbcTemplate"]
    Recurring["RecurringService · scheduled once per minute"] --> JDBC
    Security -->|Public recovery| Recovery["RecoveryController"]
    Recovery --> JDBC
    Recovery --> Mail["ResetMailer · Brevo HTTPS or SMTP with STARTTLS"]
    JDBC --> DB
```

### Trace one request as you learn

1. In `static/app.js`, find the expense form handler. It sends a JSON request through `api()`, which adds the bearer header.
2. `JwtAuthenticationFilter` verifies the token through `JwtService` and loads the account by its signed subject. Spring Security requires the user role on every expense route.
3. `ExpenseController.create` receives the principal and validates `ExpenseRequest`. The payload has no owner, ID or creation timestamp.
4. `ExpenseServiceImpl.create` starts a transaction, attaches the principal to a new `Expense` and calls `ExpenseMapper`. The repository saves it. The mapper returns a DTO without the password or user object.
5. The controller returns HTTP 201 and a `Location` header. JavaScript refreshes the page and the summary.
6. For a learning exercise, set breakpoints at the filter, controller and service. Edit the same row and watch Hibernate persist the change at commit without a second `save` call.

### Data and privacy

- `app_users.id` has a one-to-many relationship with `expenses.user_id`. The owning side is a lazy `@ManyToOne`. The database enforces a foreign key and a non-null owner.
- Each single-row lookup includes both IDs. A missing expense and a different user's expense both return 404. The paginated query, its count and the grouped summary all require the authenticated account ID.
- Each account has one currency. Existing accounts retain USD and new accounts use INR. Changing it changes the displayed unit only. The database stores `NUMERIC(12,2)` and Java uses `BigDecimal`. There is no foreign-exchange conversion.
- Purchase dates are calendar days. Creation and expiry timestamps are UTC instants. Records sort by expense date descending, then ID descending for stable pagination of equal dates.
- The browser stores the JWT, expiry and public user profile in `localStorage` as requested. A browser navigation cannot attach a custom bearer header, so `dashboard.html` is a public HTML shell. JavaScript redirects signed-out visitors and the server separately protects every data operation.
- Login and registration use BCrypt with cost 12. Tokens are signed with HS256 and carry a subject, issuer, issue time, expiry and unique token ID. A signed JWT is readable by its holder. Passwords never appear in it.
- Sign-out removes the local session, including in other tabs through storage events. An already copied token remains usable until expiry, password reset or signing-key rotation. Same-origin scripts can read local storage. The app restricts scripts via CSP, serves dependencies locally, and renders user content with DOM text methods.

## API reference

Base URL for local use is `http://localhost:8080`. Send `Content-Type: application/json` with request bodies. All expense and finance operations require `Authorization: Bearer <token>`. Registration and login return the same response shape and both sign you in immediately.

| Method | Path | Input | Success |
|---|---|---|---|
| POST | `/api/auth/register` | Full name, email, password | 201 · token, expiry and account |
| GET | `/api/auth/google` | None | 200 · client ID and one-use challenge, empty when disabled |
| POST | `/api/auth/google` | Google credential, optional Tally password for linking | 200 · session, 409 · link confirmation, 401 · rejected |
| POST | `/api/auth/login` | Email and password | 200 · token, expiry and account |
| POST | `/api/auth/forgot-password` | `{"email":"maya@example.org"}` | 204 · generic response. [Email configuration](BREVO.md) required. |
| POST | `/api/auth/reset-password` | Email, six-digit string `code` and new `password` | 204 · all old tokens revoked |
| GET | `/api/finance` | None | 200 · name, currency, photo, labels, budgets, entries and daily spending |
| PUT | `/api/finance/profile` | `{"fullName":"Maya","currency":"INR","photo":null}` | 204 · photo accepts a JPEG data URL up to 180,000 characters or null to remove |
| PUT | `/api/finance/budget` | `{"month":"2026-05","amount":10000}` | 204 · zero clears the limit |
| POST | `/api/finance/labels` | `{"name":"Education"}` | 204 · private label up to 32 characters |
| POST | `/api/finance/entries` | `{"title":"Salary","amount":30000,"date":"2026-05-01"}` | 204 · include `category` for a monthly expense rule instead of income |
| DELETE | `/api/finance/entries/{id}` | Income or recurring entry ID from the finance response | 204 · removes the income or stops future charges |
| POST | `/api/expenses` | Expense JSON | 201 · saved expense and `Location` header |
| GET | `/api/expenses` | Optional filters, page and size | 200 · page of your expenses |
| GET | `/api/expenses/{id}` | Positive integer ID | 200 · one expense |
| PUT | `/api/expenses/{id}` | ID and full replacement JSON | 200 · updated expense |
| DELETE | `/api/expenses/{id}` | Positive integer ID | 204 · no body |
| GET | `/api/expenses/summary` | Optional filters | 200 · total, count and category totals |
| GET | `/actuator/health` | Public | 200 · `{"status":"UP"}` when healthy |
| GET | `/v3/api-docs` | Public when docs are enabled | 200 · OpenAPI document |
| GET | `/swagger-ui/index.html` | Public when docs are enabled | 200 · interactive explorer |

### Try it in Swagger

1. Open [Swagger UI](http://localhost:8080/swagger-ui/index.html). Select **POST /api/auth/register**, then **Try it out**. Enter the registration JSON below and execute.
2. Copy just the returned `token` value. Select **Authorize** and paste it without quotes or the word `Bearer`. Swagger supplies the header prefix.
3. Create an expense, then run the list and summary endpoints. Use the actual ID returned by the server for read, edit and delete. Repeat with a second account to check isolation.

### Registration and login

Registration requires a nonblank full name up to 100 characters, a valid email up to 254 characters and a nonblank password of at least eight Java characters and at most 72 UTF-8 bytes. Emails are trimmed and lowercased. Passwords are never trimmed.

```json
{
  "fullName": "Maya Bennett",
  "email": "maya@example.org",
  "password": "A sample phrase for local practice 42!"
}
```

Login uses these fields.

```json
{
  "email": "maya@example.org",
  "password": "A sample phrase for local practice 42!"
}
```

Example successful response with the signing token redacted for display. Use the value from your own response.

```json
{
  "token": "[redacted]",
  "expiresAt": "2026-05-23T15:30:00Z",
  "user": {
    "id": 1,
    "fullName": "Maya Bennett",
    "email": "maya@example.org",
    "role": "USER"
  }
}
```

### Create, read and update

`POST /api/expenses` and `PUT /api/expenses/41` accept the same body. Omit `description` or use `null` to clear the note. All other fields are required. Server-managed fields such as `userId` are rejected.

```json
{
  "title": "Groceries",
  "description": "Weekly shop",
  "amount": 84.50,
  "category": "FOOD",
  "expenseDate": "2026-05-23"
}
```

Use a nonblank title up to 120 characters and a note up to 500 characters. Amounts must be JSON numbers between 0.01 and 9999999999.99 with up to two decimal places. Categories are `FOOD`, `TRANSPORT`, `UTILITIES`, `ENTERTAINMENT`, `HEALTHCARE`, `SHOPPING` and `OTHER`.

Example response for create, get or update.

```json
{
  "id": 41,
  "title": "Groceries",
  "description": "Weekly shop",
  "amount": 84.50,
  "category": "FOOD",
  "expenseDate": "2026-05-23",
  "createdAt": "2026-05-23T14:35:00Z"
}
```

`DELETE /api/expenses/41` returns 204 with an empty response on success. A subsequent get or delete returns 404.

To use a custom category on an expense or recurring rule, create a label and send both `"category":"OTHER"` and `"customCategory":"Education"`. Omit the optional custom category for a standard expense. The response adds the nullable `customCategory` field to expense objects and category totals.

### List, filter and summarize

| Parameter | Applies to | Behavior |
|---|---|---|
| `q` | List and summary | Case-insensitive literal substring of the title |
| `label` | List and summary | Exact custom category name. Omit the category parameter when using this. |
| `category` | List and summary | One uppercase category. Omit for all. |
| `startDate` | List and summary | Inclusive lower bound, `YYYY-MM-DD` |
| `endDate` | List and summary | Inclusive upper bound. Either date can be omitted. |
| `page` | List | Zero-based, default 0 |
| `size` | List | 1–100, default 10. The built-in UI requests 8. |

`GET /api/expenses?category=FOOD&startDate=2026-05-01&endDate=2026-05-31&page=0&size=10`

```json
{
  "content": [
    {
      "id": 41,
      "title": "Groceries",
      "description": "Weekly shop",
      "amount": 84.50,
      "category": "FOOD",
      "expenseDate": "2026-05-23",
      "createdAt": "2026-05-23T14:35:00Z"
    }
  ],
  "page": 0,
  "size": 10,
  "totalElements": 1,
  "totalPages": 1
}
```

`GET /api/expenses/summary?startDate=2026-05-01&endDate=2026-05-31` groups all matching records by category, ordered by total descending. Categories with no matches are omitted.

```json
{
  "total": 97.25,
  "count": 2,
  "categories": [
    {"category": "FOOD", "amount": 84.50, "count": 1},
    {"category": "TRANSPORT", "amount": 12.75, "count": 1}
  ]
}
```

### Errors

| HTTP | Common cause |
|---|---|
| 400 | Field validation, invalid JSON, inverted dates, invalid enum or page bounds |
| 401 | Wrong credentials, missing, invalid or expired bearer token |
| 403 | Authenticated principal lacks permission |
| 404 | Expense absent or belongs to a different account |
| 409 | Email already registered |

```json
{
  "status": 400,
  "message": "Check the submitted fields.",
  "errors": {"amount": "must be greater than or equal to 0.01"}
}
```

## Verification

Run `mvn clean verify` to compile, test and build `target/tally.jar`. The default suite runs without an external database. It uses H2 in PostgreSQL compatibility mode for the integration tests, with the same Flyway migrations as the live app. The H2 dependency has test scope only.

| Suite | Tests | Coverage |
|---|---:|---|
| `ExpenseServiceTest` | 8 | Mockito repository, real mapper, ownership, CRUD, validation, pages and exact totals |
| `ResetMailerTest` | 9 | Brevo HTTP contract, recipient isolation, sender configuration, provider errors and SMTP settings |
| `QuestionPlannerTest` | 7 | Assistant intent and question planning |
| `GoogleSignInTest` | 4 | Signed local fixtures, identity validation, replay, same-account linking and disabled setup |
| `ExpenseApiTest` | 22 | Budget, income, profiles, recurring charges, OTP, labels, search, Spring MVC, real security chain, login errors, account isolation, persistence, date filters and summary across pages |
| `JwtServiceTest` | 2 | Production secret checks, ephemeral key isolation and subject round trip |

See [browser verification](src/test/browser/README.md) for Chromium, local SMTP, Google UI and receipt tests.

To repeat the suite on PostgreSQL, use a separate disposable test database. The integration tests commit test users and expenses. Run the database creation command once, then rerun the Maven line as needed. These examples use a POSIX shell.

```sh
docker compose up -d --wait db
docker compose exec -T db createdb -U tally tally_test
TEST_DB_URL=jdbc:postgresql://localhost:5432/tally_test \
TEST_DB_USERNAME=tally TEST_DB_PASSWORD=tally_local mvn test
```

**Manual acceptance check.** Register Alice, add nine purchases and confirm that the total spans two pages. Edit the amount, filter by category, and set both date bounds to the purchase day. Delete one row. Open a private browser window and register Bob. Check his empty list and zero total. A request for Alice's ID under Bob's token should return 404. Log out and open `/dashboard.html` again to check the redirect.

## Deploy to Render

For password resets on Render Free, follow [Brevo setup](BREVO.md) to add `BREVO_API_KEY` and `MAIL_FROM`. Keep both values in your service environment.

Use this walkthrough for a personal demo. The same Dockerfile can be used by Railway or Koyeb with a PostgreSQL endpoint, runtime secrets and the appropriate HTTP port. Check each provider's current eligibility, region availability, quotas and pricing before you create resources. [Render's free service documentation](https://render.com/docs/free) describes idle spin-down, cold starts and usage limits. The free plan is intended for development and demos. Choose hosting and backups that meet your availability and recovery needs before storing real financial records.

### 1. Prepare the repository

1. Verify `mvn clean verify` or `docker compose up --build` on your computer.
2. Create an empty Git repository on a provider Render supports, such as GitHub. Keep it private if you prefer.
3. Upload the **contents** of `expense-tracker`. The repository root should contain `pom.xml`, `Dockerfile`, `.dockerignore` and `src/`. Inspect the staged files before pushing. Exclude local secrets, the database, IDE files and `target/`.
4. Create a new random key with `openssl rand -hex 32`. Save the output in a password manager until you add it to Render.

### 2. Choose one PostgreSQL provider

#### Neon

1. Open the [Neon console](https://console.neon.tech/), create a project and select an available free plan. Pick a region close to the Render service.
2. In the project's **Connect** dialog, select your branch, database and role. For this small, persistent service turn off connection pooling and copy the direct hostname. HikariCP manages the app's pool. A direct connection also supports Flyway's session behavior.
3. Record the database name, host, port, username and password separately. Use a dedicated database with an owner role that can create tables. Do not paste a full `postgresql://user:password@...` URI into `DB_URL`.
4. Construct the JDBC URL in the following format, replacing the illustrative host and database with yours. This example uses the JVM trust store for a publicly trusted server certificate and verifies the hostname.

```text
jdbc:postgresql://ep-example.us-east-2.aws.neon.tech:5432/neondb?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory
```

See [Neon connection details](https://neon.com/docs/connect/connect-from-any-app) and [pgJDBC TLS options](https://jdbc.postgresql.org/documentation/ssl/).

#### Supabase

1. Create a [Supabase project](https://supabase.com/dashboard) in an available free organization. Save the database password. This is separate from the project's API keys.
2. Create a dedicated schema for Tally in the SQL Editor. Keep it outside the schemas exposed by Supabase's Data API. The SQL below assumes you connect as the project's `postgres` database role.

```sql
CREATE SCHEMA IF NOT EXISTS tally_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA tally_private FROM PUBLIC, anon, authenticated;
```

3. Open **Connect**. Choose the **Session pooler** on port 5432 for an IPv4-only runtime. Copy its exact host and username, usually `postgres.` followed by the project reference. If your service has working IPv6, a direct connection on port 5432 also works with its displayed username. Avoid transaction pooling for this migration setup.
4. In the database SSL settings, download the server root certificate for the endpoint. For a Supabase CA, add it as a Render **Secret File** named `supabase-ca.crt` and reference its mounted path. For a session pooler with a public CA, use the JVM trust store option shown for Neon instead of `sslrootcert`. Verify the certificate chain for the endpoint you selected.
5. Build the URL with the real host shown in **Connect**. Leave the private schema parameter in place so app tables stay outside `public`.

```text
jdbc:postgresql://aws-0-us-east-1.pooler.supabase.com:5432/postgres?currentSchema=tally_private&sslmode=verify-full&sslrootcert=/etc/secrets/supabase-ca.crt
```

See [Supabase connection methods](https://supabase.com/docs/guides/database/connecting-to-postgres). For a real deployment, prefer a dedicated least-privilege role over a project administrator.

### 3. Create the web service

1. Sign in to [Render](https://dashboard.render.com/). Select **New → Web Service** and connect your repository and branch.
2. Select **Docker** as the runtime. Set the root to the folder containing the Dockerfile, or leave it empty for a root-level project. Use `./Dockerfile` and the default build context. Leave the Docker command override blank.
3. Pick a region near the database. Choose **Free** if available. Review any charges shown before continuing.
4. Add the runtime environment values below. Do not include quotes around values in the dashboard.

| Key | Value |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `DB_URL` | JDBC URL from step 2 |
| `DB_USERNAME` | Database role from the provider |
| `DB_PASSWORD` | Raw database password from the provider |
| `JWT_SECRET` | Persistent random secret from step 1 |
| `DB_POOL_SIZE` | `3` for a small instance |
| `API_DOCS_ENABLED` | `false` |

5. If using a private CA, confirm that the certificate file is mounted at the path in the JDBC URL. Set the health check path to `/actuator/health`. Leave `PORT` to Render. The app listens on the injected port.
6. Select **Create Web Service** or **Deploy**. The Maven stage runs the tests and builds an executable JAR. The Temurin Java 17 runtime stage runs it as an unprivileged user. Flyway migrates the remote database at startup. Look for `Started TallyApplication`.
7. Open the service's HTTPS URL and visit `/actuator/health`. Expect `{"status":"UP"}`. Create a test user and expense, sign out, sign back in and confirm persistence. Repeat the two-account check from the verification section.
8. If a deploy fails, check the logs for invalid JDBC URLs, wrong database roles, certificate or hostname mismatches, blocked outbound connections, or missing secrets. The database must be reachable from Render. Fix the endpoint and certificate chain if TLS validation fails. For new versions, push the tested commit and verify health after deployment.

Render references · [Web services](https://render.com/docs/web-services) · [Docker deployment](https://render.com/docs/docker) · [Environment variables and secrets](https://render.com/docs/configure-environment-variables)

### Before public use

- Terminate HTTPS at a trusted proxy, forward only sanitized headers, and restrict direct access to the application port. Production honors forwarded headers. The browser and backend should share an origin.
- Configure rate limits and request-size limits at the edge, especially for the public registration and login endpoints. Registration is open. Configure the email sender and plan for account abuse and email verification before inviting external users.
- Protect the database and signing secret, configure encrypted backups and test restoration. Monitor startup, database capacity, failed logins and application errors. Keep supported JDK, Spring and image versions patched.
- Use a short token lifetime appropriate for the risk. Consider server-side revocation if logout must invalidate all copies immediately. Revisit the browser storage strategy and CSRF controls if you switch to cookies.
- Keep persistent records in PostgreSQL. Render's local filesystem is ephemeral. Check the cost of outbound traffic, estimated build minutes, cold starts and database retention limits.

## Interview guide

Use these questions to practice explaining the code. Start with the request trace above, then follow a single method into the database.

| Interview topic | What to explain from Tally |
|---|---|
| What does Spring Boot add to Spring? | `@SpringBootApplication` combines configuration, component scanning and auto-configuration. Starter dependencies configure embedded Tomcat, Jackson, Hibernate and validation. The executable JAR serves both the API and website. |
| What are IoC and dependency injection? | The Spring container owns beans. Lombok's `@RequiredArgsConstructor` generates constructors for final dependencies. Controllers request services, services request repositories and a mapper. Tests can supply mocks directly. |
| How does MVC process JSON? | The dispatcher selects a `@RestController` method by HTTP method and path. Jackson maps `@RequestBody` into Java records. Query parameters and path variables are converted before the service call. |
| Why separate DTOs and entities? | Explicit request fields prevent callers from setting ownership, role or audit fields. Response DTOs avoid leaking secrets, traversing lazy relationships and exposing persistence details. |
| How does validation work? | `@Valid` runs Bean Validation on request DTOs. The service checks cross-field rules such as date ordering. PostgreSQL constraints enforce invariants during concurrent writes. |
| Where are errors translated? | `@RestControllerAdvice` handles MVC and service exceptions. Filter-level failures occur earlier, so the security entry point and access-denied handler also write JSON. |
| What is the difference between authentication and authorization? | The authentication manager checks credentials, then the JWT filter establishes identity on subsequent requests. Security rules check the role. Owner-scoped data access implements object-level authorization. |
| Why BCrypt? | Each stored password hash includes a salt and a work factor. Login uses the encoder's match operation. The app checks the 72-byte BCrypt input limit before hashing or matching. |
| How does stateless JWT login work? | A signed, expiring token travels in the Authorization header. The filter verifies the algorithm, signature, issuer and timestamps, then reloads the account and creates a request security context. No HTTP login session is needed. |
| Why reload the user? | A deleted account stops working immediately and current roles come from the database. This costs an extra lookup per authenticated request. |
| Why disable CSRF here? | Browsers do not automatically attach this custom bearer header on cross-site submissions. Authentication uses no cookies. Cookie authentication would change the threat model. Same-origin hosting also avoids a cross-origin API configuration. |
| What do JPA and Hibernate do? | JPA defines entity mapping and persistence APIs. Hibernate implements the persistence context, SQL generation and dirty checking. Spring Data implements repository interfaces and derives queries such as `findByIdAndUserId`. |
| Why use `@Transactional`? | A write runs in one transaction and rolls back on unchecked failures. A loaded entity is managed until commit, when dirty checking persists edits. Read methods use a read-only transaction. |
| How do you avoid lazy-loading errors? | `open-in-view` is off. Mapping occurs inside the service transaction and responses contain no entity references. The list does not traverse the user association. |
| How do pages and totals stay consistent? | The list and aggregate share a JPQL predicate. A page has an offset, size and total count. The separate `GROUP BY` projection aggregates all matching rows. Concurrent changes between the two requests can appear on the next refresh. |
| What helps query performance? | Two composite indexes start with `user_id`, one also includes category. Both cover the ordering keys. Measure actual plans with representative data. Deep offset pages are candidates for keyset pagination. |
| Why use `BigDecimal`? | Decimal values such as 0.10 and 0.20 add exactly in the service. PostgreSQL has a corresponding fixed-scale numeric column. |
| How do you handle simultaneous sign-ups? | A pre-check gives fast feedback. A unique database constraint provides the final guarantee. The service flushes during registration and maps a duplicate email constraint failure to 409. |
| What is Flyway for? | Numbered SQL migrations make schema history repeatable and auditable across machines. Hibernate validates entity mappings at startup. |
| How do tests differ? | Mockito tests isolate service decisions. MockMvc starts the real Spring context and exercises security, validation and persistence without a network socket. PostgreSQL runs verify dialect-specific behavior. |
| What is OpenAPI? | SpringDoc generates a machine-readable description from controllers and DTOs. A bearer scheme connects the Swagger Authorize button to protected requests. |
| How does the cloud build work? | A Maven and Temurin JDK stage compiles and tests the app. A smaller JRE stage contains only the executable artifact and runtime. The platform injects the port and secrets. Actuator reports application health. |

## Resume bullets

Use these after you have run the project and can explain the implementation. The final bullet describes deployment preparation. Claim a live deployment only after completing and verifying it.

- Built a full-stack personal expense tracker with Java 17, Spring Boot, PostgreSQL and a responsive Bootstrap dashboard, connecting 16 REST operations to a browser-based workflow for recording and reviewing purchases.
- Enforced per-account access with Spring Security, BCrypt and signed JWTs, verifying that a second account cannot read, change, delete or aggregate another user's purchases.
- Implemented paginated expense history and analytics for built-in and custom categories using shared JPQL filters and database-side aggregation, keeping totals independent of page size.
- Packaged the application for cloud deployment with a multi-stage Docker build, externalized secrets, Flyway migrations and an Actuator health check, with 52 automated Java tests covering core behavior.

## Project tree

The source archive includes all files below. Maven generates `target/` during the build. It is intentionally excluded from source control. The standalone executable is `target/tally.jar`.


```text
expense-tracker/
├── docs/
│   ├── dark.png
│   ├── dashboard.png
│   ├── mobile.png
│   ├── monthly-plan.png
│   └── sign-in.png
├── src/
│   ├── main/
│   │   ├── java/
│   │   │   └── com/
│   │   │       └── tally/
│   │   │           └── expenses/
│   │   │               ├── config/
│   │   │               │   ├── OpenApiConfig.java
│   │   │               │   └── SecurityConfig.java
│   │   │               ├── controller/
│   │   │               │   ├── AuthController.java
│   │   │               │   ├── ExpenseController.java
│   │   │               │   ├── FinanceController.java
│   │   │               │   └── RecoveryController.java
│   │   │               ├── dto/
│   │   │               │   ├── ApiError.java
│   │   │               │   ├── AuthResponse.java
│   │   │               │   ├── CategoryTotal.java
│   │   │               │   ├── ExpensePage.java
│   │   │               │   ├── ExpenseRequest.java
│   │   │               │   ├── ExpenseResponse.java
│   │   │               │   ├── LoginRequest.java
│   │   │               │   ├── RegisterRequest.java
│   │   │               │   ├── SpendingSummary.java
│   │   │               │   └── UserResponse.java
│   │   │               ├── entity/
│   │   │               │   ├── Expense.java
│   │   │               │   └── User.java
│   │   │               ├── enums/
│   │   │               │   ├── ExpenseCategory.java
│   │   │               │   └── Role.java
│   │   │               ├── exception/
│   │   │               │   ├── DuplicateEmailException.java
│   │   │               │   ├── GlobalExceptionHandler.java
│   │   │               │   ├── InvalidRequestException.java
│   │   │               │   └── ResourceNotFoundException.java
│   │   │               ├── mapper/
│   │   │               │   └── ExpenseMapper.java
│   │   │               ├── repository/
│   │   │               │   ├── ExpenseRepository.java
│   │   │               │   └── UserRepository.java
│   │   │               ├── security/
│   │   │               │   ├── JwtAuthenticationFilter.java
│   │   │               │   └── JwtService.java
│   │   │               ├── service/
│   │   │               │   ├── impl/
│   │   │               │   │   ├── AuthServiceImpl.java
│   │   │               │   │   └── ExpenseServiceImpl.java
│   │   │               │   ├── AuthService.java
│   │   │               │   ├── ExpenseService.java
│   │   │               │   ├── RecurringService.java
│   │   │               │   └── ResetMailer.java
│   │   │               └── TallyApplication.java
│   │   └── resources/
│   │       ├── db/
│   │       │   └── migration/
│   │       │       ├── V1__create_accounts_and_expenses.sql
│   │       │       ├── V2__personal_finance.sql
│   │       │       ├── V3__assistant_reviews.sql
│   │       │       └── V4__google_identity.sql
│   │       ├── static/
│   │       │   ├── assets/
│   │       │   │   ├── DM-Sans-LICENSE.txt
│   │       │   │   ├── Roboto-license.txt
│   │       │   │   ├── dm-sans.woff2
│   │       │   │   ├── excel-license.txt
│   │       │   │   ├── excel.js
│   │       │   │   ├── finance.js
│   │       │   │   ├── hills.svg
│   │       │   │   ├── icons.svg
│   │       │   │   ├── mark.svg
│   │       │   │   ├── pdfmake-license.txt
│   │       │   │   ├── pdfmake.min.js
│   │       │   │   ├── valley.svg
│   │       │   │   └── vfs_fonts.js
│   │       │   ├── app.js
│   │       │   ├── dashboard.html
│   │       │   ├── index.html
│   │       │   └── style.css
│   │       ├── application-prod.properties
│   │       └── application.properties
│   └── test/
│       └── java/
│           └── com/
│               └── tally/
│                   └── expenses/
│                       ├── security/
│                       │   └── JwtServiceTest.java
│                       ├── service/
│                       │   ├── ExpenseServiceTest.java
│                       │   └── ResetMailerTest.java
│                       └── ExpenseApiTest.java
├── .dockerignore
├── .gitignore
├── BREVO.md
├── Dockerfile
├── EMAIL-SETUP.md
├── Enable-Gmail.cmd
├── README.md
├── UPGRADE.md
├── compose.yaml
└── pom.xml
```

## Frontend assets

Bootstrap 5.3.8 comes from WebJars. The DM Sans variable font comes from [Fontsource](https://fontsource.org/fonts/dm-sans). Tally generates reports locally with ExcelJS 4.4.0 and pdfmake 0.2.20 with its Roboto font bundle. See the license files in [assets](src/main/resources/static/assets/). The logo, icons and landscapes are local SVGs. The category and trend charts use CSS and JavaScript.
