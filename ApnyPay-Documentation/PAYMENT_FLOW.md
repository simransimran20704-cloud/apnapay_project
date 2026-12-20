# ApnyPay – Wallet & Payment Processing Guide

This document explains how money, wallets, transfers, refunds, and transactions actually work in ApnyPay right now, and clearly separates **working backend logic** from **simulated/demo behavior**.

---

## 1. Honest Mode Breakdown: Demo vs Sandbox vs Production

| Capability | Current Status in Code | How It Actually Executes |
| :--- | :--- | :--- |
| **Wallet Creation & Balance** | **Real MySQL Persistence (Demo Funds)** | `wallet` row in `txn_db` stores `DECIMAL(18,2)` INR balance; auto-created at `₹0.00` on first lookup (`TransactionService.getBalance`). |
| **Add Money (`DEMO_TOPUP`)** | **Demo Simulation** | `POST /transaction/wallet/topup` directly credits the MySQL wallet after validating limits (`₹1–₹50,000` per txn, `₹200,000/day`). Does **not** debit a real bank/card/UPI. |
| **P2P Send Money (`P2P`)** | **Working Internal Ledger Transfer (Demo Funds)** | `POST /transaction/send` verifies sender MPIN + active receiver, acquires sorted `PESSIMISTIC_WRITE` DB locks, debits sender wallet, credits receiver wallet atomically inside `@Transactional`. |
| **Bank Transfer (`BANK_SIM`)** | **Simulated Payout** | `SendMoneyScreen` (`BANK_SIM` mode) formats `BANK-<last4>-<IFSC>` and debits the sender's ApnyPay wallet in MySQL. **No IMPS/NEFT/RTGS or real bank API is called.** |
| **Recharge & Bills (`BILL_SIM`)** | **Simulated Bill Payment** | `RechargeBillsScreen` formats `BILL-<category>-<consumerId>` and calls `POST /transaction/send` with `transferType: "BILL_SIM"`. **No real BBPS aggregator is connected.** |
| **Linked Bank Accounts, Split Bill, AutoPay, Goals, Reminders, Rewards** | **Local Mobile `AsyncStorage` Demo Only** | Saved locally on the device per user via `apnypay-mobile/src/storage/localStore.ts`. Not synced to MySQL backend. |
| **P2P Refunds** | **Working Internal Reversal** | `POST /transaction/refund/{txnId}` reverses a `SUCCESS` `P2P` transfer (callable by the receiver or `ADMIN`/`SUPPORT`) if receiver still has sufficient balance, saving a `REF-...` record. |
| **Real Payment Gateway / UPI / Webhooks / Reconciliation** | **Not Implemented** | `frontend/src/api/sandboxPayment.js` is a browser-only mock script; there are zero PG/UPI provider adapters or webhook controllers in the Spring Boot backend. |

---

## 2. Transaction Lifecycle, Ledger & Concurrency Protection

1. **Idempotency (`idempotency_keys`):** Mobile client generates `X-Idempotency-Key`. `TransactionService` hashes `(fromCustomerId | toTarget | amount | channel)` using SHA-256 and checks `idempotency_keys` before touching any balance:
   - Same key + different amount/target -> `409 Conflict`
   - Same key + `IN_PROGRESS` -> `409 Conflict`
   - Same key + `COMPLETED` -> Returns original `Transaction` without double debit!
2. **Deadlock-Free Pessimistic Locking:** When locking two wallets (sender & receiver), `TransactionService` sorts their IDs lexicographically (`fromCustomerId.compareTo(toTarget) <= 0`) and calls `SELECT ... FOR UPDATE` (`findByCustomerIdForUpdate`) in deterministic order.
3. **Database Safeguard:** `WalletSchemaGuard` enforces `CHECK (balance >= 0)` at the MySQL level.
4. **Risk Scoring:** `evaluateRisk()` computes a `riskScore` (`0–100`) and `riskFlags` (`HIGH_VALUE` >= ₹25,000, `RAPID_VELOCITY` >= 3 txns in 5 min, `LATE_NIGHT_WINDOW` 00:00–04:59) stored on every `Transaction` row for admin review (`/transaction/admin/flagged`).
5. **Known Ledger Limitation:** `transactions` uses a single-row model (`TXN-<8-hex>`) rather than balanced double-entry accounting lines, and there is no automated reconciliation job.

---

## 3. Complete Step-by-Step Execution Flows (All 10 Workflows)

### Flow 1: User Registration
1. **User Action:** Enters Full Name, Email, 10-digit Mobile on `RegisterScreen` and taps *Continue & Verify Email*.
2. **Mobile File:** `apnypay-mobile/src/screens/auth/RegisterScreen.tsx` -> `handleContinue()`.
3. **APIs Called:**
   - `GET /auth/check-account` (`authApi.checkAccount`)
   - `POST /customer/register` (`customerApi.register`)
   - `POST /auth/otp/send` (`authApi.sendOtp` with `purpose: "SIGNUP"`)
4. **Backend Controllers -> Services -> Repositories -> DB:**
   - `CustomerController.registerCustomer()` -> `CustomerService.registerCustomer()` -> `CustomerRepository.save()` -> `customer_db.customers`.
   - `AuthController.sendOtp()` -> `OtpService.sendEmailOtp()` -> `EmailOtpService.sendOtpEmail()` (Gmail SMTP) -> `OtpRepository.save()` -> `auth_db.otp` + `audit_logs`.
5. **Response & UI:** Gateway returns `{status: "SUCCESS", data: {email, expiresInSeconds: 300, cooldownSeconds: 60}}`; app navigates to `OtpVerifyScreen`.

### Flow 2: Email OTP Verification (Signup / Reset MPIN)
1. **User Action:** Enters 6-digit code received in Gmail on `OtpVerifyScreen` and taps *Verify*.
2. **Mobile File:** `apnypay-mobile/src/screens/auth/OtpVerifyScreen.tsx` -> `handleVerify()`.
3. **API Called:** `POST /auth/otp/verify` (`purpose: "SIGNUP"` or `"RESET_MPIN"`).
4. **Backend Flow:** `AuthController.verifyOtp()` -> `OtpService.verifyOtp()` -> verifies HMAC-SHA256 hash against `OtpRepository`, sets `verified = true`, creates/updates `User` via `UserRepository`, generates `setupToken` (`scope: "MPIN_SETUP"`).
5. **Response & UI:** Returns `{setupToken, mobileNumber, email}`; app navigates to `MpinSetupScreen`, where `POST /auth/mpin/set` (`AuthController.setMpin` -> `OtpService.setMpin` -> `MpinRepository`) saves the BCrypt-hashed 4-digit MPIN in `auth_db.mpin`.

### Flow 3: User Login (Email OTP or MPIN)
1. **User Action:** Chooses either **Email OTP** (verify code) or **4-Digit MPIN** (mobile + PIN) on `LoginScreen`.
2. **Mobile File:** `LoginScreen.tsx` / `OtpVerifyScreen.tsx` -> `AuthContext.loginWithMpin()` or `AuthContext.loginWithEmailOtp()`.
3. **API Called:** `POST /auth/login` or `POST /auth/otp/verify` (`purpose: "LOGIN"`).
4. **Backend Flow:** `AuthController` -> `OtpService.login()` or `verifyOtp()` -> `createSessionForUser()` -> inserts `UserSession` (`UserSessionRepository`) + `AuditLog` (`AuditLogRepository`) -> `auth_db.user_sessions`.
5. **Response & UI:** Returns `{token, refreshToken, sessionId, mobileNumber, email, role}`. `AuthContext.establishSession()` persists tokens in `Expo SecureStore` (`secureAuthStorage.ts`), sets `isAuthenticated = true`, and `RootNavigator` automatically switches to `MainTabs` (`DashboardScreen`).

### Flow 4: JWT Authentication on Protected Requests
1. **User Action:** Triggers any protected screen action (e.g., open Dashboard or Refresh).
2. **Mobile File:** `apnypay-mobile/src/api/client.ts` (Axios request/response interceptors).
3. **API Request:** Client sends `Authorization: Bearer <accessToken>` to `:8080`.
4. **Gateway & Service Flow:** `JwtAuthFilter` (`api-gateway`) parses JWT using `JWT_SECRET`, rejects `MPIN_SETUP` scope on non-`/auth/mpin/set` paths, injects `X-Customer-Id` and `X-User-Role`. Downstream service `JwtFilter` re-verifies the JWT and sets Spring Security `Authentication` (plus `auth-service` checks `UserSession` active state).
5. **Auto-Refresh:** On `401`, `client.ts` sends `POST /auth/refresh` -> `OtpService.refreshSession()` rotates `UserSession` and replays the original request.

### Flow 5: Opening the Dashboard
1. **User Action:** Lands on `HomeTab` after login or app startup.
2. **Mobile Files:** `RootNavigator.tsx` -> `MainTabs.tsx` -> `DashboardScreen.tsx`.
3. **APIs Triggered:** `AuthContext` calls `GET /customer/profile`; `WalletContext` automatically triggers `GET /transaction/balance` and `GET /transaction/history` when `isAuthenticated` becomes `true`; `DashboardScreen` loads saved contacts, budget, requests, and AutoPay counts from `localStore.ts`.
4. **Backend Flow:** `CustomerController.getProfile()` (`CustomerService` -> `CustomerRepository` -> `customer_db.customers`) and `TransactionController` (`txn_db`).
5. **UI Update:** Displays personalized greeting (`Hello, {displayName}`), live wallet balance, monthly spend bar, quick send contacts, service grids, and recent 5 transactions.

### Flow 6: Fetching Wallet Balance
1. **User Action:** Taps refresh icon on `BalanceCard` or pulls down to refresh on `DashboardScreen` / `WalletScreen`.
2. **Mobile File:** `WalletContext.tsx` -> `refreshWallet()` -> `transactionApi.getBalance()`.
3. **API Called:** `GET /transaction/balance`.
4. **Backend Flow:** `TransactionController.getBalance(authentication)` -> `TransactionService.getBalance(mobile)` -> `WalletRepository.findByCustomerId(mobile)` (auto-inserts `₹0.00` `Wallet` row in `txn_db.wallet` if none exists).
5. **Response & UI:** Returns `{customerId, balance, currency: "INR"}` -> `WalletContext` updates `balance` rendered via `formatInr()`.

### Flow 7: Sending Money (`P2P` Transfer)
1. **User Action:** Enters 10-digit recipient mobile, amount, remarks in `SendMoneyScreen`, taps *Proceed to Authorize*, and enters 4-digit MPIN in `PinKeypadModal`.
2. **Mobile File:** `SendMoneyScreen.tsx` -> `handleAuthorizeTransfer()` -> `WalletContext.sendMoney()` -> `transactionApi.sendMoney()`.
3. **API Called:** `POST /transaction/send` with `X-Idempotency-Key` header.
4. **Backend Flow:**
   - `TransactionController.sendMoney()` -> `TransactionService.sendMoney()`
   - Calls `auth-service` `/auth/internal/verify-mpin` and `/auth/internal/user-status`
   - Saves `IdempotencyRecord` (`IdempotencyRepository`)
   - Locks sender & receiver `Wallet` rows (`WalletRepository.findByCustomerIdForUpdate`)
   - Saves updated balances + `Transaction` (`TransactionRepository`) + marks `IdempotencyRecord` `COMPLETED` in `txn_db`.
5. **Response & UI:** Returns `{transactionId, amount, status: "SUCCESS", channel: "P2P", balanceAfter, riskScore}`; `SendMoneyScreen` renders the confirmation receipt and `WalletContext` refreshes live balance & history.

### Flow 8: Making a Payment (Recharge & Bills / Bank Transfer Simulation)
1. **User Action:** Selects utility category (Mobile/Electricity/DTH/FASTag/Gas/Water) in `RechargeBillsScreen` (or `Bank Transfer` tab in `SendMoneyScreen`), enters consumer ID & amount, authorizes with 4-digit MPIN.
2. **Mobile File:** `RechargeBillsScreen.tsx` (or `SendMoneyScreen.tsx`) -> `WalletContext.sendMoney()`.
3. **API Called:** `POST /transaction/send` with `transferType: "BILL_SIM"` (`toMobile: "BILL-..."`) or `"BANK_SIM"` (`toMobile: "BANK-..."`).
4. **Backend Flow:** Same MPIN verification, idempotency check, daily limit check, and atomic sender wallet debit in `TransactionService.sendMoney()`, but **no receiver wallet or external biller/bank API** is credited/called (`receiverWallet = null`).
5. **Response & UI:** Wallet balance is debited in MySQL (`txn_db`), receipt `TXN-...` displays with `BILL_SIM` / `BANK_SIM` channel label, and local notification is recorded.

### Flow 9: Viewing Transaction History
1. **User Action:** Opens `HistoryTab` (`Passbook & History`) or taps *View All* on Home.
2. **Mobile File:** `TransactionHistoryScreen.tsx` (reads `transactions` from `WalletContext`, or calls `GET /transaction/history` on pull-to-refresh).
3. **Backend Flow:** `TransactionController.getHistory()` -> `TransactionService.getTransactionHistory(customerId)` -> `TransactionRepository.findBySenderIdOrReceiverIdOrderByCreatedAtDesc(id, id)` -> maps each `Transaction` to `TransactionResponse` (`CREDIT` vs `DEBIT`).
4. **Response & UI:** Mobile computes *Money In* / *Money Out*, applies client-side filter (`ALL`, `CREDIT`, `DEBIT`, `REFUNDED`) + search, and tapping any row opens `TransactionDetailScreen` (which also lets P2P receivers trigger `POST /transaction/refund/{txnId}`).

### Flow 10: Logout (Single Device & All Devices)
1. **User Action:** Taps *Logout* on Dashboard/Drawer or *Sign Out* buttons on `ProfileScreen`.
2. **Mobile File:** `AuthContext.tsx` -> `logout()` or `logoutAllDevices()`.
3. **APIs Called:** `POST /auth/logout` or `POST /auth/logout-all`.
4. **Backend Flow:** `AuthController.logout()` / `logoutAll()` -> `OtpService.logoutSession()` / `logoutAllSessions()` -> updates `UserSession.active = false` in `auth_db.user_sessions` (and increments `User.tokenVersion` on `logoutAll`), logs `AuditLog`.
5. **Response & UI:** `finally` block calls `secureAuthStorage.clearSession()` (wipes `Expo SecureStore`), resets `session` and `profile` to `null`, `WalletContext` clears balance/history, and `RootNavigator` returns user to `LoginScreen`.
