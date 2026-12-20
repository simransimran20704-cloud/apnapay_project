# ApnyPay – Project Overview & Documentation Index

**ApnyPay** is a Paytm-inspired **Digital Wallet & Payments Application** built with an Android-first **React Native (Expo + TypeScript)** mobile app, a **React + Vite** web companion, a **Spring Cloud API Gateway**, and **three Spring Boot microservices** backed by **MySQL**.

> **Important Honesty & Compliance Note:**  
> ApnyPay currently operates as a **Demo Wallet & Simulated Payment Environment** (`DEMO_TOPUP`, internal `P2P`, `BANK_SIM`, `BILL_SIM`). It does **not** connect to live NPCI/UPI switches, real bank accounts, or an RBI-authorized PPI/BBPS production gateway. Any real-money rollout requires licensed PSP/PPI/BBPOU partner agreements and production credentials stored strictly on the backend.

---

## What Problem ApnyPay Solves

In simple terms (*asan bhasha mein*), a payment app cannot keep everything inside the mobile app because users could tamper with balances or bypass security checks. ApnyPay solves this by:

1. **Separating Client & Server:** The phone app (`apnypay-mobile/`) only renders screens and stores session tokens in encrypted hardware storage (`expo-secure-store`). Every balance check, MPIN verification, and money transfer runs on Spring Boot microservices.
2. **Enforcing One Entry Gate:** All external requests go through **API Gateway (`:8080`)**, which applies rate limiting, validates JWT signatures, and strips spoofed headers before forwarding to internal microservices (`8081`, `8082`, `8083`).
3. **Preventing Double-Spend & Race Conditions:** `transaction-service` uses MySQL `@Transactional` blocks, ordered pessimistic row locks (`PESSIMISTIC_WRITE`), `X-Idempotency-Key` deduplication, and a database-level `CHECK (balance >= 0)` constraint.
4. **Securing Identity:** Registration and logins use Gmail SMTP **Email OTP** (stored as HMAC-SHA256 hashes, 5-minute expiry, 60-second cooldown, 5-attempt lockout) and a **4-digit MPIN** hashed with **BCrypt**.

---

## High-Level Component Map

| Layer | Folder | Runtime / Port | Role |
| :--- | :--- | :--- | :--- |
| **Android Mobile App** | `apnypay-mobile/` | Expo SDK 58 / Metro `:8088` | Primary React Native + TypeScript wallet app |
| **Web Companion** | `frontend/` | React 19 + Vite `:5173` | Web dashboard & feature workspace |
| **API Gateway** | `api-gateway/` *(junction -> `PayEase/api-gateway`)* | Spring Cloud Gateway `:8080` | Routing, CORS, Rate Limiting, JWT Filter |
| **Auth Service** | `auth-service/` *(junction -> `PayEase/auth-service`)* | Spring Boot `:8081` | Email OTP, Gmail SMTP, MPIN, JWT & Sessions, RBAC, Audit logs |
| **Customer Service** | `customer-service/` | Spring Boot `:8082` | Customer profile registration (`CUST-...`), lookup, blocking |
| **Transaction Service** | `transaction-service/` | Spring Boot `:8083` | Wallet balance, P2P transfers, Demo Top-up, History, Refunds |
| **Database** | MySQL Server 8.0 | Port `:3306` | 3 schemas: `auth_db`, `customer_db`, `txn_db` |

---

## Documentation Index (`ApnyPay-Documentation/`)

Read these files in order if you are preparing for an interview or learning the codebase step by step:

1. **[README.md](./README.md)** — You are here: project purpose, honesty disclaimer, and map.
2. **[TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md)** — Full system, microservices, Gateway, auth, and payment integration architecture with Mermaid diagrams.
3. **[FRONTEND_GUIDE.md](./FRONTEND_GUIDE.md)** — React Native + Expo folder structure, navigation, Axios interceptors, SecureStore, validation, and screen walkthroughs.
4. **[BACKEND_GUIDE.md](./BACKEND_GUIDE.md)** — Maven dependencies, Controllers, Services, Repositories, DTOs, Global Exception Handlers, and inter-service calls.
5. **[DATABASE_GUIDE.md](./DATABASE_GUIDE.md)** — Actual MySQL schemas (`auth_db`, `customer_db`, `txn_db`), table columns, constraints, locking, and Mermaid ER diagram.
6. **[AUTHENTICATION_SECURITY.md](./AUTHENTICATION_SECURITY.md)** — Email OTP, SMTP, MPIN, BCrypt, JWT + Refresh Token rotation, SecureStore, plus verified security gaps.
7. **[PAYMENT_FLOW.md](./PAYMENT_FLOW.md)** — Wallet lifecycle, Demo vs Sandbox vs Production status, and 10 exact step-by-step code execution flows.
8. **[API_DOCUMENTATION.md](./API_DOCUMENTATION.md)** — Every real REST endpoint verified in backend controllers with headers, request payloads, and responses.
9. **[PROJECT_STATUS.md](./PROJECT_STATUS.md)** — Honest audit of Fully Implemented, Partially Implemented, and Not Implemented features + technical debt.
10. **[LEARNING_ROADMAP.md](./LEARNING_ROADMAP.md)** — Diploma-student friendly Hinglish/English guide, complete Technology Stack table, and interview Q&A prep.
