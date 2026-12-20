# ApnyPay – Database Guide & ER Diagram

ApnyPay uses **MySQL 8.0 (`localhost:3306`)** with **three separate databases/schemas** (`auth_db`, `customer_db`, `txn_db`), managed through Spring Data JPA (`hibernate.ddl-auto=update`). Because microservices are decoupled, there are **no cross-database SQL foreign keys**; services correlate users logically via `mobileNumber` (`customerId` in `txn_db` stores the 10-digit mobile number).

---

## 1. Mermaid Entity-Relationship Diagram

```mermaid
erDiagram
    %% ========== auth_db ==========
    USERS {
        bigint id PK "AUTO_INCREMENT"
        varchar mobile_number UK "Unique 10-digit mobile"
        varchar email UK "Unique lowercase email"
        varchar full_name
        varchar role "USER | SUPPORT | ADMIN"
        varchar status "ACTIVE | FROZEN | LOCKED"
        int token_version "Incremented on logout-all"
    }

    MPIN {
        bigint id PK "AUTO_INCREMENT"
        varchar mobile_number UK "NOT NULL, Unique"
        varchar mpin_hash "BCrypt hash (NOT NULL)"
        datetime created_at "NOT NULL"
        int failed_attempts "Default 0"
        datetime locked_until "Nullable lockout expiry"
    }

    OTP {
        bigint id PK "AUTO_INCREMENT"
        varchar mobile_number
        varchar email
        varchar otp "HMAC-SHA256 hex digest"
        boolean verified "Single-use flag"
        datetime created_at
        datetime expires_at "5 min TTL"
        datetime last_sent_at "60s cooldown check"
        int failed_attempts
        datetime locked_until
        datetime verified_at "15 min MPIN window"
        boolean mpin_setup_consumed "One-time MPIN proof"
    }

    USER_SESSIONS {
        varchar id PK "UUID string (len 64)"
        varchar mobile_number "NOT NULL (len 20)"
        varchar refresh_token_hash "HMAC-SHA256 (len 128)"
        varchar token_family "UUID family for reuse check"
        varchar device_info "User-Agent snippet (len 255)"
        varchar ip_address "Client IP (len 64)"
        boolean active "Default true"
        varchar revoked_reason "LOGOUT | ROTATED | etc."
        datetime created_at
        datetime last_active_at
        datetime expires_at "7 days TTL"
    }

    AUDIT_LOGS {
        bigint id PK "AUTO_INCREMENT"
        varchar actor_mobile
        varchar target_mobile
        varchar action "OTP_SENT | MPIN_LOGIN | etc."
        varchar outcome "SUCCESS | FAILURE | BLOCKED"
        varchar ip_address
        varchar details "Up to 500 chars"
        datetime created_at
    }

    %% ========== customer_db ==========
    CUSTOMERS {
        varchar id PK "CUST-xxxxxxxx"
        varchar name "NOT NULL"
        varchar mobile UK "NOT NULL, Unique"
        varchar email
        varchar status "PENDING | ACTIVE | BLOCKED"
        datetime created_at
    }

    %% ========== txn_db ==========
    WALLET {
        varchar customer_id PK "Stores 10-digit mobileNumber"
        decimal balance "DECIMAL(18,2), CHECK >= 0"
        boolean frozen "Default false"
        datetime updated_at
    }

    TRANSACTIONS {
        varchar id PK "TXN-xxxxxxxx or REF-xxxxxxxx"
        varchar sender_id "Mobile or DEMO_BANK_SANDBOX"
        varchar receiver_id "Mobile, BILL-*, or BANK-*"
        decimal amount "DECIMAL(18,2) NOT NULL"
        varchar type "CREDIT | DEBIT"
        varchar status "SUCCESS | FAILED | PENDING | REFUNDED"
        varchar channel "P2P | DEMO_TOPUP | BILL_SIM | BANK_SIM | REFUND"
        decimal balance_after
        int risk_score
        varchar risk_flags
        varchar parent_transaction_id "Original TXN id on refund"
        boolean refunded "Default false"
        varchar remarks
        datetime created_at
    }

    IDEMPOTENCY_KEYS {
        varchar idempotency_key PK "Scoped key (len 160)"
        varchar customer_id
        varchar transaction_id "Linked TXN id once completed"
        varchar status "IN_PROGRESS | COMPLETED | FAILED"
        varchar request_hash "SHA-256 of request params"
        text response_body
        datetime created_at
    }

    %% Logical cross-service / intra-service links
    USERS ||--o| MPIN : "mobile_number"
    USERS ||--o{ OTP : "email / mobile_number"
    USERS ||--o{ USER_SESSIONS : "mobile_number"
    USERS ||--o{ AUDIT_LOGS : "actor_mobile / target_mobile"
    USERS ||--|| CUSTOMERS : "mobile (logical sync)"
    CUSTOMERS ||--|| WALLET : "mobile -> customer_id (logical)"
    WALLET ||--o{ TRANSACTIONS : "sender_id / receiver_id"
    WALLET ||--o{ IDEMPOTENCY_KEYS : "customer_id"
    TRANSACTIONS ||--o| TRANSACTIONS : "parent_transaction_id (refund)"
```

---

## 2. Detailed Schema Breakdown

### Database 1: `auth_db` (`auth-service`)
- **`users` (`User.java`):** Stores account identity (`id`, `mobileNumber`, `email`, `fullName`), authorization role (`USER`, `SUPPORT`, `ADMIN`), status (`ACTIVE`, `FROZEN`, `LOCKED`), and `tokenVersion` (bumped on `/auth/logout-all` to invalidate existing JWTs). Note: there is currently **no `password` column** — authentication relies on Email OTP and 4-digit MPIN.
- **`mpin` (`Mpin.java`):** Separate table mapping unique `mobileNumber` -> `mpinHash` (BCrypt), plus `failedAttempts` and `lockedUntil` for 5-strike brute-force protection.
- **`otp` (`Otp.java`):** Stores OTP state per `email` or `mobileNumber`. Notice `otp` stores `HMAC-SHA256(code)` rather than plaintext, `verified` prevents reuse, `verifiedAt` + `mpinSetupConsumed` control the 15-minute one-time MPIN setup window.
- **`user_sessions` (`UserSession.java`):** Tracks every active device session, hashed opaque refresh token (`refreshTokenHash`), `tokenFamily` (to detect replay of rotated refresh tokens), IP, device `User-Agent`, and revocation status.
- **`audit_logs` (`AuditLog.java`):** Immutable event log for OTP sends/failures/lockouts, logins, MPIN updates, session revocations, and admin freezes.

### Database 2: `customer_db` (`customer-service`)
- **`customers` (`Customer.java`):** Stores `id` (`CUST-...`), `name`, unique `mobile`, `email`, `status` (`PENDING`, `ACTIVE`, `BLOCKED`), and `createdAt`.
- **Note:** Currently `email` in `customers` does not have `@Column(unique = true)` at the JPA annotation level (uniqueness is checked in `CustomerService.registerCustomer()` via `existsByEmailIgnoreCase`).

### Database 3: `txn_db` (`transaction-service`)
- **`wallet` (`Wallet.java`):** Primary key is `customerId` (the user's 10-digit mobile number). Balance is stored as `DECIMAL(18,2)` (`BigDecimal`, avoiding floating-point rounding bugs) and protected by a MySQL `CHECK (balance >= 0)` constraint added by `WalletSchemaGuard.java`.
- **`transactions` (`Transaction.java`):** Single-row ledger entries. A P2P transfer saves one `Transaction` record with `senderId = senderMobile`, `receiverId = receiverMobile`, `type = "DEBIT"`, `channel = "P2P"`, `balanceAfter = senderNewBalance`. When `getTransactionHistory(customerId)` reads records where `senderId = id OR receiverId = id`, it dynamically sets `res.type = "DEBIT"` if `t.senderId == customerId` else `"CREDIT"`.
- **`idempotency_keys` (`IdempotencyRecord.java`):** Prevents duplicate debits/credits when a client retries on slow networks. Stores scoped primary key (`customerId:key` or `customerId:TOPUP:key`), `requestHash` (SHA-256), and `status`.

---

## 3. Data Operations, Transaction Management & Database Security

- **Inserts & Updates:**
  - Every P2P transfer (`TransactionService.sendMoney`), Top-Up (`topUp`), and Refund (`refundTransaction`) runs inside `@Transactional(rollbackFor = Exception.class)`. If saving the transaction fails after debiting a wallet, Spring rolls back the entire MySQL transaction automatically.
  - Concurrency safety is enforced by `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`) in `WalletRepository.findByCustomerIdForUpdate()`, acquiring sender & receiver locks in sorted alphabetical order to avoid deadlocks.
- **Database Security:**
  - Credentials (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`) are injected via environment variables / untracked `.env` files, never committed to Git.
  - All queries use Spring Data JPA parameter binding (`@Param`) — protecting against SQL injection.
  - No raw secrets, OTPs, or plain MPINs are stored in MySQL (BCrypt for MPIN; HMAC-SHA256 for OTP & refresh tokens).
- **Database Gaps to Note:**
  - **Single-entry vs Double-entry Ledger:** `transactions` stores one row per transfer instead of separate balanced DEBIT and CREDIT journal entries (`ledger_entries` + `ledger_accounts`), and `balanceAfter` only records the sender's post-transfer balance on P2P sends.
  - **`hibernate.ddl-auto=update`:** Convenient in development, but production databases should use versioned schema migrations (Flyway or Liquibase) and automated scheduled backups (`mysqldump` / PITR).
