# ApnyPay – Frontend Guide (`apnypay-mobile/` & `frontend/`)

The primary target application is the standalone **Android-first mobile app** in `apnypay-mobile/` built with **React Native, Expo, and TypeScript**. A companion **React + Vite web frontend** also exists in `frontend/` connecting to the same `:8080` API Gateway.

---

## 1. Mobile Technology Stack (`apnypay-mobile/package.json`)

| Package | Version | Purpose |
| :--- | :--- | :--- |
| `expo` | `~58.1.4` | Managed React Native runtime, build tooling, bundling on port `8088` |
| `react-native` | `0.88.2` | Native Android/iOS UI rendering |
| `react` | `19.3.0` | Component & hook architecture |
| `typescript` | `~6.0.3` | Static type safety across API DTOs, navigation params, and state |
| `@react-navigation/native` + `native-stack` + `bottom-tabs` | `^7.5.4` / `^7.21.3` / `^7.23.0` | Screen stacks (`AuthStack`, `AppStack`) and 4-tab bottom bar (`MainTabs`) |
| `axios` | `^1.22.0` | HTTP client with JWT injection and automatic 401 refresh rotation |
| `expo-secure-store` | `~58.0.4` | Hardware-backed encrypted storage (Android Keystore / iOS Keychain) for JWT & refresh tokens |
| `@react-native-async-storage/async-storage` | `2.2.0` | Non-sensitive local persistence (demo bank accounts, saved payees, notifications, goals, reminders, splits, tickets) |
| `lucide-react-native` + `react-native-svg` | `^1.94.0` / `15.16.0` | Fintech iconography and vector rendering |
| `qrcode` | `^1.5.4` | Deterministic matrix generation for `QrCodeMatrix` on `ReceiveMoneyScreen` |

---

## 2. Mobile Project Folder Structure (`apnypay-mobile/`)

```text
apnypay-mobile/
├── App.tsx                       # Root provider tree: SafeArea -> Auth -> Notification -> Wallet -> RootNavigator
├── app.json                      # App name ("ApnyPay"), Android package ("com.apnypay.wallet"), expo-secure-store plugin
├── eas.json                      # EAS Build profiles: development, preview (APK), production (AAB)
├── package.json                  # Scripts ("expo start --port 8088" to avoid clashing with auth-service :8081)
├── .env / .env.example           # EXPO_PUBLIC_API_BASE_URL=http://192.168.1.2:8080 (.env is gitignored)
└── src/
    ├── api/                      # Centralized Axios client & typed API wrappers
    │   ├── client.ts             # Axios instance, Bearer interceptor, 401 refresh queue, generateIdempotencyKey()
    │   ├── authApi.ts            # /auth/* calls
    │   ├── customerApi.ts        # /customer/register, /customer/profile
    │   └── transactionApi.ts     # /transaction/* calls + X-Idempotency-Key header
    ├── components/               # Reusable Brown/Olive/Beige UI building blocks
    │   ├── ApnyPayLogo.tsx       # Wallet icon badge + ApnyPay text wordmark
    │   ├── BalanceCard.tsx       # Balance display, Eye/EyeOff mask toggle, refresh, Send & Add buttons
    │   ├── PinKeypadModal.tsx    # Custom numeric 4-digit MPIN modal for Send Money & Bills
    │   ├── PrimaryButton.tsx     # Olive / Brown / Outline styled button with loading spinner
    │   ├── QrCodeMatrix.tsx      # Renders QR SVG matrix for apnypay://pay?... payload
    │   ├── SideDrawerModal.tsx   # Slide-over Brown left navigation drawer
    │   ├── StatusBanner.tsx      # Consistent error / success / info alert banner
    │   └── TransactionRow.tsx    # Reusable ledger row showing direction, counterparty, status, amount
    ├── config/env.ts             # Resolves EXPO_PUBLIC_API_BASE_URL & 12000ms timeout
    ├── context/                  # Global React Context state providers
    │   ├── AuthContext.tsx       # Session, profile, gateway health, login/logout methods
    │   ├── WalletContext.tsx     # Live balance & transaction list synced with :8083
    │   └── NotificationContext.tsx # Local notification list & unread badge counter
    ├── navigation/
    │   ├── types.ts              # AuthStackParamList, MainTabParamList, AppStackParamList
    │   ├── MainTabs.tsx          # Bottom tabs: HomeTab, WalletTab, HistoryTab, ProfileTab
    │   └── RootNavigator.tsx     # Switches AuthStack vs AppStack based on isAuthenticated
    ├── screens/
    │   ├── SplashScreen.tsx      # Shown while reading SecureStore session on startup
    │   ├── auth/                 # LoginScreen, RegisterScreen, OtpVerifyScreen, MpinSetupScreen
    │   └── main/                 # 19 authenticated screens (Dashboard, Wallet, Send, Add, History, etc.)
    ├── storage/
    │   ├── secureAuthStorage.ts  # Expo SecureStore wrapper for tokens ONLY
    │   └── localStore.ts         # Per-user AsyncStorage helpers for non-sensitive local features
    ├── theme/tokens.ts           # Exact palette: #756052, #A9876D, #B1C77A, #E6E8C7, #F8F7F1, #343126, #82796D
    ├── types/api.ts              # TypeScript interfaces matching backend JSON envelopes
    └── utils/
        ├── formatters.ts         # INR formatting (₹), timestamps, mobile masking
        └── validation.ts         # sanitizeDigits, validateFullName, validateEmail, validateIndianMobile, validateOtp, validateMpin, validateAmount
```

---

## 3. Navigation Architecture (`RootNavigator.tsx` & `MainTabs.tsx`)

`RootNavigator.tsx` guards private screens strictly at the navigation root:
- **`initializing === true`:** Renders `SplashScreen` while `AuthContext` probes `/auth/otp/test` and loads any saved session from `SecureStore`.
- **`isAuthenticated === false` (`AuthStack`):** Only `Login`, `Register`, `OtpVerify`, and `MpinSetup` exist in the navigator. An unauthenticated user cannot navigate to `Dashboard`, `Wallet`, or `SendMoney`.
- **`isAuthenticated === true` (`AppStack`):** Renders `MainTabs` (`HomeTab`, `WalletTab`, `HistoryTab`, `ProfileTab`) plus 15 modal/stack destinations (`AddMoney`, `SendMoney`, `TransactionDetail`, `RequestMoney`, `BankAccounts`, `Notifications`, `ResetMpinInApp`, `ReceiveMoney`, `ScanPay`, `RechargeBills`, `AutoPay`, `SplitBill`, `Rewards`, `Analytics`, `SupportDisputes`, `Beneficiaries`, `SavingsGoals`, `BillReminders`, `Statements`).

---

## 4. State Management & API Communication

1. **Axios Client (`src/api/client.ts`):**
   - **Request Interceptor:** Reads `secureAuthStorage.getSession()` and attaches `Authorization: Bearer <token>` if an explicit `Authorization` header (like the temporary `MPIN_SETUP` token) is not already set.
   - **Response Interceptor (401 Refresh Rotation):** If a non-auth API returns HTTP `401` and a `refreshToken` exists, a singleton `refreshInFlight` promise calls `POST /auth/refresh`, persists the rotated `token` and `refreshToken` to `SecureStore`, and replays the failed request seamlessly. If refresh fails, `secureAuthStorage.clearSession()` runs and `onUnauthorizedListener` resets `AuthContext`, returning the user to `LoginScreen`.
   - **Idempotency Generator:** `generateIdempotencyKey('send' | 'topup' | 'bill')` creates a unique `X-Idempotency-Key` per payment draft.
2. **Providers (`App.tsx`):**
   - `AuthContext`: Holds `session`, `profile`, `gatewayOnline`, `loginWithMpin`, `loginWithEmailOtp`, `logout`, `logoutAllDevices`.
   - `WalletContext`: Automatically calls `GET /transaction/balance` and `GET /transaction/history` whenever `isAuthenticated` becomes `true`, and exposes `refreshWallet`, `topUpWallet`, `sendMoney`, and `refundTransaction`.
   - `NotificationContext`: Persists local app alerts per `mobileNumber` key in `AsyncStorage`.

---

## 5. Form Validation & Secure Storage

- **`src/utils/validation.ts`:**
  - `validateIndianMobile`: Exact 10 digits matching `/^[6-9]\d{9}$/`.
  - `sanitizeDigits`: Strips non-numeric characters on input change (`maxLength` 10 for mobile, 6 for OTP, 4 for MPIN).
  - `validateEmail`: `/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/`.
  - `validateOtp` / `validateMpin`: Strictly 6 numeric digits / 4 numeric digits.
  - `validateAmount`: Numeric bounds check (`₹1–₹50,000` for top-up, `₹1–₹100,000` for transfer).
- **Storage Separation:**
  - **`secureAuthStorage.ts` (`Expo SecureStore`):** Stores only `token`, `refreshToken`, `sessionId`, `mobileNumber`, `email`, `role`, `tokenType`. Never stores passwords, raw OTPs, or MPINs.
  - **`localStore.ts` (`AsyncStorage`):** Stores demo bank accounts, saved payees, notifications, simulated money requests, AutoPay rules, split expenses, claimed reward IDs, monthly budget, support tickets, savings goals, and bill reminders.

---

## 6. How Each Major Mobile Screen Works

| Screen File | Purpose | Live Backend Calls vs Local State |
| :--- | :--- | :--- |
| **`LoginScreen.tsx`** | Email OTP login, 4-digit MPIN login, and Forgot MPIN | Calls `POST /auth/otp/send` (`LOGIN` / `RESET_MPIN`) or `POST /auth/login`; checks Gateway status via `GET /auth/otp/test` |
| **`RegisterScreen.tsx`** | Step 1 of 3 account creation (`name`, `email`, `mobile`) | Calls `GET /auth/check-account`, `POST /customer/register`, and `POST /auth/otp/send` (`SIGNUP`) |
| **`OtpVerifyScreen.tsx`** | 6-digit OTP entry + 60s resend countdown | Calls `POST /auth/otp/verify` (`LOGIN` establishes session directly; `SIGNUP`/`RESET_MPIN` forwards `setupToken` to `MpinSetupScreen`) |
| **`MpinSetupScreen.tsx`** | Step 3 of 3 MPIN creation/reset | Calls `POST /auth/mpin/set` with temporary `MPIN_SETUP` Bearer token, then resets stack back to `LoginScreen` |
| **`DashboardScreen.tsx`** | Home super-app hub | Displays live `balance`, `monthlyOutflow` from `transactions`, quick search, `Quick Send` contacts, 4x4 service grids (`Money Transfers`, `Bills & Services`, `Account & Planning`, `More Services`), recent 5 transactions, and `SideDrawerModal` |
| **`WalletScreen.tsx`** | Demo wallet management | Live `BalanceCard`, quick top-up presets navigating to `AddMoney`, recent wallet activity |
| **`AddMoneyScreen.tsx`** | Simulated wallet top-up | Calls `POST /transaction/wallet/topup` with `X-Idempotency-Key`, refreshes `WalletContext`, records local notification |
| **`SendMoneyScreen.tsx`** | P2P transfer & Simulated Bank transfer | Validates form & local balance, collects 4-digit MPIN via `PinKeypadModal`, calls `POST /transaction/send` (`P2P` or `BANK_SIM`), shows receipt |
| **`TransactionHistoryScreen.tsx`** | Passbook with Money In / Out totals | Filters live `transactions` by type (`ALL`, `CREDIT`, `DEBIT`, `REFUNDED`) and search query; taps open `TransactionDetailScreen` |
| **`ProfileScreen.tsx`** | Identity card, preferences, active device sessions & logout | Calls `GET /auth/sessions`, `DELETE /auth/sessions/{id}`, `POST /auth/logout`, and `POST /auth/logout-all` |

---

## 7. Companion Web Frontend (`frontend/`)

`frontend/` uses React 19 + Vite (`:5173`) and shares the exact same `:8080` API Gateway (`frontend/src/api/client.js`, `auth.js`, `customer.js`, `transaction.js`). Its main shell (`App.jsx`, `PayEaseSidebar.jsx`, `PayEaseDashboard.jsx`) mirrors the Brown/Olive/Beige palette and includes additional browser-only modal workspaces (`AiSmartHubModal`, `DeveloperPlatformModal`, `AdminGovernanceModal`, etc.) powered by mock/demo state and `frontend/src/api/sandboxPayment.js`.
