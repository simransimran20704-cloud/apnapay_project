# ApnyPay – Authentication & Security Deep Dive

This guide walks through how ApnyPay handles user identity, tokens, MPIN verification, authorization, and where real security gaps currently exist.

---

## 1. End-to-End Authentication Flows

### A. User Registration (3-Step Flow)
1. **Step 1 (`RegisterScreen.tsx`):** User enters Full Name, Email, and 10-digit Indian Mobile Number.
   - Frontend checks `GET /auth/check-account` to verify neither email nor mobile already has an active MPIN-protected account.
   - Calls `POST /customer/register` to create the profile in `customer_db`.
   - Calls `POST /auth/otp/send` with `purpose: "SIGNUP"`.
2. **Step 2 (`OtpVerifyScreen.tsx`):** User enters the 6-digit Email OTP.
   - `POST /auth/otp/verify` validates HMAC-SHA256(OTP), marks OTP `verified = true` (single-use), creates/updates the `User` row in `auth_db`, and returns a short-lived **`setupToken`** (JWT with `scope: "MPIN_SETUP"`, 10-minute TTL).
   - Notice: No full `ACCESS` session is created for `SIGNUP` or `RESET_MPIN`.
3. **Step 3 (`MpinSetupScreen.tsx`):** User enters & confirms a 4-digit MPIN.
   - Calls `POST /auth/mpin/set` with `Authorization: Bearer <setupToken>`.
   - `OtpService.setMpin()` verifies subject ownership, checks that the verified OTP is unconsumed and within 15 minutes, sets `mpinSetupConsumed = true`, BCrypt-hashes the MPIN (`passwordEncoder.encode(mpin)`), and saves it in `mpin` table.
   - Mobile app resets navigation back to `LoginScreen`.

### B. Email OTP Dispatch & Gmail SMTP (`EmailOtpService.java`)
- **Provider Configuration:** Reads `MAIL_HOST` (`smtp.gmail.com`), `MAIL_PORT` (`587`), `MAIL_USERNAME`, `MAIL_PASSWORD` (Google App Password), and `MAIL_FROM` from environment variables or untracked `.env` files.
- **Template:** Sends an HTML email styled in ApnyPay Brown/Olive/Beige containing the 6-digit `SecureRandom` OTP, 5-minute expiry notice, and security warning.
- **Abuse Protections:**
  - **5-minute TTL:** `expiresAt = now.plusMinutes(5)`.
  - **60-second Resend Cooldown:** Rejects repeated `otp/send` calls within 60 seconds (`429 Too Many Requests`).
  - **5-Attempt Lockout:** 5 wrong OTP guesses lock OTP verification/sending for 15 minutes (`lockedUntil`).
  - **Local Mock Guard:** Only logs OTPs to console when `mail.provider` is non-SMTP **and** `APP_ENV` is not `production`/`prod`. OTPs are **never** returned in API JSON responses.

### C. Login Flows (`LoginScreen.tsx`)
Users can sign in via two mechanisms:
1. **Mobile + 4-Digit MPIN (`POST /auth/login`):**
   - `OtpService.verifyMpinCore` verifies `User.status == ACTIVE`, checks `mpin.lockedUntil`, runs `BCryptPasswordEncoder.matches()`. Five failed attempts trigger a 15-minute MPIN lockout.
   - Issues an HS256 **Access JWT** (`15 min` default) + **Opaque 32-byte Refresh Token** (`7 days` default) stored as an HMAC-SHA256 hash inside `user_sessions`.
2. **Registered Email + 6-Digit OTP (`POST /auth/otp/send` -> `POST /auth/otp/verify` with `purpose: "LOGIN"`):**
   - Verifies email OTP and directly calls `createSessionForUser()` to issue Access + Refresh tokens.

### D. JWT Structure, Validation & Refresh Token Rotation (`JwtService.java`, `JwtAuthFilter.java`)
- **Access JWT Claims:** `sub` (mobile number), `jti` (UUID), `role` (`USER` | `SUPPORT` | `ADMIN`), `ver` (`tokenVersion`), `scope` (`ACCESS` | `MPIN_SETUP`), `sid` (`user_sessions.id`), `iat`, `exp`.
- **Token Refresh (`POST /auth/refresh`):**
  - Client sends opaque `refreshToken`.
  - Backend hashes it with HMAC-SHA256 and looks up `user_sessions`.
  - **Reuse Detection:** If an *already rotated/inactive* refresh token is replayed, `OtpService.refreshSession()` revokes **every active session sharing that `tokenFamily`** and logs `REFRESH_REUSE_DETECTED`.
  - Otherwise, it marks the old session `ROTATED` and issues a fresh access JWT + new refresh token.

### E. Secure Token Storage & Logout
- **Mobile (`secureAuthStorage.ts`):** Saves session JSON (`token`, `refreshToken`, `sessionId`, `mobileNumber`, `email`, `role`) inside `expo-secure-store`. Passwords, OTPs, and MPINs are never persisted locally.
- **Single-Device Logout (`POST /auth/logout`):** Marks the current `sid` session `active = false` (`revokedReason = "USER_LOGOUT"`) and wipes `SecureStore`.
- **Logout All Devices (`POST /auth/logout-all`):** Deactivates all active `UserSession` rows and increments `User.tokenVersion` (`+1`).

---

## 2. Verified Security Strengths

- All secrets (`JWT_SECRET`, `DB_PASSWORD`, `MAIL_PASSWORD`, `INTERNAL_SERVICE_KEY`) load from env vars / `.env`, with `.gitignore` excluding `.env` and `*.sql` backups.
- `api-gateway` strips client-forged `X-Customer-Id`, `X-User-Role`, and `X-Internal-Service-Key` headers before forwarding.
- Constant-time `MessageDigest.isEqual` compares `INTERNAL_SERVICE_KEY` and HMAC-SHA256 digests.
- Role-based method security (`@PreAuthorize`) protects admin/support endpoints across `auth-service`, `customer-service`, and `transaction-service`.
- Mobile codebase (`apnypay-mobile/src`) has zero hardcoded backend secrets or internal microservice ports (`8081`–`8083`, `3306`).

---

## 3. Verified Security Weaknesses & Gaps (Honest Audit)

| Risk | Issue & Exact Location | Impact |
| :--- | :--- | :--- |
| **Critical** | **No Session Revocation / Freeze Enforcement in Downstream Microservices**<br>`customer-service/.../JwtFilter.java` (lines 48–75)<br>`transaction-service/.../JwtFilter.java` (lines 48–75) | Unlike `auth-service`, `customer-service` and `transaction-service` only verify the JWT signature and expiry—they do **not** verify whether `sid` was logged out or `tokenVersion` was bumped. After `/auth/logout` or `/auth/logout-all`, an existing access token continues working on `/transaction/**` and `/customer/**` for up to 15 minutes. |
| **High** | **Incomplete-Signup Bypass via Login OTP**<br>`auth-service/.../OtpService.java` (lines 482–490) | `verifyOtp` creates a full login session whenever `purpose` is not `SIGNUP` or `RESET_MPIN`, even if the user never completed Step 3 (MPIN setup). |
| **High** | **Gateway Rate Limiter Trusts Client `X-Forwarded-For`**<br>`api-gateway/.../RateLimitFilter.java` (lines 88–95) | Attackers can spoof rotating `X-Forwarded-For` headers to bypass the 30 rpm auth and 40 rpm transaction rate limits. |
| **High** | **Unauthenticated `/customer/register` Creates `ACTIVE` Profiles**<br>`customer-service/.../CustomerController.java` (lines 30–38) | Public registration before OTP verification lets anyone squat on `(email, mobile)` pairs in `customer_db`, which `auth-service` then treats as existing customer records. |
| **Medium** | **No Password Auth or Device Biometric Prompt** | Only Email OTP + 4-digit MPIN exist; `User` has no `passwordHash`, and `apnypay-mobile` does not yet integrate `expo-local-authentication`. |
| **Medium** | **Cleartext HTTP Between Mobile & Gateway (`http://192.168.1.2:8080`)** | Acceptable only on local Wi-Fi dev; production Android APKs/AABs must enforce `https://` TLS and disable cleartext traffic. |
| **Medium** | **Local `app.environment` Default** | If `APP_ENV` is forgotten in deployment, `EmailOtpService` falls back to `local` (allowing console OTP logging if `mail.provider` is changed from `smtp`). |
