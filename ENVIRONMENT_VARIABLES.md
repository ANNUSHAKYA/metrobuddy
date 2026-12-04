# Metro Buddy — Environment Variables Checklist

All backend secrets live **only** in `backend/.env` (locally) or **Railway Service Variables** (production).  
**Never** put backend secrets into `mobile/`, `EXPO_PUBLIC_*` variables, or Git.

---

## A. Required for Backend Deployment (Railway)

| Variable | Required in Prod? | Example / Format | Notes |
|---|---|---|---|
| `NODE_ENV` | **Yes** | `production` | Enables strict startup validation, disables mock OTP, hides dev responses & stack traces. |
| `PORT` | Auto by Railway | `5001` (local) | Railway injects `PORT` dynamically; `server.js` binds to `0.0.0.0:$PORT`. |
| `ALLOWED_ORIGINS` | Optional (Recommended if web used) | `https://metrobuddy.app` | Comma-separated browser origins. Native Android APKs send no `Origin` header and remain allowed. |
| `ADMIN_API_KEY` | Recommended | 32+ char random hex | Protects `GET /api/analytics/metrics`, `GET /api/analytics/errors`, and `GET /api/beta/feedback` via `x-admin-key` header in production. |

---

## B. Required for Supabase

| Variable | Required in Prod? | Visibility | Notes |
|---|---|---|---|
| `SUPABASE_URL` | **Yes** | Backend-only (in this architecture) | Your Supabase project URL (`https://<ref>.supabase.co`). |
| `SUPABASE_SERVICE_ROLE_KEY` | **Yes** | **STRICTLY SECRET (Backend-only)** | Required so backend satisfies RLS policies in `backend/schema.sql` and manages private `chat-media` storage signed URLs. Never put in `mobile/`. |
| `SUPABASE_ANON_KEY` | Optional | Public-safe (unused on mobile currently) | Kept only if future client-direct Supabase features are added. |

### Row Level Security (RLS) Verification
- `backend/schema.sql` enables RLS on all 21 tables and grants full access strictly `TO service_role`.
- Anonymous (`anon`) clients have **no** direct read/write policies on user tables.
- All mobile requests go through the Express API authenticated by JWT (`x-auth-token`).

---

## C. Required for JWT / Authentication

| Variable | Required in Prod? | How to Generate | Notes |
|---|---|---|---|
| `JWT_SECRET` | **Yes** | `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` | Minimum 32 characters required in production. Startup fails if missing or equal to `metrobuddy_secret_dev`. |

---

## D. Required for OTP (SMS & Email)

### SMS OTP (Primary Login Channel for India)
| Variable | Required in Prod? | Values / Format | Notes |
|---|---|---|---|
| `OTP_PROVIDER` | **Yes** | `msg91` or `twilio` | `mock` is **strictly blocked** when `NODE_ENV=production`. |
| `OTP_RESEND_COOLDOWN_SECONDS` | Optional | `45` (default) | Minimum wait between OTP sends to the same phone/email. |
| `OTP_EXPIRY_MINUTES` | Optional | `5` (default) | OTP validity window in minutes. |
| `OTP_MAX_ATTEMPTS` | Optional | `5` (default) | Max wrong OTP attempts before invalidation. |

#### If `OTP_PROVIDER=msg91` (Recommended for India `+91`)
| Variable | Required? | Notes |
|---|---|---|
| `MSG91_API_KEY` | **Yes** | Authkey from MSG91 Dashboard (`authkey` header). |
| `MSG91_TEMPLATE_ID` | **Yes** | DLT-mapped MSG91 OTP template ID containing `##OTP##`. |
| `MSG91_SENDER_ID` | Recommended | 6-character DLT-approved Header/Sender ID (e.g. `METBDY`). |

#### If `OTP_PROVIDER=twilio` (International Alternative)
| Variable | Required? | Notes |
|---|---|---|
| `TWILIO_ACCOUNT_SID` | **Yes** | Note: `TwilioOtpProvider.js` is currently a stub and must be implemented if you choose Twilio instead of MSG91. |
| `TWILIO_AUTH_TOKEN` | **Yes** | Twilio Auth Token. |
| `TWILIO_VERIFY_SERVICE_SID` | **Yes** | Twilio Verify Service SID. |

### Email OTP (Secondary Login Channel)
| Variable | Required in Prod? | Values / Format | Notes |
|---|---|---|---|
| `EMAIL_PROVIDER` | **Yes** | `resend`, `nodemailer`, or `disabled` | `mock` is **strictly blocked** when `NODE_ENV=production`. |
| `RESEND_API_KEY` | Yes if `resend` | `re_...` | From [https://resend.com](https://resend.com). |
| `EMAIL_FROM` | Recommended if `resend` | `Metro Buddy <onboarding@resend.dev>` | Free tier uses `onboarding@resend.dev` (only sends to your Resend account email until you verify a custom domain!). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Yes if `nodemailer` | e.g. `smtp.gmail.com`, `587` | Requires Gmail App Password if using Gmail SMTP. |

---

## E. Required for Calling & Notifications

| Variable | Required in Prod? | Notes |
|---|---|---|
| `TURN_SERVER_URL` | Optional (Recommended for 4G/5G calls) | e.g. `turn:your-turn-server.com:3478` (e.g. Metered.ca, Twilio NTS, or coturn). Without TURN, calls rely on Google STUN and may fail on symmetric mobile NATs. |
| `TURN_USERNAME` | If `TURN_SERVER_URL` set | TURN credential username. |
| `TURN_PASSWORD` | If `TURN_SERVER_URL` set | TURN credential password. |
| *Expo Push Notifications* | No env key needed | Backend calls `https://exp.host/--/api/v2/push/send` using device Expo push tokens stored in `users.push_token`. |

---

## F. Optional Integrations & Mobile Variables

### Backend Optional
| Variable | Notes |
|---|---|
| `REDIS_URL` | Reserved for future distributed rate limiting (currently rate limiting uses in-memory store for single-instance Railway service). |

### Mobile (`mobile/.env` — Public Bundle Only)
| Variable | Required? | Example | Notes |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | **Yes for APK** | `https://your-app.up.railway.app/api` | Public HTTPS URL of your deployed Railway backend. **Do NOT put any secret keys here.** |
