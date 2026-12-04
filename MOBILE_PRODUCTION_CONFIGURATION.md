# Metro Buddy — Mobile Production Configuration Guide

This guide explains how the React Native / Expo Bare mobile app (`mobile/`) connects to your production backend on Railway and where you must enter your deployed HTTPS URL before building an APK.

---

## Where to Enter Your Production Backend URL

Open **`mobile/.env`**:

```env
EXPO_PUBLIC_API_URL=https://YOUR-RAILWAY-APP.up.railway.app/api
```

Replace `https://YOUR-RAILWAY-APP.up.railway.app/api` with your actual Railway public HTTPS domain followed by `/api`, for example:

```env
EXPO_PUBLIC_API_URL=https://metrobuddy-backend-production.up.railway.app/api
```

> [!IMPORTANT]
> - Always use **`https://`** (never `http://`, `localhost`, `127.0.0.1`, or `ngrok`).
> - Include `/api` at the end (the app strips `/api` automatically when establishing WebSocket connections via `socketClient.js`).
> - Never put backend secrets (`JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `MSG91_API_KEY`, `RESEND_API_KEY`) into `mobile/.env` or any file inside `mobile/`.

---

## How Dev vs Production URL Resolution Works

All API and WebSocket URLs are resolved in one place: [mobile/src/config/apiConfig.js](file:///Users/annushakya/metrobuddy/mobile/src/config/apiConfig.js).

- **Production / Release APK (`__DEV__ === false`):**
  - Reads `process.env.EXPO_PUBLIC_API_URL`.
  - Rejects `localhost`, `127.0.0.1`, `ngrok`, `http://`, or unreplaced placeholders (`YOUR-RAILWAY-APP`).
  - Never silently falls back to `localhost:5001`.
- **Development (`__DEV__ === true`):**
  - Uses `EXPO_PUBLIC_API_URL` if configured (and not a placeholder), otherwise falls back to `http://localhost:5001` for local development.

### Clients & Services Updated
1. **HTTP Client ([mobile/src/api/client.js](file:///Users/annushakya/metrobuddy/mobile/src/api/client.js)):**
   - 15-second request timeout (`timeout: 15000`).
   - Attaches `x-auth-token` JWT automatically.
   - Only sends `ngrok-skip-browser-warning` in `__DEV__` when talking to an ngrok host.
   - Normalizes offline/timeout/5xx errors into `error.userMessage`.
2. **WebSocket Client ([mobile/src/api/socketClient.js](file:///Users/annushakya/metrobuddy/mobile/src/api/socketClient.js)):**
   - Connects over WSS (`https://` host) using JWT `auth: { token }` when `isApiConfigured()` is true.
3. **Fixed Double `/api` Endpoints & Dev UI Gates:**
   - Fixed `/api/api/profile/...` 404s in [profileService.js](file:///Users/annushakya/metrobuddy/mobile/src/services/profileService.js).
   - Fixed `/api/api/calls/...` 404s in [callService.js](file:///Users/annushakya/metrobuddy/mobile/src/services/callService.js) and [ChatScreen.js](file:///Users/annushakya/metrobuddy/mobile/src/screens/main/ChatScreen.js).
   - Fixed block endpoint in [CommuterProfileScreen.js](file:///Users/annushakya/metrobuddy/mobile/src/screens/main/CommuterProfileScreen.js).
   - Hidden `DEVELOPER TESTING SWITCHER` in [HomeScreen.js](file:///Users/annushakya/metrobuddy/mobile/src/screens/main/HomeScreen.js) when `!__DEV__`.
   - Hidden `DEV MODE` OTP banner in [VerifyOtpScreen.js](file:///Users/annushakya/metrobuddy/mobile/src/screens/auth/VerifyOtpScreen.js) when `!__DEV__`, and added a Resend Code button with cooldown countdown.

---

## Android Signing Note Before Generating a Release APK

In [mobile/android/app/build.gradle](file:///Users/annushakya/metrobuddy/mobile/android/app/build.gradle) (lines 112–115), `buildTypes.release` currently points to `signingConfigs.debug`.

- For **private internal APK testing**, a debug-signed or release-with-debug-keystore APK installs on Android devices (with "Install unknown apps" enabled), though Android treats it as debug-signed.
- For **proper private/production release APK distribution**, generate a dedicated release keystore (`keytool -genkeypair ...`), store its credentials outside Git (e.g. `android/gradle.properties` or environment variables), and configure `signingConfigs.release` in `mobile/android/app/build.gradle`.
