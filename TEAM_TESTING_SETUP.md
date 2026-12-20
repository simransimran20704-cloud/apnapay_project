# ApnyPay — Shared Team Testing & Cross-Laptop Setup Guide

> **Status: Code & Deployment Configs Ready — Cloud Deployment & Cross-Device Testing Pending.**  
> Do **not** mark the system production/team-ready until all 4 team members complete Section 4 against the live Railway backend, Vercel PWA, and standalone Android APK.

See related guides:
- [`DEPLOYMENT_GUIDE.md`](DEPLOYMENT_GUIDE.md) — Railway + MySQL + SMTP + Vercel setup
- [`PWA_INSTALLATION.md`](PWA_INSTALLATION.md) — Install ApnyPay on laptops, Android, and iPhone
- [`ANDROID_APK_INSTALLATION.md`](ANDROID_APK_INSTALLATION.md) — Build & install standalone Android APK
- [`API_TEST_REPORT.md`](API_TEST_REPORT.md) & [`BUG_FIX_REPORT.md`](BUG_FIX_REPORT.md) — Phase 1–4 QA results

---

## 1. Two Ways Team Members Can Access ApnyPay (Same Cloud Backend & DB)

### Option A — Hosted PWA (Recommended for Laptops + Phones)
- Open the hosted Vercel HTTPS link: `https://<your-app>.vercel.app`
- Install as an app using [`PWA_INSTALLATION.md`](PWA_INSTALLATION.md).
- Zero ZIP extraction or Node.js installation needed.

### Option B — Android APK (Standalone Phone App)
- Download the `.apk` link from Expo EAS Build using [`ANDROID_APK_INSTALLATION.md`](ANDROID_APK_INSTALLATION.md).
- Connects to the exact same Railway `api-gateway` and MySQL database.

### Option C — Secret-Free ZIP (Local Frontend Connected to Shared Backend)
1. Project lead generates a secret-free ZIP:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\create-team-zip.ps1
   ```
   *(Excludes `.env`, `.sql`, `.db`, `backups/`, `logs/`, `node_modules/`, `target/`, `dist/`, `.git/`, and junction duplicates; verifies zero secrets in final archive.)*
2. Team member extracts `ApnyPay-Team-Share.zip`, opens `frontend/` in VS Code (Node.js 18+ required; Java & MySQL **not** needed):
   ```powershell
   cd frontend
   Copy-Item .env.example .env
   ```
3. Set only the public hosted HTTPS gateway URL in `frontend/.env`:
   ```env
   VITE_API_BASE_URL=https://<your-gateway>.up.railway.app
   ```
4. Start frontend:
   ```powershell
   npm install
   npm run dev
   ```
5. Open `http://localhost:5173` (ensure `http://localhost:5173` is included in `CORS_ALLOWED_ORIGINS` on Railway `api-gateway`).

---

## 2. How Each Team Member Registers & Logs In

1. Open **ApnyPay** (PWA, APK, or local frontend).
2. Tap **Sign Up**, enter **your own**:
   - Full Name
   - Email Address
   - 10-digit Indian mobile number (`6–9xxxxxxxxx`)
3. Tap **Continue & Verify Email** → check **your own inbox** (and Spam/Promotions) for the 6-digit OTP (valid 5 minutes, 60-second resend cooldown).
4. Enter the OTP and set your 4-digit **MPIN**. *(Customer profile is created cleanly after OTP verification & MPIN setup succeed.)*
5. Sign in anytime using **Email OTP** or **Phone + MPIN**.

---

## 3. Shared Security Rules

- Never share `DB_PASSWORD`, `MAIL_PASSWORD`, `JWT_SECRET`, or `INTERNAL_SERVICE_KEY` in ZIP files, WhatsApp/Slack, or frontend/APK `.env`.
- Never test with real banking credentials — wallet top-ups & transfers are **simulated demo ledger operations**.
- Always verify HTTPS (`https://`) is used for `VITE_API_BASE_URL` and `EXPO_PUBLIC_API_BASE_URL`.

---

## 4. Final Cross-Device Verification Checklist (Pending — Phase 8)

Run all checks after deploying Railway + Vercel + Expo APK:

- [ ] `test-full-acceptance.ps1 -BaseUrl https://<your-gateway>.up.railway.app` passes `14/14`.
- [ ] Internal routes (`/auth/internal/*`, `/customer/internal/*`, `/customer/by-email`) return `403` publicly.
- [ ] Member 1, 2, 3, and 4 each register with distinct emails & receive real OTPs in their own inboxes.
- [ ] OTP expiry (5 min), resend cooldown (60s), and 5-attempt lockout verified live.
- [ ] Member 1 registers on Laptop PWA and logs in on Android APK (same account, same balance, synced history).
- [ ] Duplicate registration from a second device returns `409 Conflict` with no duplicate DB rows.
- [ ] Demo top-up and P2P transfer between Member 1 and Member 2 reflect immediately on both devices; duplicate retry with same idempotency key does not double-charge.
- [ ] Restarting Railway backend services preserves all users, balances, and transaction history in MySQL.
- [ ] No localhost/LAN URLs remain in deployed Vercel bundle or Android APK.
- [ ] No secrets appear in frontend bundle, APK, Git repo, or team ZIP.
- [ ] `create-team-zip.ps1` reports `0 secrets/backups detected`.
