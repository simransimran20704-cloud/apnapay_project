# ApnyPay — Bug Fix Report

> **Date:** 2026-12-20  
> Covers all fixes completed across initial root-cause troubleshooting, cloud preparation, and Phase 3.

---

## Fixed Issues

| # | Severity | Issue / Root Cause | Fix Applied | Verified By |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Critical | Login/Signup showed `Request failed with status code 502` because backend services (`8080–8083`) were stopped while Vite (`5173`) & MySQL (`3306`) were running, and Vite returned blank `502`. | Added JSON `503` proxy error handler in `frontend/vite.config.js`, `extractAuthErrorMessage` in `AuthPage.jsx`, and hardened `start-all.ps1` / `start-backend.bat` with `JAVA_HOME` detection, MySQL check, direct `mvnw.cmd` launch (avoiding `cmd.exe /k` quoting failure with `PayEase (1)`), and HTTP health polling. | Live proxy test (`503` JSON when stopped, `200` when started) + `vite build` |
| 2 | High | `transaction-service` failed to start with `ClassNotFoundException` because `TransactionServiceApplication.java` sat in `com/payease/` instead of `com/payease/transaction_service/`. | Moved file to `transaction-service/src/main/java/com/payease/transaction_service/TransactionServiceApplication.java` and clean-compiled. | Live boot + 9/9 JUnit + Phase 4 E2E |
| 3 | High | Hardcoded localhost URLs & missing `PORT` env support across `api-gateway`, backend services, and `frontend/src/api/client.js` (including raw `axios.post('/auth/refresh')`). | Externalized `PORT`, `CORS_ALLOWED_ORIGINS`, `AUTH_SERVICE_URL`, `CUSTOMER_SERVICE_URL`, `TRANSACTION_SERVICE_URL`, and `VITE_API_BASE_URL` (used for both `createApiClient()` and `/auth/refresh`). | Phase 4 HTTPS CORS test + `vite build` |
| 4 | High | `api-gateway` `JwtAuthFilter` did not block `/customer/internal/`. | Added `path.startsWith("/customer/internal/")` block returning `403`. | `GatewaySecurityTests` + Phase 4 `SEC-05` |
| 5 | High | Web (`AuthPage.jsx`) and Mobile (`RegisterScreen.tsx`) called `POST /customer/register` **before** OTP verification, leaving orphan `ACTIVE` customer rows on abandoned signups. | Moved `customerApi.register(...)` to execute only **after** OTP verification and `authApi.setMpin(...)` succeed (`AuthPage.jsx`, `MpinSetupScreen.tsx`). | `vite build` + `tsc --noEmit` |
| 6 | High | Fail-open session validation when `INTERNAL_SERVICE_KEY` was blank (`transaction-service` `AuthVerificationClient.isSessionValid` returned `true`; `customer-service` `JwtFilter` skipped validation). | Changed both to fail closed when `INTERNAL_SERVICE_KEY` is blank. | `IdempotencyAndFailClosedTests` |
| 7 | High | `EmailOtpService` ignored explicit `MAIL_PROVIDER=mock` if SMTP credentials existed in `.env`. | Honored explicit `mock` in non-production environments while strictly blocking `mock` in `production`/`prod`. | `EmailOtpServiceModeTests` + Phase 4 `REG-03` |
| 8 | High | `apnypay-mobile/src/config/env.ts` fell back to hardcoded LAN IP `http://192.168.1.2:8080` and `http://localhost:8080`. | Restricted emulator/localhost defaults strictly to `__DEV__`; returns empty `API_BASE_URL` with clear error message if unconfigured in production APKs. Cleaned `apnypay-mobile/.env.example`. | `tsc --noEmit` |
| 9 | Medium | Duplicate concurrent rows possible on `Otp.email` and `Customer.email`; `customer-service` returned `400` instead of `409` on duplicate email/mobile; `DataIntegrityViolationException` fell through to `500`. | Added `@Column(unique = true)` on `Otp.email` and `Customer.email`, mapped `DataIntegrityViolationException` → `409 Conflict` in both services, and mapped `IllegalStateException` → `409 Conflict` in `customer-service`. | `CustomerSecurityTests` + Phase 4 `CUST-03`/`CUST-04` (`409`) |
| 10 | Medium | `TransactionService.sendMoney` called `auth-service /auth/internal/verify-mpin` *before* checking an already-completed `X-Idempotency-Key`. | Moved read-only idempotency lookup before `verifyMpinOrThrow` (still reserves `IN_PROGRESS` only after MPIN & receiver checks pass). | `IdempotencyAndFailClosedTests` + Phase 4 audit count drop (`13` → `11`) |
| 11 | Medium | `CustomerController` compared `X-Customer-Id` case-sensitively for email subjects. | Changed to `equalsIgnoreCase`. | `CustomerSecurityTests` |
| 12 | Medium | `auth-service` `JwtFilter` did not verify session ownership matched the JWT user. | Added owner check against `user.mobileNumber` and `user.email` (case-insensitive). | `auth-service` JUnit (13/13) + Phase 4 `SES-*` |
| 13 | Medium | `start-all.ps1` could abort on `taskkill` stderr or print false `[READY]` when an old process held a port. | Guarded `taskkill` error preference and added a post-cleanup check that exits `1` if any target port remains occupied. | PowerShell syntax check |
| 14 | Medium | Deprecated `spring-cloud-starter-gateway` artifact & `spring.cloud.gateway.*` YAML keys in `api-gateway`, and deprecated explicit `MySQLDialect` in `transaction-service`. | Migrated to `spring-cloud-starter-gateway-server-webflux` and `spring.cloud.gateway.server.webflux.*`; removed explicit `MySQLDialect`. | Phase 4 `REG-01` & `REG-02` |
| 15 | Medium | `test-full-acceptance.ps1` was outdated (expected plaintext OTP & no JWT/MPIN). | Rewrote as a 14-check JWT/MPIN-aware non-destructive smoke & security acceptance script. | Phase 4 `REG-04` (`exit 0`) |

---

## Remaining Open Items (Documented Honestly)

- **No `PUT`/`PATCH /customer/profile` endpoint** exists in `customer-service`.
- **Spring Boot version split:** `api-gateway` & `transaction-service` use `3.5.4`; `auth-service` & `customer-service` use `4.1.0`.
- **Dead Google onboarding branch:** `AuthPage.jsx` checks `result?.requiresMpinSetup`, though `OtpService` always returns `requiresMpinSetup: false`.
- **Stale host PIDs on local ports `8080–8083`** refused termination (`Access is denied`) in this session; restart from an elevated terminal or reboot before re-running the local MySQL stack.
- **258 `oxlint` warnings** (0 errors) remain in `frontend/` (mostly unused imports & React Compiler hints).
- **Local `apnypay-mobile/.env` & `PayEase/auth-service/.env`** were intentionally left unmodified (excluded from Git/ZIP).
- **Pending external verification:** Real Gmail/SMTP inbox delivery, Railway cloud deployment, live MySQL persistence after restart, Vercel PWA deployment, Expo EAS APK build, and 4-device testing.
