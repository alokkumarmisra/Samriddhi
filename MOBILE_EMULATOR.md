# Running Samriddhi Travels in Android Emulator & Apple iOS Simulator

Samriddhi Travels supports **two ways** to test on Android and Apple mobile devices against the live Express/SQLite backend API (`server.ts`):

## 1. Instant Built-in Phone Emulator (No SDK Required)

Open `/emulator` in your browser (or tap **Phone Emulator** from the Mobile App install dialog).
It lets you toggle between **Android Pixel 8 (412×915)** and **Apple iPhone 15 Pro (390×844)** frames, preview the home-screen app icon, browse customer tour packages, submit enquiries, and operate the booking/driver app directly against `/api/*`.

---

## 2. Native Android Studio Emulator (Android SDK)

1. Start the backend API server locally on port `3000`:
   ```bash
   npm run dev
   ```
2. Build the mobile bundle pointing at the Android Emulator host bridge (`10.0.2.2:3000`):
   ```bash
   VITE_API_BASE_URL=http://10.0.2.2:3000 npm run build
   ```
3. Install Capacitor CLI/platforms locally on your workstation and run inside your Android Virtual Device (AVD):
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   npx cap run android
   ```
   > For release APKs connected to your live server, build with `VITE_API_BASE_URL=https://samriddhitravels.in npm run build`.

---

## 3. Native Apple iOS Simulator (macOS Xcode)

1. Ensure the backend API server is running on `http://localhost:3000`:
   ```bash
   npm run dev
   ```
2. Build the bundle pointing at `http://localhost:3000`:
   ```bash
   VITE_API_BASE_URL=http://localhost:3000 npm run build
   ```
3. Sync and launch in Xcode iOS Simulator:
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/ios
   npx cap add ios
   npx cap sync ios
   npx cap run ios
   ```
