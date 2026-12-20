# ApnyPay — API Test Report

> **Date:** 2026-12-20  
> **Scope:** Automated JUnit 5 suites + isolated live H2 (`MODE=MySQL`) API Gateway integration & regression tests (all 44 backend endpoints inventoried).  
> **Real Cloud / SMTP Status:** **Pending** — cloud deployment and real inbox OTP delivery have **not** been executed yet.

---

## 1. Automated Unit / MockMvc Tests (Phase 3)

| Service | Test Classes | Total | Passed | Failed | Skipped |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `PayEase/api-gateway` | `GatewaySecurityTests` | 1 | **1** | 0 | 0 |
| `PayEase/auth-service` | `AuthServiceApplicationTests`, `EmailOtpServiceModeTests`, `GoogleAuthTests`, `SecurityAuditTests` | 13 | **13** | 0 | 0 |
| `customer-service` | `CustomerSecurityTests`, `CustomerServiceApplicationTests` | 3 | **3** | 0 | 0 |
| `transaction-service` | `IdempotencyAndFailClosedTests`, `TransactionSecurityTests` | 9 | **9** | 0 | 0 |
| **Total Backend JUnit** | — | **26** | **26** | **0** | **0** |

Static / build checks:
- `frontend`: `vite build` **PASS**, `oxlint` **0 errors** (258 non-blocking warnings)
- `apnypay-mobile`: `tsc --noEmit` **PASS (0 errors)**

---

## 2. Live Gateway Integration & Regression Matrix (Phases 2 & 4)

Executed against all 4 Spring Boot microservices running behind `api-gateway` (`http://127.0.0.1:18080`) with isolated H2 (`MODE=MySQL`) databases, `MAIL_PROVIDER=mock`, and HTTPS CORS origin `https://apnypay-qa.vercel.app`:

- **Phase 2 (pre-fix baseline):** `82 / 82` passed.
- **Phase 4 (post-fix regression):** **86 / 86 behaviorally passed** (`84` printed PASS + `CUST-03`/`CUST-04` correctly returned the fixed `409 Conflict` while the copied script still checked the old `400` expectation).
- **Smoke script (`test-full-acceptance.ps1`):** **14 / 14 passed** (exit `0`).
- **Live MySQL-backed gateway check (`http://127.0.0.1:8080`):** `/auth/otp/test`, `/customer/test`, `/transaction/test` returned HTTP `200 SUCCESS`.

### Suite Summary

| Suite | Cases | Expected | Actual Result |
| :--- | :---: | :--- | :--- |
| Gateway Routes (`GW-01..03`) | 3 | `200` on `/auth/otp/test`, `/customer/test`, `/transaction/test` | **PASS** |
| Gateway Security (`SEC-01..07`) | 7 | `403` on `/auth/internal/*`, `/customer/by-email`, `/customer/internal/*`, `MPIN_SETUP` token on `/transaction/balance`; `401` on spoofed headers without JWT | **PASS** |
| CORS Preflight (`CORS-01..02`) | 2 | `200` + `ACAO` for configured HTTPS origin; `403` + empty `ACAO` for disallowed origin | **PASS** |
| Auth Checks & Google (`AUTH-01..05`) | 5 | `400` invalid mobile, `200` available account/mobile/config, `503` unconfigured `/auth/google` | **PASS** |
| Customer Register & Profile (`CUST-01..06`) | 6 | `400` invalid, `200` register A/B & profile, **`409` duplicate mobile & case-insensitive email** (fixed in Phase 3) | **PASS** |
| Email OTP (`OTP-01..08`) | 8 | `404` unregistered `LOGIN`, independent OTP A & B, `429` 60s cooldown, cross-account OTP rejected (`400`), verify (`200`), replay blocked (`400`) | **PASS** |
| MPIN Setup & Login (`MPIN-01..04`, `LOG-01..03`) | 7 | `400` mismatch, `200` set A/B, `403` consumed OTP reuse, `401` wrong MPIN w/ remaining attempts, `200` login JWT + refresh | **PASS** |
| Sessions, Refresh & Audit (`SES-01..09`) | 9 | Rotate (`200`), reuse detection revokes family (`401`), `/auth/audit-logs` (`logs=11` post-fix vs `13` pre-fix — skipped MPIN re-check on retry), `/auth/sessions`, `DELETE /auth/sessions/{id}`, `logout`, `logout-all` | **PASS** |
| Wallet, Top-Up, P2P & Refund (`TXN-01..17`) | 17 | Initial `0`, invalid `0` (`400`), top-up `500` (`200`), idempotent replay (`200`), mismatch (`409`), self-transfer (`400`), wrong MPIN (`401`), insufficient (`400`), P2P `A→B 150` (`350`/`150`), replay/mismatch (`200`/`409`), history (`200`), sender refund denied (`403`), receiver refund (`200`, restored `500`), double refund (`409`) | **PASS** |
| Limits & Disputes (`LIM-01..02`, `DSP-01..02`) | 4 | `GET`/`PUT /transaction/limits` (`200`), `POST`/`GET /transaction/disputes` (`200`) | **PASS** |
| Rewards (`REW-01..07`) | 7 | Spin status (`200`), spin (`200`), 2nd spin same day (`409`), scratch list (`200`), other user reveal denied (`403`), owner reveal (`200`), double reveal (`409`) | **PASS** |
| RBAC Admin Protection (`RBAC-01..07`) | 7 | `USER` blocked (`403`) on all 7 `/admin/**` endpoints across all 3 services | **PASS** |
| Post-Fix Regression Logs (`REG-01..04`) | 4 | Zero gateway deprecated starter/key warnings, zero `MySQLDialect` warning, explicit `MAIL_PROVIDER=mock` honored even with SMTP env set, `test-full-acceptance.ps1` passed | **PASS** |

---

## 3. Complete Endpoint Inventory (44 Endpoints)

- **`auth-service` (20):** `GET /auth/otp/test`, `GET /auth/check-mobile`, `GET /auth/check-account`, `POST /auth/otp/send`, `POST /auth/otp/verify`, `POST /auth/mpin/set`, `POST /auth/login`, `GET /auth/google/config`, `POST /auth/google`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `GET /auth/sessions`, `DELETE /auth/sessions/{sessionId}`, `GET /auth/audit-logs`, `GET /auth/admin/users`, `POST /auth/admin/users/{mobileNumber}/freeze`, `POST /auth/internal/verify-mpin`, `GET /auth/internal/user-status`, `GET /auth/internal/session-valid`.
- **`customer-service` (6):** `GET /customer/test`, `POST /customer/register`, `GET /customer/profile`, `GET /customer/by-email`, `POST /customer/internal/sync-google`, `POST /customer/admin/{mobile}/block`.
- **`transaction-service` (14 + 4 rewards = 18):** `GET /transaction/test`, `GET /transaction/balance`, `POST /transaction/send`, `POST /transaction/wallet/topup`, `GET /transaction/history`, `POST /transaction/refund/{txnId}`, `GET /transaction/limits`, `PUT /transaction/limits`, `GET /transaction/disputes`, `POST /transaction/disputes`, `GET /transaction/admin/flagged`, `GET /transaction/admin/disputes`, `POST /transaction/admin/disputes/{ticketId}/resolve`, `POST /transaction/admin/wallet/{customerId}/freeze`, `GET /transaction/rewards/spin/status`, `POST /transaction/rewards/spin`, `GET /transaction/rewards/scratch`, `POST /transaction/rewards/scratch/{cardId}/reveal`.

Reusable collection: [`postman/ApnyPay.postman_collection.json`](postman/ApnyPay.postman_collection.json).

---

## 4. Untested Items & Known Limitations (Must Complete in Phase 6/8)

- **Real SMTP inbox delivery** across 4 separate team email accounts (requires valid SMTP credentials on Railway).
- **Live `ADMIN` / `SUPPORT` authorized calls** on the 7 `/admin/**` endpoints (only `USER` `403` denial was tested live in Phase 2/4; `TransactionSecurityTests` covers dispute resolution).
- **5-minute OTP expiry & 5× wrong OTP/MPIN lockout** live over HTTP (covered in JUnit `SecurityAuditTests`).
- **Valid Google OAuth RS256 ID token login** (covered with mocked JWKS in `GoogleAuthTests`; no OAuth client ID configured yet).
- **Live Railway production URLs & persistent MySQL restart check** (pending Phase 5 deployment).
- **No `PUT`/`PATCH /customer/profile` API** exists in `customer-service` (intentionally not invented).
