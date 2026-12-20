# ApnyPay – API Documentation

**Base URL (via API Gateway):** `http://localhost:8080` (or `http://<LAN-IP>:8080` for physical Android testing)

All responses follow a consistent JSON envelope:
```json
{
  "status": "SUCCESS",
  "message": "Human-readable status message",
  "data": {}
}
```
Error envelopes return `"status": "ERROR"`, HTTP `400/401/403/404/409/429/500/503`, and `"data": null`.

---

## 1. Auth Service Endpoints (`/auth/**` -> `:8081`)

### `GET /auth/otp/test`
- **Auth:** Public
- **Response:** `{"status":"SUCCESS","message":"Auth Service is running!","data":null}`

### `GET /auth/check-mobile?mobileNumber=9876543210`
- **Auth:** Public
- **Response `data`:** `{ "mobileNumber": "9876543210", "registered": true, "hasMpin": true }`

### `GET /auth/check-account?email=user@gmail.com&mobileNumber=9876543210`
- **Auth:** Public
- **Response `data`:** `{ "email": "...", "emailRegistered": false, "mobileNumber": "...", "mobileRegistered": false, "hasMpin": false }`

### `POST /auth/otp/send`
- **Auth:** Public (Rate limit: `30 req/min` per IP)
- **Request Body:**
```json
{
  "email": "user@gmail.com",
  "mobileNumber": "9876543210",
  "fullName": "Simran",
  "purpose": "SIGNUP"
}
```
*(`purpose`: `"SIGNUP"` | `"LOGIN"` | `"RESET_MPIN"`)*
- **Response `data` (`200 OK`):**
```json
{
  "email": "user@gmail.com",
  "expiresInSeconds": 300,
  "cooldownSeconds": 60,
  "providerMode": "SMTP"
}
```

### `POST /auth/otp/verify`
- **Auth:** Public (Rate limit: `30 req/min`)
- **Request Body:**
```json
{
  "email": "user@gmail.com",
  "otp": "123456",
  "purpose": "LOGIN",
  "mobileNumber": "9876543210",
  "fullName": "Simran"
}
```
- **Response `data` (`purpose = "SIGNUP"` / `"RESET_MPIN"`):** Returns `{ "setupToken": "<MPIN_SETUP JWT>", "mobileNumber": "...", "email": "...", "role": "USER" }`.
- **Response `data` (`purpose = "LOGIN"`):** Also issues `{ "token": "<ACCESS JWT>", "refreshToken": "<opaque>", "sessionId": "<uuid>", "tokenType": "Bearer", "expiresIn": 900 }`.

### `POST /auth/mpin/set`
- **Auth:** `Authorization: Bearer <MPIN_SETUP or ACCESS token>`
- **Request Body:**
```json
{
  "mobileNumber": "9876543210",
  "email": "user@gmail.com",
  "fullName": "Simran",
  "mpin": "1234",
  "confirmMpin": "1234"
}
```
- **Response `data`:** `{ "mobileNumber": "9876543210", "accountStatus": "ACTIVE" }`

### `POST /auth/login`
- **Auth:** Public (Rate limit: `30 req/min`; 5 wrong MPINs trigger 15-min lockout)
- **Request Body:**
```json
{
  "mobileNumber": "9876543210",
  "mpin": "1234"
}
```
- **Response `data`:** `{ "mobileNumber": "9876543210", "email": "...", "role": "USER", "token": "<JWT>", "refreshToken": "<opaque>", "sessionId": "<uuid>", "tokenType": "Bearer", "expiresIn": 900 }`

### `POST /auth/refresh`
- **Auth:** Public
- **Request Body:** `{ "refreshToken": "<opaque>" }`
- **Response `data`:** Rotated `{ "token", "refreshToken", "sessionId", "mobileNumber", "email", "role", "tokenType", "expiresIn" }`

### Session & Audit Endpoints (Require `ACCESS` Bearer JWT)
- `POST /auth/logout` — Revokes current `sid` session.
- `POST /auth/logout-all` — Revokes all user sessions & increments `tokenVersion`.
- `GET /auth/sessions` — Lists active `UserSession` items (`sessionId`, `deviceInfo`, `ipAddress`, `createdAt`, `lastActiveAt`, `expiresAt`).
- `DELETE /auth/sessions/{sessionId}` — Revokes a specific session (`403` if another user's session).
- `GET /auth/audit-logs` — Returns user's own security logs (or all logs for `ROLE_ADMIN`/`ROLE_SUPPORT`).

### Admin & Internal Auth Endpoints
- `GET /auth/admin/users` — Requires `ROLE_ADMIN` or `ROLE_SUPPORT`.
- `POST /auth/admin/users/{mobileNumber}/freeze?freeze=true&reason=...` — Requires `ROLE_ADMIN`.
- `POST /auth/internal/verify-mpin` & `GET /auth/internal/user-status?mobileNumber=...` — **Blocked (`403`) at API Gateway**; called only service-to-service with `X-Internal-Service-Key`.

---

## 2. Customer Service Endpoints (`/customer/**` -> `:8082`)

### `GET /customer/test`
- **Auth:** Public
- **Response:** `{"status":"SUCCESS","message":"Customer Service is running!"}`

### `POST /customer/register`
- **Auth:** Public
- **Request Body:** `{ "name": "Simran", "mobile": "9876543210", "email": "user@gmail.com" }`
- **Response `data`:** `{ "customerId": "CUST-xxxxxxxx", "name": "Simran", "mobile": "9876543210", "email": "user@gmail.com", "status": "ACTIVE", "createdAt": "..." }`

### `GET /customer/profile`
- **Auth:** `ACCESS` Bearer JWT (`X-Customer-Id` header optional for `ADMIN`/`SUPPORT`; rejected with `403` if a standard user passes someone else's mobile).
- **Response `data`:** `CustomerResponse` object (`customerId`, `name`, `mobile`, `email`, `status`, `createdAt`).

### `POST /customer/admin/{mobile}/block?blocked=true`
- **Auth:** `ROLE_ADMIN` JWT.

### `GET /customer/by-email?email=...`
- **Auth:** **Blocked (`403`) at API Gateway**; requires `X-Internal-Service-Key` or `ADMIN`/`SUPPORT` role directly.

---

## 3. Transaction Service Endpoints (`/transaction/**` -> `:8083`)

### `GET /transaction/test`
- **Auth:** Public

### `GET /transaction/balance`
- **Auth:** `ACCESS` Bearer JWT
- **Response `data`:** `{ "customerId": "9876543210", "balance": 1500.00, "currency": "INR" }`

### `POST /transaction/wallet/topup` *(Demo Simulated Top-Up)*
- **Auth:** `ACCESS` Bearer JWT (Rate limit: `40 req/min`)
- **Headers:** `X-Idempotency-Key: <unique-key>` (recommended)
- **Request Body (`TopUpRequest`):**
```json
{
  "amount": 500.00,
  "source": "Demo Sandbox Bank"
}
```
- **Response `data`:**
```json
{
  "transactionId": "TXN-A1B2C3D4",
  "amount": 500.00,
  "newBalance": 2000.00,
  "channel": "DEMO_TOPUP"
}
```

### `POST /transaction/send`
- **Auth:** `ACCESS` Bearer JWT (Rate limit: `40 req/min`)
- **Headers:** `X-Idempotency-Key: <unique-key>`
- **Request Body (`SendMoneyRequest`):**
```json
{
  "toMobile": "9123456789",
  "amount": 250.00,
  "remarks": "Lunch split",
  "mpin": "1234",
  "transferType": "P2P"
}
```
*(`transferType`: `"P2P"` requires valid 10-digit Indian mobile; `"BANK_SIM"` requires `BANK-...`; `"BILL_SIM"` requires `BILL-...`)*
- **Response `data`:**
```json
{
  "transactionId": "TXN-E5F6G7H8",
  "amount": 250.00,
  "status": "SUCCESS",
  "channel": "P2P",
  "balanceAfter": 1750.00,
  "riskScore": 0
}
```

### `GET /transaction/history`
- **Auth:** `ACCESS` Bearer JWT
- **Response `data`:**
```json
{
  "transactions": [
    {
      "transactionId": "TXN-E5F6G7H8",
      "type": "DEBIT",
      "amount": 250.00,
      "with": "9123456789",
      "status": "SUCCESS",
      "channel": "P2P",
      "riskScore": 0,
      "refunded": false,
      "remarks": "Lunch split",
      "timestamp": "2026-12-18T18:00:00"
    }
  ],
  "totalTransactions": 1
}
```

### `POST /transaction/refund/{txnId}`
- **Auth:** `ACCESS` Bearer JWT of the **receiving user**, or `ROLE_ADMIN` / `ROLE_SUPPORT` (only for `SUCCESS` `P2P` transactions not yet refunded).
- **Response `data`:** `{ "refundTransactionId": "REF-...", "parentTransactionId": "TXN-...", "amount": 250.00, "status": "SUCCESS" }`

### Admin Transaction Endpoints
- `POST /transaction/admin/wallet/{customerId}/freeze?freeze=true` (`ROLE_ADMIN`)
- `GET /transaction/admin/flagged?minRiskScore=35` (`ROLE_ADMIN` or `ROLE_SUPPORT`)
