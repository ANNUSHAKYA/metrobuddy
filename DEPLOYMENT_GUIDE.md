# Metro Buddy — Railway Backend Deployment Guide

This guide walks you step-by-step through deploying the existing Metro Buddy Node.js + Socket.IO backend to **Railway** so your Android APK works from anywhere without ngrok or your local computer.

---

## Prerequisites

1. A **GitHub** repository containing your latest Metro Buddy code (do **not** commit `backend/.env` or `mobile/.env`).
2. A **Railway** account ([https://railway.app](https://railway.app)).
3. Your existing **Supabase** project with `backend/schema.sql` applied.
4. A **production SMS OTP provider** configured (see [OTP_SETUP_GUIDE.md](file:///Users/annushakya/metrobuddy/OTP_SETUP_GUIDE.md)) — or Twilio Verify.
5. A **production Email OTP provider** configured (`EMAIL_PROVIDER=resend` or `nodemailer`, or `disabled` if using phone-only).

---

## Step 1: Verify Git Hygiene Before Pushing

Make sure sensitive files are NOT tracked by Git:

```bash
git status
```

Verify that `backend/.env`, `mobile/.env`, and any `*.keystore` / `*.jks` files do **not** appear in `git status` as staged or tracked files.

---

## Step 2: Verify Supabase Database & Storage

> [!IMPORTANT]
> **Database Schema Check Finding:** During local verification against your current Supabase project, `users` and `journeys` existed, while `connections`, `conversations`, `chat_messages`, `calls`, `notifications`, `metro_stations`, and `journey_sessions` returned `PGRST205` (table not found in schema cache), causing `/health` to report `"database": "degraded"`. **You MUST execute `backend/schema.sql` in the Supabase SQL Editor before deploying.**

1. Open your Supabase Dashboard → **SQL Editor**.
2. Paste and run the full contents of [backend/schema.sql](file:///Users/annushakya/metrobuddy/backend/schema.sql).
3. Verify under **Database → Tables** that tables such as `users`, `journeys`, `connections`, `conversations`, `chat_messages`, `journey_sessions`, `notifications`, and `calls` exist and have **RLS enabled**.
4. Under **Storage → Buckets**, verify that `chat-media` exists and is set to **Private** (`public: false`). (The backend will also auto-create it on startup using `SUPABASE_SERVICE_ROLE_KEY`.)
5. Copy these values from **Project Settings → API**:
   - **Project URL** → `SUPABASE_URL`
   - **anon public key** → `SUPABASE_ANON_KEY`
   - **service_role secret key** → `SUPABASE_SERVICE_ROLE_KEY` (backend-only!)

---

## Step 3: Create the Railway Service

1. Log in to [Railway](https://railway.app) and click **New Project → Deploy from GitHub repo**.
2. Select your `metrobuddy` repository.
3. **CRITICAL — Set Root Directory to `backend`:**
   - Open your newly created service → **Settings → Source → Root Directory**.
   - Enter: `backend`
   - Save.
   - Railway will now automatically read [backend/railway.json](file:///Users/annushakya/metrobuddy/backend/railway.json) and [backend/Dockerfile](file:///Users/annushakya/metrobuddy/backend/Dockerfile).

4. Verify Build & Deploy settings (already defined in `backend/railway.json`):
   - **Builder:** Dockerfile (`backend/Dockerfile`)
   - **Start Command:** `npm start` (`node server.js`)
   - **Healthcheck Path:** `/health`
   - **Healthcheck Timeout:** `60` seconds
   - **Restart Policy:** `ON_FAILURE`

---

## Step 4: Generate a Strong Production `JWT_SECRET`

Never use `metrobuddy_secret_dev` in production. Generate a 64-byte random hex secret on your machine:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Copy the output string — you will paste it into Railway's `JWT_SECRET` variable.

---

## Step 5: Configure Railway Environment Variables

Open your Railway service → **Variables** tab → add all required variables (full reference in [ENVIRONMENT_VARIABLES.md](file:///Users/annushakya/metrobuddy/ENVIRONMENT_VARIABLES.md)):

### Required Variables
- `NODE_ENV` = `production`
- `JWT_SECRET` = *(the 128-char hex string from Step 4)*
- `SUPABASE_URL` = *(your Supabase Project URL)*
- `SUPABASE_ANON_KEY` = *(your Supabase anon key)*
- `SUPABASE_SERVICE_ROLE_KEY` = *(your Supabase service_role key)*
- `OTP_PROVIDER` = `msg91` *(or `twilio` — `mock` is blocked in production)*
- `MSG91_API_KEY` = *(your MSG91 Authkey)*
- `MSG91_TEMPLATE_ID` = *(your MSG91 DLT-approved OTP template ID)*
- `MSG91_SENDER_ID` = *(your 6-char DLT Header / Sender ID)*
- `EMAIL_PROVIDER` = `resend` *(or `nodemailer`, or `disabled`)*
- `RESEND_API_KEY` = *(if using Resend)*
- `EMAIL_FROM` = `Metro Buddy <onboarding@resend.dev>` *(or your verified domain)*

> [!NOTE]
> **Do NOT manually set `PORT` in Railway Variables** unless required — Railway automatically injects `PORT`, and `backend/server.js` listens on `process.env.PORT` bound to `0.0.0.0`.

### Recommended Production Variables
- `OTP_RESEND_COOLDOWN_SECONDS` = `45`
- `OTP_EXPIRY_MINUTES` = `5`
- `OTP_MAX_ATTEMPTS` = `5`
- `ADMIN_API_KEY` = *(strong random key to protect `/api/analytics/metrics`, `/api/analytics/errors`, and `/api/beta/feedback`)*
- `TURN_SERVER_URL`, `TURN_USERNAME`, `TURN_PASSWORD` = *(if using a TURN relay for WebRTC calling on mobile networks)*

---

## Step 6: Generate Your Public HTTPS Domain on Railway

1. Go to your Railway service → **Settings → Networking → Public Networking**.
2. Click **Generate Domain**.
3. Railway will assign a public HTTPS domain, for example:
   `https://metrobuddy-backend-production.up.railway.app`
4. Wait for the deployment to finish and turn **Active / Healthy**.

---

## Step 7: Verify Deployment Health

Open the health endpoint in your browser or with `curl`:

```bash
curl https://YOUR-RAILWAY-DOMAIN.up.railway.app/health
```

Expected response (`200 OK`):

```json
{
  "status": "ok",
  "database": "connected",
  "version": "0.1.0-beta",
  "environment": "production",
  "otpProvider": "msg91",
  "uptime": 12,
  "realTime": true,
  "activeSockets": 0,
  "time": "2026-12-02T16:30:00.000Z"
}
```

Check:
- `status` is `"ok"`
- `database` is `"connected"`
- `environment` is `"production"`
- `otpProvider` is `"msg91"` (or `"twilio"`)

---

## Step 8: Connect the Mobile App

Once `/health` returns `200 OK`, copy your Railway HTTPS domain and update `mobile/.env` as described in [MOBILE_PRODUCTION_CONFIGURATION.md](file:///Users/annushakya/metrobuddy/MOBILE_PRODUCTION_CONFIGURATION.md):

```env
EXPO_PUBLIC_API_URL=https://YOUR-RAILWAY-DOMAIN.up.railway.app/api
```

---

## Troubleshooting Railway Deployments

| Symptom | Likely Cause | Fix |
|---|---|---|
| Build fails immediately ("package.json not found") | Root Directory is `/` instead of `backend` | Set **Settings → Root Directory** to `backend` and redeploy. |
| Deploy crashes on boot with `[Startup Config Error]` | Missing `JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, or `OTP_PROVIDER=mock` in production | Check Railway **Deploy Logs**; add the missing variable in **Variables**. |
| `/health` returns `"database": "degraded"` | Wrong `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY`, or `schema.sql` not applied | Re-check Supabase credentials and run `backend/schema.sql`. |
| Socket.IO fails to connect from Android | Using `http://` instead of `https://`, or outdated `EXPO_PUBLIC_API_URL` | Ensure `EXPO_PUBLIC_API_URL` uses `https://` and rebuild JS bundle/APK. |
