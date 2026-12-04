# Metro Buddy — Production Backend & Mobile Readiness Audit

**Audit Date:** 2026-12-02  
**Scope:** Node.js/Express/Socket.IO backend (`backend/`), Supabase integration (`backend/schema.sql`, `backend/supabaseClient.js`, `backend/supabaseDb.js`), and React Native / Expo Bare mobile client (`mobile/`).  
**Status:** Phase 1 Complete (Read-Only Inspection — No files modified prior to this report).

---

## Executive Summary

Metro Buddy already has a well-structured Express + Socket.IO + Supabase architecture, including a provider abstraction for SMS OTP (`backend/services/otp/`), Email OTP (`backend/services/email/`), Supabase Storage signed URLs, WebRTC 1-to-1 calling, and rate limiting.

However, **external Android APK usage is currently blocked** by several critical configuration, security, and routing defects:

1. **Development-only URLs & Mock OTP:** Mobile points to an ephemeral `ngrok-free.dev` tunnel (`mobile/.env`) with a `http://localhost:5001` fallback (`mobile/src/api/client.js`), and `OTP_PROVIDER` defaults to `mock` while `Msg91OtpProvider` is an unimplemented stub.
2. **Double `/api/api/...` Mobile Route Bug:** `profileService.js`, `callService.js`, and `ChatScreen.js` prefix paths with `/api/...` on top of an Axios `baseURL` that already ends in `/api`, causing 404 errors for profiles, photos, journey history, feedback, safety actions, and calls.
3. **Runtime Crash Bug in `backend/socket.js`:** `db` is used on lines 52, 76, and 139 (`db.findConversationMembership`, `db.findJourneySessionById`, `db.findCallById`) without being imported at the top of `socket.js`, causing room-join handlers to throw `ReferenceError: db is not defined`.
4. **Hardcoded Development Secrets & Missing Startup Validation:** `JWT_SECRET` falls back to `'metrobuddy_secret_dev'` across 8 backend files; `supabaseClient.js` hardcodes a fallback `SUPABASE_URL` and silently falls back to `SUPABASE_ANON_KEY` (which is blocked by RLS).
5. **Production Security Gaps:** `HomeScreen.js` exposes a `DEVELOPER TESTING SWITCHER` card to all users; `rateLimiter.js` trusts `x-bypass-rate-limit: true` in production; `server.js` lacks `trust proxy` (breaking per-IP rate limiting behind Railway's proxy); `backend/package.json` lacks a `"start"` script.

---

## Detailed Audit Findings

### 1. Mobile API, URL & Build Configuration

| # | File Path | Current Implementation | Required Change | Risk Level | Blocks External APK? |
|---|---|---|---|---|---|
| M1 | `mobile/.env` | `EXPO_PUBLIC_API_URL=https://nacho-mobility-neurology.ngrok-free.dev/api` | Replace with production HTTPS backend URL (`https://<your-railway-domain>/api` placeholder until deployed); provide `.env.example` and keep `.env` untracked. | **Critical** | **Yes** |
| M2 | `mobile/src/api/client.js` | Falls back to `'http://localhost:5001'` unconditionally; sends `'ngrok-skip-browser-warning': 'true'` on all requests; no timeout or structured network error handling. | Separate dev vs prod config (`__DEV__`); never fall back to `localhost` in production builds; remove `ngrok-skip-browser-warning` in production; add timeout (e.g. 15s) and clear network/unavailable error normalization. | **Critical** | **Yes** |
| M3 | `mobile/src/api/socketClient.js` | Uses `getBaseHost()` directly; if `getBaseHost()` returns null/empty in misconfigured prod build, `io(host)` would fail silently or connect to wrong origin. | Validate resolved host before calling `io(host)`, handle `connect_error` cleanly, and support production HTTPS/WSS cleanly. | **High** | **Yes** |
| M4 | `mobile/src/services/profileService.js` | All 13 calls use `/api/profile/...` (e.g., `apiClient.get('/api/profile/me')`) while `client.js` already sets `baseURL = ${getBaseHost()}/api`, producing `/api/api/profile/...`. Line 87 calls non-existent `/api/profile/safety/block`. Sends `x-user-id` header manually. | Change paths to `/profile/...` (without `/api` prefix); fix block endpoint or align with `/connections/...` / `/profile/safety/block`; rely on `x-auth-token` JWT injected by `client.js`. | **Critical** | **Yes** (Profile, Photo, History, Feedback, Block/Report fail with 404) |
| M5 | `mobile/src/services/callService.js` & `mobile/src/screens/main/ChatScreen.js` | Calls `client.post('/api/calls/initiate')`, `'/api/calls/${callId}/accept'`, `'/api/calls/${callId}/decline'`, `'/api/calls/${callId}/end'`, and `client.get('/api/calls/eligibility/...')` — producing `/api/api/calls/...` 404s. | Remove leading `/api` prefix so paths are `/calls/initiate`, `/calls/${callId}/accept`, `/calls/eligibility/...`, etc. | **Critical** | **Yes** (Voice/Video calling fails with 404) |
| M6 | `mobile/src/screens/main/CommuterProfileScreen.js` | Line 48 calls `client.post('/connections/block', { blockedId: commuterUserId })`, which does not exist on backend (`routes/connections.js` only has `POST /connections/:id/block`). | Add `POST /api/profile/safety/block` (or `/api/connections/block`) on backend or update client call so blocking from `CommuterProfileScreen` works. | **High** | **Partial** (Blocking from profile view fails) |
| M7 | `mobile/src/screens/main/HomeScreen.js` | Lines 406–429 render `DEVELOPER TESTING SWITCHER` card for all users; `handleQuickSwitchUser` uses `res.data.mockOtp || '123456'`; line 70 calls `journeyModeService.findActiveSessions()` (actual method is `getActiveSessions()`). | Gate `DEVELOPER TESTING SWITCHER` behind `__DEV__` so it never appears in production APKs; fix `getActiveSessions()` call. | **Critical** | **Yes** (Exposes dev switcher in prod APK; fails with real OTP) |
| M8 | `mobile/src/screens/auth/LoginScreen.js` & `VerifyOtpScreen.js` | `VerifyOtpScreen` shows `DEV MODE` banner whenever `devOtp` (`res.data.mockOtp`) is present; no Resend OTP button/timer; `LoginScreen` shows generic alert on non-429 network/server failures. | Keep `devOtp` banner strictly conditional on `__DEV__ && devOtp`; add Resend OTP button with cooldown countdown; surface clear network/timeout vs backend error messages. | **High** | **Partial** (UX blocker for real SMS OTP resend) |
| M9 | `mobile/android/app/build.gradle` & `mobile/app.json` | `buildTypes.release` uses `signingConfigs.debug`; `android/app/debug.keystore` exists locally (`mobile/android/` is gitignored by `mobile/.gitignore`). | Document release keystore requirement for Play Store / signed release APKs in `APK_READINESS_CHECKLIST.md`; keep `build.gradle` working for private test builds. | **Medium** | **No** (Private debug/unsigned test APKs still install, though release signing is recommended) |

---

### 2. Backend Entry Point, Server, CORS & Railway Readiness

| # | File Path | Current Implementation | Required Change | Risk Level | Blocks External APK? |
|---|---|---|---|---|---|
| B1 | `backend/package.json` | Missing `"start"` script (only `"test": "echo \"Error: no test specified\" && exit 1"`). Unused `mongoose` and `passport` listed in `dependencies`. | Add `"start": "node server.js"` and `"engines": { "node": ">=20" }`. Keep all active dependencies declared cleanly. | **Critical** | **Yes** (Railway default start fails) |
| B2 | `backend/server.js` | `server.listen(PORT, ...)` omits `'0.0.0.0'` host binding; no `app.set('trust proxy', 1)` for Railway reverse proxy; `ALLOWED_ORIGINS` defaults to `['*']`; CORS `allowedHeaders` includes `x-user-id` and `ngrok-skip-browser-warning`; no startup env validation; no request logger. | Bind to `'0.0.0.0'`; set `app.set('trust proxy', 1)`; validate required env vars at startup and fail fast in production; restrict CORS safely in production; remove dev-only headers in prod; add safe request logging without logging tokens/OTPs/secrets. | **High** | **Yes** (Binding/proxy/CORS issues on Railway) |
| B3 | `backend/server.js` (`GET /health`) | Returns static `database: 'connected'` without verifying Supabase or configuration. | Perform a lightweight real check (env status + non-fatal Supabase reachability check) and return clean JSON health status (`status`, `database`, `otpProvider`, `environment`, `uptime`, `time`). | **Medium** | **No** (Improves Railway healthcheck reliability) |
| B4 | `backend/Dockerfile` & `render.yaml` & root `package.json` | `Dockerfile` sets `ENV PORT=5001` (Railway sets `PORT` dynamically); `render.yaml` is for Render and hardcodes `PORT=5001` and `OTP_PROVIDER=mock`; root `package.json` has stray `resend` dependency. | Add `railway.json` configured for `backend/` (or clear Railway root directory config); ensure `Dockerfile` doesn't override Railway's `PORT` inappropriately (or document Railway Nixpacks/Dockerfile setup); do not rely on `render.yaml` for Railway. | **Medium** | **No** |

---

### 3. Authentication, JWT, Middleware & Authorization

| # | File Path | Current Implementation | Required Change | Risk Level | Blocks External APK? |
|---|---|---|---|---|---|
| S1 | `backend/middleware/auth.js`, `backend/socket.js`, `backend/routes/auth.js`, `journeys.js`, `connections.js`, `journeyMode.js`, `analytics.js`, `beta.js` | Every file independently declares `const JWT_SECRET = process.env.JWT_SECRET || 'metrobuddy_secret_dev';`. | Centralize JWT secret retrieval/validation in a shared config module (e.g. `backend/config/env.js`); require strong `JWT_SECRET` in production and forbid `'metrobuddy_secret_dev'` when `NODE_ENV=production`. | **Critical** | **No** (Severe security vulnerability in prod) |
| S2 | `backend/routes/journeys.js`, `backend/routes/connections.js`, `backend/routes/journeyMode.js` | Each file duplicates its own `auth` middleware that only reads `x-auth-token` (not `Authorization: Bearer`) instead of importing `backend/middleware/auth.js`. | Replace inline `auth` definitions with `require('../middleware/auth')` for consistent JWT validation across all private routes. | **Medium** | **No** |
| S3 | `backend/socket.js` | Uses `db.findConversationMembership`, `db.findJourneySessionById`, and `db.findCallById` at lines 52, 76, 139, but `db` (`./supabaseDb`) is NOT imported at the top of `socket.js` (only inside `disconnect` at line 209). Also sets `cors: { origin: '*' }`. | Import `const db = require('./supabaseDb');` at the top of `socket.js`; use centralized `JWT_SECRET` and configurable CORS origins matching `server.js`. | **Critical** | **Yes** (Real-time chat, journey mode, and call rooms crash on join!) |
| S4 | `backend/middleware/rateLimiter.js` | Line 55 bypasses rate limiting whenever `req.headers['x-bypass-rate-limit'] === 'true'` in ALL environments. Line 97 skips IP rate limiting for `127.0.0.1`/`unknown`. Uses `req.ip` without `trust proxy`. | Only honor `x-bypass-rate-limit` when `NODE_ENV === 'test'`; configure `trust proxy` in `server.js`; add per-IP/per-identifier limits for both `send-otp` and `verify-otp`, plus resend cooldown. | **High** | **No** (Security/abuse vulnerability) |
| S5 | `backend/routes/analytics.js`, `backend/routes/beta.js` | `getOptionalUserId` accepts `req.headers['x-user-id']` unconditionally; `GET /api/analytics/metrics`, `GET /api/analytics/errors`, and `GET /api/beta/feedback` are publicly accessible without auth. | Restrict `x-user-id` header fallback to `NODE_ENV === 'test'`; protect or gate admin inspection endpoints (`GET /metrics`, `GET /errors`, `GET /feedback`) in production (e.g. admin key or auth). | **Medium** | **No** |

---

### 4. Supabase, Database & Row Level Security (RLS)

| # | File Path | Current Implementation | Required Change | Risk Level | Blocks External APK? |
|---|---|---|---|---|---|
| D1 | `backend/supabaseClient.js` | Hardcodes fallback `SUPABASE_URL = 'https://lohcbdstvuqwcttzkzqf.supabase.co'`. Falls back to `SUPABASE_ANON_KEY` if `SUPABASE_SERVICE_ROLE_KEY` is missing. | Remove hardcoded project URL fallback; require `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in production (fail fast on startup if missing). Never expose service-role key to mobile. | **Critical** | **Yes** (If service-role key is missing, RLS blocks all backend queries!) |
| D2 | `backend/schema.sql` | Enables RLS on all 21 tables and creates `TO service_role FOR ALL USING (true)` policies. Note: `otps` table exists with `(phone PRIMARY KEY, otp, created_at)` but no `expires_at` / `attempts` columns; `calls` table is numbered `-- 19.` (no table 18). | RLS design is sound (backend uses `service_role` only; `anon` has zero direct table access). Ensure `SUPABASE_SERVICE_ROLE_KEY` is used exclusively on backend, and verify `storage` bucket `chat-media` remains private (`public: false`). | **Medium** | **No** (Requires running `schema.sql` in Supabase + setting `SUPABASE_SERVICE_ROLE_KEY`) |
| D3 | `backend/supabaseDb.js` | `seedSampleCommuters()` populates 3 hardcoded sample users & journeys into in-memory arrays on startup; `safeQuery()` catches errors and returns `null`, causing methods to rely on process-local memory arrays. | Keep existing behavior intact when Supabase works, but surface Supabase connection/config issues on startup and ensure `DISABLE_SEED_DATA` / production behavior is documented. Never rely on in-memory OTP storage across restarts if possible or document single-instance requirement. | **Medium** | **No** |
| D4 | `backend/.env` & `backend/.env.example` | `backend/.env` contains `JWT_SECRET=metrobuddy_secret_dev`, `OTP_PROVIDER=mock`, `EMAIL_PROVIDER=resend`, and real Supabase/Resend credentials (ignored by `backend/.gitignore`). `backend/.env.example` still lists `JWT_SECRET=metrobuddy_secret_dev` and `OTP_PROVIDER=mock` and omits `NODE_ENV`, `ALLOWED_ORIGINS`, `TURN_SERVER_URL`, `TURN_USERNAME`, `TURN_PASSWORD`. | Update `backend/.env.example` with safe placeholders and all categorized variables; never commit `backend/.env`. | **High** | **No** |

---

### 5. OTP Flow (Phone SMS & Email)

| # | File Path | Current Implementation | Required Change | Risk Level | Blocks External APK? |
|---|---|---|---|---|---|
| O1 | `backend/services/otp/index.js` | Defaults to `'mock'` if `OTP_PROVIDER` is unset; allows `'mock'` even when `NODE_ENV=production`. | Throw a startup/factory error if `NODE_ENV === 'production'` and `OTP_PROVIDER` is `'mock'` or unset (never silently fall back to mock OTP in production). | **Critical** | **Yes** (External users cannot receive real SMS OTPs in mock mode) |
| O2 | `backend/services/otp/Msg91OtpProvider.js` | Unimplemented stub — `sendOtp()` and `verifyOtp()` throw `'MSG91 provider is not yet configured'`. | Implement full MSG91 v5 OTP API integration (`POST /api/v5/otp`, `POST /api/v5/otp/verify`, `POST /api/v5/otp/retry` or backend-managed OTP verification) per current MSG91 official API docs, with proper timeout, error handling, and zero OTP leakage in logs/responses. | **Critical** | **Yes** |
| O3 | `backend/routes/auth.js` | 1. No resend cooldown (only 3 requests / 10 min rate limit). 2. No rate limit on `POST /api/auth/verify-otp`. 3. Returns `response.mockOtp = result.mockOtp` without checking `NODE_ENV !== 'production'`. 4. Logs raw `identifier` (phone/email) on line 82. 5. Phone validation allows any E.164 but doesn't document/normalize Indian `+91` cleanly or handle MSG91 mobile format. | 1. Enforce resend cooldown (e.g. 30–60s) + hourly/window request limits. 2. Add rate limiting on `/verify-otp` and attempt limits (e.g. max 5 attempts). 3. Never include `mockOtp` in responses or logs when `NODE_ENV === 'production'`. 4. Mask identifiers in logs. 5. Block `MockEmailProvider` in production too unless explicitly non-prod. | **Critical** | **Yes** |

---

### 6. Calling & Media Integrations

| # | File Path | Current Implementation | Required Change | Risk Level | Blocks External APK? |
|---|---|---|---|---|---|
| C1 | `backend/routes/calls.js` | `getIceServers()` uses Google STUN servers (`stun.l.google.com:19302`) and optionally `TURN_SERVER_URL`, `TURN_USERNAME`, `TURN_PASSWORD`. | Document optional TURN server env vars (`TURN_SERVER_URL`, `TURN_USERNAME`, `TURN_PASSWORD`) in `.env.example` and `ENVIRONMENT_VARIABLES.md` for reliable calling across Indian 4G/5G carrier NATs. | **Medium** | **No** (STUN works on many networks; TURN needed for strict NATs) |
| C2 | `backend/services/storageService.js` | Uses Supabase Storage private bucket `'chat-media'` with signed URLs (`600s` normal, `60s` view-once, `3600s` profile photo). | Works cleanly with `SUPABASE_SERVICE_ROLE_KEY`; verify bucket creation succeeds on startup and document required Supabase Storage permissions. | **Low** | **No** |

---

## Summary of Blocking Issues for External APK Distribution

Before distributing a private Android APK to external testers:
1. **Deploy backend to Railway** with `package.json` `"start"` script, `'0.0.0.0'` host binding, `process.env.PORT`, `trust proxy`, production `JWT_SECRET`, and `SUPABASE_SERVICE_ROLE_KEY`.
2. **Fix `backend/socket.js` missing `db` import** so real-time chat, journey rooms, and calling signaling do not crash.
3. **Fix mobile double `/api/api/...` URLs** in `profileService.js`, `callService.js`, and `ChatScreen.js`, and fix `CommuterProfileScreen.js` block endpoint.
4. **Gate dev-only UI** (`HomeScreen.js` `DEVELOPER TESTING SWITCHER`, `VerifyOtpScreen.js` `DEV MODE` banner) so external testers cannot see or trigger dev shortcuts.
5. **Implement real SMS OTP (`Msg91OtpProvider`)** and disable `mock` OTP in production so external users receive real SMS codes on Indian `+91` numbers (or configure Email OTP via Resend as an alternative/complement).
6. **Point `mobile/.env` (`EXPO_PUBLIC_API_URL`) to the deployed Railway HTTPS URL** (removing `ngrok` and production `localhost` fallbacks).
