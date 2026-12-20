# ApnyPay – Technical Architecture

This document explains how all layers of **ApnyPay** fit together, based directly on the verified source code in `apnypay-mobile/`, `frontend/`, `api-gateway/`, `auth-service/`, `customer-service/`, and `transaction-service/`.

---

## 1. Overall System Architecture

ApnyPay follows a **Gateway-fronted Microservices Architecture** using **Database-per-Service** isolation in MySQL:

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        MOB["Android Mobile App\n(apnypay-mobile: Expo + RN + TS)\nMetro :8088"]
        WEB["Web App\n(frontend: React 19 + Vite)\nDev :5173"]
    end

    subgraph GW["API Gateway (:8080 - Spring Cloud Gateway)"]
        RL["RateLimitFilter (Order -200)\nAUTH: 30 rpm | TXN: 40 rpm | GEN: 180 rpm"]
        JF["JwtAuthFilter (Order -100)\nValidates HS256 JWT, strips X-Customer-Id/\nX-User-Role/X-Internal-Service-Key,\nblocks /auth/internal/** & /customer/by-email"]
        RL --> JF
    end

    subgraph Services["Backend Microservices (Spring Boot)"]
        AUTH["auth-service (:8081)\nSpring Boot 4.1.0\nOTP, MPIN, JWT, Sessions, AuditLog"]
        CUST["customer-service (:8082)\nSpring Boot 4.1.0\nCustomer Profile CRUD"]
        TXN["transaction-service (:8083)\nSpring Boot 3.5.4\nWallet, Transfers, Top-Up, Refunds"]
    end

    subgraph DB["MySQL 8.0 (:3306)"]
        DB1[("auth_db\nusers, otp, mpin,\nuser_sessions, audit_logs")]
        DB2[("customer_db\ncustomers")]
        DB3[("txn_db\nwallet, transactions,\nidempotency_keys")]
    end

    EXT["Gmail SMTP Server\n(smtp.gmail.com:587 STARTTLS)"]

    MOB -->|"HTTP/REST + Bearer JWT"| RL
    WEB -->|"HTTP/REST + Bearer JWT"| RL

    JF -->|"/auth/**"| AUTH
    JF -->|"/customer/**"| CUST
    JF -->|"/transaction/**"| TXN

    TXN -->|"Java HttpClient + X-Internal-Service-Key\n(/auth/internal/verify-mpin, /user-status)"| AUTH
    AUTH -->|"Java HttpClient + X-Internal-Service-Key\n(/customer/by-email)"| CUST
    AUTH -->|"JavaMailSender"| EXT

    AUTH --> DB1
    CUST --> DB2
    TXN --> DB3
```

---

## 2. Layer Responsibilities

### A. Client Layer (`apnypay-mobile/` and `frontend/`)
- **Android Mobile App (`apnypay-mobile/`):** Built with React Native `0.88.2`, Expo `~58.1.4`, TypeScript `~6.0.3`, React Navigation v7, Axios `^1.22.0`, and `expo-secure-store`. Connects strictly to `ENV.API_BASE_URL` (API Gateway `:8080`, never directly to `8081`/`8082`/`8083` or MySQL `3306`).
- **Web Frontend (`frontend/`):** Built with React `19.3.1`, Vite `8.3.4`, Tailwind CSS `v4`, and Axios `1.20.0`. Both clients share the same Brown (`#756052`, `#A9876D`) + Olive Green (`#B1C77A`, `#E6E8C7`) + Beige (`#F8F7F1`) design identity.

### B. API Gateway (`api-gateway/` on `:8080`)
Configured in `api-gateway/src/main/resources/application.yml` using reactive Spring Cloud Gateway (Netty):
1. **Path-Based Routing:**
   - `/auth/**` -> `http://127.0.0.1:8081`
   - `/customer/**` -> `http://127.0.0.1:8082`
   - `/transaction/**` -> `http://127.0.0.1:8083`
2. **Global CORS (`globalcors`):** Configured for web origins `http://localhost:5173` and `http://127.0.0.1:5173`, allowing headers `Authorization`, `Content-Type`, `X-Idempotency-Key`, and `X-Customer-Id`.
3. **Rate Limiting (`RateLimitFilter`, `@Order = -200`):** Runs *before* JWT parsing using per-minute in-memory `ConcurrentHashMap` buckets (`AUTH=30`, `TXN=40`, `GEN=180` requests/minute).
4. **Security & Identity Propagation (`JwtAuthFilter`, `@Order = -100`):**
   - Blocks public calls to `/auth/internal/**` and `/customer/by-email` (`403 Forbidden`).
   - Strips any client-forged `X-Customer-Id`, `X-User-Role`, and `X-Internal-Service-Key` headers.
   - Bypasses JWT check only for an explicit `OPEN_PATHS` allowlist (`/auth/otp/send`, `/auth/otp/verify`, `/auth/otp/test`, `/auth/check-mobile`, `/auth/check-account`, `/auth/login`, `/auth/refresh`, `/customer/register`, `/customer/test`, `/transaction/test`).
   - Parses `Authorization: Bearer <token>` using `JWT_SECRET`, restricts `MPIN_SETUP` scoped tokens exclusively to `/auth/mpin/set`, and injects verified `X-Customer-Id` and `X-User-Role` headers downstream.

### C. Microservices & Inter-Service Communication
Each microservice independently enforces Spring Security (`SecurityConfig` + its own `JwtFilter`) so downstream services do **not** rely purely on gateway headers for `Authentication`:
- **`auth-service` -> `customer-service`:** In `OtpService.resolveOrSyncUserByEmail()`, `auth-service` uses `java.net.http.HttpClient` to call `GET http://127.0.0.1:8082/customer/by-email` with header `X-Internal-Service-Key`.
- **`transaction-service` -> `auth-service`:** Before debiting any wallet, `AuthVerificationClient` calls:
  1. `POST http://127.0.0.1:8081/auth/internal/verify-mpin` (validates sender's 4-digit MPIN against BCrypt hash and checks lockout/status).
  2. `GET http://127.0.0.1:8081/auth/internal/user-status?mobileNumber=...` (for `P2P` transfers, ensures the receiver exists, is `ACTIVE`, and has an MPIN configured).

> **Important Directory Note:** At the root workspace level, `api-gateway` and `auth-service` are Windows NTFS directory junctions pointing to `PayEase/api-gateway` and `PayEase/auth-service` (documented in root `.gitignore`).

---

## 3. Authentication & Token Lifecycle Flow

```mermaid
sequenceDiagram
    autonumber
    participant App as Mobile App (apnypay-mobile)
    participant GW as API Gateway (:8080)
    participant Auth as auth-service (:8081)
    participant SMTP as Gmail SMTP (:587)
    participant DB as auth_db (MySQL)

    App->>GW: POST /auth/otp/send {email, purpose: "LOGIN"}
    GW->>Auth: Forward after RateLimitFilter
    Auth->>DB: Check lockouts & 60s cooldown in otp table
    Auth->>SMTP: Send 6-digit HTML OTP email (JavaMailSender)
    Auth->>DB: Save HMAC-SHA256(OTP) + 5-min expiry in otp table
    Auth-->>App: 200 OK {expiresInSeconds: 300, cooldownSeconds: 60}

    App->>GW: POST /auth/otp/verify {email, otp, purpose: "LOGIN"}
    GW->>Auth: Forward request
    Auth->>DB: Verify HMAC-SHA256(OTP), mark verified=true
    Auth->>DB: Create UserSession (hashed refreshToken + tokenFamily)
    Auth-->>App: 200 OK {token (JWT 15m), refreshToken (opaque 7d), sessionId}
    App->>App: Save session in Expo SecureStore (Android Keystore)
```

---

## 4. Money Transfer Data Flow (`P2P` & Simulated Channels)

```mermaid
sequenceDiagram
    autonumber
    participant App as Mobile App (SendMoneyScreen)
    participant GW as API Gateway (:8080)
    participant Txn as transaction-service (:8083)
    participant Auth as auth-service (:8081)
    participant DB as txn_db (MySQL)

    App->>GW: POST /transaction/send + Bearer JWT + X-Idempotency-Key
    GW->>Txn: Validate JWT -> inject X-Customer-Id (sender mobile)
    Txn->>Auth: POST /auth/internal/verify-mpin (with X-Internal-Service-Key)
    Auth-->>Txn: 200 MPIN verified
    Txn->>Auth: GET /auth/internal/user-status?mobileNumber=receiver (for P2P)
    Auth-->>Txn: 200 {active: true}
    Txn->>DB: Check & insert idempotency_keys (status = IN_PROGRESS)
    Txn->>DB: Sum today's DEBIT SUCCESS txns (daily limit INR 200,000)
    Txn->>DB: SELECT ... FOR UPDATE on sender & receiver wallets (sorted IDs)
    Txn->>DB: Deduct sender, credit receiver, save Transaction + COMPLETED key
    Txn-->>App: 200 OK {transactionId, status: "SUCCESS", balanceAfter, riskScore}
```

---

## 5. External Payment Provider Integration Status

- **Currently Implemented:**
  - **Real External Integration:** **Gmail SMTP** (`smtp.gmail.com:587`) in `auth-service` (`EmailOtpService.java`) for sending 6-digit verification emails.
  - **Prepared SMS Abstraction:** `SmsGatewayService`, `SmsGatewayRouter`, `MockSmsProvider`, `Msg91SmsProvider`, and `TwilioSmsProvider` exist in `auth-service`, though mobile registration/login uses Email OTP.
  - **Demo / Simulated Wallet Channels:** `DEMO_TOPUP`, `BANK_SIM`, and `BILL_SIM` in `transaction-service` operate on local MySQL `wallet` and `transactions` rows without calling external bank/UPI/BBPS APIs.
  - **Web-Only Mock Sandbox File:** `frontend/src/api/sandboxPayment.js` simulates Razorpay-style order/payment IDs locally in browser JavaScript without network requests to a real PG.
- **Not Yet Implemented:** Provider-independent backend PG/PSP/BBPS adapters, real webhook signature endpoints, and settlement reconciliation services.
