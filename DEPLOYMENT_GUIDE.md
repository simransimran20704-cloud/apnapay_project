# ApnyPay — Production Deployment Guide (Railway + Vercel + Expo EAS)

> **Important:** Never commit or share real passwords, `DB_PASSWORD`, `MAIL_PASSWORD`, `JWT_SECRET`, or `INTERNAL_SERVICE_KEY` in Git, ZIP files, chat, or frontend/mobile env vars.

---

## Architecture

```text
  Laptops / Phones (Vercel PWA)      Android Phones (Expo EAS APK)
      VITE_API_BASE_URL                 EXPO_PUBLIC_API_BASE_URL
                \                                /
                 v         HTTPS only           v
           api-gateway  (Railway PUBLIC service, PORT=8080)
            ├── /auth/**        -> auth-service        (Railway PRIVATE, PORT=8081)
            ├── /customer/**    -> customer-service    (Railway PRIVATE, PORT=8082)
            └── /transaction/** -> transaction-service (Railway PRIVATE, PORT=8083)
                                         |
                          Railway Persistent MySQL 8.0
                      (auth_db, customer_db, txn_db)
```

---

## Step 1 — Push Repository to GitHub (Secret-Free)

Before deploying, confirm no `.env`, `.sql`, `.db`, or log files are staged:

```powershell
git status
```

Push your reviewed changes on `main` to GitHub.

---

## Step 2 — Deploy Shared Persistent MySQL on Railway

1. Create a new **Railway Project** (`apnypay-prod`).
2. Click **New → Database → Add MySQL** (persistent volume is attached automatically by Railway).
3. Connect to the MySQL service using Railway's Query tab or a MySQL client (using the connection credentials shown only in your Railway dashboard) and create the three schemas:
   ```sql
   CREATE DATABASE IF NOT EXISTS auth_db;
   CREATE DATABASE IF NOT EXISTS customer_db;
   CREATE DATABASE IF NOT EXISTS txn_db;
   ```
4. Note Railway's **internal** MySQL variables (`MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`).
5. **Backups:** Enable automated backups/snapshots on your Railway plan (or run scheduled `mysqldump` backups to secure off-site storage).

---

## Step 3 — Generate Shared Secrets

Generate two fresh random values locally (do **not** reuse dev values, do **not** paste into chat):
- `JWT_SECRET`: at least 32 random characters (e.g., 64 hex chars via `openssl rand -hex 32`)
- `INTERNAL_SERVICE_KEY`: strong random key (e.g., `openssl rand -hex 24`)

---

## Step 4 — Configure Email OTP Provider (Resend HTTPS API Recommended)

> **Why Resend HTTPS API?** Many cloud hosts (including Railway Free/Trial/Hobby plans) block outbound SMTP ports `25`/`465`/`587`. Resend uses **HTTPS port `443`**, which works reliably across Railway plans.

### Option A — Resend HTTPS API (Recommended)
1. Create a free account at [resend.com](https://resend.com).
2. **Verify your own sending domain** under **Domains** (add the DNS SPF & DKIM records shown in Resend).  
   *(Important: Resend's default test sender `onboarding@resend.dev` only delivers to your own Resend account email — a verified domain is required so all 4 team members receive real OTPs in their own inboxes.)*
3. Under **API Keys**, create a new API key (**Sending access** permission). Copy it directly into Railway's `auth-service` Variables dashboard — **never** paste it into GitHub, ZIP files, chat, frontend, or APK.
4. Set these variables in Railway `auth-service`:
   - `APP_ENV=production`
   - `MAIL_PROVIDER=resend`
   - `RESEND_API_KEY=<paste-in-railway-dashboard-only>`
   - `MAIL_FROM=ApnyPay <noreply@yourdomain.com>` *(must match your verified Resend domain)*

### Option B — SMTP Fallback (Optional)
If your Railway plan allows outbound port `587`, you can instead set `APP_ENV=production`, `MAIL_PROVIDER=smtp`, `MAIL_HOST=smtp.gmail.com`, `MAIL_PORT=587`, `MAIL_USERNAME`, `MAIL_PASSWORD` (16-character App Password), and `MAIL_FROM` in Railway's `auth-service` Variables dashboard.

---

## Step 5 — Deploy the 4 Backend Services on Railway

Create **4 services** from the same GitHub repository inside the **same Railway project** so private networking (`*.railway.internal`) works cleanly:

| Service | Root Directory | Config File | Public Domain? |
| :--- | :--- | :--- | :---: |
| `auth-service` | `PayEase/auth-service` | `railway.json` + `Dockerfile` | **No (private only)** |
| `customer-service` | `customer-service` | `railway.json` + `Dockerfile` | **No (private only)** |
| `transaction-service` | `transaction-service` | `railway.json` + `Dockerfile` | **No (private only)** |
| `api-gateway` | `PayEase/api-gateway` | `railway.json` + `Dockerfile` | **Yes (Generate HTTPS Domain)** |

### Required Environment Variables per Service

1. **`auth-service`** (`PORT=8081`):
   - `APP_ENV=production`
   - **Email (Resend HTTPS API — recommended):** `MAIL_PROVIDER=resend`, `RESEND_API_KEY=<resend-key>`, `MAIL_FROM=ApnyPay <noreply@yourdomain.com>` *(leave `MAIL_HOST`/`MAIL_USERNAME`/`MAIL_PASSWORD` unset when using Resend)*
   - `DB_URL=jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/auth_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC` *(enable SSL flags if required by your MySQL instance)*
   - `DB_USERNAME=${{MySQL.MYSQLUSER}}`
   - `DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}`
   - `JWT_SECRET=<shared-secret>`
   - `INTERNAL_SERVICE_KEY=<shared-internal-key>`
   - `CUSTOMER_SERVICE_URL=http://customer-service.railway.internal:8082`
2. **`customer-service`** (`PORT=8082`):
   - `DB_URL=jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/customer_db?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
   - `DB_USERNAME=${{MySQL.MYSQLUSER}}`
   - `DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}`
   - `JWT_SECRET=<shared-secret>`
   - `INTERNAL_SERVICE_KEY=<shared-internal-key>`
   - `AUTH_SERVICE_URL=http://auth-service.railway.internal:8081`
3. **`transaction-service`** (`PORT=8083`):
   - `APP_ENV=production`
   - `DB_URL=jdbc:mysql://${{MySQL.MYSQLHOST}}:${{MySQL.MYSQLPORT}}/txn_db?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC`
   - `DB_USERNAME=${{MySQL.MYSQLUSER}}`
   - `DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}`
   - `JWT_SECRET=<shared-secret>`
   - `INTERNAL_SERVICE_KEY=<shared-internal-key>`
   - `AUTH_SERVICE_URL=http://auth-service.railway.internal:8081`
4. **`api-gateway`** (`PORT=8080`):
   - `JWT_SECRET=<shared-secret>`
   - `AUTH_SERVICE_URL=http://auth-service.railway.internal:8081`
   - `CUSTOMER_SERVICE_URL=http://customer-service.railway.internal:8082`
   - `TRANSACTION_SERVICE_URL=http://transaction-service.railway.internal:8083`
   - `CORS_ALLOWED_ORIGINS=https://<your-vercel-domain>.vercel.app` *(comma-separated, no trailing slashes; add `http://localhost:5173` only if testing local frontend against cloud backend)*
   - `GATEWAY_TRUST_PROXY=true`
   - `GATEWAY_AUTH_RPM=30`, `GATEWAY_TXN_RPM=40`, `GATEWAY_GENERAL_RPM=180`

> Railway internal DNS uses `http://<service-name>.railway.internal:<PORT>` — verify exact service names and ports in each service's Networking tab.

### Verify Real Deployment (Phase 6 Smoke Check)

Run against your public Railway HTTPS Gateway URL:

```powershell
powershell -ExecutionPolicy Bypass -File .\test-full-acceptance.ps1 -BaseUrl https://<your-gateway>.up.railway.app
```

Expected: `14 / 14 PASSED`, including `403` on `/auth/internal/*`, `/customer/by-email`, and `/customer/internal/sync-google`.

---

## Step 6 — Deploy Frontend PWA to Vercel

1. Import your GitHub repository in **Vercel**.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Vite** (Build command: `npm run build`, Output directory: `dist`).
4. Add Environment Variable (Production & Preview):
   ```text
   VITE_API_BASE_URL=https://<your-gateway>.up.railway.app
   ```
   *(Optional: `VITE_GOOGLE_CLIENT_ID` if Google OAuth is configured.)*
5. Deploy! [frontend/vercel.json](frontend/vercel.json) handles SPA rewrites, `no-cache` on `/sw.js`, `manifest+json` content-type, and security headers.
6. Copy the final Vercel HTTPS URL and confirm it is listed in `CORS_ALLOWED_ORIGINS` on Railway `api-gateway` (redeploy gateway if changed).

See [`PWA_INSTALLATION.md`](PWA_INSTALLATION.md) for laptop & mobile install instructions.

---

## Step 7 — Build Standalone Android APK (Expo EAS)

See [`ANDROID_APK_INSTALLATION.md`](ANDROID_APK_INSTALLATION.md) for full EAS Build steps using `EXPO_PUBLIC_API_BASE_URL=https://<your-gateway>.up.railway.app`.

---

## Step 8 — Logging, Monitoring & Restart Persistence Check

- Monitor Railway **Logs** tab on all 4 services for `ERROR` / SMTP auth errors / DB connection drops.
- Test restart persistence: register a test account → trigger a restart on `auth-service`, `customer-service`, `transaction-service` → confirm the account & balance still exist after restart.
- Note: ApnyPay wallet top-ups and transfers are **simulated demo ledger operations** — do not connect real payment rails without an authorized payment gateway integration and compliance review.
