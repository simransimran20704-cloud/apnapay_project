# ApnyPay – Honest Project Status & Gap Analysis

This status report separates **real, verified backend functionality** from **local mobile UI/demo storage** and **unimplemented modules**.

---

## 1. Fully Implemented & Verified

### Backend & Infrastructure
- **API Gateway (`:8080`):** Path routing (`/auth/**`, `/customer/**`, `/transaction/**`), CORS for web dev (`5173`), internal endpoint blocking (`/auth/internal/**`, `/customer/by-email`), header stripping, JWT signature/scope validation, and per-minute rate limiting.
- **Email OTP + Gmail SMTP (`:8081`):** `SecureRandom` 6-digit OTPs, HTML email dispatch via `smtp.gmail.com:587`, HMAC-SHA256 OTP storage, 5-min expiry, 60s resend cooldown, 5-attempt lockout, and single-use consumption.
- **MPIN & Session Security (`:8081`):** BCrypt-hashed 4-digit MPIN setup/login/reset, 5-attempt MPIN lockout, HS256 Access JWT (15m) + opaque Refresh Token (7d) with rotation & reuse-family revocation, active device session list, single/all-device logout, and `audit_logs`.
- **Customer Profile Service (`:8082`):** Registration, self-only profile fetch (IDOR check), internal email lookup, and admin customer blocking.
- **Atomic Demo Wallet & P2P Engine (`:8083`):** MySQL wallet balances (`DECIMAL(18,2)` + `CHECK (balance >= 0)`), deadlocked-free sorted `PESSIMISTIC_WRITE` row locks, `X-Idempotency-Key` SHA-256 deduplication, server-side MPIN & receiver checks, daily/per-txn limits, deterministic velocity/amount risk scoring, live transaction history, and P2P refunds.

### Mobile App (`apnypay-mobile/`)
- Complete React Native + Expo + TypeScript navigation (`SplashScreen`, `AuthStack`, `MainTabs`, `AppStack`) with Brown/Olive/Beige theme.
- Hardware-backed token storage (`expo-secure-store`) + automatic Axios `401` refresh rotation.
- Live integration for Register, Email OTP verify, MPIN setup/reset, Login (Email OTP + MPIN), Balance, Demo Top-Up, P2P Send Money, Transaction History, P2P Refund, Active Sessions, and Logout.
- Exportable/shareable CSV Account Statement computed from live `GET /transaction/history` records (`StatementsScreen.tsx`).
- EAS Android build configuration (`app.json` + `eas.json` for `development`, `preview` APK, `production` AAB).

---

## 2. Partially Implemented (Real Ledger Debit OR Local Device Simulation Only)

- **Bank Transfer (`BANK_SIM`) & Recharge/Bills (`BILL_SIM`):** Real backend wallet debit + MySQL transaction record + MPIN + idempotency work, **but** no external bank payout (IMPS/NEFT) or BBPS biller API exists; targets are prefixed strings (`BANK-...`, `BILL-...`).
- **Scan & Pay / Receive QR (`ScanPayScreen`, `ReceiveMoneyScreen`):** QR payload generation (`apnypay://pay?...`) and parser work; live device camera barcode scanning (`expo-camera`) is not integrated (uses pasted payload / sample presets).
- **Local-Only Mobile Modules (`AsyncStorage` via `localStore.ts`):**
  - Linked Bank Accounts (`BankAccountsScreen`)
  - Request Money (`RequestMoneyScreen`)
  - Saved Payees (`BeneficiariesScreen`)
  - Wallet AutoPay (`AutoPayScreen`)
  - Split Bill (`SplitBillScreen`)
  - Savings Goals (`SavingsGoalsScreen`)
  - Bill Reminders (`BillRemindersScreen`)
  - Cashback & Rewards (`RewardsScreen`)
  - In-App Notifications (`NotificationsScreen`)
  - Help & Disputes (`SupportDisputesScreen`)
  - Spending Analytics (`AnalyticsScreen` — computes real charts from live MySQL transactions, but budget target is stored locally).
- **Role-Based Admin APIs:** Backend has admin/support REST endpoints (`freeze`, `block`, `flagged`, `audit-logs`), while `apnypay-mobile` does not expose an Admin Console (and `frontend` `AdminGovernanceModal` is a simulated browser UI modal).

---

## 3. Not Implemented

- **Real Payment Provider Integrations:** Provider-independent PG / UPI PSP / BBPOU backend adapters, payment order intents, webhook receiver controllers with provider signature verification, and settlement reconciliation jobs.
- **Double-Entry Accounting Ledger:** Separate `ledger_accounts` and balanced `ledger_entries` (DEBIT/CREDIT journal legs) tables.
- **Password Auth & Biometrics:** Password signup/reset flow and `expo-local-authentication` biometric lock.
- **Backend PDF Statement Generation:** Currently mobile exports CSV text via native `Share`; backend has no PDF endpoint.
- **Shopping, Lifestyle & Financial Services:** Travel/movie bookings, coupon marketplace backend, credit score, loans, and insurance partner integrations.
- **Push Notifications:** Remote FCM / Expo Push notification registration & delivery.
- **Dedicated Secured Admin Dashboard Application.**

---

## 4. Broken / Security / Technical Debt / Production Gaps

1. **Critical — Downstream JWT Revocation Gap:** `customer-service` and `transaction-service` `JwtFilter` classes do not check `user_sessions` or `tokenVersion`, so logged-out/frozen access tokens remain accepted for up to 15 minutes until expiry.
2. **High — Partial Signup Bypass via Login OTP:** `OtpService.verifyOtp()` issues full login tokens on `LOGIN` OTP even if the user never set an MPIN.
3. **High — Spoofable Rate Limit Header:** `api-gateway`'s `RateLimitFilter` trusts client-supplied `X-Forwarded-For` and stores counters only in single-JVM memory.
4. **High — Unverified Customer Registration:** `POST /customer/register` is public (`permitAll()`) and sets `Status.ACTIVE` before Email OTP verification.
5. **Technical Debt — Maven Config & Folder Junctions:**
   - `transaction-service/pom.xml` line 103 references `com.payease.transaction_service.TransactionServiceApplication` in `spring-boot-maven-plugin`, whereas the file sits at `com/payease/TransactionServiceApplication.java`.
   - `api-gateway` and `transaction-service` run Spring Boot `3.5.4`, while `auth-service` and `customer-service` run Spring Boot `4.1.0`.
   - `api-gateway` and `auth-service` at root are NTFS junctions to `PayEase/` (cross-platform devs cloning on macOS/Linux should note the canonical path).
   - `Transaction.id` truncates UUID to 8 hex chars (`TXN-` + 32 bits), risking birthday collisions at scale.
6. **Production-Readiness Gaps:** HTTPS/TLS termination (`https://` for mobile `EXPO_PUBLIC_API_BASE_URL`), Flyway/Liquibase migrations replacing `ddl-auto=update`, automated MySQL backups, central structured logging/monitoring, and formal RBI/NPCI/BBPS partner compliance.
