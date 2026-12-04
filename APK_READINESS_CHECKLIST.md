# Metro Buddy — Testing & Private APK Readiness Checklist

This checklist tracks all 16 functional & security areas required before sharing a private Android APK with external testers.  
Every status below reflects **actual test execution** during preparation (nothing is marked passed without being executed).

---

## 1. Test Execution Summary (Local Verification)

| # | Test Area | Local Status | Details & Evidence | Requires Deployed Backend? | Requires Paid / External Credentials? |
|---|---|---|---|---|---|
| 1 | **Backend health endpoint** (`GET /health`) | **Passed (with DB warning)** | HTTP `200 OK`, returns `status: "ok"`, `version: "0.1.0-beta"`, `otpProvider`, `uptime`, `activeSockets`. Reported `database: "degraded"` against current Supabase because `metro_stations` and 6 other tables from `backend/schema.sql` are missing (`PGRST205`). | Re-verify after Railway deploy | Supabase project with `backend/schema.sql` applied |
| 2 | **User registration & profile setup** | **Passed (Mock OTP / local)** | Verified in `test-security-qa.js` (34/34), `test-notifications-onboarding.js` (27/27), `test-profile-safety.js` (27/27), and OTP+JWT+profile checks. | Re-verify after Railway deploy | Real OTP for live phone registration |
| 3 | **OTP request (`POST /api/auth/send-otp`)** | **Passed (Mock OTP + MSG91 unit)** | Verified E.164 validation, 45s resend cooldown (`429`), rate limits, production block on `mock` OTP, and `Msg91OtpProvider` official v5 payload/headers with mocked `fetch`. **Live SMS delivery NOT tested.** | Yes (for real prod flow) | **Yes** (MSG91 `MSG91_API_KEY`, `MSG91_TEMPLATE_ID`, DLT approval, SMS credits) |
| 4 | **OTP verification (`POST /api/auth/verify-otp`)** | **Passed (Mock OTP + MSG91 unit)** | Verified invalid OTP returns `401`, valid mock OTP issues JWT, and `Msg91OtpProvider` checks `data.type === 'success'` (handling HTTP 200 errors). **Live SMS verification NOT tested.** | Yes (for real prod flow) | **Yes** (MSG91 live OTP) |
| 5 | **Login & JWT session** | **Passed (local)** | Verified JWT signing/verification, forged JWT rejection (`401`), `x-user-id` spoofing rejection (`401` in dev/prod), and security headers (`test-security-qa.js`: 34/34 in `NODE_ENV=development`). | Re-verify after Railway deploy | Production `JWT_SECRET` on Railway |
| 6 | **Profile loading & updates** | **Passed (backend) / Code-fixed (mobile)** | Backend `test-profile-safety.js` passed (27/27). Fixed mobile `/api/api/profile/...` 404 bug in `profileService.js`. Live mobile UI test **Not Yet Run**. | Yes (for mobile APK test) | No |
| 7 | **Journey creation** | **Passed (local)** | Verified in `test-chat-flow.js`, `test-journey-mode.js`, and `test-security-qa.js`. Mobile UI creation **Not Yet Run** on APK. | Yes (for mobile APK test) | No |
| 8 | **Metro route matching** | **Passed (local)** | `test-matching-v2.js` passed all 7 test groups (station distance, directional overlap, scoring, date checks, deduplication, cooldown). | Re-verify with real DB | Supabase `journeys` + `users` |
| 9 | **Connection requests** | **Passed (local)** | Verified request, self-request rejection (`400`), unauthorized respond rejection (`403`), accept/reject, and anti-spam cooldown in `test-chat-flow.js` & `test-security-qa.js`. | Re-verify on Railway | No |
| 10 | **Real-time chat** | **Passed (HTTP + Socket.IO room check)** | `test-chat-flow.js` passed (14/14). Fixed `socket.js` missing `db` import and verified Socket.IO connect + `chat:join_conversation` auth check. Full 2-device APK real-time chat **Not Yet Run**. | Yes (WSS on Railway) | No |
| 11 | **Media upload & retrieval** | **Passed (local against Supabase Storage)** | `test-media-flow.js` passed (18/18: voice, photo, video, signed URLs, view-once single-use `410` & purge). | Re-verify on Railway | Supabase Storage (`chat-media` bucket) |
| 12 | **Voice messages** | **Passed (backend)** | Voice upload + signed URL retrieval passed in `test-media-flow.js`. On-device Android microphone recording & playback **Not Yet Run**. | Yes (for APK test) | No |
| 13 | **Voice / video calling** | **Passed (backend 25/25) / Code-fixed (mobile)** | `test-calling.js` passed (25/25). Fixed mobile `/api/api/calls/...` 404s in `callService.js` and `ChatScreen.js`. Live 2-phone WebRTC audio/video on cellular NAT **Not Yet Run**. | Yes | Optional `TURN_SERVER_URL` / credentials recommended for 4G/5G NAT |
| 14 | **Notifications** | **Passed (backend 27/27)** | `test-notifications-onboarding.js` passed (27/27). Mobile notification service cleaned up (`x-user-id` removed). Live Expo push delivery to physical APK **Not Yet Run**. | Yes | Expo Push works without paid key; FCM credentials needed for standalone Android push |
| 15 | **Journey completion & history** | **Passed (local)** | `test-journey-mode.js` passed (18/18: meeting point/time, station arrival, auto-start, completion, cancellation guards). | Re-verify on Railway | No |
| 16 | **Blocking & reporting** | **Passed (local)** | `test-profile-safety.js` (27/27), `test-security-qa.js`, and new `POST /api/profile/safety/block` endpoint check passed. Fixed `CommuterProfileScreen.js` block call. | Re-verify on Railway | No |

---

## 2. Failures Observed & Resolved During Testing

1. **Observed Failure (`GET /health`):** Returned `"database": "degraded"` because `backend/schema.sql` has not yet been fully applied to your Supabase project (`public.connections`, `public.conversations`, `public.chat_messages`, `public.calls`, `public.notifications`, `public.metro_stations`, `public.journey_sessions` returned `PGRST205`).
   - **Action Required by You:** Run `backend/schema.sql` in Supabase SQL Editor.
2. **Observed Failure (`test-security-qa.js` in `NODE_ENV=test`):** Failed when server was started with `NODE_ENV=test` (because `NODE_ENV=test` intentionally allows `x-user-id` mock auth header). Re-ran `test-security-qa.js` against `NODE_ENV=development` -> **34/34 PASSED**.
3. **Observed Failure (`test-beta-analytics.js`):** 74/75 passed; the 1 failure was `Database reported "connected"` due to item #1 (missing Supabase tables).

---

## 3. Production & Private APK Readiness Checklist (Before Sharing APK)

Complete these steps in order before generating and sharing your Android APK:

- [ ] **1. Apply Supabase Schema:** Run [backend/schema.sql](file:///Users/annushakya/metrobuddy/backend/schema.sql) in Supabase SQL Editor and confirm `chat-media` bucket is private.
- [ ] **2. Complete MSG91 + DLT Setup:** Register Entity ID, Sender ID, and DLT OTP template; fund MSG91 wallet; obtain `MSG91_API_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID` (see [OTP_SETUP_GUIDE.md](file:///Users/annushakya/metrobuddy/OTP_SETUP_GUIDE.md)).
- [ ] **3. Deploy Backend to Railway:**
  - Set Railway Root Directory to `backend`.
  - Add all production variables from [ENVIRONMENT_VARIABLES.md](file:///Users/annushakya/metrobuddy/ENVIRONMENT_VARIABLES.md) (including strong `JWT_SECRET`, `NODE_ENV=production`, `SUPABASE_SERVICE_ROLE_KEY`, `OTP_PROVIDER=msg91`, `EMAIL_PROVIDER=resend` or `disabled`).
  - Generate Railway HTTPS domain.
- [ ] **4. Verify Deployed Backend:**
  - `curl https://YOUR-RAILWAY-APP.up.railway.app/health` returns `200 OK`, `"status": "ok"`, `"database": "connected"`, `"environment": "production"`, `"otpProvider": "msg91"`.
- [ ] **5. Update Mobile Production URL:**
  - Edit [mobile/.env](file:///Users/annushakya/metrobuddy/mobile/.env) and set `EXPO_PUBLIC_API_URL=https://YOUR-RAILWAY-APP.up.railway.app/api`.
- [ ] **6. Verify Android Release Signing (Recommended):**
  - Check [mobile/android/app/build.gradle](file:///Users/annushakya/metrobuddy/mobile/android/app/build.gradle) if you want a proper release keystore instead of `signingConfigs.debug`.
- [ ] **7. Build & Smoke-Test APK on 2 Physical Android Phones (Off Local Wi-Fi / On Mobile Data):**
  - Install APK on Phone A and Phone B (with your laptop turned OFF or disconnected).
  - Verify real SMS OTP arrival and login on both phones.
  - Verify Profile Setup, Journey Creation, Matching, Connection Request & Acceptance.
  - Verify Real-Time Chat, Voice Note, Photo/Video, View-Once media.
  - Verify Voice/Video Call on 4G/5G (add TURN credentials on Railway if calls fail to connect across carrier NATs).
  - Verify `DEV MODE` OTP banner and `DEVELOPER TESTING SWITCHER` are completely absent in the release APK.
