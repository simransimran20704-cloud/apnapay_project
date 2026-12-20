# ApnyPay – Backend Guide

The backend consists of **one Spring Cloud API Gateway** (`:8080`) and **three Spring Boot microservices** (`:8081`, `:8082`, `:8083`) using Maven, Java, Spring Data JPA, Spring Security, Bean Validation, and JJWT.

---

## 1. Maven Modules & Verified Dependencies

*(Note: All four `pom.xml` files declare `<java.version>17</java.version>` and compile/run cleanly under the installed **Java 21** JDK.)*

| Module | `pom.xml` Parent Version | Key Verified Dependencies |
| :--- | :--- | :--- |
| **`api-gateway`** | Spring Boot `3.5.4` + Spring Cloud `2025.0.1` | `spring-cloud-starter-gateway` (WebFlux/Netty), `jjwt-api/impl/jackson` (`0.12.6`), `lombok`, `spring-boot-starter-test` |
| **`auth-service`** | Spring Boot `4.1.0` | `spring-boot-starter-security`, `spring-boot-starter-web`, `spring-boot-starter-validation`, `spring-boot-starter-mail`, `spring-boot-starter-data-jpa`, `mysql-connector-j`, `jjwt-*` (`0.12.6`), `lombok`, `h2` (test) |
| **`customer-service`** | Spring Boot `4.1.0` | `spring-boot-starter-security`, `spring-boot-starter-web`, `spring-boot-starter-validation`, `spring-boot-starter-data-jpa`, `mysql-connector-j`, `jjwt-*` (`0.12.6`), `h2` (test) |
| **`transaction-service`** | Spring Boot `3.5.4` | `spring-boot-starter-security`, `spring-boot-starter-web`, `spring-boot-starter-validation`, `spring-boot-starter-data-jpa`, `mysql-connector-j`, `jjwt-*` (`0.12.6`), `h2` (test) |

---

## 2. API Gateway (`api-gateway/`)

- **Configuration:** `api-gateway/src/main/resources/application.yml` imports `.env` / `api-gateway/.env`, listens on port `8080`, configures CORS for Vite (`5173`), and routes `/auth/**` (`8081`), `/customer/**` (`8082`), and `/transaction/**` (`8083`).
- **`RateLimitFilter` (`Order = -200`):** Tracks per-minute counts in an in-memory `ConcurrentHashMap`:
  - `AUTH` bucket (`/auth/login`, `/auth/otp/send`, `/auth/otp/verify`): default `30` req/min.
  - `TXN` bucket (`/transaction/send`, `/transaction/wallet/topup`): default `40` req/min.
  - `GEN` bucket (all other paths): default `180` req/min.
  - Returns HTTP `429 TOO_MANY_REQUESTS` with `Retry-After: 60` when exceeded.
- **`JwtAuthFilter` (`Order = -100`):**
  - Requires `JWT_SECRET` >= 32 chars at startup.
  - Denies `/auth/internal/**` and `/customer/by-email` (`403 Forbidden`).
  - Strips incoming `X-Customer-Id`, `X-User-Role`, and `X-Internal-Service-Key`.
  - Validates `Bearer` JWT on protected routes, blocks `MPIN_SETUP` tokens outside `/auth/mpin/set`, and adds verified `X-Customer-Id` and `X-User-Role` headers before proxying.

---

## 3. Auth Service (`auth-service/` on `:8081`)

### Layered Code Structure
- **Config (`config/SecurityConfig.java`):** Stateless `SessionCreationPolicy.STATELESS`, CSRF disabled (REST API), `@EnableMethodSecurity` enabled (for `@PreAuthorize`), registers `JwtFilter` before `UsernamePasswordAuthenticationFilter`, and exposes `BCryptPasswordEncoder`.
- **Security Filter (`security/JwtFilter.java`):** Parses JWT via `JwtService`, restricts `MPIN_SETUP` scope to `/auth/mpin/set` (`ROLE_MPIN_SETUP`), loads `User` from `UserRepository`, verifies `user.getStatus()` is `ACTIVE`, checks `ver == user.getTokenVersion()`, and verifies `UserSession` (`sid`) is active & non-expired in `UserSessionRepository`.
- **Controller (`controller/AuthController.java`):** Exposes `/auth/*` endpoints including public OTP/login/refresh endpoints, authenticated session & audit endpoints, `@PreAuthorize` admin endpoints, and `/auth/internal/*` endpoints protected by constant-time `MessageDigest.isEqual` check on `X-Internal-Service-Key`.
- **Services:**
  - `OtpService.java` (922 lines): Input validation (`validateIndianMobile`, `validateEmail`), `resolveOrSyncUserByEmail` (queries `customer-service` internally), OTP generation (`SecureRandom` 6 digits), OTP resend cooldown (60s), attempt lockout (5 attempts -> 15 min lock), BCrypt MPIN set/reset/verify, refresh token rotation with token-family reuse revocation, session listing/revocation, and `AuditLog` persistence.
  - `JwtService.java`: Signs/parses HS256 JWTs (`accessExpirationMs` default `900000` ms = 15m; `MPIN_SETUP` = 10m; opaque refresh token expiry default `604800000` ms = 7d) and computes HMAC-SHA256 digests (`hashSecretValue` / `verifyHashedSecret`) for OTPs and refresh tokens.
  - `EmailOtpService.java`: Uses `JavaMailSender` with Gmail SMTP (`smtp.gmail.com:587`, STARTTLS) or `MOCK_DEV` log-only fallback in non-production environments when SMTP is explicitly mocked/unconfigured.
  - `sms/*`: `SmsGatewayService`, `SmsGatewayRouter` (`@Primary`), `MockSmsProvider`, `Msg91SmsProvider`, `TwilioSmsProvider` (unused during Email OTP flow, ready for future SMS routing).
- **DTOs (`dto/`):** `OtpRequest`, `OtpVerifyRequest`, `SetMpinRequest`, `LoginRequest`, `RefreshRequest`, `InternalMpinVerifyRequest`.
- **Repositories (`repository/`):** Spring Data JPA interfaces `UserRepository`, `OtpRepository`, `MpinRepository`, `UserSessionRepository`, `AuditLogRepository`.
- **Exception Handling (`exception/GlobalExceptionHandler.java`):** Maps `MethodArgumentNotValidException` -> `400`, `AccessDeniedException` -> `403`, `NoSuchElementException` -> `404`, unexpected errors -> `500` in standard `{status, message, data}` JSON envelope. `AuthController` also handles `SecurityException` -> `429`, `BadCredentialsException` -> `401`, `IllegalStateException` -> `409`/`400`, `EmailDeliveryException` -> `503`.

---

## 4. Customer Service (`customer-service/` on `:8082`)

- **Purpose:** Stores customer identity profiles (`id = CUST-<8chars>`, `name`, `mobile`, `email`, `status`) separately from auth credentials.
- **Security (`config/SecurityConfig.java` & `security/JwtFilter.java`):** Validates HS256 JWT signature and populates `SecurityContextHolder` (`MPIN_SETUP` tokens rejected). Note: `/customer/register` and `/customer/by-email` are `permitAll()` in `SecurityConfig`; `CustomerController.getProfileByEmail` checks `X-Internal-Service-Key` or `ADMIN`/`SUPPORT` role inside the controller.
- **Controller & Service (`CustomerController.java`, `CustomerService.java`):**
  - `registerCustomer`: Validates name, Indian mobile, email; checks uniqueness; saves `Customer` with `Status.ACTIVE`.
  - `getProfile`: Prevents IDOR by verifying `requestedId` equals `authentication.getName()` unless caller has `ROLE_ADMIN` or `ROLE_SUPPORT`. Auto-provisions a default `"ApnyPay Member"` profile if missing for a verified JWT subject.
  - `setBlockedStatus`: `@PreAuthorize("hasRole('ADMIN')")` blocks/unblocks a customer profile.

---

## 5. Transaction Service (`transaction-service/` on `:8083`)

- **Purpose:** Manages wallet balances, atomic P2P transfers, simulated top-ups/bank/bill debits, P2P refunds, idempotency, and risk scoring.
- **Startup Guard (`config/WalletSchemaGuard.java`):** `ApplicationRunner` ensures MySQL has `ALTER TABLE wallet ADD CONSTRAINT chk_wallet_balance_non_negative CHECK (balance >= 0)`.
- **Security (`config/SecurityConfig.java` & `security/JwtFilter.java`):** All endpoints except `/transaction/test` and `/error` require a valid `ACCESS` JWT (`MPIN_SETUP` rejected).
- **Core Business Logic (`service/TransactionService.java`):**
  - **Validations & Limits:** Minimum transfer/top-up `₹1.00`, max transfer `₹100,000.00`, daily transfer limit `₹200,000.00`, max top-up `₹50,000.00`, daily top-up limit `₹200,000.00` (all configurable via `application.properties` / env vars).
  - **MPIN & Receiver Checks (`AuthVerificationClient.java`):** Calls `auth-service` internal endpoints over `HttpClient` using `INTERNAL_SERVICE_KEY`.
  - **Idempotency:** Checks/inserts `idempotency_keys` (`customerId + ":" + idempotencyKey`) with SHA-256 `requestHash` comparison (`409 Conflict` if reused with different payload or `IN_PROGRESS`; replays existing `Transaction` if `COMPLETED`).
  - **Concurrency & Deadlock Prevention:** In `sendMoney` (`P2P`) and `refundTransaction`, locks wallet rows with `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) in **deterministic lexicographical ID order** (`senderFirst = fromCustomerId.compareTo(toTarget) <= 0`), preventing circular MySQL deadlocks!
  - **Risk Scoring (`evaluateRisk`):** Deterministic scoring: `>= ₹25,000` (+35 `HIGH_VALUE`), `>= 3` txns in 5 minutes (+30 `RAPID_VELOCITY`), `00:00–04:59` (+15 `LATE_NIGHT_WINDOW`).
  - **Exception Handling (`GlobalExceptionHandler.java`):** Maps `ConflictException` -> `409`, `BadCredentialsException` -> `401`, `AccessDeniedException` -> `403`, `NoSuchElementException` -> `404`, `SecurityException` -> `429`, `IllegalArgumentException`/`IllegalStateException` -> `400`.
