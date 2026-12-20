# ApnyPay — PWA Installation Guide (Laptop & Mobile)

> **Prerequisite:** The frontend must be deployed to Vercel (HTTPS) with `VITE_API_BASE_URL` pointing to the deployed Railway `api-gateway` HTTPS URL.  
> **Security:** ApnyPay's service worker ([`frontend/public/sw.js`](frontend/public/sw.js)) caches **only** static app shell files — it strictly bypasses cache for `/auth`, `/customer`, `/transaction`, all non-`GET` requests, all cross-origin API calls, and any request carrying an `Authorization` header. OTP, JWT, MPIN, and transaction data are **never** cached.

---

## 1. Windows / macOS Laptop (Chrome or Microsoft Edge)

1. Open the hosted **ApnyPay HTTPS link** (`https://<your-app>.vercel.app`) in Chrome or Edge.
2. Wait 2–3 seconds for the app to load.
3. Click the **Install ApnyPay** icon on the right side of the address bar (or open Menu `⋮` → **Cast, save, and share → Install ApnyPay** / **Apps → Install this site as an app**).
4. Click **Install**.
5. ApnyPay opens in its own standalone window and adds an app icon to your **Start Menu / Desktop / Applications**.

## 2. Android Phone (Chrome)

1. Open the hosted **ApnyPay HTTPS link** in **Google Chrome**.
2. Tap Menu (`⋮`) → **Install app** (or **Add to Home screen**).
3. Tap **Install**.
4. ApnyPay appears on your home screen / app drawer and opens full-screen without the browser bar.

## 3. iPhone / iPad (Safari)

1. Open the hosted **ApnyPay HTTPS link** in **Safari**.
2. Tap the **Share** icon (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**.
5. Launch **ApnyPay** directly from the home screen icon.

---

## Updating & Troubleshooting

- **Automatic updates:** Because `vercel.json` serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate`, closing and reopening the installed app fetches the latest deployed version.
- **Install button missing?**
  - Confirm you are using `https://` (not `http://` IP).
  - Verify `/manifest.webmanifest`, `/icons/icon-192.png`, and `/icons/icon-512.png` return HTTP `200` in DevTools → Application → Manifest.
  - Check DevTools → Application → Service Workers shows `sw.js` as **activated and running**.
- **Uninstall:** Right-click the app window/icon (desktop) or long-press the icon (mobile) → **Uninstall / Remove app**.
