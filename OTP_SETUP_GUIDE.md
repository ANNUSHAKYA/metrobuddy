# Metro Buddy — OTP Setup Guide (India SMS via MSG91 + Email OTP)

Metro Buddy supports **Phone SMS OTP** (primary for Indian commuters) and **Email OTP** (secondary).  
In production (`NODE_ENV=production`), **mock OTP is completely disabled** and the backend refuses to start if `OTP_PROVIDER=mock` or `EMAIL_PROVIDER=mock`.

---

## Why MSG91 for India (`+91`)?

- Cheapest per-SMS rates for Indian `+91` numbers.
- Native TRAI **DLT (Distributed Ledger Technology)** compliance built for Indian telecom operators (Jio, Airtel, Vi, BSNL).
- Simple v5 REST API integrated in [Msg91OtpProvider.js](file:///Users/annushakya/metrobuddy/backend/services/otp/Msg91OtpProvider.js):
  - **Send OTP:** `POST https://control.msg91.com/api/v5/otp` (with `authkey` header, `template_id`, `mobile`, `otp_length=6`, `otp_expiry=5`)
  - **Verify OTP:** `GET https://control.msg91.com/api/v5/otp/verify` (with `authkey` header, `otp`, `mobile`)
  - **Resend OTP:** `GET https://control.msg91.com/api/v5/otp/retry` (available via `resendOtp()`)

---

## Step-by-Step MSG91 + India DLT Setup

In India, **TRAI DLT registration is legally mandatory** before any commercial/app SMS OTP can be delivered to `+91` numbers. Without DLT approval, Indian telecom carriers will drop SMS messages.

### Step 1: Complete DLT Registration (Telecom Portal)
Register as a Principal Entity on any Indian operator DLT portal (one registration works across all operators):
- Jio DLT (`trueconnect.jio.com`), Airtel DLT (`airtel.in/business/commercial-communication`), Vodafone Idea (`vilpower.in`), or Videocon/BSNL.

You will obtain:
1. **Entity ID (PE ID)** — your business/entity registration ID.
2. **Sender ID / Header** — a 6-character alphabetic header (e.g., `METBDY`) registered under **Service Implicit** or **Transactional** category.
3. **DLT Content Template** — register an OTP SMS template such as:
   > `Your Metro Buddy verification code is {#var#}. Valid for 5 minutes. Do not share this code with anyone. - Metro Buddy`
   - Note the approved **DLT Template ID**.

### Step 2: Create & Configure MSG91 Account
1. Sign up at [https://msg91.com](https://msg91.com) and complete KYC / billing wallet top-up.
2. In MSG91 Dashboard → **Authkey**: generate an API key → this becomes `MSG91_API_KEY`.
3. In MSG91 Dashboard → **One API / OTP → Templates**:
   - Create an OTP template mapped to your **DLT Entity ID**, **Sender ID** (`MSG91_SENDER_ID`), and **DLT Template ID**.
   - Use `##OTP##` in MSG91's template where `{#var#}` appears in your DLT template.
   - Copy the **MSG91 Template ID** → this becomes `MSG91_TEMPLATE_ID`.
4. **IP Whitelisting Check:**
   - In MSG91 Authkey settings, if IP Whitelisting is enabled, note that Railway's standard outbound IPs can change on redeploy unless you use Railway Static Outbound IPs or disable strict IP whitelisting on that Authkey.

### Step 3: Set Railway Environment Variables
In Railway → **Variables**, configure:

```env
OTP_PROVIDER=msg91
MSG91_API_KEY=your_msg91_authkey
MSG91_TEMPLATE_ID=your_msg91_template_id
MSG91_SENDER_ID=METBDY
OTP_RESEND_COOLDOWN_SECONDS=45
OTP_EXPIRY_MINUTES=5
OTP_MAX_ATTEMPTS=5
```

---

## Email OTP Setup (Optional / Companion Channel)

The login screen also has an **Email** tab backed by [ResendEmailProvider.js](file:///Users/annushakya/metrobuddy/backend/services/email/ResendEmailProvider.js) or [NodemailerEmailProvider.js](file:///Users/annushakya/metrobuddy/backend/services/email/NodemailerEmailProvider.js).

### Option A: Resend (`EMAIL_PROVIDER=resend`)
- Create an account & API key at [https://resend.com](https://resend.com).
- **Important Free-Tier Limit:** With `onboarding@resend.dev`, Resend only delivers emails to your own Resend account email address. To send Email OTPs to external beta testers, verify your own domain in Resend and set `EMAIL_FROM=Metro Buddy <no-reply@yourdomain.com>`.

### Option B: Disable Email Login Temporarily (`EMAIL_PROVIDER=disabled`)
If you only want external testers using Phone SMS OTP while setting up a custom email domain, set `EMAIL_PROVIDER=disabled` in Railway Variables.

---

## Built-In OTP Security Controls

1. **Phone & Email Validation:** Backend strictly enforces E.164 phone format (`+919876543210`) and valid email syntax.
2. **Resend Cooldown:** `45` seconds cooldown between OTP requests for the same identifier (`429 Too Many Requests` with `retryAfterSeconds`).
3. **Request Rate Limits:**
   - Send OTP: max `3` requests per identifier / 10 min, max `10` requests per IP / 10 min.
   - Verify OTP: max `10` attempts per identifier / 15 min, max `25` attempts per IP / 15 min.
4. **OTP Expiry & Attempt Cap:** 5-minute expiry and max 5 wrong verification attempts before code invalidation.
5. **Zero Leakage:** OTP codes are never returned in API responses or logged when `NODE_ENV=production`.

---

## Local Development Workflow (Free, $0 Cost)

For local development on your machine:
1. Keep `NODE_ENV=development`, `OTP_PROVIDER=mock`, and `EMAIL_PROVIDER=mock` in `backend/.env`.
2. In dev builds (`__DEV__`), the backend returns `mockOtp` (e.g. `123456` for numbers ending in `0000`) and `VerifyOtpScreen` shows the `DEV MODE` banner.
3. In release APKs (`!__DEV__`) and production backend (`NODE_ENV=production`), `mockOtp` and the `DEV MODE` banner are completely disabled.
