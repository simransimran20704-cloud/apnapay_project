# ApnyPay Mobile (React Native + Expo + TypeScript)

Standalone Android mobile wallet application for **ApnyPay**, connected to the Spring Boot API Gateway (`:8080`), Auth Service (`:8081`), Customer Service (`:8082`), and Transaction Service (`:8083`) backed by MySQL.

## Implemented Features
- **Splash Screen**: Restores encrypted tokens from `expo-secure-store` and checks Gateway health (`/auth/otp/test`).
- **Registration & Email OTP Verification**: Multi-step onboarding with Indian mobile (`+91`) and email checks (`/auth/check-account`, `/customer/register`, `/auth/otp/send`, `/auth/otp/verify`, `/auth/mpin/set`).
- **Login**: Supports both **Email OTP** and **4-Digit MPIN** (`/auth/login`) plus automatic JWT refresh token rotation (`/auth/refresh`).
- **Dashboard & Wallet**: Live balance (`GET /transaction/balance`) with show/hide toggle, pull-to-refresh, quick actions, and live recent transactions.
- **Add Money & Send Money (Demo Mode)**: Clearly labelled demo top-up (`/transaction/wallet/topup`) and P2P / simulated bank payouts (`/transaction/send`) secured by server-side MPIN verification and `X-Idempotency-Key`.
- **Transaction History & Details**: Search/filter ledger (`/transaction/history`), shareable receipt, and receiver-authorized P2P refund (`/transaction/refund/{txnId}`).
- **Request Money (Simulated)** & **Bank Accounts (Demo Mode)**: Clearly labelled local device simulation stored via `AsyncStorage` (only masked last-4 digits saved for banks).
- **Notifications, Active Sessions & Logout**: In-app event feed, `/auth/sessions` active device management with remote revoke, in-app MPIN reset, and single/all-device logout.

## Prerequisites & Configuration
1. Ensure MySQL (`:3306`) and all 4 Spring Boot microservices (`:8080`, `:8081`, `:8082`, `:8083`) are running.
2. Create `apnypay-mobile/.env` from `.env.example`:
   ```env
   # Same Wi-Fi physical Android phone (replace with your PC IPv4):
   EXPO_PUBLIC_API_BASE_URL=http://192.168.1.2:8080
   # Or Android Studio Emulator:
   # EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:8080
   # Or HTTPS tunnel/deployed Gateway (recommended for preview/release APKs):
   # EXPO_PUBLIC_API_BASE_URL=https://your-gateway-url.example.com
   ```
   > Never place `JWT_SECRET`, `DB_PASSWORD`, or `MAIL_PASSWORD` in `.env` inside `apnypay-mobile/`.

## Local Testing (Expo)
```bash
cd apnypay-mobile
npm install
npx expo start
```
Scan the QR code with **Expo Go** on your Android phone (connected to the same Wi-Fi network as your PC, or using `https://` tunnel).

## Android APK Build (EAS Build)
> Note: Preview/production Android APKs block plain `http://` traffic by default unless pointed to an `https://` Gateway URL (e.g., deployed Spring Boot Gateway or HTTPS tunnel).
```bash
npm install -g eas-cli
eas login
eas build:configure
eas build -p android --profile preview
```
EAS Build generates a downloadable `.apk` link that can be installed directly on an Android phone.
