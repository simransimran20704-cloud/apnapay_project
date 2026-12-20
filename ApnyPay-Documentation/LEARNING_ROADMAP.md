# ApnyPay – Beginner-Friendly Learning Roadmap & Interview Guide

Ye guide specially **Diploma Computer Engineering students** ke liye simple English + Hinglish mein banayi gayi hai, taaki aap apne **ApnyPay** project ka har layer confidence se samajh aur interview mein explain kar sakein.

---

## 1. Complete Verified Technology Stack Table

*(Only technologies actually verified inside `pom.xml`, `package.json`, and project config files are listed below.)*

| Technology | Purpose | Where Used in ApnyPay |
| :--- | :--- | :--- |
| **Java (`21` runtime / `17` target)** | Core backend programming language | All 4 Spring Boot modules (`pom.xml`) |
| **Spring Boot (`3.5.4` & `4.1.0`)** | Rapid REST API & microservice framework | `api-gateway`, `auth-service`, `customer-service`, `transaction-service` |
| **Spring Cloud Gateway (`2025.0.1`)** | Single entry point, routing, rate limit, JWT guard | `api-gateway/src/main/java/.../filter/` |
| **Spring Security + `@PreAuthorize`** | Stateless auth filters & Role-Based Access Control | `SecurityConfig.java`, `JwtFilter.java` in each service |
| **Spring Data JPA / Hibernate** | ORM (Java objects ko MySQL tables se map karna) | `entity/*.java` & `repository/*.java` |
| **MySQL 8.0 (`mysql-connector-j`)** | Persistent relational database | `auth_db`, `customer_db`, `txn_db` on `:3306` |
| **Maven (`mvnw.cmd`)** | Dependency management & build/test tool | `pom.xml` in every backend module |
| **JJWT (`0.12.6`)** | Signing and parsing HS256 JWT access tokens | `JwtService.java`, Gateway & service `JwtFilter.java` |
| **BCrypt (`BCryptPasswordEncoder`)** | One-way salted hashing for 4-digit MPIN | `SecurityConfig.java`, `OtpService.java` (`auth-service`) |
| **Spring Mail (`JavaMailSender`)** | Sending HTML OTP emails via Gmail SMTP | `EmailOtpService.java` (`auth-service`) |
| **React Native (`0.88.2`) & Expo (`~58.1.4`)** | Android-first cross-platform mobile UI | `apnypay-mobile/` (Metro on `:8088`) |
| **TypeScript (`~6.0.3`)** | Type-safe JavaScript for mobile app | `apnypay-mobile/src/**/*.ts(x)` |
| **React Navigation (`v7`)** | Stack & Bottom-Tab mobile navigation | `RootNavigator.tsx`, `MainTabs.tsx` |
| **Axios (`^1.22.0` / `^1.20.0`)** | HTTP API client with request/response interceptors | `apnypay-mobile/src/api/client.ts`, `frontend/src/api/client.js` |
| **Expo SecureStore (`~58.0.4`)** | Encrypted Android Keystore token storage | `apnypay-mobile/src/storage/secureAuthStorage.ts` |
| **AsyncStorage (`2.2.0`)** | Local non-sensitive storage for demo tools | `apnypay-mobile/src/storage/localStore.ts` |
| **React (`19.3.1`), Vite (`8.3.4`), Tailwind CSS (`v4`)** | Companion Web dashboard | `frontend/` (`:5173`) |
| **Lucide Icons (`lucide-react-native` / `lucide-react`)** | Clean vector UI icons | Mobile & Web components |
| **QRCode (`qrcode`) & `react-native-svg`** | Generating UPI demo QR matrix on Receive screen | `apnypay-mobile/src/components/QrCodeMatrix.tsx` |

---

## 2. Step-by-Step Concepts (What, Why, How, Where Used, Real Example)

### Concept 1: API Gateway (`api-gateway`)
1. **What:** Ek central "security guard aur receptionist" server jo sabse pehle saari requests receive karta hai.
2. **Why:** Agar mobile app directly `8081`, `8082`, `8083` ports par baat karega, toh 3 alag URLs manage karne padenge aur har jagah rate limiting/header cleaning duplicate hogi.
3. **How:** Gateway `:8080` par chalta hai, rate limit check karta hai, JWT verify karta hai, aur path dekh kar `/auth/**` -> `:8081`, `/customer/**` -> `:8082`, `/transaction/**` -> `:8083` bhej deta hai.
4. **Where Used:** `api-gateway/src/main/resources/application.yml`, `JwtAuthFilter.java`, `RateLimitFilter.java`.
5. **Example:** Jaise mall mein entry gate par ticket aur bag check hota hai, phir aap food court ya cinema jaate ho.

### Concept 2: Microservices Architecture
1. **What:** Badi application ko chhote independent services mein todna (Auth, Customer, Transaction).
2. **Why:** Agar Email OTP server slow ya update ho raha hai, toh Wallet aur Customer database isolated rehte hain. Har service apna database (`auth_db`, `customer_db`, `txn_db`) khud manage karti hai.
3. **How:** `transaction-service` ko MPIN check karne ke liye `auth-service` ka table directly read nahi karna hota — woh `AuthVerificationClient` ke through HTTP API (`/auth/internal/verify-mpin`) call karta hai.
4. **Where Used:** `auth-service` (`:8081`), `customer-service` (`:8082`), `transaction-service` (`:8083`).
5. **Example:** Hospital mein Registration desk, Pathology lab, aur Pharmacy alag counters hote hain par slip ke through coordinate karte hain.

### Concept 3: Email OTP & BCrypt MPIN Hashing
1. **What:** OTP ek temporary 6-digit login/verification code hai; MPIN aapka 4-digit payment PIN hai. Hashing ka matlab original number ko aise scrambled text mein badalna jisko wapas decode na kiya ja sake.
2. **Why:** Agar kabhi database hack ho jaye, toh hacker ko aapka asli MPIN `"1234"` ya OTP kabhi plain text mein nahi milna chahiye.
3. **How:** `EmailOtpService` Gmail SMTP se 6-digit OTP email bhejta hai aur database mein `HMAC-SHA256` hash rakhta hai (5-min expiry, 5 wrong tries -> 15-min lock). `OtpService.setMpin` 4-digit MPIN ko `BCryptPasswordEncoder` se hash karke `mpin` table mein save karta hai.
4. **Where Used:** `OtpService.java`, `EmailOtpService.java`, `JwtService.java`.
5. **Example:** Locker ka password paper par likh kar rakhne ke bajaye ek secret lock machine se match karna.

### Concept 4: JWT (JSON Web Token) & Refresh Token Rotation
1. **What:** Login hone ke baad server ek digitally signed "Digital Pass" (`token`) deta hai jo 15 minute valid rehta hai, aur ek long-lived `refreshToken` (7 din) deta hai.
2. **Why:** Server ko har request par user ka password nahi maangna padta, aur 15-min short expiry ki wajah se agar access token leak bhi ho jaye toh damage limit hota hai.
3. **How:** Axios interceptor (`client.ts`) har request mein `Authorization: Bearer <token>` bhejta hai. Jab token expire hokar `401` aata hai, `client.ts` `/auth/refresh` call karke purana refresh token cancel aur naya token pair issue karta hai (Rotation).
4. **Where Used:** `apnypay-mobile/src/api/client.ts`, `auth-service/.../JwtService.java`, `UserSession.java`.
5. **Example:** Metro station ka 1-day pass (access token) khatam hone par counter par apni ID dikha kar naya pass lena.

### Concept 5: Atomic Database Transactions, Pessimistic Locking & Idempotency
1. **What:**
   - **Atomic (`@Transactional`):** Ya toh sender debit + receiver credit dono honge, ya dono cancel (rollback).
   - **Pessimistic Lock (`SELECT ... FOR UPDATE`):** Jab ek payment chal rahi hai tab doosri parallel request ussi wallet row ko edit nahi kar sakti.
   - **Idempotency (`X-Idempotency-Key`):** Ek hi button 2 baar dabne par payment sirf 1 baar katna.
2. **Why:** Bina in teeno ke, slow network par double-tap karne se paise 2 baar kat sakte hain ya wallet balance negative (`-₹500`) ho sakta hai!
3. **How:** `TransactionService.sendMoney` `idempotency_keys` table check karta hai, phir sorted order mein `WalletRepository.findByCustomerIdForUpdate()` call karta hai (deadlock rokne ke liye), aur `WalletSchemaGuard` MySQL par `CHECK (balance >= 0)` rakhta hai.
4. **Where Used:** `TransactionService.java`, `WalletRepository.java`, `IdempotencyRecord.java`, `WalletSchemaGuard.java`.
5. **Example:** Train ticket booking mein 1 seat ke liye 2 log ek saath click karein toh database row lock ek hi ko seat allot karta hai.

---

## 3. Recommended Learning Sequence (Beginner -> Advanced)

1. **Stage 1 (Foundations):** Read `apnypay-mobile/src/types/api.ts`, `utils/validation.ts`, and `theme/tokens.ts` to understand TypeScript interfaces and input rules.
2. **Stage 2 (Mobile UI & State):** Trace `App.tsx` -> `AuthContext.tsx` -> `RootNavigator.tsx` -> `LoginScreen.tsx` -> `DashboardScreen.tsx`.
3. **Stage 3 (HTTP & Security Storage):** Study `apnypay-mobile/src/api/client.ts` and `secureAuthStorage.ts` (Bearer headers & 401 refresh flow).
4. **Stage 4 (Spring Boot Basics):** Inspect `CustomerController.java` -> `CustomerService.java` -> `CustomerRepository.java` -> `Customer.java` (simplest microservice!).
5. **Stage 5 (Gateway & Auth):** Read `api-gateway/.../JwtAuthFilter.java` + `RateLimitFilter.java`, then `auth-service` (`AuthController.java`, `OtpService.java`, `JwtService.java`).
6. **Stage 6 (Fintech Concurrency & Payments):** Deep-dive into `TransactionService.java`, `WalletRepository.java`, and `DATABASE_GUIDE.md`.
7. **Stage 7 (Interview Polish):** Review `PROJECT_STATUS.md` so you can honestly explain what is live MySQL vs Demo Simulation, and what security hardening steps are planned next.

---

## 4. Top Technical Interview Questions & Model Answers (Based on Your Actual Code)

**Q1. Why did you use microservices instead of one single Spring Boot app?**  
*Answer:* We separated Authentication (`8081`), Customer Profiles (`8082`), and Financial Transactions (`8083`) behind a Spring Cloud API Gateway (`8080`), each with its own MySQL database (`auth_db`, `customer_db`, `txn_db`). This isolates sensitive MPIN/JWT tables from transaction ledger tables and lets us scale or secure financial services independently.

**Q2. How do you prevent double payment if the user taps "Send Money" twice on slow mobile internet?**  
*Answer:* The mobile client attaches a unique `X-Idempotency-Key` header in `transactionApi.ts`. On the backend, `TransactionService.sendMoney()` computes a SHA-256 hash of `(sender, receiver, amount, channel)` and stores a record in `idempotency_keys`. Retrying the same key returns the already completed transaction instead of debiting again, or returns `409 Conflict` if the payload differs or is still `IN_PROGRESS`.

**Q3. How do you stop negative balances and deadlocks when two people pay each other at the exact same moment?**  
*Answer:* First, `WalletRepository.findByCustomerIdForUpdate()` uses JPA `@Lock(LockModeType.PESSIMISTIC_WRITE)` inside `@Transactional(rollbackFor = Exception.class)`. Second, to prevent deadlocks (User A locks A waiting for B while User B locks B waiting for A), `TransactionService` sorts the two wallet IDs alphabetically (`fromCustomerId.compareTo(toTarget) <= 0`) before locking. Finally, `WalletSchemaGuard` enforces a MySQL `CHECK (balance >= 0)` constraint as a last line of defense.

**Q4. Where are JWT tokens stored on Android, and why not AsyncStorage?**  
*Answer:* Access and refresh tokens are stored via `secureAuthStorage.ts` using `expo-secure-store`, which encrypts values inside Android Keystore. `AsyncStorage` is unencrypted plain storage, so we use it strictly for non-sensitive UI/demo data like saved payees, goals, and reminders (`localStore.ts`).

**Q5. Does ApnyPay send real UPI money right now? How would you take it to production?**  
*Answer:* No—currently top-ups (`DEMO_TOPUP`), bank transfers (`BANK_SIM`), and bills (`BILL_SIM`) operate on our demo MySQL wallet, while P2P transfers move demo funds atomically between registered users. In production, we would keep demo separate, partner with a licensed sponsor PSP bank / RBI-authorized PPI / BBPOU aggregator, build backend provider adapters + HMAC-verified webhook endpoints + ledger reconciliation, fix downstream JWT session revocation checks across `customer-service` and `transaction-service`, and switch mobile traffic to HTTPS.
