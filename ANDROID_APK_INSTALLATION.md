# ApnyPay — Standalone Android APK Build & Installation Guide

> Uses the existing Expo/React Native project in [`apnypay-mobile/`](apnypay-mobile/).  
> **App Name:** `ApnyPay` · **Package ID:** `com.apnypay.wallet` · **Profile:** `preview` (`buildType: "apk"`, `distribution: "internal"`)  
> **Status:** Code & `app.json`/`eas.json` prepared (`tsc --noEmit` passed). **Cloud APK build is pending** until the Railway HTTPS gateway URL is live and you run EAS Build with your Expo account.

---

## 1. Prerequisites (Build Machine Only)

- Node.js 18+
- Free **Expo account** (`https://expo.dev`)
- Hosted Railway **API Gateway HTTPS URL** (`https://<your-gateway>.up.railway.app`)

*(Team members downloading the `.apk` do **not** need Expo Go, Node.js, or a laptop server.)*

---

## 2. Build the Standalone APK (One-Time per Release)

From PowerShell:

```powershell
cd apnypay-mobile
npm install

# Log in to your Expo account
npx eas-cli login

# Link project to EAS if not yet linked
npx eas-cli init

# Set production gateway URL for preview builds (PUBLIC URL only — NEVER put DB/JWT/SMTP secrets here!)
npx eas-cli env:create --name EXPO_PUBLIC_API_BASE_URL --value https://<your-gateway>.up.railway.app --environment preview --visibility plaintext

# Build standalone Android APK (no Expo Go required)
npx eas-cli build -p android --profile preview
```

Alternatively, you can set `EXPO_PUBLIC_API_BASE_URL` under **Expo Dashboard → Project → Environment Variables** (environment: `preview`) before running `eas build`.

When the build finishes, Expo provides a **direct HTTPS download URL and QR code** for the `.apk` file.

> **Important:** Do **not** set `EXPO_PUBLIC_API_BASE_URL` to `localhost`, `127.0.0.1`, or `192.168.x.x` — production/preview APKs intentionally refuse to fall back to hardcoded LAN/localhost addresses.

---

## 3. Install the APK on Each Team Member's Android Phone

1. Open the **EAS APK download link** (or scan the QR code) on your Android phone.
2. Tap **Download** to save the `.apk` file (if Chrome asks "File might be harmful", tap **Download anyway** — expected for internal sideloaded APKs outside Play Store).
3. Tap the downloaded `.apk` to open the installer.
4. If prompted, enable **Settings → Install unknown apps** for your Browser / Files app, then return and tap **Install**.
5. Open **ApnyPay** from your app drawer — it launches independently without Expo Go and connects to the exact same Railway backend and MySQL database as the Web PWA.

---

## 4. Troubleshooting

- **"ApnyPay API Gateway URL is not configured":** The APK was built without `EXPO_PUBLIC_API_BASE_URL` in the `preview` EAS environment. Add it and rebuild.
- **"Unable to reach ApnyPay Gateway":** Check the phone has internet access and verify `https://<your-gateway>.up.railway.app/auth/otp/test` opens cleanly in the phone's browser.
- **OTP email not received:** Check Spam/Promotions folder and verify `auth-service` SMTP logs in Railway.
- **Updating to a new release:** Rebuild with `npx eas-cli build -p android --profile preview` and share the new APK link (same `com.apnypay.wallet` package updates in place while keeping data on the shared backend).
